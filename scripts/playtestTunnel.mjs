import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [url, output, mode = 'frames', camera = 'chase'] = process.argv.slice(2);
assert(url && output && ['frames', 'gpu', 'video', 'stills', 'controls', 'reduced'].includes(mode));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
await mkdir(output, { recursive: true });
const unlocked = process.env.UNLOCK_FPS === '1';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
  args: [
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    '--enable-webgl',
    ...(unlocked ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
  ],
});
const bench = mode === 'frames' || mode === 'gpu';
const width = bench ? 1920 : mode === 'controls' ? 1024 : 1600;
const viewport = { width, height: (width * 9) / 16 };
const page = await browser.newPage({
  viewport,
  deviceScaleFactor: bench ? 1.5 : 1,
  reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
  recordVideo: mode === 'video' ? { dir: output, size: viewport } : undefined,
});
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on('console', (e) => {
  if (['warning', 'error'].includes(e.type())) {
    console.error(e.text().slice(-1200));
    errors.push(e.text());
  }
});
const shot = async (label) =>
  page.screenshot({
    path: join(output, `${camera}-${mode === 'reduced' ? 'reduced-' : ''}${label}.jpg`),
    quality: 95,
    scale: 'css',
  });
const button = (name) => page.getByRole('button', { name, exact: true });
const phase = async (name) =>
  page.waitForFunction((value) => window.eventHorizonLab.status().jumpPhase === value, name, {
    timeout: 45000,
  });

