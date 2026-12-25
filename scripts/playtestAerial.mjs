// Laboratory flight with the public control path. Screenshots are outside the timing window.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [url, directory, seconds, ...passes] = process.argv.slice(2);
const sweep = seconds === 'sweep';
const duration = sweep ? 0 : Number(seconds);
assert(
  process.env.PLAYWRIGHT_MODULE && passes.length && duration >= 0 && duration <= 180,
  'Set PLAYWRIGHT_MODULE and supply <url> <directory> <seconds, 0 for stills or sweep for a descent> <scenario IDs...>',
);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
  args: ['--use-angle=metal', '--enable-webgl'],
});
try {
  const page = await browser.newPage({
    viewport: sweep ? { width: 1366, height: 768 } : { width: 1920, height: 1080 },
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
  await page.goto(address.href);
  await page.locator('[data-realm-id="planetary-lab"]').click();
  const ready = (id) =>
    page.waitForFunction((id) => {
      const s = window.eventHorizonLab?.status();
      return s?.flightPhase === 'flying' && (!id || s.scenarioId === id);
    }, id);
  await ready(null);
  const status = () => page.evaluate(() => window.eventHorizonLab.status());
  for (const id of passes) {
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Laboratory', exact: true }).click();
    await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption(id);
    await page.getByRole('button', { name: 'Start scenario', exact: true }).click();
    await ready(id);
    await page.waitForTimeout(6500);
    const start = await status();
    const canvas = await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return [
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      ];
    });
    const file = join(directory, id);
    await page.screenshot({ path: `${file}.jpg`, quality: 94, scale: 'css' });
    let metrics;
    if (sweep) {
      assert.equal(id, 'coast-10000');
      const samples = [];
      // Sample actual V/R control flight. Captures here intentionally stay out of timed runs.
      for (const [key, levels] of [
        ['v', [7400, 5000, 2500, 1100, 600, 350]],
        ['r', [1300, 2600]],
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
    if (duration) {
      await page.keyboard.down('w');
      await page.waitForTimeout(id.startsWith('ice-') ? 530 : 80);
      await page.keyboard.up('w');
      metrics = await page.evaluate(
        (seconds) =>
          new Promise((resolve) => {
            const dt = [];
            let first,
              previous,
              triangles = 0,
              draws = 0,
              memory = 0,
              peakSpeed = 0;
            function frame() {
              const now = performance.now();
              if (first === undefined) first = now;
              if (previous !== undefined) dt.push(now - previous);
              previous = now;
              if (!(dt.length % 15)) {
                const { rendering: r, speed } = window.eventHorizonLab.status();
                triangles = Math.max(triangles, r.triangles);
                draws = Math.max(draws, r.draws);
                memory = Math.max(memory, r.visualMiB);
                peakSpeed = Math.max(peakSpeed, speed);
              }
              if (now - first < seconds * 1000) {
                requestAnimationFrame(frame);
                return;
              }
              dt.sort((a, b) => a - b);
              const percentile = (p) => Number(dt[Math.ceil(dt.length * p) - 1].toFixed(2));
              resolve({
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
              });
            }
            requestAnimationFrame(frame);
          }),
        duration,
      );
      await page.screenshot({ path: `${file}-end.jpg`, quality: 94, scale: 'css' });
    }
    const end = await status();
    await writeFile(
      `${file}.json`,
      JSON.stringify({ id, canvas, start, end, duration, metrics, errors }, null, 2),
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
    if (duration) assert(metrics.peakSpeed > 15);
    assert.equal(errors.length, 0);
  }
} finally {
  await browser.close();
}
