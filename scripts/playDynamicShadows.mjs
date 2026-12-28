import assert from 'node:assert/strict';
import { join } from 'node:path';
import { luminance } from './playGalaxyLighting.mjs';

export async function playDynamicShadows(page, base, output, report) {
  const profile = () =>
    page.evaluate(() =>
      Object.fromEntries(
        Object.entries(localStorage).filter(
          ([key]) => key.includes(':main:') || key.includes(':realm:event-horizon:'),
        ),
      ),
    );
  const initial = await profile();
  await page.setViewportSize({ width: 1280, height: 720 });
  report.viewport = page.viewportSize();
  const fixture = await page.evaluate(async () => {
    const { runShadowFixture } = await import('/scripts/starShadowFixture.mjs');
    return runShadowFixture();
  });
  report.checks.push({ fixture });
  for (const sample of [
    fixture.closed,
    fixture.reverse,
    fixture.rebase,
    fixture.restored,
    fixture.edge[0],
  ])
    assert.ok(sample < 10);
  assert.ok(fixture.open > 225 && fixture.reset > 225 && fixture.edge.at(-1) > 225);
  assert.ok(fixture.edge.every((v, i, a) => !i || v > a[i - 1]));
  assert.ok(Math.max(...fixture.walking) - Math.min(...fixture.walking) <= 1);
  assert.ok(fixture.walking[1] > 100 && fixture.walking[1] < 225);
  assert.equal(fixture.boost[1], fixture.walking[1]);
  assert.ok(fixture.boost[0] > 225 && fixture.boost[2] > 225);
  assert.ok(fixture.terrainLit > 100 && fixture.terrainShade < fixture.terrainLit * 0.5);
  assert.ok(fixture.sheltered < 100 && fixture.outside > 225);
  for (const [asset, bookmark, rect] of [
    ['orbital', 'Elevator arcade', [1150, 265, 24, 28]],
    ['helios', 'Control tower', [994, 509, 40, 11]],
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
    await page.locator(`[data-site="${asset}"][data-view="${bookmark}"]`).waitFor();
    await page.waitForFunction((city) => {
      const r = window.eventHorizonLab?.status()?.rendering;
      return (
        r?.fps > 0 &&
        r.starShadow.casters > 0 &&
        (!city || (r.cityBlocks > 0 && r.terrainPatches > 0))
      );
    }, city);
    await page.getByLabel('Lock exposure at 1×').check();
    await page.waitForTimeout(city ? 6500 : 3800);
    const control = page.getByLabel('Light contribution', { exact: true });
    for (const layer of ['Final', 'Direct', 'Emission']) {
      const values = [];
      await control.selectOption({ label: layer });
      for (const enabled of [false, true]) {
        await page.getByLabel('Local shadows', { exact: true }).setChecked(enabled);
        await page.locator('[data-site]').focus();
        await page.keyboard.press('i');
        await control.waitFor({ state: 'hidden' });
        await page.waitForTimeout(600);
        const label = [asset, layer, enabled ? 'on' : 'off'].join('-');
        const png = await page.screenshot({ path: join(output, `${label}.png`) });
        const r = await page.evaluate(() => window.eventHorizonLab.status().rendering);
        const { starShadow, workerFailures, visualMiB, draws, triangles } = r;
        const patch = layer === 'Emission' ? (city ? [622, 274, 15, 4] : [1100, 480, 3, 8]) : rect;
        const median = await luminance(page, png, patch);
        report.checks.push({ label, starShadow, visualMiB, draws, triangles, patch, median });
        values.push(median);
        assert.equal(workerFailures, 0);
        assert.ok(visualMiB <= 32);
        if (enabled) {
          assert.ok([512, 1024].includes(starShadow.size));
          assert.ok(
            starShadow.casters > 0 && starShadow.casters <= (starShadow.size === 512 ? 8 : 12),
          );
          assert.equal(starShadow.bytes, starShadow.size ** 2 * 3);
        } else {
          assert.equal(starShadow.reason, 'disabled');
          assert.equal(starShadow.draws, 0);
        }
        await page.keyboard.press('i');
        await control.waitFor();
      }
      const [off, on] = values;
      if (layer === 'Emission')
        assert.ok(off > 0.01 && Math.abs(off - on) < 0.02, `${asset} lamp ${values}`);
      else assert.ok(off > 0 && on < off * 0.8, `${asset} ${layer} ${values}`);
    }
  }

  await page.goto(new URL('?realm=planetary-lab&scenario=silver-run', base).href);
  await page.waitForFunction(() => {
    const s = window.eventHorizonLab?.status();
    return (
      s?.scenarioId === 'silver-run' &&
      s.flightPhase === 'flying' &&
      s.rendering.terrainPatches > 0 &&
      s.rendering.fps > 0
    );
  });
  await page.waitForTimeout(4200);
  const { starShadow, terrainPatches, visualMiB, workerFailures, starIntensity } =
    await page.evaluate(() => window.eventHorizonLab.status().rendering);
  report.checks.push({
    label: 'silver-run',
    starShadow,
    terrainPatches,
    visualMiB,
    workerFailures,
    starIntensity,
  });
  await page.screenshot({ path: join(output, 'silver-run.png') });
  assert.ok(starIntensity > 0 && starShadow.casters > 0);
  assert.equal(workerFailures, 0);
  assert.ok(visualMiB <= 32);
  assert.deepEqual(await profile(), initial);
}
