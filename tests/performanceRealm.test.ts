import { describe, expect, it } from 'vitest';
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
import { readTestLink, testFields } from '@/features/realms/testLinks';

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
