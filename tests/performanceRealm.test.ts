import { describe, expect, it, vi } from 'vitest';
import { isRealmId } from '@/engine/realms/realmDirectory';
import {
  compatible,
  delta,
  meets,
  readReport,
  samples,
  score,
  sharedTrials,
  value,
} from '@/features/performance/reports';
import { geometryGroups, intervals, parseTrace } from '@/features/performance/trace';
import {
  availableMetrics,
  baySegments,
  inspectSegments,
  surfaceSegments,
} from '@/features/performance/trajectory';
import { nearestSegment, projectTrack, views } from '@/features/performance/trajectoryProjection';
import { exposeTrajectory } from '@/features/performance/trajectoryStatus';
import { readTestLink, testFields, testUrl } from '@/features/realms/testLinks';

function report() {
  const after = {
    valid: 1,
    runs: ['ok'],
    medians: { fps: 55, lowOnePercent: 24, p50: 18, p95: 22, p99: 40, longFrames: 9 },
    peaks: { calls: 190, triangles: 400000, visualBytes: 25 * 1048576, missingScenery: 2 },
    worstMs: 60,
  };
  const power = { allAC: true, from: '2026-12-29T08:30:06Z' };
  const row = { ...after.medians, phase: 'surface', valid: true, w: 2880, h: 1620, worstMs: 60 };
  const data = readReport('example', {
    hardware: 'Test machine',
    graphics: 'high',
    dpr: 1.5,
    css: [1920, 1080],
    aggregates: { surface: { after, before: { ...after, failedAttemptsOnly: true, valid: 0 } } },
    trials: { ok: { power, checks: [row] }, unpaired: { power, checks: [{ ...row, fps: 90 }] } },
  });
  if (!data) throw Error('Missing fixture');
  return data;
}

describe('read-only performance archive', () => {
  it('ignores flight parameters and stays outside the simulation catalogue', () => {
    const fields = new URLSearchParams('realm=performance&scenario=surface&time=30&online=true');
    expect(readTestLink(fields)).toEqual({ realmId: 'performance' });
    expect(testFields({ realmId: 'performance', scenarioId: 'surface' })).toEqual({
      realm: 'performance',
    });
    expect(isRealmId('performance')).toBe(false);
  });

  it('does not turn a failed baseline or an unpaired minute into a score', () => {
    const data = report();
    expect(readReport('bad', {})).toBeUndefined();
    expect(score(data, 'surface', 'before')).toBeUndefined();
    expect(samples(data, 'surface', 'after').map((s) => s.id)).toEqual(['ok']);
    expect(value(score(data, 'surface', 'after'), 'memory')).toBe(25);
    expect(value(score(data, 'surface', 'after'), 'missing')).toBe(2);
    expect(score(data, 'capital', 'after')).toBeUndefined();
    const trial = data.trials.ok;
    if (!trial) throw Error('Missing trial');
    trial.excluded = 'Mismatched quality';
    expect(score(data, 'surface', 'after')).toBeUndefined();
    delete trial.excluded;
    trial.power.allAC = false;
    expect(score(data, 'surface', 'after')).toBeUndefined();
  });

  it('checks compatible settings and identifies reused minutes by the recording time', () => {
    const a = report(),
      b = report();
    expect(compatible(a, b, 'surface')).toBe(true);
    expect(sharedTrials(a, b, 'surface')).toBe(1);
    expect(compatible(a, { ...b, dpr: 1 }, 'surface')).toBe(false);
    const check = b.trials.ok?.checks[0];
    if (!check) throw Error('Missing minute');
    check.w = 2784;
    expect(compatible(a, b, 'surface')).toBe(false);
  });

  it('separates improvements from budget compliance', () => {
    expect(delta('fps', 49.535, 53.335)).toEqual({ change: 3.8, improved: true });
    expect(delta('p95', 19, 21)?.improved).toBe(false);
    expect(delta('fps', undefined, 60)).toBeUndefined();
    expect(meets('fps', 53.335)).toBe(false);
    expect(meets('fps', 59.5)).toBe(true);
    expect(meets('long', 0)).toBe(true);
    expect(meets('long', 1)).toBe(false);
  });

  it('links only complete, continuous profiles to their original stages', () => {
    const resources = { triangles: 150, calls: 3 };
    const frames = [0, 12, 52].map((start, id) => ({
      id,
      start,
      pad: 'final',
      pilot: 'flight',
      resources,
      groups: id === 1 ? { city: resources } : {},
    }));
    const raw = { truncated: false, collectedAt: 12.3001, mode: 'frame', frames };
    const pick = {
      n: 3,
      collectedAt: 12.3,
      stages: [{ label: 'final/flight', n: 3, startMs: 0, renderLoopMs: { p95: 4 }, cpuMs: {} }],
    };
    const parsed = parseTrace(raw, pick);
    if (!parsed) throw Error('Missing profile');
    expect(intervals(parsed)).toMatchObject({ p95: 40, long: 1 });
    expect(intervals(parsed.slice(0, 1)).p95).toBeUndefined();
    const boundary = parsed.slice(0, 2).map((f, i) => ({ ...f, start: 5000 + i * 33.4 }));
    expect(intervals(boundary).long).toBe(0);
    expect(geometryGroups(parsed, 'triangles')).toEqual([{ name: 'city', amount: 50 }]);
    expect(parseTrace({ ...raw, truncated: true }, pick)).toBeUndefined();
    expect(parseTrace({ ...raw, collectedAt: 50 }, pick)).toBeUndefined();
    expect(
      parseTrace({ ...raw, frames: frames.map((f) => ({ ...f, pad: 'none' })) }, pick),
    ).toBeUndefined();
    expect(
      parseTrace({ ...raw, frames: frames.map((f) => ({ ...f, id: f.id * 2 })) }, pick),
    ).toBeUndefined();
  });
});

