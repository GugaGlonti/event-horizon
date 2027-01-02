import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [url = 'http://127.0.0.1:43170', out = 'test-results/terrain-inspection'] =
  process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE || undefined,
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(20000);
const errors = [];
const report = { errors, cities: {} };
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' || /WebGL.*warning|same key/i.test(m.text()))
    errors.push(m.text().slice(0, 320));
});
const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
const click = (name) => page.getByRole('button', { name, exact: true }).click();
const choose = async (name, value) => {
  const field = page.getByRole('combobox', { name, exact: true });
  await field.selectOption(value);
  await field.blur();
};
const shot = (name) => page.screenshot({ path: join(out, `${name}.jpg`), quality: 92 });
// Kit, site, survey and assembly orbits persist per tab. Keep checking all other keys.
const storage = () =>
  page.evaluate(() =>
    JSON.stringify([
      localStorage,
      Object.fromEntries(
        Object.entries(sessionStorage).filter(
          ([key]) => !/^event-horizon:assets:camera:v1:(kit|site|terrain|assembly)\//.test(key),
        ),
      ),
    ]),
  );
const ready = async () => {
  await page.locator('aside[aria-busy="false"] [data-footprint]').waitFor();
  await page.locator('[data-terrain-mode] canvas').waitFor();
  await page.waitForTimeout(230);
  assert.equal(await page.locator('canvas').count(), 1);
  assert.equal(await page.evaluate(() => !!window.eventHorizonLab?.status()), false);
  assert.deepEqual(errors, []);
};
const measurement = () =>
  page.evaluate(() => {
    const read = (prop) =>
      Number(document.querySelector(`[data-${prop}]`).getAttribute(`data-${prop}`));
    return {
      buildings: read('buildings'),
      footprint: read('footprint'),
      graded: read('graded'),
      preserved: read('preserved'),
      dryLand: read('dry'),
      extent: read('extent'),
      shares: Object.fromEntries(
        Array.from(document.querySelectorAll('[data-use]'), (e) => [
          e.dataset.use,
          Number(e.dataset.area),
        ]),
      ),
    };
  });
try {
  await page.goto(url);
  await page.locator('[data-launch-id="structure-lab"]').click();
  await page.getByRole('tab', { name: 'Architecture', exact: true }).click();
  await page.locator('[aria-label="Parts catalogue"] img').nth(5).waitFor();
  const before = await storage();
  await tab('Cities');
  await page.waitForFunction(() => window.eventHorizonLab?.status()?.flightPhase === 'flying');
  await page.waitForTimeout(600);
  await shot('city-menu');
  await click('Terrain & Foundations');
  await page.locator('[data-layer]').first().waitFor();
  const layers = await page
    .locator('[data-layer]')
    .evaluateAll((nodes) => nodes.map((el) => el.dataset.layer));
  assert.equal(layers.length, 8);
  for (const city of ['helios', 'haven', 'rime']) {
    if (city !== 'helios') await choose('City', city);
    await ready();
    const metrics = await measurement();
    report.cities[city] = { metrics };
    console.log(city, metrics);
    assert(metrics.buildings > 0);
    assert(
      Math.abs(Object.values(metrics.shares).reduce((a, b) => a + b, 0) - metrics.footprint) <
        0.001,
    );
    for (const layer of layers) {
      await page.locator(`[data-layer="${layer}"]`).click();
      await page.locator(`[data-terrain-mode="${layer}"]`).waitFor();
      await page.waitForTimeout(140);
      await shot(`${city}-${layer}`);
      assert.deepEqual(await measurement(), metrics);
    }
    const formation = page.locator('summary').filter({ hasText: 'Elevation & profiles' });
    await formation.click();
    const section = page.getByRole('combobox', { name: 'Terrain section' });
    const total = await section.locator('option').count();
    assert.equal(total, city === 'haven' ? 4 : 3);
    for (let i = 0; i < total; i++) {
      await section.selectOption(String(i));
      await formation.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot(`${city}-profile-${i}`);
    }
    await formation.click();
    await page
      .locator('aside[aria-label="Terrain & Foundations"]')
      .evaluate((el) => el.scrollTo(0, 0));
    // Compare matched camera poses. Draft changes must leave the live model alone.
    const options = {
      pattern: city === 'haven' ? 'grid' : 'branching',
      stage: '2',
      direction: city === 'helios' ? 'north' : 'east',
      density: 70,
    };
    await choose('Pattern', options.pattern);
    await choose('Growth stage', options.stage);
    await choose('Direction', options.direction);
    const density = page.getByRole('slider', { name: 'Density' });
    await density.press('End');
    for (let i = 100; i > options.density; i--) await density.press('ArrowLeft');
    assert.equal(await density.inputValue(), String(options.density));
    assert.deepEqual(await measurement(), metrics);
    const start = Date.now();
    await click('Regenerate');
    await ready();
    const preview = await measurement();
    Object.assign(report.cities[city], { options, preview, previewWaitMs: Date.now() - start });
    await shot(`${city}-growth`);
    console.log(`${city} alternate`, preview);
    assert.notDeepEqual(preview, metrics);
    await click('Regenerate');
    await ready();
    assert.deepEqual(await measurement(), preview);
    await click('Reset growth');
    await ready();
    assert.deepEqual(await measurement(), metrics);
  }
  await page.setViewportSize({ width: 1060, height: 630 });
  await click('Top view');
  await click('Zoom in');
  await shot('compact');
  const canvas = page.locator('canvas');
  const top = await canvas.screenshot();
  await canvas.hover();
  await page.mouse.down();
  await page.mouse.move(260, 240, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  assert(!top.equals(await canvas.screenshot()));
  await click('Reset view');
  await page.waitForTimeout(100);
  await shot('reset-view');
  const city = report.cities.rime;
  await page.keyboard.press('i');
  await page.getByRole('tablist').waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await click('Return to city');
  await page.waitForFunction(() => window.eventHorizonLab?.status()?.flightPhase === 'flying');
  await shot('returned');
  await tab('Space Stations');
  assert.equal(await page.getByRole('button', { name: 'Terrain & Foundations' }).count(), 0);
  await tab('Cities');
  await click('Terrain & Foundations');
  await ready();
  assert.deepEqual(await measurement(), city.metrics);
  await tab('Assemblies');
  await page.waitForTimeout(600);
  assert.equal(await page.locator('canvas').count(), 1);
  await click('Exit library');
  await page.locator('canvas').waitFor({ state: 'detached' });
  assert.equal(await storage(), before);
  assert.deepEqual(errors, []);
  report.passed = true;
} catch (e) {
  await shot('failure');
  console.error(errors);
  throw e;
} finally {
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
