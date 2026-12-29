import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function distribution(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const read = (q) => Number(sorted[Math.ceil(sorted.length * q) - 1].toFixed(3));
  return { n: sorted.length, p50: read(0.5), p95: read(0.95), p99: read(0.99), max: read(1) };
}

function columns(frames, source, read) {
  const keys = new Set(frames.flatMap((f) => Object.keys(f[source])));
  return Object.fromEntries([...keys].map((key) => [key, read(frames.map((f) => f[source][key]))]));
}

function counts(values) {
  return {
    calls: distribution(values.map((x) => x?.calls ?? 0)),
    triangles: distribution(values.map((x) => x?.triangles ?? 0)),
  };
}

function totals(ledger) {
  return Object.values(ledger).reduce((sum, x) => [sum[0] + x.calls, sum[1] + x.triangles], [0, 0]);
}

function summarize(frames) {
  const busiest = frames.reduce((a, b) => (totals(a.passes)[1] >= totals(b.passes)[1] ? a : b));
  return {
    n: frames.length,
    renderLoopMs: distribution(frames.map((f) => f.end - f.start)),
    cpuMs: columns(frames, 'cpu', distribution),
    culling: columns(
      frames.filter((f) => f.culling),
      'culling',
      distribution,
    ),
    gpuMs: columns(frames, 'gpu', distribution),
    fenceObservationMs: distribution(frames.map((f) => f.completion?.observedMs)),
    fencePolls: distribution(frames.map((f) => f.completion?.polls)),
    passes: columns(frames, 'passes', counts),
    groups: columns(frames, 'groups', counts),
    peakFrame: { id: busiest.id, passes: busiest.passes, groups: busiest.groups },
    pendingJobs: distribution(frames.map((f) => f.pending)),
    terrainVisible: distribution(frames.map((f) => f.visible)),
    terrainRejected: distribution(frames.map((f) => f.rejected)),
  };
}

// Chrome's sampling profiler reports GC as a pseudo-frame. Align its
// timeDeltas with the page clock, preserving the uncertainty of the CDP call.
// Samples indicate overlap only. They are not pause durations.
export async function beginCpuSamples(page, output, phase) {
  const session = await page.context().newCDPSession(page);
  await session.send('Profiler.enable');
  const before = await page.evaluate(() => performance.now());
  await session.send('Profiler.start');
  const after = await page.evaluate(() => performance.now());
  return async (start, end) => {
    const { profile } = await session.send('Profiler.stop');
    await session.detach();
    await writeFile(join(output, `${phase}.cpuprofile`), JSON.stringify(profile));
    const gc = new Set(
      profile.nodes
        .filter((n) => n.callFrame.functionName === '(garbage collector)')
        .map((n) => n.id),
    );
    const gcSamplesMs = [];
    let ms = (before + after) / 2;
    for (const [i, id] of profile.samples.entries()) {
      ms += profile.timeDeltas[i] / 1000;
      if (gc.has(id) && ms >= start && ms < end) gcSamplesMs.push(ms - start);
    }
    return { clockUncertaintyMs: (after - before) / 2, gcSamplesMs };
  };
}

export async function collectProfile(page, start, end, phase, output) {
  // Let outstanding queries retire asynchronously before copying the trace.
  await page.waitForTimeout(250);
  const raw = await page.evaluate(
    ([start, end]) => {
      const report = window.eventHorizonLab.profile(start, end);
      if (report) return JSON.stringify(report);
    },
    [start, end],
  );
  assert.ok(raw, 'No active Test Realm render profile');
  const profile = JSON.parse(raw);
  const { frames, ...metadata } = profile;
  await writeFile(join(output, `${phase}-profile.json`), raw);
  assert.equal(profile.mode, process.env.RENDER_PROFILE);
  assert.ok(frames.length > 0 && !profile.truncated, 'Missing or overwritten frames');
  let mismatches = 0;
  const missingGpu = {};
  const stages = [];
  let offset = 0;
  for (const [i, f] of frames.entries()) {
    if (i) assert.ok(f.id > frames[i - 1].id);
    const scopes = profile.mode === 'frame' ? ['frame'] : Object.keys(f.passes);
    if (profile.mode !== 'cpu') {
      for (const scope of scopes) {
        if (scope !== 'playerShadow' && !Number.isFinite(f.gpu[scope]))
          missingGpu[scope] = (missingGpu[scope] ?? 0) + 1;
      }
    }
    const [calls, triangles] = totals(f.passes);
    const [groupCalls, groupTriangles] = totals(f.groups);
    if (calls !== groupCalls || triangles !== groupTriangles) mismatches++;
    if (f.resources && (calls !== f.resources.calls || triangles !== f.resources.triangles))
      mismatches++;
    const next = frames[i + 1];
    if (
      next &&
      next.pad === f.pad &&
      next.pilot === f.pilot &&
      next.system === f.system &&
      next.camera === f.camera
    )
      continue;
    stages.push({
      label: `${f.pad}/${f.pilot}`,
      system: f.system,
      camera: f.camera,
      startMs: frames[offset].start - start,
      ...summarize(frames.slice(offset, i + 1)),
    });
    offset = i + 1;
  }
  assert.equal(mismatches, 0, 'Pass and submission counters disagree. Inspect raw trace.');
  if (profile.timing === 'rejected')
    console.warn(
      `${phase}: invalid GPU timer. Elapsed results quarantined. See fence observations.`,
    );
  return { ...metadata, ...summarize(frames), mismatches, missingGpu, stages };
}
