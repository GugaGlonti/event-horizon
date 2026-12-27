import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { route } from '@/engine/stations/destination';
import { constructedStation, destinationAccess } from '@/engine/stations/destinationAccess';
import { expedition, habitationWheel } from '@/engine/stations/expedition';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { locatedSection } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function drive(r: StructureRun, x: number, z: number) {
  const p = r.pilot.pose.position;
  const max = Math.ceil((Math.hypot(x - p.x, z - p.z) / 3 + 4) * 120);
  for (let i = 0; i < max && Math.hypot(x - p.x, z - p.z) > 0.22; i++) {
    const heading = Math.atan2(p.x - x, p.z - z) - r.pilot.pose.orbit;
    const door = r.nearby();
    r.step(
      { ...neutralWalk, forward: Math.cos(heading), right: -Math.sin(heading), run: true },
      1 / 120,
      door?.source.label === 'Emergency bulkhead' && !door.target,
    );
  }
  for (let i = 0; i < 70; i++) r.step(neutralWalk, 1 / 120);
  expect(
    Math.hypot(x - p.x, z - p.z),
    JSON.stringify({ x, z, p, why: r.pilot.blocked }),
  ).toBeLessThan(0.5);
}
describe('expedition campus and habitation wheel', () => {
  it('serializes every module and keeps each start selectable and supported', () => {
    for (const a of [expedition(), habitationWheel()]) {
      const json = JSON.parse(JSON.stringify(a));
      expect(json).toEqual(
        JSON.parse(JSON.stringify(a.graph.id === 'expedition' ? expedition() : habitationWheel())),
      );
      for (const [i, s] of a.sections.entries()) {
        const r = structureWalk(json, i);
        expect(r.pilot.canStand(), s.key).toBe(true);
        const p = r.pilot.pose.position;
        expect(locatedSection(a, p.x, p.z, p.y)?.key, s.key).toBe(s.key);
      }
    }
  });
  it('walks the complete street loop, diverts through the security gate and returns', () => {
    const a = expedition(),
      r = structureWalk(a);
    expect(a.graph.links).toHaveLength(14);
    expect(route(a.graph, 'south', 'east')).toHaveLength(5);
    drive(r, 0, -40);
    drive(r, 36, -40);
    drive(r, 59, -40);
    drive(r, 36, -40);
    drive(r, 36, -4);
    drive(r, 0, -4);
  });
  it('boards the raised cutter on foot from the terminal and returns across level boundaries', () => {
    const a = expedition(),
      r = structureWalk(
        a,
        a.sections.findIndex((s) => s.key === 'terminal'),
      );
    drive(r, 0, -99);
    expect(r.pilot.pose.position.y).toBeCloseTo(3.2);
    drive(r, 0, 70);
    expect(r.pilot.pose.position.y).toBeCloseTo(0);
  });
  it('walks through every wheel joint on the same supported deck', () => {
    const a = habitationWheel(),
      r = structureWalk(a);
    for (const s of a.sections) {
      drive(r, s.x - 18 * Math.sin(s.turn), s.z - 18 * Math.cos(s.turn));
    }
    drive(r, 0, -1);
  });
  it('keeps the production-scale approaches clear and boards from all three pad leases', () => {
    const a = expedition();
    const station = constructedStation(a, {
      name: 'Expedition',
      type: 'orbital',
      position: [500000, 740000, -400000],
      orientation: [0, 0, 0, 1],
      services: ['repair'],
    });
    const system = MAIN_REALM.systems.find((s) => s.id === 'solara');
    if (!system) throw Error('Missing fixture');
    const world = new MultiplayerWorld(system.id, 'construction', 30, {
      ...MAIN_REALM,
      systems: [
        {
          ...system,
          stations: [...(system.stations ?? []).filter((s) => s.id !== 'solara-orbital'), station],
        },
      ],
    });
    const pilot = world.addPlayer('pilot', 'Pilot');
    const sim = world.simulation.stations;
    if (!sim) throw Error('Missing authority');
    const access = destinationAccess(a, sim);
    expect(station.ports).toHaveLength(3);
    for (const port of station.ports) {
      const pose = portPose(world.system, station, port);
      expect(traceStation(world.system, pose.approach, pose.overhead, 5)).toBeNull();
      expect(traceStation(world.system, pose.overhead, pose.position, 5)).toBeNull();
      expect(sim.restorePadLanding(pilot.id, station.id, port.id)).toBe(true);
      expect(access.request(pilot.id)).toBe(true);
      const v = access.visit(pilot.id);
      if (!v) throw Error('Access refused');
      for (let i = 0; i < 960; i++) v.access.tick(1 / 120, neutralWalk);
      expect(v.access.mode).toBe('walking');
      expect(access.request(pilot.id)).toBe(true);
      for (let i = 0; i < 960; i++) v.access.tick(1 / 120, neutralWalk);
      expect(v.access.mode).toBe('seated');
      sim.remove(pilot.id);
      expect(access.visit(pilot.id)).toBeUndefined();
    }
    const b = a.graph.boxes.find((box) => box.center[1] > 5);
    if (!b) throw Error('Missing hull');
    const p = new Vector3(...b.center).add(new Vector3(...station.position));
    expect(traceStation(world.system, p.clone().add(new Vector3(0, 200, 0)), p, 1)).not.toBeNull();
  });
});