function measure(gpu) {
  const gl = document.querySelector('canvas').getContext('webgl2');
  const ext = gpu && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const renderer = gl.getExtension('WEBGL_debug_renderer_info');
  const report = {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    renderer: renderer && gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL),
    disjoint: 0,
    frames: {},
    draws: [],
    gpuMs: {},
  };
  if (gpu && !ext) throw Error('GPU timers unavailable');
  const pending = [];
  let phase = '';
  if (ext) {
    const labels = new WeakMap();
    const use = gl.useProgram;
    let label = null;
    gl.useProgram = function (program) {
      use.call(this, program);
      if (program && !labels.has(program)) {
        const match = ['uFlowTime', 'uTunnelImage', 'uStreakTime'].find((key) =>
          gl.getUniformLocation(program, key),
        );
        labels.set(program, match);
      }
      label = labels.get(program);
    };
    for (const name of [
      'drawElements',
      'drawArrays',
      'drawElementsInstanced',
      'drawArraysInstanced',
    ]) {
      const draw = gl[name];
      gl[name] = function (...args) {
        if (!label || phase !== 'HYPERSPACE' || pending.length >= 48) return draw.apply(this, args);
        const query = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        draw.apply(this, args);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        pending.push({ query, label });
      };
    }
  }
  let last,
    next = 0;
  function frame() {
    const now = performance.now();
    const state = window.eventHorizonLab.status();
    phase = state.jumpPhase;
    if (last !== undefined) {
      report.frames[phase] ??= [];
      report.frames[phase].push(now - last);
    }
    last = now;
    if (now > next) {
      next = now + 500;
      report.draws.push([phase, state.rendering.draws, state.rendering.triangles]);
    }
    if (ext) {
      const invalid = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (invalid) report.disjoint++;
      while (pending.length) {
        const { query, label } = pending[0];
        if (!invalid && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
        if (!invalid) {
          report.gpuMs[label] ??= [];
          report.gpuMs[label].push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
        }
        gl.deleteQuery(query);
        pending.shift();
      }
    }
    if (phase !== 'COOLDOWN') requestAnimationFrame(frame);
  }
  window.tunnelReport = report;
  requestAnimationFrame(frame);
}
function distribution(samples) {
  const a = samples.toSorted((x, y) => x - y);
  const mean = a.reduce((s, x) => s + x, 0) / a.length;
  const round = (x) => Number(x.toFixed(3));
  const pct = (p) => round(a[Math.floor(p * a.length)]);
  return {
    n: a.length,
    meanMs: round(mean),
    median: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    maxMs: pct(0.999999),
    over25: a.filter((x) => x > 25).length,
  };
}
try {
  const target = new URL(url);
  if (bench) target.searchParams.set('verifyDpr', '1.5');
  await page.goto(target.href);
  await page.locator('[data-realm-id="transition-range"]').click();
  await page.waitForFunction(() => window.eventHorizonLab?.status().flightPhase === 'flying');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Laboratory', exact: true }).click();
  await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('jump');
  await button('Start scenario').click();
  await page.waitForFunction(() => {
    const s = window.eventHorizonLab?.status();
    return s?.scenarioId === 'jump' && s.flightPhase === 'flying';
  });
  const views = ['chase', 'cockpit', 'rear', 'cinematic'];
  assert(views.includes(camera));
  for (let i = 0; i < views.indexOf(camera); i++) await page.keyboard.press('c');
  await page.waitForTimeout(1400);
  assert.equal(await page.evaluate(() => window.eventHorizonLab.status().camera), camera);
  await page.keyboard.press('m');
  await button('Galaxy').click();
  await button('Select Vesper').click();
  await page.waitForTimeout(700);
  if (bench) await page.evaluate(measure, mode === 'gpu');
  console.log('Engage', await page.evaluate(() => performance.now()));
  await button('GO').click();
  const stills = mode === 'stills' || mode === 'reduced';
  if (camera === 'cinematic' && stills) {
    await phase('ACCELERATING');
    await page.waitForTimeout(1570);
    await shot('ignition');
    await page.waitForTimeout(500);
    await shot('tracking');
  }
  await phase('HYPERSPACE');
  console.log('Transit', await page.evaluate(() => performance.now()));
  if (stills) {
    for (let i = 0; i < 7; i++) {
      await page.waitForTimeout(450);
      await shot(`jump${i}`);
    }
    await phase('EXITING');
    await page.waitForTimeout(160);
    await shot('exit');
  }
  if (mode === 'controls') {
    const lane = page.getByRole('region', { name: 'Hyperspace lane map' });
    await page.waitForTimeout(1000);
    await page.keyboard.press('m');
    assert.equal(await page.getByRole('dialog', { name: 'Navigation map' }).count(), 0);
    await page.keyboard.press('l');
    await page.waitForTimeout(520);
    assert.equal(await lane.evaluate((node) => getComputedStyle(node).opacity), '0');
    await shot('cinematic');
    await page.keyboard.press('l');
    await page.getByText('Distance traveled', { exact: true }).waitFor();
    await page.waitForTimeout(520);
    await shot('expanded');
    await page.keyboard.press('Escape');
    await button('Abort jump').waitFor();
    const held = await page.evaluate(() => window.eventHorizonLab.status().worldSeconds);
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => window.eventHorizonLab.status().worldSeconds), held);
    await button('Abort jump').click();
    await phase('IDLE');
    assert.equal(await page.evaluate(() => window.eventHorizonLab.status().systemId), 'solara');
    await page.getByRole('tab', { name: 'Flight', exact: true }).click();
    await button('Reset flight').click();
    await page.waitForTimeout(500);
    await shot('reset');
  } else {
    await phase('COOLDOWN');
    assert.equal(await page.evaluate(() => window.eventHorizonLab.status().systemId), 'vesper');
    if (camera === 'cinematic' && stills) {
      await shot('arrival');
      await phase('IDLE');
      await shot('orbit');
    }
    console.log('Arrival', await page.evaluate(() => performance.now()));
  }
  if (bench) {
    const report = await page.evaluate(() => window.tunnelReport);
    assert.equal(report.width, 2880);
    assert.equal(report.height, 1620);
    if (mode === 'gpu') assert(report.gpuMs.uFlowTime?.length > 0);
    const series = mode === 'frames' ? report.frames : report.gpuMs;
    report.summary = Object.fromEntries(
      Object.entries(series).map(([k, v]) => [k, distribution(v)]),
    );
    if (mode === 'frames')
      report.fps = Number((1000 / report.summary.HYPERSPACE.meanMs).toFixed(2));
    console.log(
      report.width,
      report.height,
      report.renderer,
      report.summary,
      report.fps,
      report.disjoint,
    );
    await writeFile(
      join(output, `${camera}-${mode}${unlocked ? '-unlocked' : ''}.json`),
      JSON.stringify(report, null, 2),
    );
  }
  await page.waitForTimeout(1100);
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(e);
  await shot('failed');
  process.exitCode = 1;
} finally {
  const video = page.video();
  await page.close();
  if (video) {
    await video.saveAs(join(output, `${camera}.webm`));
    await video.delete();
  }
  await browser.close();
}
