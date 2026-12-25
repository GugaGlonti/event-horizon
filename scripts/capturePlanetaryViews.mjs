/**
 * Optional browser QA. Set PLAYWRIGHT_MODULE to an installed Playwright module.
 * Run from the checkout being captured, with its Vite instance pointed at PORT.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

const [url, port, output, label, suite = 'all'] = process.argv.slice(2);
if (!url || !port || !output || !label || !process.env.PLAYWRIGHT_MODULE)
  throw new Error(
    'Usage: PLAYWRIGHT_MODULE=<path> node scripts/capturePlanetaryViews.mjs <url> <QA port> <output> <label> [all|style|surface|travel|ecosystem|facilities|details|benchmark|benchmark-forest|benchmark-motion|descent]',
  );
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(output, { recursive: true });

const qa = spawn('./node_modules/.bin/tsx', ['scripts/planetaryVerification.ts'], {
  env: { ...process.env, SERVER_PORT: port },
  stdio: ['pipe', 'pipe', 'inherit'],
});
const lines = createInterface({ input: qa.stdout });
let browser;

function qaLine(predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      lines.off('line', listener);
      reject(new Error('Timed out waiting for the local QA authority.'));
    }, 14000);
    function listener(line) {
      if (!predicate(line)) return;
      clearTimeout(timeout);
      lines.off('line', listener);
      resolve(line);
    }
    lines.on('line', listener);
  });
}

try {
  await qaLine((line) => line.includes('QA authority'));
  browser = await chromium.launch({
    ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
    args: ['--use-angle=metal', '--enable-webgl'],
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: Number(process.env.CAPTURE_DPR ?? 1.5),
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  });
  page.setDefaultTimeout(22000);
  await page.goto(url);
  const ready = page.getByRole('button', { name: 'Open galaxy map' });
  await ready.waitFor();
  await delay(800);
  const multiplayer = page.getByRole('tab', { name: 'Multiplayer' });
  if (!(await multiplayer.isVisible())) await page.keyboard.press('Escape');
  await multiplayer.click();
  await page.getByRole('textbox', { name: 'Guest callsign' }).fill('Planetary QA');
  await page.getByRole('button', { name: 'Connect multiplayer' }).click();
  await page.getByRole('button', { name: 'Disconnect', exact: false }).first().waitFor();
  await page.keyboard.press('Escape');
  await delay(1000);
  const renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  const quality = process.env.CAPTURE_QUALITY;
  if (quality) {
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Graphics' }).click();
    await page.getByRole('combobox', { name: 'Planetary detail' }).selectOption(quality);
    await page.keyboard.press('Escape');
    await delay(1200);
  }
  const result = { renderer, quality, errors, scenes: {} };
  const save = () => writeFile(join(output, `${label}.json`), JSON.stringify(result, null, 2));
  const send = (command) => qa.stdin.write(`${command}\n`);
  const sampleStats = () =>
    page
      .evaluate(async () => {
        const { useRenderStatsStore } = await import('/src/stores/renderStatsStore.ts');
        const {
          drawCalls,
          triangles,
          patches,
          cache,
          generationMs,
          visualMiB,
          sceneryInstances,
          workerFailures,
        } = useRenderStatsStore.getState();
        return {
          drawCalls,
          triangles,
          patches,
          cache,
          generationMs,
          visualMiB,
          sceneryInstances,
          workerFailures,
        };
      })
      .catch(() => undefined);
  const frameRun = () =>
    page.evaluate(async () => {
      const diagnostics = await import('/src/stores/renderStatsStore.ts').catch(() => null);
      const flight = await import('/src/stores/flightStore.ts').catch(() => null);
      const peaks = {
        drawCalls: 0,
        triangles: 0,
        visualMiB: 0,
        workerMs: 0,
        patches: 0,
        cache: 0,
        sceneryInstances: 0,
        workerFailures: 0,
        speedMetresPerSecond: 0,
      };
      const unsubscribe = diagnostics?.useRenderStatsStore.subscribe((state) => {
        peaks.drawCalls = Math.max(peaks.drawCalls, state.drawCalls);
        peaks.triangles = Math.max(peaks.triangles, state.triangles);
        peaks.visualMiB = Math.max(peaks.visualMiB, state.visualMiB);
        peaks.workerMs = Math.max(peaks.workerMs, state.generationMs);
        peaks.patches = Math.max(peaks.patches, state.patches);
        peaks.cache = Math.max(peaks.cache, state.cache);
        peaks.sceneryInstances = Math.max(peaks.sceneryInstances, state.sceneryInstances);
        peaks.workerFailures = Math.max(peaks.workerFailures, state.workerFailures);
        peaks.speedMetresPerSecond = Math.max(
          peaks.speedMetresPerSecond,
          flight?.useFlightStore.getState().telemetry.speed ?? 0,
        );
      });
      const frames = [];
      let previous = 0;
      const start = performance.now();
      let visible = true;
      await new Promise((resolve) => {
        function frame(now) {
          visible &&= document.visibilityState === 'visible';
          if (previous) frames.push(now - previous);
          previous = now;
          if (now - start < 60000) requestAnimationFrame(frame);
          else resolve();
        }
        requestAnimationFrame(frame);
      });
      unsubscribe?.();
      const elapsed = frames.reduce((sum, interval) => sum + interval, 0);
      frames.sort((a, b) => a - b);
      const canvas = document.querySelector('canvas');
      const at = (p) => frames[Math.min(frames.length - 1, Math.floor(frames.length * p))];
      const slowest = frames.slice(-Math.max(1, Math.ceil(frames.length * 0.01)));
      const lowOnePercent =
        (1000 * slowest.length) / slowest.reduce((sum, frame) => sum + frame, 0);
      return {
        count: frames.length,
        fps: (frames.length * 1000) / elapsed,
        lowOnePercent,
        p50: at(0.5),
        p95: at(0.95),
        p99: at(0.99),
        max: at(1),
        valid: visible && at(1) < 250,
        width: canvas.width,
        height: canvas.height,
        ...(diagnostics ? { peaks } : {}),
      };
    });
  async function screenshot(name) {
    await page.screenshot({
      path: join(output, `${label}-${name}.jpg`),
      type: 'jpeg',
      quality: 90,
      scale: 'css',
    });
  }
  async function shot(command, name = command.replaceAll(' ', '-'), benchmark = false) {
    send('time 30');
    const placed = qaLine(
      (line) =>
        /^(Fixture |Survey view: |Celestial view: )/.test(line) || line.endsWith('fixture ready.'),
    );
    send(command);
    await placed;
    await delay(4200);
    const stats = await sampleStats();
    if (stats && stats.drawCalls === 0) {
      await screenshot(`${name}-diagnostic`);
      await save();
      throw new Error(`The renderer did not settle for ${name}. ${errors.slice(-4).join(' ')}`);
    }
    await screenshot(name);
    result.scenes[name] = { stats };
    if (benchmark && process.env.CAPTURE_BENCHMARK !== '0')
      result.scenes[name].frames = await frameRun();
    await save();
    console.log(label, name, result.scenes[name]);
  }
  async function jump(system) {
    send('deep');
    await delay(1400);
    await page.keyboard.press('m');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: `Select ${system}`, exact: true }).click();
    await dialog.getByRole('button', { name: /Engage hyperdrive/ }).click();
    await page.getByText(`Local space : ${system}`, { exact: true }).waitFor({ timeout: 90000 });
    await ready.waitFor({ timeout: 90000 });
    await page.waitForFunction(
      () => !document.querySelector('[aria-label="Open galaxy map"]')?.disabled,
      null,
      { timeout: 90000 },
    );
  }

  if (suite === 'benchmark-forest') await shot('forest', 'forest', true);
  if (suite === 'benchmark') {
    await shot('orbit', 'orbit', true);
    await shot('forest', 'forest', true);
  }
  if (suite === 'benchmark' || suite === 'benchmark-motion') {
    await page.bringToFront();
    await page.getByRole('main').focus();
    send('deep');
    await delay(3500);
    send('forest');
    const moving = frameRun();
    await page.keyboard.down('w');
    await delay(2600);
    await page.keyboard.up('w');
    await delay(10500);
    await page.keyboard.down('s');
    await delay(3000);
    await page.keyboard.up('s');
    result.scenes['streaming-flight'] = { frames: await moving, stats: await sampleStats() };
    const speed = result.scenes['streaming-flight'].frames.peaks?.speedMetresPerSecond;
    if (speed !== undefined) assert.ok(speed > 100, 'The pilot must fly through streamed terrain.');
    console.log(label, 'streaming-flight', result.scenes['streaming-flight']);
  }
  if (suite === 'descent') {
    await page.setViewportSize({ width: 1024, height: 768 });
    const graphics = page.getByRole('tab', { name: 'Graphics' });
    await page.keyboard.press('Escape');
    await graphics.click();
    const setting = page.getByRole('combobox', { name: 'Planetary detail' });
    for (const quality of ['low', 'ultra', 'custom', 'adaptive', 'high']) {
      await setting.selectOption(quality);
      if (quality === 'custom') {
        await page.getByRole('combobox', { name: 'Render resolution' }).selectOption('0');
        await page.getByRole('combobox', { name: 'Vegetation density' }).selectOption('1');
        await page.waitForFunction(() => document.querySelector('canvas')?.width < 800);
      }
      await page.keyboard.press('Escape');
      await delay(1100);
      await page.keyboard.press('Escape');
      await setting.waitFor();
    }
    await page.getByRole('button', { name: 'Scanlines on' }).click();
    assert.equal(await page.locator('[data-scanlines]').count(), 0);
    await page.getByRole('button', { name: 'Scanlines off' }).click();
    assert.equal(await page.locator('[data-scanlines]').count(), 1);
    await page.keyboard.press('Escape');
    await page.keyboard.press('l');
    const chart = page.getByRole('dialog');
    await chart.waitFor();
    await page.keyboard.press('Tab');
    assert.equal(await chart.evaluate((dialog) => dialog.contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    await chart.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1024);
    await page.setViewportSize({ width: 1920, height: 1080 });
    const guidance = page.getByRole('region', { name: 'Planetary and docking guidance' });
    await shot('orbit', 'descent-start');
    await page.bringToFront();
    await page.getByRole('main').focus();
    const flightState = () =>
      page.evaluate(async () => {
        const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
        const { useFlightStore } = await import('/src/stores/flightStore.ts');
        const planet = usePlanetaryStore.getState().readout;
        return {
          altitude: planet?.altitude,
          verticalSpeed: planet?.verticalSpeed,
          surface: planet?.phase,
          approach: planet?.approachStage,
          active: useFlightStore.getState().phase,
          focus: document.hasFocus(),
        };
      });
    try {
      await page.keyboard.down('v');
      await delay(6000);
      const state = await flightState();
      console.log('Continuous descent after six seconds', state);
      assert.ok(state.verticalSpeed < -8, 'The pilot must be descending under normal controls.');
      await guidance
        .getByText('Ground clearance', { exact: true })
        .or(guidance.getByText('G / Take off', { exact: true }))
        .first()
        .waitFor({ timeout: 95000 });
      await screenshot('continuous-final-approach');
      await page.keyboard.press('c');
      await guidance.getByText('G / Take off', { exact: true }).waitFor({ timeout: 65000 });
    } catch (error) {
      console.error('Continuous descent state', await flightState(), errors);
      await screenshot('descent-diagnostic');
      throw error;
    } finally {
      await page.keyboard.up('v');
    }
    await screenshot('continuous-landed-cockpit');
    await page.keyboard.press('g');
    await guidance.getByText('Takeoff in progress', { exact: false }).waitFor();
    await screenshot('continuous-takeoff');
    result.scenes.descent = {
      landed: true,
      takeoff: true,
      desktopControls: true,
      stats: await sampleStats(),
    };
  }
  if (suite === 'style') {
    for (const command of [
      'ridge',
      'survey ridge-valley',
      'forest',
      'survey forest-floor',
      'survey forest-edge',
      'survey ridge-high',
      'coast',
      'survey lake',
      'survey sea-low',
      'survey cloud-bank',
      'survey pad-above',
      'city-approach',
      'land',
      'view pelagos deep',
      'view pelagos entry',
      'view lyra ground',
      'view cairn low',
      'view solara-star deep',
      'view aureole deep',
    ])
      await shot(command);
  }
  if (suite === 'facilities') {
    await shot('survey meadow-floor');
    await shot('city');
    await shot('city-pad');
  }
  if (suite === 'details') await shot('survey cloud-bank', 'cloud-bank');
  if (suite === 'all' || suite === 'surface') {
    await shot('ridge');
    await shot('forest', 'forest', true);
    await shot('orbit', 'orbit', true);
    await shot('view pelagos deep');
    await shot('view pelagos orbit night');
    await shot('coast');
    for (const name of [
      'ridge-high',
      'ridge-valley',
      'ridge-peak',
      'ridge-ground',
      'forest-high',
      'forest-clearing',
      'forest-floor',
      'forest-edge',
      'sea-low',
      'beach',
      'lake',
      'cloud-above',
      'cloud-inside',
      'cloud-bank',
      'cloud-below',
      'pad-above',
    ])
      await shot(`survey ${name}`, name);
    await shot('weather', 'pelagos-overcast');
    await shot('city-approach');
    await shot('city-pad');
    await shot('land', 'final-approach');
    await page.keyboard.press('c');
    await delay(2800);
    await screenshot('landed-cockpit');
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await delay(2200);
    await screenshot('landed-chase');
    await page.keyboard.press('g');
    await delay(900);
    await screenshot('takeoff');
    for (const command of [
      'view lyra ground',
      'view cairn low',
      'view aureole deep',
      'view solara-star deep',
    ])
      await shot(command);
  }
  if (suite === 'ecosystem') {
    await jump('Aether');
    await shot('view serein ecosystem');
  }
  if (suite === 'all' || suite === 'travel') {
    await jump('Vesper');
    await shot('view nacre deep');
    await shot('view nacre orbit night');
    await shot('view rime low');
    await jump('Aether');
    await shot('view pyra low');
    for (const light of ['day', 'dawn', 'dusk']) await shot(light, `aether-${light}`);
    await shot('view serein orbit');
    await shot('view serein low');
    await shot('view serein ecosystem');
    await jump('Solara');
  }
  await save();
  if (errors.length) {
    console.error(errors);
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  qa.stdin.end('exit\n');
  lines.close();
}
