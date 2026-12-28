import assert from 'node:assert/strict';
import { join } from 'node:path';
import { luminance } from './playGalaxyLighting.mjs';

export async function playIndirectLighting(page, base, output, report) {
  const profile = () =>
    page.evaluate(() => localStorage.getItem('event-horizon:realm:event-horizon:profile:v1'));
  const initial = await profile();
  const fixture = await page.evaluate(async () => {
    const { runIndirectProbe } = await import('/scripts/indirectProbe.mjs');
    return runIndirectProbe();
  });
  report.checks.push({ fixture });
  const { toward, away, air, vacuum, closed, part, open, restored, programs } = fixture;
  assert.ok(toward[2] > away[2] * 2 && toward[2] > toward[0]);
  assert.ok(air[2] > vacuum[2] * 2);
  assert.deepEqual(closed.inside, [0, 0, 0]);
  assert.ok(part.inside[2] > 0 && part.inside[2] < open.inside[2]);
  assert.ok(open.corner[2] < open.inside[2]);
  assert.ok(closed.lamp[0] > 50 && closed.direct[0] > 50);
  for (const door of [closed, part, open]) {
    assert.deepEqual(door.inside, door.reverse);
    for (const key of ['outside', 'neighbor', 'exterior', 'lamp', 'direct'])
      assert.deepEqual(door[key], open[key]);
    assert.deepEqual(door.exterior, air);
  }
  assert.deepEqual(restored, air);
  assert.equal(programs, 1);
  for (const scenario of ['aerial-crater', 'alder-bend']) {
    await page.goto(new URL(`?realm=planetary-lab&scenario=${scenario}`, base).href);
    await page.waitForFunction((id) => {
      const s = window.eventHorizonLab?.status();
      return s?.flightPhase === 'flying' && s.scenarioId === id && s.rendering.terrainPatches > 0;
    }, scenario);
    await page.waitForTimeout(3800);
    const { skyFill, groundFill, reflector, workerFailures, visualMiB } = await page.evaluate(
      () => window.eventHorizonLab.status().rendering,
    );
    report.checks.push({ scenario, skyFill, groundFill, reflector, workerFailures, visualMiB });
    assert.equal(workerFailures, 0);
    assert.ok(visualMiB <= 32 && reflector >= 0 && reflector <= 0.29);
    assert.equal(skyFill > 0, scenario === 'alder-bend');
    await page.screenshot({ path: join(output, `${scenario}.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const [asset, bookmark, rect] of [
    ['orbital', 'Pad 01', [209, 528, 21, 19]],
    ['helios', 'Arrivals', [498, 451, 29, 17]],
  ]) {
    const city = asset === 'helios';
    const params = new URLSearchParams({
      realm: 'assets',
      tab: 'architecture',
      category: city ? 'Cities' : 'Space Stations',
      asset,
      scope: city ? 'port' : 'all',
      mode: 'Lighting',
      bookmark,
      light: 'Day',
    });
    await page.goto(new URL(`?${params}`, base).href);
    const inspector = page.locator(`[data-site="${asset}"][data-view="${bookmark}"]`);
    await inspector.waitFor();
    await page.waitForFunction((city) => {
      const r = window.eventHorizonLab?.status()?.rendering;
      return r?.fps > 0 && r.fixtures.active > 0 && (!city || r.cityBlocks > 0);
    }, city);
    await page.getByLabel('Lock exposure at 1×').check();
    await page.waitForTimeout(city ? 6500 : 3800);
    const control = page.getByLabel('Light contribution', { exact: true });
    for (const layer of ['Final', 'Indirect', 'Local']) {
      await control.selectOption({ label: layer });
      await inspector.focus();
      await page.keyboard.press('i');
      await control.waitFor({ state: 'hidden' });
      await page.waitForTimeout(650);
      const png = await page.screenshot({ path: join(output, `${asset}-${layer}.png`) });
      const median = await luminance(page, png, rect);
      const { draws, triangles, reflector, skyFill, visualMiB, workerFailures } =
        await page.evaluate(() => window.eventHorizonLab.status().rendering);
      report.checks.push({
        asset,
        bookmark,
        layer,
        rect,
        median,
        reflector,
        skyFill,
        draws,
        triangles,
        visualMiB,
        workerFailures,
      });
      assert.equal(workerFailures, 0);
      assert.ok(visualMiB <= 32 && median > 0 && median < 0.99);
      await page.keyboard.press('i');
      await control.waitFor();
    }
  }
  await clinicVisit(page, base, output, report);
  assert.equal(await profile(), initial);
}

// Cross the real service-room shutter on foot, in addition to the fixed
// receiver probe. Keep the camera on the threshold from both sides.
async function clinicVisit(page, base, output, report) {
  const params = new URLSearchParams({
    realm: 'assets',
    tab: 'architecture',
    category: 'Cities',
    asset: 'helios',
    scope: 'port',
    mode: 'Lighting',
    bookmark: 'Helios Clinic',
    light: 'Day',
  });
  await page.goto(new URL(`?${params}`, base).href);
  const inspector = page.locator('[data-view="Helios Clinic"]');
  await inspector.waitFor();
  await page.waitForFunction(() => window.eventHorizonLab?.status()?.wing?.ready);
  await page.getByLabel('Lock exposure at 1×').check();
  await inspector.focus();
  await page.keyboard.press('i');
  await page.getByLabel('Light contribution', { exact: true }).waitFor({ state: 'hidden' });
  async function hold(key, until, arg) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(until, arg, { timeout: 10000 });
    } finally {
      await page.keyboard.up(key);
    }
    await page.waitForTimeout(450);
  }
  async function stop(label, door) {
    await page.waitForFunction(
      (fraction) => window.eventHorizonLab.status().wing.door === fraction,
      door,
      { timeout: 7000 },
    );
    await page.waitForTimeout(650);
    const { foot, wing, rendering } = await page.evaluate(() => window.eventHorizonLab.status());
    assert.equal(wing.door, door);
    assert.equal(rendering.workerFailures, 0);
    assert.ok(rendering.fixtures.active > 0);
    report.checks.push({ label, foot, door, fixtures: rendering.fixtures.active });
    await page.screenshot({ path: join(output, `${label}.png`) });
  }
  await hold('ArrowLeft', () => Math.cos(window.eventHorizonLab.status().foot.orbit) < -0.999);
  await stop('clinic-inside-closed', 0);
  await hold('w', () => window.eventHorizonLab.status().foot.z > -101.5);
  await stop('clinic-inside-open', 1);
  await hold('w', () => window.eventHorizonLab.status().foot.z > -93.25);
  await hold('s', () => window.eventHorizonLab.status().foot.z < -94.25);
  await page.keyboard.press('c');
  await stop('clinic-outside-closed', 0);
  await hold('w', () => window.eventHorizonLab.status().foot.z < -96.6);
  await stop('clinic-outside-open', 1);
}
