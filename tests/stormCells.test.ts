import { Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { MAX_STORMS, STORM_CORE, stormCellsAt, stormWeight } from '@/engine/planetary/stormCells';
import { range } from '@/engine/planetary/surfaceNoise';
import { SYSTEMS } from '@/engine/world/systems';
import { publishStorms, stormUniforms } from '@/features/planets/rendering/cloudPolicy';

const bodies = SYSTEMS.flatMap((s) => s.bodies);
function planet(id: string) {
  const body = bodies.find((b) => b.id === id);
  if (!body) throw new Error('Missing world');
  return body;
}
const pelagos = planet('pelagos');
function cellAt(index: number, time: number) {
  const cell = stormCellsAt(pelagos, time).find((cell) => cell.path.index === index);
  if (!cell) throw new Error(`Missing cell ${index} at ${time}`);
  return structuredClone(cell);
}

describe('persistent local storms', () => {
  it('keeps the Boreal whiteout continuous as the growing cell takes over', () => {
    const body = planet('boreal');
    const p = surfaceDirection(0.12, 2.46);
    const sample = (time: number) => weatherAt(body, time, p, 1250);
    expect(sample(3090)).toMatchObject({ kind: 'heavy snow', stormStage: 'peak' });
    expect(sample(3200)).toMatchObject({ stormId: 'boreal-012', stormStage: 'fading' });
    for (let time = 3200; time <= 3240; time++) {
      expect(sample(time)).toMatchObject({ kind: 'blizzard', visibility: 20 });
    }
    expect(sample(3240)).toMatchObject({ stormId: 'boreal-013', stormStage: 'growing' });
    expect(sample(3600)).toMatchObject({ stormId: null, stormStage: null, visibility: 100000 });
  });

  it('moves two cells independently through overlap, a change of dominant cell and clearing', () => {
    const incoming = cellAt(0, 190);
    const outgoing = cellAt(-2, 190);
    const p = new Vector3().copy(incoming.center);
    const a = stormWeight(incoming, p, 0);
    const b = stormWeight(outgoing, p, 0);
    expect(a).toBeGreaterThan(0.35);
    expect(b).toBeGreaterThan(a);
    expect(incoming.path.speed).not.toBe(outgoing.path.speed);
    expect(incoming.path.tangent).not.toEqual(outgoing.path.tangent);
    const first = weatherAt(pelagos, 190, p);
    expect(first.stormId).toBe(outgoing.path.id);
    expect(first.stormStage).toBe('fading');
    expect(first.intensity).toBeCloseTo(1 - (1 - a) * (1 - b), 10);
    expect(weatherAt(pelagos, 190, p, 9000).intensity).toBe(0);
    expect(stormWeight(incoming, p, incoming.height * 0.8)).toBeCloseTo(a / 2);
    const later = weatherAt(pelagos, 228, p);
    expect(later.stormId).toBe(incoming.path.id);
    expect(later.stormStage).toBe('growing');
    expect(cellAt(0, 228).power).toBeGreaterThan(incoming.power);
    expect(cellAt(-2, 228).power).toBeLessThan(outgoing.power);
    expect(cellAt(0, 460).stage).toBe('peak');
    expect(cellAt(0, 765).stage).toBe('fading');
    expect(weatherAt(pelagos, 1000, p)).toMatchObject({ stormId: null, intensity: 0 });
    expect(stormCellsAt(pelagos, 1000).every((cell) => cell.path.index > 0)).toBe(true);
  });

  it('reconstructs the same frame after forecasts, distant seeks and slot reuse', () => {
    const snapshot = structuredClone(stormCellsAt(pelagos, 190));
    const copy = structuredClone(pelagos);
    for (const time of [0, 60.5, 288, 1152, 1_000_000, 1e10, 190]) {
      const cells = stormCellsAt(pelagos, time);
      expect(cells).toEqual(stormCellsAt(copy, time));
      expect(cells.length).toBeLessThanOrEqual(MAX_STORMS);
      expect(new Set(cells.map((c) => c.path.id)).size).toBe(cells.length);
      for (const cell of cells) {
        expect(new Vector3().copy(cell.center).length()).toBeCloseTo(1, 10);
        expect(cell.path.born).toBeLessThan(time);
        expect(cell.path.end).toBeGreaterThan(time);
        expect(cell.power).toBeGreaterThan(0);
        expect(cell.power).toBeLessThanOrEqual(1);
      }
    }
    expect(stormCellsAt(pelagos, 190)).toEqual(snapshot);
    const before = cellAt(0, 288 - 1e-5);
    const after = cellAt(0, 288 + 1e-5);
    expect(after.path).toEqual(before.path);
    expect(new Vector3().copy(before.center).distanceTo(after.center)).toBeLessThan(1e-6);
    for (const edge of [before.path.born, before.path.end]) {
      const p = new Vector3().copy(before.center);
      expect(weatherAt(pelagos, edge - 1e-5, p).intensity).toBeCloseTo(
        weatherAt(pelagos, edge + 1e-5, p).intensity,
        5,
      );
    }
  });

  it('matches GPU footprint rows to local weights and clears retired slots', () => {
    const u = stormUniforms();
    const p = cellAt(0, 190).center;
    for (const body of [pelagos, planet('boreal'), planet('lyra'), planet('regent')]) {
      for (const time of [190, 228, 1152]) {
        publishStorms(body, time, u);
        const cells = stormCellsAt(body, time);
        const radial = new Vector4(p.x, p.y, p.z, 1).applyMatrix4(u.uStormFootprints.value);
        for (let i = 0; i < MAX_STORMS; i++) {
          const cell = cells[i];
          const power = u.uStormPower.value.getComponent(i);
          if (!cell) expect(power).toBe(0);
          else {
            expect(u.uStormHeight.value.getComponent(i)).toBe(cell.height);
            expect(power * range(0, STORM_CORE, radial.getComponent(i))).toBeCloseTo(
              stormWeight(cell, p, 0),
              9,
            );
          }
        }
      }
    }
    expect(stormCellsAt(planet('lyra'), 0)).toHaveLength(0);
    expect(stormCellsAt(planet('regent'), 0)).toHaveLength(0);
  });
});
