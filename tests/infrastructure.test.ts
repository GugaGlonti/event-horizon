import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { destination, instance, openings } from '@/engine/stations/destination';
import { constructedStation, residentPassage } from '@/engine/stations/destinationAccess';
import { helios } from '@/engine/stations/helios';
import { plan, terminal } from '@/engine/stations/kits/infrastructure';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { levelSupport, structureWalk } from '@/engine/stations/structureWalk';
import { SystemRuntime } from '@/engine/world/SystemRuntime';

describe.each([0, 1])('Full-size terminal %i', (variant) => {
  it('retains the Helios apron spacing and both through sockets after serialization', () => {
    const p = plan(variant);
    expect(p.width).toBe(280);
    expect(openings(p).map((o) => [o.span, o.height])).toEqual([
      [12, 5],
      [12, 5],
    ]);
    const site = destination('port', [instance('terminal', p)]);
    expect(JSON.stringify(site)).toEqual(
      JSON.stringify(destination('port', [instance('terminal', plan(variant))])),
    );
    const run = structureWalk(JSON.parse(JSON.stringify(site)));
    expect(run.pilot.canStand()).toBe(true);
    expect(site.graph.ports.map((port) => port.position[0])).toEqual(helios.padX);
    for (const port of site.graph.ports) {
      const [x, y, z] = port.position;
      expect(y).toBeCloseTo(1.397);
      expect(levelSupport(run.deck.floor, x, z, 0)?.height).toBe(0);
      expect(residentPassage(run, new Vector3(x, 0, z), new Vector3(x, 0, z - 36))).toBe(true);
    }
    run.step(neutralWalk, 1 / 120, true);
    expect(run.services.active?.id).toBe('guide');
    run.step(neutralWalk, 1 / 120, true);
    expect(run.services.active).toBeUndefined();
    for (const fixture of p.anchors) {
      const local = plan(variant);
      local.spawn = fixture.at;
      const approach = structureWalk(destination('fixtures', [instance('terminal', local)]));
      expect(approach.pilot.canStand()).toBe(true);
      approach.step(neutralWalk, 1 / 120, true);
      expect(approach.services.active?.id).toBe(fixture.id);
    }
  });
  it('leaves the central promenade uninterrupted in both directions', () => {
    const p = plan(variant);
    p.spawn = [0, 0, 1];
    const run = structureWalk(destination('port', [instance('terminal', p)]));
    for (const forward of [1, -1]) {
      const input = { ...neutralWalk, forward, run: true };
      for (let i = 0; i < 5000; i++) run.step(input, 1 / 120);
      if (forward > 0) expect(run.pilot.pose.position.z).toBeLessThan(terminal.back + 1);
      else expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    }
  });
  it('clears approaches and open hangars while intercepting the roof and the rear wall', () => {
    const site = destination('approach-test', [
      instance('terminal', plan(variant), [0, 0, 0], 0.47),
    ]);
    const station = constructedStation(site, {
      name: 'Apron',
      type: 'orbital',
      orientation: [0, 0, 0, 1],
      position: [500000, 740000, -400000],
      services: ['fuel'],
    });
    const system = MAIN_REALM.systems.find((s) => s.id === 'solara');
    if (!system) throw Error('Missing fixture');
    const world = new SystemRuntime({
      ...system,
      stations: [...(system.stations ?? []).filter((s) => s.id !== 'solara-orbital'), station],
    });
    for (const [i, port] of station.ports.entries()) {
      const pose = portPose(world, station, port);
      expect(traceStation(world, pose.approach, pose.overhead, 5)).toBeNull();
      expect(traceStation(world, pose.overhead, pose.position, 5)).toBeNull();
      expect(traceStation(world, pose.position, pose.exit, 5)).toBeNull();
      if (i === 1) continue;
      const point = (y: number, z: number) =>
        new Vector3(0, y, z).applyQuaternion(pose.orientation).add(pose.position);
      const inner = point(10, -100);
      expect(traceStation(world, point(10, 0), inner, 5)).toBeNull();
      expect(traceStation(world, inner, point(10, -142), 5)?.buildingId).toContain('rear');
      expect(traceStation(world, inner, point(42, -100), 5)?.buildingId).toContain('roof');
    }
  });
});
