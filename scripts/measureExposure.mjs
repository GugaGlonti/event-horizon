import assert from 'node:assert/strict';
import { engageDocking } from './engageDocking.mjs';
import { beginCpuSamples, collectProfile } from './renderReport.mjs';

// Collect animation intervals separately from visual captures. The lab publishes
// HUD counters at a slower cadence. Keep their peaks for older baselines.
async function measure(page, phase, report, output) {
  const { tsImport } = await import('tsx/esm/api');
  const { FrameCapture } = await tsImport(
    '../src/engine/rendering/FrameCapture.ts',
    import.meta.url,
  );
  const stopCpu =
    process.env.BENCH_CPU_PROFILE === '1' ? await beginCpuSamples(page, output, phase) : null;
  const data = await page.evaluate(() => {
    const intervals = [],
      stages = [],
      peaks = {},
      highs = {};
    let start, last, stage, updates;
    let minCloudPixels = Infinity;
    let minShadowSize = Infinity;
    let interrupted = document.hidden;
    const visibility = () => {
      interrupted = true;
    };
    document.addEventListener('visibilitychange', visibility);
    return new Promise((resolve) => {
      function frame() {
        const now = performance.now();
        start ??= now;
        const s = window.eventHorizonLab.status();
        const r = s.rendering;
        minCloudPixels = Math.min(minCloudPixels, r.cloudPixels);
        minShadowSize = Math.min(minShadowSize, r.starShadow.size);
        if (last !== undefined) intervals.push(now - last);
        last = now;
        if (document.hidden || s.flightPhase === 'paused') interrupted = true;
        const label = `${s.padStatus}/${s.pilot ?? 'flight'}`;
        if (stage !== label) {
          stages.push({
            label,
            atMs: now - start,
            index: intervals.length,
            system: s.systemId,
            camera: s.camera,
            origin: r.origin,
          });
          stage = label;
        }
        updates ??= r.starShadow.updates;
        for (const [key, value] of Object.entries(r.frame)) {
          if (typeof value === 'number') peaks[key] = Math.max(peaks[key] ?? 0, value);
        }
        const counters = {
          draws: r.draws,
          triangles: r.triangles,
          visualMiB: r.visualMiB,
          slots: r.fixtures.active,
          changes: r.fixtures.changes,
          missing: r.scenery.missing,
          errors: r.workerFailures,
          shadow: r.starShadow.draws,
          updates: r.starShadow.updates,
          cloudPixels: r.cloudPixels,
          bytes: r.starShadow.bytes,
        };
        for (const [key, value] of Object.entries(counters))
          highs[key] = Math.max(highs[key] ?? 0, value);
        if (now - start < 60000 && intervals.length <= 16384) {
          requestAnimationFrame(frame);
          return;
        }
        document.removeEventListener('visibilitychange', visibility);
        const canvas = document.querySelector('canvas');
        resolve({
          ...highs,
          minCloudPixels,
          minShadowSize,
          peaks,
          dpr: devicePixelRatio,
          w: canvas.width,
          h: canvas.height,
          graphics: s.graphics,
          intervalUpdates: r.starShadow.updates - updates,
          x: s.foot?.x,
          startMs: start,
          intervals,
          stages,
          interrupted,
        });
      }
      requestAnimationFrame(frame);
    });
  });
  const capture = new FrameCapture();
  capture.start();
  for (const ms of data.intervals) capture.push(ms, !data.interrupted);
  const stats = capture.report();
  const end = data.startMs + stats.elapsedMs;
  if (stopCpu) data.cpuSamples = await stopCpu(data.startMs, end);
  if (process.env.RENDER_PROFILE)
    data.profile = await collectProfile(page, data.startMs, end, phase, output);
  for (const [i, stage] of data.stages.entries()) {
    const slice = data.intervals.slice(stage.index, data.stages[i + 1]?.index);
    const segment = new FrameCapture();
    segment.start();
    for (const dt of slice) segment.push(dt);
    const { elapsedMs, frames, p95, worstMs, longFrames } = segment.report();
    Object.assign(stage, { elapsedMs, frames, p95, worstMs, longFrames });
  }
  report.checks.push({
    phase,
    ...data,
    ...stats,
    slow: stats.longFrames,
    ms: [stats.p50, stats.p95, stats.p99].map((n) => n.toFixed(2)),
  });
  assert.ok(stats.complete && stats.valid, JSON.stringify(stats));
  assert.equal(data.graphics, 'high');
  assert.equal(data.dpr, 1.5);
  assert.equal(data.w, phase === 'held' || phase === 'walk' ? 2784 : 2880);
  assert.equal(data.h, 1620);
  // The preset stays High when the visual budget forces a smaller target.
  // Compare the actual allocations throughout the minute, including at eclipse.
  const cloudWidth = data.w === 2784 ? 680 : 704;
  assert.equal(data.minCloudPixels, cloudWidth * 396, 'Cloud target fell below fixed High');
  assert.equal(data.minShadowSize, 1024, 'Shadow map fell below fixed High');
  if (phase === 'walk') assert.ok(data.x > 70, 'The pilot did not cross Arrivals');
  if (phase === 'visit') {
    let index = -1;
    for (const required of [
      'aligning/seated',
      'landing/seated',
      'landed/exiting',
      'landed/walking',
      'landed/entering',
      'taking-off/seated',
      'none/seated',
    ]) {
      index = data.stages.findIndex((s, i) => i > index && s.label === required);
      assert.ok(index >= 0, `Missing visit stage ${required}`);
    }
  }
  if (data.peaks) {
    assert.equal(data.peaks.failures, 0);
    assert.ok(data.peaks.visualBytes <= 32 * 1024 ** 2);
  }
  assert.equal(data.errors, 0);
  assert.ok(data.visualMiB <= 32);
}

