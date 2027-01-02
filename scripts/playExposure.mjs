import assert from 'node:assert/strict';
import { join } from 'node:path';
import { engageDocking } from './engageDocking.mjs';

const status = (page) => page.evaluate(() => window.eventHorizonLab.status());
const wait = (page, key, value, timeout = 30000) =>
  page.waitForFunction(([k, v]) => window.eventHorizonLab?.status()?.[k] === v, [key, value], {
    timeout,
  });
const profile = (page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.includes(':main:') || k.includes(':realm:event-horizon:'))
      .sort()
      .map((k) => [k, localStorage.getItem(k)]),
  );

// Keep only extrema during continuous motion. Screenshots are taken at stops.
async function monitor(page) {
  return page.evaluateHandle(() => {
    const result = {
      frames: 0,
      low: Infinity,
      high: 0,
      step: 0,
      maxCover: 0,
      maxShade: 0,
      maxFog: 0,
      failures: 0,
    };
    let previous, frame;
    function sample() {
      const r = window.eventHorizonLab.status().rendering;
      result.frames++;
      result.low = Math.min(result.low, r.exposure);
      result.high = Math.max(result.high, r.exposure);
      result.step = Math.max(result.step, Math.abs((previous ?? r.exposure) - r.exposure));
      result.maxCover = Math.max(result.maxCover, r.shelter);
      result.maxShade = Math.max(result.maxShade, r.cloudShade);
      result.maxFog = Math.max(result.maxFog, r.fogDensity);
      result.failures = Math.max(result.failures, r.workerFailures);
      previous = r.exposure;
      frame = requestAnimationFrame(sample);
    }
    sample();
    return () => {
      cancelAnimationFrame(frame);
      return result;
    };
  });
}
async function finish(handle, report, label) {
  const stats = await handle.evaluate((stop) => stop());
  await handle.dispose();
  report.checks.push({ label, ...stats });
  assert.ok(stats.frames > 10 && stats.low >= 1 && stats.high <= 1.32);
  assert.equal(stats.failures, 0);
  // At most the full range times the fastest response over a capped 100 ms step.
  assert.ok(stats.step < 0.076, JSON.stringify(stats));
  return stats;
}
export async function playExposure(
  page,
  base,
  output,
  report,
  { enter, leave, menu, ready, button, scenario },
) {
  const initial = await profile(page);
  const capture = async (label) => {
    const s = await status(page);
    const { exposure, exposureTarget, shelter, lampLevel, cloudShade, fogDensity, visualMiB } =
      s.rendering;
    report.checks.push({
      label,
      world: s.worldSeconds,
      camera: s.camera,
      pilot: s.pilot,
      altitude: s.surface.altitude,
      exposure,
      exposureTarget,
      shelter,
      lampLevel,
      cloudShade,
      fogDensity,
      visualMiB,
    });
    assert.ok(visualMiB <= 32 && exposure >= 1 && exposure <= 1.32);
    await page.screenshot({ path: join(output, `${label}.png`) });
  };
  await enter(page, 'combat-arena');
  await scenario(page, 'combat-arena', 'arena');
  await menu(page);
  await button(page, 'Stage practice target').click();
  await page.keyboard.press('Escape');
  await wait(page, 'hostiles', 1);
  await page.waitForTimeout(1500);
  const target = (await status(page)).rendering.exposureTarget;
  const fire = await monitor(page);
  await page.keyboard.down('Space');
  try {
    await wait(page, 'hostiles', 0, 16000);
  } finally {
    await page.keyboard.up('Space');
  }
  await finish(fire, report, 'weapons');
  assert.ok(Math.abs((await status(page)).rendering.exposureTarget - target) < 0.002);
  await leave(page);
  for (const camera of ['chase', 'cockpit']) {
    await page.emulateMedia({ reducedMotion: camera === 'cockpit' ? 'reduce' : 'no-preference' });
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Hangar approach').click();
    await ready(page, 'character-lab', 'hangar-approach');
    if ((await status(page)).camera !== camera) await page.keyboard.press('c');
    await wait(page, 'camera', camera);
    const trace = await monitor(page);
    await engageDocking(page);
    await wait(page, 'padStatus', 'landed', 50000);
    await wait(page, 'blocked', '');
    await capture(`${camera}-pad`);
    await page.keyboard.press('f');
    await wait(page, 'pilot', 'walking');
    await capture(`${camera}-deck`);
    await page.keyboard.press('Escape');
    await wait(page, 'flightPhase', 'paused');
    const paused = (await status(page)).rendering.exposure;
    await page.waitForTimeout(650);
    assert.equal((await status(page)).rendering.exposure, paused);
    await page.keyboard.press('Escape');
    await wait(page, 'flightPhase', 'flying');
    await page.keyboard.press('f');
    await wait(page, 'pilot', 'seated');
    assert.equal((await status(page)).camera, camera);
    await page.keyboard.press('Tab');
    await wait(page, 'leases', 0);
    assert.equal((await status(page)).surface.phase, 'flying');
    await capture(`${camera}-departure`);
    const trip = await finish(trace, report, `${camera}-visit`);
    assert.ok(trip.maxCover > 0.5);
    assert.equal(trip.maxFog, 0);
    await leave(page);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [realm, scenario] of [
    ['capital-lab', 'capital-twilight'],
    ['planetary-lab', 'sky-entry'],
  ]) {
    await page.goto(new URL(`?realm=${realm}&scenario=${scenario}`, base).href);
    await ready(page, realm, scenario);
    await page.waitForTimeout(3800);
    await capture(scenario);
  }
  const clouds = await monitor(page);
  for (const [key, levels] of [
    ['v', [6500, 3100, 1600]],
    ['r', [3500, 8500]],
  ]) {
    await page.keyboard.down(key);
    try {
      for (const level of levels) {
        await page.waitForFunction(
          ([key, height]) => {
            const s = window.eventHorizonLab.status();
            const h = s.surface.altitude;
            return h !== null && (key === 'v' ? h < height : h > height);
          },
          [key, level],
          { timeout: 40000 },
        );
        await capture(`cloud-${key}-${level}`);
      }
    } finally {
      await page.keyboard.up(key);
    }
  }
  const stats = await finish(clouds, report, 'cloud reversal');
  assert.ok(stats.maxFog > 0 && stats.maxShade > 0);
  assert.equal((await status(page)).rendering.cloudShade, 0);
  await leave(page);
  // Isolating a layer or forcing 1x must not reset the running meter.
  await page.setViewportSize({ width: 1024, height: 640 });
  const params = new URLSearchParams({
    realm: 'assets',
    tab: 'architecture',
    category: 'Cities',
    asset: 'helios',
    scope: 'port',
    bookmark: 'Arrivals',
    light: 'Day',
    mode: 'Lighting',
  });
  await page.goto(new URL(`?${params}`, base).href);
  await page.locator('[data-site="helios"][data-view="Arrivals"]').waitFor();
  await page.waitForFunction(() => {
    const r = window.eventHorizonLab?.status()?.rendering;
    return r?.exposure > 1.12 && r.shelter > 0.95 && r.cityBlocks > 0;
  });
  const control = page.getByLabel('Light contribution', { exact: true });
  const check = page.getByLabel('Lock exposure at 1×');
  const fixed = () =>
    page.waitForFunction(() => window.eventHorizonLab.status().rendering.exposure === 1);
  await check.check();
  await fixed();
  await control.selectOption({ label: 'Indirect' });
  await check.uncheck();
  await page.waitForTimeout(300);
  assert.equal((await status(page)).rendering.exposure, 1);
  await control.selectOption({ label: 'Final' });
  await page.waitForFunction(() => window.eventHorizonLab.status().rendering.exposure > 1);
  const resumed = (await status(page)).rendering;
  assert.ok(resumed.exposure > 1.12 && resumed.fogDensity < 0.00001);
  await capture('meter-restored');
  const columns = await page.evaluate(async () => {
    const { checkCloudShade } = await import('/scripts/cloudShadeProbe.mjs');
    return checkCloudShade();
  });
  report.checks.push({ label: 'cloud lattice', columns });
  assert.ok(columns.some((c) => c.bank > 0.1 && c.bank < 0.9));
  for (const sample of columns) {
    assert.ok(Math.abs(sample.storm - sample.renderedStorm) < 0.005);
    // Allow interpolation and 8-bit readback error on different GPUs.
    assert.ok(Math.abs(sample.bank - sample.renderedBank) < 0.04);
  }
  assert.deepEqual(await profile(page), initial);
}
