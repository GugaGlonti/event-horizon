import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { spaceport } from '@/engine/stations/spaceport';
import { locatedSection } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function runTo(r: StructureRun, axis: 'x' | 'z', target: number) {
  const p = r.pilot.pose.position;
  const sign = Math.sign(target - p[axis]);
  const input = {
    ...neutralWalk,
    forward: axis === 'z' ? -sign : 0,
    right: axis === 'x' ? sign : 0,
    run: true,
  };
  let departed = false;
  for (let i = 0; i < 120 * 50 && sign * (target - p[axis]) > 0.08; i++) {
    const d = r.nearby();
    const depart: boolean = !!(
      d?.source.tram &&
      d.platform &&
      Math.abs(d.platform.z - p.z) < 0.5 &&
      !departed
    );
    r.step(input, 1 / 120, depart || !!(d?.mutex && !d.target));
    departed ||= depart;
  }
  for (let i = 0; i < 60; i++) r.step(neutralWalk, 1 / 120);
  expect(
    Math.abs(p[axis] - target),
    JSON.stringify({ x: p.x, y: p.y, z: p.z, target }),
  ).toBeLessThan(0.36);
}

describe('district spaceport', () => {
  it('serializes every kit exactly once and has safe start points', () => {
    const a = spaceport();
    expect(a.sections).toHaveLength(18);
    expect(new Set(a.sections.map((s) => s.plan.id)).size).toBe(18);
    const loaded = JSON.parse(JSON.stringify(a));
    for (const [i, s] of a.sections.entries()) {
      const run = structureWalk(loaded, i);
      expect(run.pilot.canStand(), s.plan.name).toBe(true);
      expect(run.pilot.pose.position.y).toBeCloseTo(s.y + s.plan.spawn[1]);
    }
  });
  it('isolates utility state and occupancy by lab visit, including distant districts', () => {
    const a = spaceport();
    const r = structureWalk(
      a,
      a.sections.findIndex((s) => s.plan.id === '15'),
    );
    const next = structureWalk(a);
    const staff = r.services.stations.find((s) => s.kind === 'staff' && s.key.startsWith('12/'));
    if (!staff) throw Error('Missing shop attendant');
    expect(r.services.reserve(staff.key, 'clerk')).toBe(true);
    expect(r.services.reserve(staff.key, 'guest')).toBe(false);
    expect(next.services.reserve(staff.key, 'clerk')).toBe(true);
    r.step(neutralWalk, 1 / 120, true);
    expect(r.services.powered('power')).toBe(false);
    expect(r.services.reserve('14/scope', 'researcher')).toBe(false);
    expect(next.services.reserve('14/scope', 'researcher')).toBe(true);
    r.step(neutralWalk, 1 / 120, true);
    expect(r.services.reserve('14/scope', 'researcher')).toBe(true);
  });
  it('walks from berths through interlocked doors to command', () => {
    const a = spaceport(),
      r = structureWalk(a);
    runTo(r, 'z', -126);
    expect(r.pilot.pose.position.y).toBeCloseTo(3.2);
    runTo(r, 'z', 0);
    expect(r.pilot.pose.position.y).toBe(0);
  });
  it.each([
    [-40, '15'],
    [-20, '14'],
    [20, '06'],
    [40, '11'],
  ] as const)('connects the concourse to lane %i and back', (x, id) => {
    const a = spaceport();
    const r = structureWalk(
      a,
      a.sections.findIndex((s) => s.plan.id === 'hub'),
    );
    const dest = a.sections.find((s) => s.plan.id === id);
    if (!dest) throw Error('Missing destination');
    const p = r.pilot.pose.position;
    runTo(r, 'x', x);
    runTo(r, 'z', dest.z - 3);
    expect(locatedSection(a, p.x, p.z)?.plan.id).toBe(id);
    runTo(r, 'z', -91);
    runTo(r, 'x', 0);
    expect(locatedSection(a, p.x, p.z)?.plan.id).toBe('hub');
  });
});
