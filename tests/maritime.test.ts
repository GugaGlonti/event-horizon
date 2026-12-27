import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { destination, instance, openings, snap } from '@/engine/stations/destination';
import { residentPassage } from '@/engine/stations/destinationAccess';
import {
  channel,
  fingers,
  galleryDepth,
  labZ,
  plan,
  variants,
} from '@/engine/stations/kits/maritime';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { levelSupport, type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function drive(r: StructureRun, forward: number, seconds: number, right = 0) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < 120 * seconds; i++) r.step(cmd, 1 / 120);
}

describe('Maritime and waterfront construction', () => {
  it('serializes every kit and compiles rotated marks and masses at joined sockets', () => {
    const pier = instance('pier', plan(), [30, 6, -13], Math.PI / 2);
    const research = snap(pier, 'exit', 'observation', plan(1));
    const site = destination('basin', [pier, research]);
    expect(site.graph.links).toHaveLength(1);
    expect(site.graph.marks.some((m) => m.id === 'observation/view')).toBe(true);
    expect(site.graph.boxes.length).toBeGreaterThan(10);
    expect(research.x).toBeCloseTo(pier.x - 24);
    for (const [i] of variants.entries()) {
      const p = plan(i);
      expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(p).toEqual(plan(i));
      expect(openings(p).map((s) => [s.span, s.height])).toEqual([
        [12, 5],
        [12, 5],
      ]);
      expect(structureWalk(joinKits([p])).pilot.canStand()).toBe(true);
    }
    expect(() => plan(2)).toThrow();
  });
  it('crosses the rotated connection, reaches the submerged tube and returns', () => {
    const pier = instance('pier', plan(), [30, 6, -13], Math.PI / 2);
    const research = snap(pier, 'exit', 'observation', plan(1));
    const r = structureWalk(destination('coast', [pier, research]));
    const pos = r.pilot.pose.position;
    for (let i = 0; i < 1400 && pos.x > research.x - 10; i++)
      r.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    expect(pos.x).toBeCloseTo(research.x - 10, 1);
    expect(pos.y).toBeCloseTo(6 - galleryDepth);
    expect(pos.z).toBeCloseTo(-13);
    drive(r, -1, 12);
    expect(pos.x).toBeGreaterThan(31);
    expect(pos.y).toBeCloseTo(6);
  });
  it.each([0, 1])('walks both ways from the flat thresholds of variant %i', (i) => {
    const p = plan(i);
    p.spawn = [0, 0, 1];
    const r = structureWalk(joinKits([p]));
    const pos = r.pilot.pose.position;
    let lowest = 0;
    for (let j = 0; j < 900; j++) {
      r.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
      lowest = Math.min(lowest, pos.y);
    }
    expect(pos.z).toBeLessThan(-21);
    expect(pos.y).toBeCloseTo(0);
    expect(lowest).toBeCloseTo(i === 1 ? -galleryDepth : 0);
    drive(r, -1, 8);
    expect(pos.z).toBeGreaterThan(1);
    expect(pos.y).toBeCloseTo(0);
  });
  it('keeps the dock accessible while containing walkers and excluding water from support', () => {
    for (const z of fingers) {
      const p = plan();
      p.spawn = [0, 0, z];
      const r = structureWalk(joinKits([p]));
      drive(r, 0, 3, -1);
      expect(r.pilot.pose.position.x).toBeLessThan(-7);
      expect(r.pilot.pose.position.x).toBeGreaterThan(-8);
      expect(levelSupport(r.deck.floor, -5, -7.5, channel)).toBeUndefined();
    }
  });
  it('operates the cradle independently of the salinity probe and supports a side trip into the lab', () => {
    const r = structureWalk(joinKits([plan()]));
    r.step(neutralWalk, 1 / 120, true);
    drive(r, 0, 2);
    expect(r.drives[0]?.progress).toBe(1);
    r.step(neutralWalk, 1 / 120, true);
    drive(r, 0, 2);
    expect(r.drives[0]?.progress).toBe(0);
    expect(residentPassage(r, new Vector3(0, 0, labZ), new Vector3(6, 0, labZ))).toBe(true);
    for (let i = 0; i < 1800 && r.pilot.pose.position.z > labZ; i++)
      r.step({ ...neutralWalk, forward: 1 }, 1 / 120);
    drive(r, 0, 0.2);
    drive(r, 0, 1.7, 1);
    expect(r.pilot.pose.position.x).toBeGreaterThan(5.5);
    r.step(neutralWalk, 1 / 120, true);
    expect(r.services.active?.id).toBe('probe');
  });
  it('places the pilot, survey control and camera below the waterline in a dry tube', () => {
    const r = structureWalk(joinKits([plan(1)]));
    r.step(neutralWalk, 1 / 120, true);
    expect(r.services.active?.id).toBe('sensor');
    const eye = new DeckCamera(r.cameraDeck).follow(
      new Vector3(0, -galleryDepth + 0.52, -10),
      new Vector3(0, 5, 0.2),
      1 / 60,
    );
    expect(eye.y).toBeLessThan(channel);
    expect(eye.y).toBeGreaterThan(-galleryDepth + 1);
  });
});
