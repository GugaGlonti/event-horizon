import assert from 'node:assert/strict';
import { join } from 'node:path';

// Measure decoded PNGs in linear light. Use the matte wing and the terminal roof separately from lit windows.
export async function luminance(page, png, rect) {
  return page.evaluate(
    async ({ bytes, rect }) => {
      const data = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([data], { type: 'image/png' }));
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(...rect).data;
      image.close();
      const linear = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      const values = [];
      for (let i = 0; i < pixels.length; i += 4) {
        values.push(
          0.2126 * linear(pixels[i]) +
            0.7152 * linear(pixels[i + 1]) +
            0.0722 * linear(pixels[i + 2]),
        );
      }
      return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
    },
    { bytes: png.toString('base64'), rect },
  );
}

export async function playGalaxyLighting(page, base, output, report) {
  const status = () => page.evaluate(() => window.eventHorizonLab?.status());
  const snap = (name) => page.screenshot({ path: join(output, `${name}.png`) });
  const profile = () =>
    page.evaluate(() => localStorage.getItem('event-horizon:realm:event-horizon:profile:v1'));
  const original = await profile();
  await page.setViewportSize({ width: 1280, height: 720 });
  report.viewport = page.viewportSize();
  await page.goto(new URL('?realm=planetary-lab&scenario=pelagos-eclipse', base).href);
  await page.waitForFunction(
    () =>
      window.eventHorizonLab?.status()?.scenarioId === 'pelagos-eclipse' &&
      window.eventHorizonLab.status().flightPhase === 'flying',
  );
  const crossing = async (label) => {
    const { position, worldSeconds, rendering, hull } = await status();
    const { starVisibility, starIntensity, reflector } = rendering;
    report.checks.push({ label, position, worldSeconds, starVisibility, starIntensity, reflector });
    assert.equal(hull, 100);
    if (label === 'umbra') {
      assert.equal(starIntensity, 0);
      assert.equal(rendering.starShadow.reason, 'eclipse');
      assert.equal(rendering.starShadow.draws, 0);
    } else assert.ok(starIntensity > 0);
    await snap(label);
    return starVisibility;
  };
  assert.ok((await crossing('lit')) > 0.94);
  await page.keyboard.down('w');
  await page.keyboard.down('Shift');
  try {
    await page.waitForFunction(
      () => window.eventHorizonLab.status().rendering.starVisibility === 0,
      null,
      { timeout: 55000 },
    );
    assert.equal(await crossing('umbra'), 0);
    await page.waitForFunction(
      () => window.eventHorizonLab.status().rendering.starVisibility > 0.97,
      null,
      { timeout: 90000 },
    );
    assert.ok((await crossing('clear')) > 0.97);
  } finally {
    await page.keyboard.up('Shift');
    await page.keyboard.up('w');
  }

  for (const [asset, bookmark, rect] of [
    ['orbital', 'Three-quarter', [343, 315, 24, 16]],
    ['helios', 'Grand Capital', [580, 433, 24, 9]],
  ]) {
    const city = asset === 'helios';
    const values = {};
    for (const light of ['Day', 'Night']) {
      const params = new URLSearchParams({
        realm: 'assets',
        tab: 'architecture',
        asset,
        bookmark,
        light,
        category: city ? 'Cities' : 'Space Stations',
        mode: 'Lighting',
      });
      await page.goto(new URL(`?${params}`, base).href);
      await page.locator(`[data-site="${asset}"][data-view="${bookmark}"]`).waitFor();
      await page.waitForFunction((city) => {
        const s = window.eventHorizonLab?.status();
        return (
          s?.flightPhase === 'flying' &&
          s.rendering.fps > 0 &&
          (!city || s.rendering.cityBlocks > 0)
        );
      }, city);
      await page
        .getByText('Loading planetary terrain…', { exact: true })
        .waitFor({ state: 'hidden' });
      await page.getByLabel('Lock exposure at 1×').check();
      const control = page.getByLabel('Light contribution', { exact: true });
      await page.waitForTimeout(city ? 6500 : 3800);
      for (const layer of ['Final', 'Direct', 'Indirect', 'Local', 'Emission', 'Visibility']) {
        await control.selectOption({ label: layer });
        await page.locator('[data-site]').focus();
        await page.keyboard.press('i');
        await control.waitFor({ state: 'hidden' });
        await page.waitForTimeout(500);
        const label = [asset, light, layer].join('-');
        const png = await snap(label);
        const median = await luminance(page, png, rect);
        const tower =
          city && layer === 'Emission' ? await luminance(page, png, [449, 222, 10, 35]) : undefined;
        if (tower !== undefined) values[`${light}Windows`] = tower;
        const { graphics, worldSeconds, rendering } = await status();
        const { starVisibility, starIntensity, draws, triangles, workerFailures, visualMiB } =
          rendering;
        assert.equal(workerFailures, 0);
        assert.ok(visualMiB <= 32);
        assert.equal(rendering.exposure, 1);
        values[light + layer] = median;
        report.checks.push({
          label,
          bookmark,
          exposure: rendering.exposure,
          rect,
          median,
          tower,
          graphics,
          worldSeconds,
          starVisibility,
          starIntensity,
          draws,
          triangles,
          visualMiB,
        });
        await page.keyboard.press('i');
      }
      if (light === 'Night') {
        await control.selectOption({ label: 'Final' });
        await page.locator('[data-site]').focus();
        await page.keyboard.press('i');
        await control.waitFor({ state: 'hidden' });
        await page.mouse.move(640, 350);
        const near = (await status()).rendering;
        assert.ok(near.stationDetails > 0);
        if (city) assert.ok(near.cityBlocks > 0);
        // Reverse the same wheel increments to visit both sides of each material fade.
        const steps = [2800, 2800, 2800, 1800];
        for (const [direction, turns] of [
          ['out', steps],
          ['back', steps.toReversed().map((n) => -n)],
        ]) {
          for (const [index, turn] of turns.entries()) {
            await page.mouse.wheel(0, turn);
            await page.waitForTimeout(1400);
            const label = `${asset}-${direction}-${index + 1}`;
            const { stationDetails, cityBlocks, cameraAltitude, workerFailures, visualMiB } = (
              await status()
            ).rendering;
            assert.equal(workerFailures, 0);
            assert.ok(visualMiB <= 32);
            report.checks.push({ label, stationDetails, cityBlocks, cameraAltitude, visualMiB });
            await snap(label);
          }
          const end = (await status()).rendering;
          assert.equal(end.stationDetails > 0, direction === 'back');
          if (city) assert.equal(end.cityBlocks > 0, direction === 'back');
        }
      }
    }
    assert.ok(values.DayFinal > 0.01 && values.DayFinal < 0.98);
    assert.ok(values.DayFinal > values.NightFinal);

    assert.ok(values.DayDirect > 0.02 && values.NightDirect < 0.25 * values.DayDirect);
    assert.ok(values.DayEmission < 0.001 && values.NightEmission < 0.001);
    if (city) {
      assert.equal(values.NightDirect, 0);
      assert.ok(values.NightWindows > values.DayWindows + 0.02);
    }
  }
  assert.equal(await profile(), original);
}