export async function measureExposure(page, base, report, { ready, button, output }) {
  const mainStorage = () =>
    page.evaluate(() => [
      localStorage.getItem('event-horizon:main:offline-fleet:v1'),
      localStorage.getItem('event-horizon:realm:event-horizon:profile:v1'),
      localStorage.getItem('event-horizon:realm:event-horizon:pause-unfocused:v1'),
    ]);
  const initial = await mainStorage();
  const mode = process.env.RENDER_PROFILE;
  if (mode) {
    assert.ok(['cpu', 'frame', 'passes'].includes(mode));
    report.profileMode = mode;
  }
  const orbital = process.env.EXPOSURE_SITE === 'solara';
  let launch;
  if (orbital) {
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    launch = performance.now();
    await button(page, 'Hangar approach').click();
    await ready(page, 'character-lab', 'hangar-approach');
  } else {
    const query = new URLSearchParams({
      realm: 'assets',
      tab: 'architecture',
      category: 'Cities',
      asset: 'helios',
      scope: 'port',
      bookmark: 'Arrivals',
      light: 'Night',
      mode: 'Overview',
      verifyDpr: '1.5',
    });
    if (mode) query.set('renderProfile', mode);
    launch = performance.now();
    await page.goto(new URL(`?${query}`, base).href);
    await page.locator('[data-site="helios"][data-view="Arrivals"]').waitFor();
    await page.waitForFunction(() => window.eventHorizonLab?.status()?.rendering.cityBlocks > 0);
    await page.keyboard.press('i');
  }
  report.readyMs = performance.now() - launch;
  await page.waitForTimeout(9000);
  await measure(page, orbital ? 'approach' : 'held', report, output);
  if (!orbital) {
    await page.keyboard.down('w');
    try {
      await measure(page, 'walk', report, output);
    } finally {
      await page.keyboard.up('w');
    }
    assert.deepEqual(await mainStorage(), initial);
    return;
  }
  const wait = (key, value) =>
    page.waitForFunction(([k, v]) => window.eventHorizonLab.status()[k] === v, [key, value], {
      timeout: 45000,
    });
  async function visit() {
    await engageDocking(page);
    await wait('padStatus', 'landed');
    await wait('blocked', '');
    await page.keyboard.press('f');
    await wait('pilot', 'walking');
    await page.waitForTimeout(1500);
    await page.keyboard.press('f');
    await wait('pilot', 'seated');
    await page.keyboard.press('Tab');
    await wait('leases', 0);
  }
  await Promise.all([measure(page, 'visit', report, output), visit()]);
  assert.deepEqual(await mainStorage(), initial);
}
