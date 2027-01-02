import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [base = 'http://127.0.0.1:43170', output = 'test-results/asset-pipeline', profile] =
  process.argv.slice(2);
const fleet = profile === 'fleet';
const full = profile === 'full' || fleet;
const modulePath = process.env.PLAYWRIGHT_MODULE;
if (!modulePath)
  throw new Error('Set PLAYWRIGHT_MODULE as described in docs/playtesting/README.md.');
const { chromium } = await import(modulePath);
const manifest = JSON.parse(await readFile('src/features/assets/manifest.json', 'utf8'));
await mkdir(output, { recursive: true });
const rawFile = '.asset-work/meridian-peregrine/raw.glb';
const compareRaw = full || (profile === 'quick' && existsSync(rawFile));
if (compareRaw) {
  await mkdir('test-results/asset-pipeline/raw', { recursive: true });
  await copyFile(rawFile, 'test-results/asset-pipeline/raw/meridian-peregrine.glb');
}
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const viewport = full ? { width: 1920, height: 1080 } : { width: 1440, height: 900 };
const dpr = full ? 1.5 : 1;
const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
const consoleMessages = [];
const requests = [];
page.on('pageerror', (error) => consoleMessages.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning')
    consoleMessages.push(message.text());
});
page.on('response', (response) => {
  if (response.url().endsWith('.glb'))
    requests.push({ url: response.url(), status: response.status() });
});
const stats = async () =>
  JSON.parse(await page.getByLabel('Asset statistics').getAttribute('data-readout'));
const waitAsset = async (label, draws = true) => {
  await page.waitForFunction(
    ([name, wantDraw]) => {
      const output = document.querySelector('[data-readout]');
      const state = JSON.parse(output?.getAttribute('data-readout') || '{}');
      return state.status === name && (!wantDraw || state.calls > 0);
    },
    [label, draws],
  );
  await delay(700);
};
const capture = async () => {
  const action = page.getByRole('button', { name: 'Record 60-second frame sample' });
  await action.click();
  const result = page.getByLabel('Frame capture', { exact: true });
  await result.waitFor({ state: 'attached' });
  await page.waitForFunction(
    () =>
      document
        .querySelector('[aria-label="Frame capture"]')
        ?.textContent?.includes('"complete":true'),
    null,
    { timeout: 85000 },
  );
  return JSON.parse(await result.textContent());
};
const report = { viewport, dpr, assets: [], cases: {}, requests, consoleMessages };
const select = (label, value) =>
  page.getByLabel('Model controls').getByLabel(label, { exact: true }).selectOption(value);
const button = (label) => page.getByRole('button', { name: label, exact: true });

