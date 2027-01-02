// Laboratory flight with the public control path. Screenshots are outside the timing window.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { engageDocking } from './engageDocking.mjs';
import { measureCloudDraws } from './measureCloudDraws.mjs';

const [url, directory, seconds, ...passes] = process.argv.slice(2);
const sweep = seconds === 'sweep';
const maneuver = seconds === 'maneuver';
const gpu = seconds === 'gpu';
const duration = sweep || maneuver || gpu ? 0 : Number(seconds);
assert(
  process.env.PLAYWRIGHT_MODULE && passes.length && duration >= 0 && duration <= 180,
  'Set PLAYWRIGHT_MODULE and supply <url> <directory> <seconds, 0 for stills or sweep for a descent or maneuver for a high-speed turn or gpu for GL queries> <scenario IDs...>',
);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
  args: ['--use-angle=metal', '--enable-webgl'],
});
try {
  const page = await browser.newPage({
    viewport: sweep || maneuver ? { width: 1366, height: 768 } : { width: 1920, height: 1080 },
    deviceScaleFactor: 1.5,
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('console', (e) => {
    if (['warning', 'error'].includes(e.type())) {
      errors.push(e.text());
      console.error(e.text().slice(-1600));
    }
  });
  const address = new URL(url);
  address.searchParams.set('verifyDpr', '1.5');
  const direct = address.searchParams.get('scenario');
  if (direct) assert.deepEqual(passes, [direct]);
  await page.goto(address.href);
  const capital = passes.every((id) => id.startsWith('capital-'));
  const realm = capital ? 'capital-lab' : 'planetary-lab';
  if (!direct) await page.locator(`[data-realm-id="${realm}"]`).click();
  const ready = (id) =>
    page.waitForFunction((id) => {
      const s = window.eventHorizonLab?.status();
      return s?.flightPhase === 'flying' && (!id || s.scenarioId === id);
    }, id);
  await ready(null);
  const status = () => page.evaluate(() => window.eventHorizonLab.status());
  for (const id of passes) {
    if (!direct) {
      await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: 'Laboratory', exact: true }).click();
      await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption(id);
      await page.getByRole('button', { name: 'Start scenario', exact: true }).click();
    }
    await ready(id);
    await page.waitForTimeout(6500);
    const start = await status();
    // Fresh deep links isolate the cold terrain maximum and allocation high-water mark.
    const cold =
      direct &&
      (await page.evaluate(async () => {
        const { terrainMetrics } = await import(
          '/src/features/planets/rendering/PlanetTerrain.tsx'
        );
        return { terrainMaxMs: terrainMetrics.maxGenerationMs, readyPlusWarmMs: performance.now() };
      }));
    const canvas = await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return [
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
        !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      ];
    });
    const file = join(directory, id);
    await page.screenshot({ path: `${file}.jpg`, quality: 94, scale: 'css' });
    let metrics;
    if (gpu) metrics = await page.evaluate(measureCloudDraws);
    if (sweep) {
      assert(['coast-10000', 'sky-entry'].includes(id));
      const weather = id === 'sky-entry';
      const samples = [];
      // Sample actual V/R control flight. Captures here intentionally stay out of timed runs.
      for (const [key, levels] of [
        ['v', weather ? [12000, 8500, 5800, 3200, 1650, 600] : [7400, 5000, 2500, 1100, 600, 350]],
        ['r', weather ? [2400, 5500, 9000] : [1300, 2600]],
      ]) {
        await page.keyboard.down(key);
        try {
          for (const height of levels) {
            await page.waitForFunction(
              ([key, height]) => {
                const alt = window.eventHorizonLab?.status().surface.altitude;
                return alt !== null && (key === 'v' ? alt < height : alt > height);
              },
              [key, height],
              { timeout: 30000 },
            );
            const sample = await status();
            assert.equal(sample.surface.phase, 'flying');
            assert(sample.rendering.terrainPatches > 0);
            assert.equal(sample.rendering.workerFailures, 0);
            samples.push([
              key,
              sample.surface.altitude,
              sample.speed,
              sample.rendering.terrainPatches,
              sample.rendering.visualMiB,
            ]);
            await page.screenshot({
              path: `${file}-${key}-${height}.jpg`,
              quality: 94,
              scale: 'css',
            });
          }
        } finally {
          await page.keyboard.up(key);
        }
      }
      metrics = { samples };
    }
    if (maneuver) {
      assert.equal(id, 'sky-sun');
      const presets = [];
      for (const preset of ['low', 'medium', 'ultra', 'high']) {
        await page.keyboard.press('Escape');
        await page.getByRole('tab', { name: 'Graphics', exact: true }).click();
        await page.getByRole('combobox', { name: 'Planetary detail' }).selectOption(preset);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1400);
        const sample = await status();
        const { cloudPixels, cloudSteps, visualMiB } = sample.rendering;
        assert.equal(sample.graphics, preset);
        assert(cloudPixels > 0 && visualMiB <= 32);
        presets.push({ preset, cloudPixels, cloudSteps, visualMiB });
        await page.screenshot({ path: `${file}-${preset}.jpg`, quality: 94, scale: 'css' });
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await page.waitForFunction(() => window.eventHorizonLab.status().speed > 1000, null, {
        timeout: 60000,
      });
      const speeds = [];
      for (const key of ['q', 'e', 'ArrowLeft', 'ArrowRight', 'e', 'q']) {
        await page.keyboard.down(key);
        await page.waitForTimeout(1650);
        await page.keyboard.up(key);
        speeds.push((await status()).speed);
        await page.screenshot({
          path: `${file}-turn-${speeds.length}.jpg`,
          quality: 94,
          scale: 'css',
        });
      }
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      metrics = { presets, speeds };
      assert(Math.max(...speeds) > 1000);
    }
    if (duration) {
      if (id === 'capital-orbit') await engageDocking(page, 'Port Helios');
      else if (!capital) {
        await page.keyboard.down('w');
        if (id === 'sky-snow')
          await page.waitForFunction(() => window.eventHorizonLab.status().speed >= 45);
        else await page.waitForTimeout(id.startsWith('ice-') ? 530 : 80);
        await page.keyboard.up('w');
      }
      metrics = await page.evaluate(
        (seconds) =>
          new Promise((resolve, reject) => {
            const dt = [];
            const conditions = new Set();
            let first,
              previous,
              triangles = 0,
              draws = 0,
              memory = 0,
              peakSpeed = 0,
              minSteps = Infinity,
              maxSteps = 0,
              missing = 0;
            function frame() {
              const now = performance.now();
              if (document.hidden || !document.hasFocus()) return reject(Error('Lost foreground'));
              if (first === undefined) first = now;
              if (previous !== undefined) dt.push(now - previous);
              previous = now;
              if (!(dt.length % 15)) {
                const { rendering: r, speed, surface } = window.eventHorizonLab.status();
                if (surface.weather) conditions.add(surface.weather.kind);
                triangles = Math.max(triangles, r.triangles);
                draws = Math.max(draws, r.draws);
                memory = Math.max(memory, r.visualMiB);
                peakSpeed = Math.max(peakSpeed, speed);
                minSteps = Math.min(minSteps, r.cloudSteps ?? 0);
                maxSteps = Math.max(maxSteps, r.cloudSteps ?? 0);
                missing = Math.max(missing, r.scenery.missing);
              }
              if (now - first < seconds * 1000) {
                requestAnimationFrame(frame);
                return;
              }
              dt.sort((a, b) => a - b);
              const percentile = (p) => Number(dt[Math.ceil(dt.length * p) - 1].toFixed(2));
              resolve({
                conditions: [...conditions],
                elapsedMs: now - first,
                frames: dt.length,
                fps: Number(((dt.length * 1000) / (now - first)).toFixed(2)),
                median: percentile(0.5),
                p95: percentile(0.95),
                p99: percentile(0.99),
                slow: dt.filter((x) => x > 33.4).length,
                triangles,
                draws,
                memory,
                peakSpeed,
                minSteps,
                maxSteps,
                missing,
              });
            }
            requestAnimationFrame(frame);
          }),
        duration,
      );
      await page.screenshot({ path: `${file}-end.jpg`, quality: 94, scale: 'css' });
    }
    const end = await status();
    const allocation =
      direct &&
      (await page.evaluate(async () => {
        const { visualMetrics } = await import('/src/features/planets/rendering/visualBudget.ts');
        return visualMetrics.peakBytes;
      }));
    if (direct) assert(allocation > 0 && allocation <= 32 * 1024 * 1024);
    await writeFile(
      `${file}.json`,
      JSON.stringify(
        {
          id,
          canvas,
          start,
          end,
          duration,
          metrics,
          errors,
          ...(direct && { cold, allocation, browser: browser.version() }),
        },
        null,
        2,
      ),
    );
    console.log(
      id,
      start.graphics,
      start.surface.altitude,
      end.surface.altitude,
      end.rendering.terrainPatches,
      metrics ?? '',
    );
    assert.equal(end.rendering.workerFailures, 0);
    assert.equal(end.flightPhase, 'flying');
    assert.equal(end.surface.phase, 'flying');
    assert.equal(end.scenarioId, id);
    assert.equal(end.graphics, 'high');
    assert.equal(end.hull, start.hull);
    if (duration && (!capital || id === 'capital-orbit')) assert(metrics.peakSpeed > 15);
    if (id === 'capital-orbit' && duration >= 60) assert.equal(end.padStatus, 'landed');
    assert.equal(errors.length, 0);
  }
} finally {
  await browser.close();
}