describe('recorded trajectories', () => {
  function surface() {
    const data = report();
    const trial = data.trials.ok;
    const check = trial?.checks[0];
    if (!trial || !check) throw Error('Missing fixture');
    const stage = { renderLoopMs: { p95: 4 }, cpuMs: {} };
    data.trials['after-frame-surface'] = {
      ...trial,
      checks: [
        {
          ...check,
          frames: 5,
          elapsedMs: 100,
          profile: {
            n: 6,
            gaps: 0,
            mismatches: 0,
            truncated: false,
            collectedAt: 1300,
            timing: 'unavailable',
            cpuMs: {},
            stages: [
              { ...stage, label: 'aligning/flight', startMs: 10, n: 4 },
              { ...stage, label: 'landed/flight', startMs: 85, n: 2 },
            ],
          },
        },
      ],
    };
    const raw = {
      truncated: false,
      mode: 'frame',
      collectedAt: 1300,
      frames: [1010, 1030, 1049.999999, 1083.4, 1084.999999, 1095].map((start, id) => ({
        id,
        start,
        pad: id < 4 ? 'aligning' : 'landed',
        pilot: 'flight',
        groups: {},
        resources: { calls: 10 + id, triangles: id * 100 },
      })),
    };
    const capture = {
      realmId: 'docking-lab',
      scenarioId: 'surface',
      route: 'dock',
      setup: { location: { station: 'pelagos-capital-0-spaceport' } },
      metrics: { valid: true, complete: true, frames: 5, elapsedMs: 100 },
      flightSamples: [0, 50, 100].map((ms) => ({
        system: 'solara',
        ms,
        position: [ms, 0, 0],
        speed: 10,
        padStatus: ms === 100 ? 'landed' : 'aligning',
      })),
    };
    return { data, raw, capture };
  }

  it('uses the end of each interval exactly once and clips the route at touchdown', () => {
    const { data, raw, capture } = surface();
    const rows = surfaceSegments(data, 'after', capture, raw);
    expect(rows).toMatchObject([
      { intervals: 1, peakMs: 20, stage: 'aligning', calls: 11 },
      {
        intervals: 2,
        peakMs: 33.4,
        p95Ms: 33.4,
        longFrames: 0,
        calls: 13,
        triangles: 300,
        endMs: 85,
        to: [85, 0, 0],
      },
    ]);
    if (!rows) throw Error('Missing surface rows');
    const peak = inspectSegments(rows, 'peakMs')[1];
    expect(peak?.position[0]).toBeCloseTo(83.4);
    expect(peak?.distanceM).toBeCloseTo(1.6);
    expect(inspectSegments(rows, 'p95Ms')[1]?.atMs).toBe(67.5);
  });

  it('rejects a mismatched report, profile, position clock or truncated descent', () => {
    const { data, raw, capture } = surface();
    const read = () => surfaceSegments(data, 'after', capture, raw);
    expect(surfaceSegments(data, 'before', capture, raw)).toBeUndefined();
    capture.metrics.elapsedMs++;
    expect(read()).toBeUndefined();
    capture.metrics.elapsedMs--;
    expect(surfaceSegments(data, 'after', capture, { ...raw, collectedAt: 1350 })).toBeUndefined();
    const end = capture.flightSamples.pop();
    expect(read()).toBeUndefined();
    if (end) capture.flightSamples.push({ ...end, ms: 50 });
    expect(read()).toBeUndefined();
  });

  const bay = [0, 1, 2].map((i) => ({
    position: [i * 50, i * 10, 3],
    worldSeconds: 10 + i * 0.25,
    speed: 30,
    padStatus: 'taking-off',
    frame: { triangles: 50 * i, calls: 120 + i },
  }));
  const reference = {
    samples: 3,
    seconds: 0.5,
    path: [
      [0, 0, 3],
      [100, 20, 3],
    ],
  };
  it('requires matching endpoints, duration and a monotone clock without inferring frame times', () => {
    const frames = baySegments(bay, reference);
    expect(frames?.[1]).toMatchObject({ startMs: 250, calls: 121, triangles: 50 });
    expect(frames?.[1]).not.toHaveProperty('peakMs');
    expect(availableMetrics('takeoff')).toEqual(['triangles', 'calls']);
    expect(baySegments(bay, { ...reference, seconds: 0.6 })).toBeUndefined();
    expect(
      baySegments(bay, {
        ...reference,
        path: [
          [0, 0, 3],
          [100, 20, 4],
        ],
      }),
    ).toBeUndefined();
    expect(baySegments([bay[0], bay[0], bay[2]], reference)).toBeUndefined();
  });

  it('preserves the sample under the marker across camera projections and rejects distant clicks', () => {
    const rows = inspectSegments(baySegments(bay, reference) ?? [], 'calls');
    for (const camera of Object.values(views)) {
      const plot = projectTrack('takeoff', rows, camera);
      const marker = plot?.segments[1]?.marker;
      if (!plot || !marker) throw Error('Missing projection');
      expect(nearestSegment(plot.segments, marker.x, marker.y)).toBe(2);
      expect(nearestSegment(plot.segments, -100, -100)).toBeUndefined();
    }
    expect(rows[1]?.position).toEqual([50, 10, 3]);
  });

  it('returns detached observations, removes stale links and respects a newer inspector', () => {
    const original = new URL('http://localhost/?verifyDpr=1.5#lab');
    const link = testUrl(original, {
      realm: 'performance',
      trajectory: 'takeoff',
      perfReport: 'example',
      perfMetric: 'calls',
      perfSide: 'after',
      perfSample: 2,
    });
    expect(link.searchParams.get('perfSample')).toBe('2');
    expect(readTestLink(link.searchParams)).toEqual({ realmId: 'performance' });
    expect(testUrl(link, {}).href).toBe(original.href);
    const samples = inspectSegments(baySegments(bay, reference) ?? [], 'calls');
    vi.stubGlobal('window', {});
    try {
      const open = () =>
        exposeTrajectory({
          report: 'example',
          flight: 'takeoff',
          metric: 'calls',
          side: 'after',
          sample: 2,
          samples,
          rankedSamples: [3, 2, 1],
          cuts: [180, 190, 200],
          files: [],
          positionMode: 'recorded',
          clock: 'simulation',
        });
      const close = open();
      const snapshot = window.eventHorizonPerformance?.trajectory();
      snapshot?.samples[1]?.position.fill(0);
      expect(window.eventHorizonPerformance?.trajectory().samples[1]?.position).toEqual([
        50, 10, 3,
      ]);
      const cleanup = open();
      close();
      expect(window.eventHorizonPerformance?.trajectory().sample).toBe(2);
      cleanup();
      expect(window.eventHorizonPerformance).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
