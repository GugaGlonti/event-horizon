import assert from 'node:assert/strict';
import { join } from 'node:path';
import { luminance } from './playGalaxyLighting.mjs';

export async function playArtificialLighting(page, base, output, report) {
  await page.setViewportSize({ width: 1280, height: 720 });
  report.viewport = page.viewportSize();
  const aperture = await page.evaluate(async () => {
    const { runFixtureProbe } = await import('/scripts/fixtureProbe.mjs');
    return runFixtureProbe();
  });
  report.checks.push({ aperture });
  assert.equal(aperture.off, 0);
  for (const sample of [aperture.closed, aperture.lowered, aperture.wall, aperture.cut])
    assert.equal(sample, aperture.off);
  assert.ok(aperture.open > 65 && aperture.near > aperture.open);
  assert.equal(aperture.restored, aperture.near);
  assert.equal(aperture.programs, 1);

  const gallery = {
    floor: [493, 484, 26, 17],
    pilot: [632, 338, 16, 16],
    guide: [934, 516, 4, 4],
    rail: [109, 282, 11, 9],
  };
  let powered;
  for (const [asset, bookmark, patches, light = 'Night'] of [
    ['orbital', 'Pad 01', { deck: [209, 528, 21, 19], hull: [684, 372, 12, 9] }],
    ['helios', 'Boarding gallery', gallery],
    ['helios', 'Boarding gallery', gallery, 'Emergency'],
    ['helios', 'Arrivals', { floor: [498, 451, 29, 17], pilot: [632, 338, 16, 16] }],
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
      light,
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
    const toggle = page.getByLabel('Fixture spill', { exact: true });
    const samples = [];
    for (const enabled of light === 'Emergency' ? [true] : [false, true]) {
      await toggle.setChecked(enabled);
      await inspector.focus();
      await page.keyboard.press('i');
      await toggle.waitFor({ state: 'hidden' });
      await page.waitForTimeout(800);
      const label = `${bookmark}-${light}-${enabled ? 'on' : 'off'}`;
      const png = await page.screenshot({ path: join(output, `${label}.png`) });
      const { fixtures, draws, triangles, workerFailures, visualMiB } = await page.evaluate(
        () => window.eventHorizonLab.status().rendering,
      );
      const medians = {};
      for (const [name, rect] of Object.entries(patches))
        medians[name] = await luminance(page, png, rect);
      const sample = { label, fixtures, draws, triangles, workerFailures, visualMiB, medians };
      report.checks.push(sample);
      samples.push(sample);
      assert.equal(workerFailures, 0);
      assert.ok(visualMiB <= 32);
      assert.equal(fixtures.active > 0, enabled);
      assert.ok(fixtures.active <= fixtures.limit);
      await page.keyboard.press('i');
      await toggle.waitFor();
    }
    if (light === 'Emergency') {
      const reserve = samples[0];
      assert.equal(reserve.fixtures.active, reserve.fixtures.safety);
      assert.ok(reserve.medians.rail < powered.rail * 0.05);
      assert.ok(reserve.medians.floor < powered.floor * 0.8);
      assert.ok(Math.abs(reserve.medians.guide / powered.guide - 1) < 0.1);
      continue;
    }
    if (bookmark === 'Boarding gallery') powered = samples[1].medians;
    if (bookmark === 'Arrivals') {
      await inspector.focus();
      await page.keyboard.press('i');
      await toggle.waitFor({ state: 'hidden' });
      await page.keyboard.down('Shift');
      // Warm the same stretch in both directions. The first sighting of a
      // new mesh can compile a material independently of fixture selection.
      await page.keyboard.down('w');
      await page.waitForTimeout(8200);
      await page.keyboard.up('w');
      await page.waitForTimeout(350);
      await page.keyboard.down('s');
      const walk = await page.evaluate(async () => {
        const steps = [];
        const status = () => window.eventHorizonLab.status();
        const begin = performance.now();
        while (performance.now() - begin < 7800) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const { rendering, foot } = status();
          steps.push({ ...rendering.fixtures, foot });
        }
        const changes = steps.at(-1).changes - steps[0].changes;
        return {
          start: steps[0],
          end: steps.at(-1),
          changes,
          frames: steps.length,
          programs: [...new Set(steps.map((s) => s.programs))],
          maxChange: Math.max(
            ...steps.slice(1).map((s, i) => Math.abs(s.output - steps[i].output)),
          ),
        };
      });
      await page.keyboard.up('s');
      await page.keyboard.up('Shift');
      report.checks.push({ walk });
      assert.ok(walk.changes > 0 && Math.abs(walk.end.foot.x - walk.start.foot.x) > 10);
      // One ceiling group contributes 2.05 at full output.
      assert.ok(walk.maxChange < 1.025);
      assert.equal(walk.programs.length, 1);
    }
    const [off, on] = samples;
    assert.equal(on.fixtures.programs, off.fixtures.programs);
    for (const key of Object.keys(patches)) {
      const ratio = on.medians[key] / off.medians[key];
      assert.ok(
        key === 'guide' || key === 'rail' ? Math.abs(ratio - 1) < 0.1 : ratio > 1.05,
        `${bookmark} ${key} ${ratio}`,
      );
    }
  }
}