try {
  const url = new URL(base);
  if (full) url.searchParams.set('verifyDpr', '1.5');
  await page.goto(url.href);
  await page.locator('[data-launch-id="structure-lab"]').click();
  await page.getByRole('tabpanel', { name: 'All Assets' }).waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(requests.length, 0, 'Search must not preload a GLB');
  await page.getByRole('tab', { name: '3D Models', exact: true }).click();
  await waitAsset('Meridian P-8 Peregrine');
  assert.equal(requests.length, 1, 'Only the initial model may load on entry');
  report.renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL);
  });
  const capitals = profile === 'capital';
  const subjects = capitals
    ? manifest.assets.filter((a) => a.category === 'capital')
    : manifest.assets;
  if (capitals) assert(subjects.length >= 2, 'Expected carrier and destroyer');
  // The manifest groups single and multi-seat spacecraft together.
  await button('Test controls').click();
  const categories = await page
    .getByRole('complementary', { name: 'Test realm controls' })
    .getByRole('combobox', { name: 'Asset', exact: true })
    .evaluate((select) =>
      Object.fromEntries(
        [...select.options].map((option) => [option.value, option.parentElement.label]),
      ),
    );
  assert.deepEqual(Object.keys(categories).sort(), manifest.assets.map((asset) => asset.id).sort());
  await button('Test controls').click();
  for (const asset of subjects) {
    const category = categories[asset.id];
    assert(category, `Missing catalogue entry ${asset.id}`);
    await select('Category', { label: category });
    await select('Asset', asset.id);
    await select('Level of detail', '0');
    await waitAsset(asset.name);
    const high = await stats();
    assert(high.triangles >= asset.lods[0].triangles, `${asset.id} close geometry incomplete`);
    await page.screenshot({ path: join(output, `${asset.id}.jpg`), quality: 90 });
    if (asset.category === 'character') {
      const motion = asset.animations.some((c) => c.name === 'Walk') ? 'Walk' : 'Slither';
      assert(
        asset.animations.some((c) => c.name === motion),
        `Missing locomotion for ${asset.id}`,
      );
      await select('Animation', motion);
      await delay(700);
      const walking = await stats();
      assert.equal(walking.triangles, high.triangles, `${asset.id} lost its skin during playback`);
      report.assets.push({ id: asset.id, high, motion, walking });
      continue;
    }
    await select('Level of detail', '2');
    await delay(650);
    const low = await stats();
    assert(low.triangles < high.triangles, `${asset.id} LOD has no geometry savings`);
    if (capitals) {
      await page.screenshot({ path: join(output, `${asset.id}-distant.jpg`), quality: 90 });
      await select('Level of detail', '1');
      await select('Lighting', 'Ember');
      await delay(700);
      await page.screenshot({ path: join(output, `${asset.id}-ember.jpg`), quality: 90 });
      await select('Lighting', 'Studio');
    }
    report.assets.push({ id: asset.id, high, low });
  }
  await select('Category', 'spacecraft');
  await select('Asset', 'meridian-peregrine');
  await waitAsset('Meridian P-8 Peregrine');
  await select('Level of detail', '0');
  await page.getByRole('checkbox', { name: 'Attachment points' }).check();
  await page.getByRole('checkbox', { name: 'Collision proxies' }).check();
  await select('Animation', 'LandingGear');
  await delay(850);
  await page.screenshot({ path: join(output, 'gear-and-proxies.jpg'), quality: 92 });
  await page.getByRole('checkbox', { name: 'Attachment points' }).uncheck();
  await page.getByRole('checkbox', { name: 'Collision proxies' }).uncheck();
  await select('Animation', '');
  await button('LOD').click();
  await select('Level of detail', 'auto');
  await page.getByRole('checkbox', { name: 'Repeat approach and departure' }).check();
  for (let frame = 0; frame < 5; frame++) {
    await page.screenshot({ path: join(output, `lod-transition-${frame}.jpg`), quality: 85 });
    await delay(260);
  }
  await button('Materials').click();
  await select('Lighting', 'Ember');
  await select('Material channel', 'normal');
  await delay(700);
  await page.screenshot({ path: join(output, 'normal-ember.jpg'), quality: 90 });
  await select('Lighting', 'Studio');
  await select('Material channel', 'pbr');
  await button('Stress').click();
  await select('Level of detail', '0');
  await waitAsset('Meridian P-8 Peregrine');
  report.cases.instancing = { scene: await stats() };
  if (full) report.cases.instancing.frames = await capture();
  await page.getByRole('checkbox', { name: 'GPU instancing' }).uncheck();
  await delay(750);
  report.cases.individual = { scene: await stats() };
  assert(report.cases.individual.scene.calls > report.cases.instancing.scene.calls);
  if (compareRaw) {
    await page.getByRole('checkbox', { name: 'GPU instancing' }).check();
    await page.getByRole('checkbox', { name: 'Raw export from benchmark workspace' }).check();
    await page.waitForFunction((optimized) => {
      const { bytes, calls } = JSON.parse(
        document.querySelector('[data-readout]')?.getAttribute('data-readout') || '{}',
      );
      return calls > 0 && bytes > 0 && bytes !== optimized;
    }, report.cases.instancing.scene.bytes);
    await waitAsset('Meridian P-8 Peregrine');
    report.cases.raw = { scene: await stats() };
    assert(requests.some((r) => r.url.endsWith('/raw/meridian-peregrine.glb') && r.status === 200));
    if (full) report.cases.raw.frames = await capture();
    await page.screenshot({ path: join(output, 'raw-stress.jpg'), quality: 90 });
  }
  if (fleet) {
    await page.getByRole('checkbox', { name: 'Raw export from benchmark workspace' }).uncheck();
    await select('Asset', 'foundry-nomad');
    await select('Comparison asset', 'cinder-rampart');
    await select('Level of detail', 'auto');
    await page.getByRole('spinbutton', { name: 'Asset count' }).fill('96');
    await page.getByRole('spinbutton', { name: 'Animated copies' }).fill('6');
    await page.getByRole('checkbox', { name: 'Include a distant LOD sample' }).check();
    await select('Animation', 'LandingGear');
    await waitAsset('Foundry N-75 Nomad');
    report.cases.mixedFleet = { scene: await stats(), frames: await capture() };
    await page.screenshot({ path: join(output, 'mixed-fleet-stress.jpg'), quality: 93 });
  }
  await button('Exit library').click();
  await page.getByRole('main', { name: 'Realm selection' }).waitFor();
  assert.equal(await page.locator('canvas').count(), 0, 'Canvas survived realm exit');
  await page.locator('[data-realm-id="event-horizon"]').click();
  await page.locator('[data-active-realm="event-horizon"]').waitFor();
  await page
    .getByRole('region', { name: 'Realm loading' })
    .waitFor({ state: 'hidden', timeout: 35000 });
  assert(await page.locator('canvas').isVisible(), 'Main flight canvas missing');
  await page.keyboard.down('w');
  await delay(1800);
  await page.keyboard.up('w');
  await page.screenshot({ path: join(output, 'main-flight.jpg'), quality: 93 });
  await page.keyboard.press('c');
  await delay(850);
  await page.screenshot({ path: join(output, 'main-cockpit.jpg'), quality: 93 });
  assert(
    requests.some((entry) => entry.url.includes('meridian-peregrine') && entry.status === 200),
  );
  const failures = consoleMessages.filter(
    (message) => !message.includes('GPU stall') && !message.includes('Context Lost'),
  );
  assert.deepEqual(failures, [], 'Browser rendering reported errors or warnings');
} finally {
  await writeFile(join(output, 'results.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
