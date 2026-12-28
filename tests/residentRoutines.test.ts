import { describe, expect, it } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt, treadHeight } from '@/engine/characters/deck';
import { portWalk } from '@/engine/characters/fieldWalk';
import {
  atWork,
  nearbyRounds,
  nightShift,
  ResidentPose,
  residentLimit,
  round,
  roundPeriod,
  stationRounds,
} from '@/engine/characters/residentRoutine';
import { Vector3 } from '@/engine/math/linear';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const origin = new Vector3();
const delivery = round('delivery', 'courier', origin, new Vector3(12, 0, 0));
const start = roundPeriod(delivery) * 2 - delivery.offset;
const duration = 12 / delivery.speed;

describe('resident routines', () => {
  it('delivers a parcel, stops, returns empty and repeats independently of render ticks', () => {
    const pose = new ResidentPose();
    pose.sample(delivery, start + duration / 2);
    expect(pose.position.x).toBeCloseTo(6);
    expect(pose.carrying).toBe(true);
    expect(pose.sample(delivery, start + duration + 2).activity).toBe('work');
    expect(pose.speed).toBe(0);
    expect(pose.carrying).toBe(false);
    expect(pose.sample(delivery, start + duration * 1.5 + 3).activity).toBe('return');
    expect(pose.carrying).toBe(false);
    expect(pose.position.x).toBeCloseTo(6);
    const later = new ResidentPose().sample(
      delivery,
      start + duration / 2 + 270 * roundPeriod(delivery),
    );
    expect(later.position.x).toBeCloseTo(6);
    expect(later.activity).toBe('walk');
    expect(later.carrying).toBe(true);
  });

  it('holds a passing side, then resumes the round and releases a greeting', () => {
    const t = start + duration / 2;
    const pose = new ResidentPose().sample(delivery, t, new Vector3(6, 0, 0.01));
    expect(pose.position.z).toBeLessThan(-1);
    pose.sample(delivery, t + 0.01, new Vector3(6, 0, -0.01));
    expect(pose.position.z).toBeLessThan(-1);
    expect(pose.sample(delivery, t + 0.02, origin).position.z).toBeCloseTo(0);
    const stop = start + duration + 1;
    expect(pose.sample(delivery, stop, new Vector3(11, 0, 1.3)).activity).toBe('greet');
    expect(pose.sample(delivery, stop + 0.5, origin).activity).toBe('work');
  });

  it('rotates shifts and keeps nearby residents within the budget after reservations', () => {
    const routes = Array.from({ length: 14 }, (_, i) =>
      round(
        String(i),
        'watch',
        new Vector3(i, 0, 0),
        new Vector3(i, 0, 4),
        i % 2 ? 'day' : 'night',
      ),
    );
    const day = nearbyRounds(routes, 0, 1, origin, [], 2);
    expect(day).toHaveLength(residentLimit - 2);
    expect(day.every((r) => r.shift === 'day' && !atWork(r, -1))).toBe(true);
    const night = nearbyRounds(routes, 0, -1, origin, day);
    expect(night).toHaveLength(7);
    expect(night.every((r) => r.shift === 'night')).toBe(true);
    expect(nearbyRounds(routes, 0, 1, new Vector3(100, 0, 0), day)).toEqual([]);
  });

  it('switches station inspections to night watch without moving the worker', () => {
    const route = round('deck', 'inspector', origin, new Vector3(12, 0, 0));
    const time = roundPeriod(route) * 2 - route.offset + 12 / route.speed + 2;
    const day = new ResidentPose().sample(route, time, undefined, nightShift(0));
    const night = new ResidentPose().sample(route, time, undefined, nightShift(43200));
    expect(day.activity).toBe('work');
    expect(day.headPitch).toBeLessThan(0);
    expect(night.activity).toBe('look');
    expect(day.position).toEqual(night.position);
    expect(nightShift(43200, 1)).toBe(false);
    expect(nightShift(0, -1)).toBe(true);
  });

  it('preserves the lab comparison populations', () => {
    for (const mode of ['empty', 'pair', 'crowded'] as const) {
      expect(stationRounds(new Concourse('orbital', mode))).toEqual([]);
    }
  });

  // The retired orbital lanes need new placement on the redesigned Manta deck.
  it.each(['helios', 'haven', 'rime'] as const)(
    'keeps the dormant %s lanes supported and clear of parked ships',
    (key) => {
      const system = SYSTEMS.find((s) => s.id === (key === 'rime' ? 'vesper' : 'solara'));
      if (!system) throw new Error('Missing port');
      const world = new SystemRuntime(system);
      for (const layout of Object.values(boardingLayouts)) {
        const site = new Concourse(key, 'standard', undefined, false, layout);
        if (site.surface) expect(portWalk(world, site)).toBeTruthy();
        const routes = stationRounds(site);
        expect(routes).toHaveLength(3);
        expect(new Set(routes.map((r) => r.id)).size).toBe(routes.length);
        expect(
          routes.length +
            site.residents.length +
            (site.wing ? 1 : 0) +
            site.contacts.filter((c) => c.id === 'pip' || c.id === 'socket').length,
        ).toBeLessThanOrEqual(residentLimit);
        for (const r of routes) {
          for (const side of [-1.36, 0, 1.36])
            for (let i = 0; i <= 40; i++) {
              const p = new Vector3().lerpVectors(r.start, r.end, i / 40);
              if (r.start.x === r.end.x) p.x += side;
              else p.z += side;
              const tread = supportAt(site, p.x, p.z);
              if (!tread || Math.abs(treadHeight(tread, p.z) - p.y) > 0.001)
                throw new Error(`Unsupported ${r.id}`);
              for (const { center, half } of site.obstacles) {
                if (
                  Math.abs(p.x - center.x) < half.x + 0.32 &&
                  Math.abs(p.z - center.z) < half.z + 0.32 &&
                  p.y + 1 > center.y - half.y &&
                  p.y < center.y + half.y
                ) {
                  throw new Error(
                    `${layout.name} ${r.id} at ${p.toArray()} overlaps ${JSON.stringify(center)}`,
                  );
                }
              }
            }
        }
      }
    },
  );
});
