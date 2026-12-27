import { afterEach, expect, it, vi } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { walkingBerth, walkingPorts } from '@/engine/characters/walkingPorts';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { AI_CONFIG, PLAYER_SHIP } from '@/engine/combat/config';
import { applyOwnedShip, checkpointShip, fleetContext } from '@/engine/fleet/fleetOperations';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { transitLine, transitPose, transitSize } from '@/engine/planetary/urbanTransit';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { HangarVisit } from '@/features/characters/hangarVisit';
import { offlineFleetKey, PilotFleet } from '@/features/fleet/PilotFleet';

afterEach(() => vi.unstubAllGlobals());

const sites = ['helios', 'haven', 'rime'] as const;
const journeys = sites.flatMap((site) =>
  walkingPorts[site].ports.map((pad, i) => ({ site, pad, nearFirst: i % 2 === 0 })),
);

function atBerth({ site, pad }: (typeof journeys)[number]) {
  let record: string | null = null;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (key === offlineFleetKey ? record : null),
    setItem: (key: string, value: string) => {
      if (key === offlineFleetKey) record = value;
    },
  });
  const port = walkingPorts[site];
  const location = walkingBerth(port.station, pad);
  const system = SYSTEMS.find((s) => s.id === port.system);
  const body = system?.bodies.find((b) => b.id === port.body);
  const city = body?.settlements?.find((c) => `${c.id}-spaceport` === port.station);
  const line = city && transitLine(city);
  if (!location || !system || !body || !city || !line) throw Error('Missing municipal line');
  const up = surfaceDirection(city.latitude, city.longitude);
  const spin = tangentFrame(up);
  const centre = up.clone().multiplyScalar(body.radius + city.elevation);
  function open(time: number) {
    if (!location || !system) throw Error('Missing station');
    const fleet = new PilotFleet(true, true);
    const profile = fleet.getSnapshot().profile;
    if (!profile) throw Error('Missing fleet');
    const world = new SystemRuntime(system);
    world.update(time);
    const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    const station = new StationSimulation(world, sim.ships);
    sim.stations = station;
    applyOwnedShip(sim.player, profile);
    expect(station.restorePadLanding(sim.player.id, port.station, pad)).toBe(true);
    const visit = new HangarVisit(profile, null, undefined, body, {
      saved: fleet.parked,
      world,
      location,
    });
    return { fleet, profile, sim, station, visit };
  }

  function save(run: ReturnType<typeof open>) {
    run.fleet.parked = run.visit.endpoint(run.sim, run.profile);
    const dock = fleetContext(run.station, run.sim.player).dock;
    if (!dock) throw Error('Missing occupied pad');
    run.fleet.checkpoint((profile) => checkpointShip(profile, run.sim.player, dock.site));
    expect(run.fleet.storageAvailable).toBe(true);
  }
  return { open, save, port, line, up, spin, centre, system };
}
it.each(journeys)(
  'restores a moving $site passenger on the nearer platform and retains $pad',
  (journey) => {
    const { nearFirst, pad } = journey;
    const { open, save, port, line, up, spin, centre } = atBerth(journey);
    // Start aboard in cruise. A real offline checkpoint must remain walkable
    // even when a fresh world clock puts the car at the opposite terminus.
    const time = line.dwell + line.travel * (nearFirst ? 0.25 : 0.75);
    const run = open(time);
    const car = transitPose(line, time);
    const radial = new Vector3(car.x, car.y, car.z).applyQuaternion(spin).add(centre).normalize();
    const heading = new Quaternion().setFromUnitVectors(up, radial).multiply(spin).normalize();
    const field = run.visit.outdoors;
    if (!field) throw Error('Missing walking field');
    expect(field.restoreGround(heading.toArray(), 0, 0)).toBe(true);
    expect(run.visit.access.restore({ x: 0.4, z: 0.1, yaw: 0.7, orbit: 1.55, pitch: 0.16 })).toBe(
      true,
    );
    expect(run.visit.sheltered).toBe(true);
    field.pilot.health = 73;
    save(run);
    const later = nearFirst ? line.period / 2 + 3 : line.period + 3;
    const next = open(later);
    expect(next.fleet.parked).toMatchObject({
      version: 1,
      station: port.station,
      port: pad,
      pilotHealth: 73,
      anchor: { orbit: 1.55, pitch: 0.16 },
    });
    const hull = next.sim.player.position.clone();
    next.visit.restore(next.sim, next.profile);
    const walker = next.visit.access.walker;
    const outdoors = next.visit.outdoors;
    if (!walker || !outdoors) throw Error(next.visit.message);
    expect(walker.canStand()).toBe(true);
    expect(outdoors.pilot.health).toBe(73);
    const p = outdoors
      .bodyPoint(walker.pose.position, new Vector3())
      .sub(centre)
      .applyQuaternion(spin.clone().invert());
    expect(p.x - line.x).toBeCloseTo((transitSize.width + transitSize.platformWidth) / 2, 1);
    expect(p.y).toBeCloseTo(line.y, 1);
    expect(p.z).toBeCloseTo(nearFirst ? line.a : line.b, 1);
    expect(next.sim.player.position).toEqual(hull);
    expect(next.station.occupancy.get(`${port.station}/${pad}`)).toBe(next.sim.player.id);
    const unleased = open(later);
    unleased.station.remove(unleased.sim.player.id);
    unleased.visit.restore(unleased.sim, unleased.profile);
    expect(unleased.visit.access.walker).toBeNull();
    expect(unleased.visit.endpoint(unleased.sim, unleased.profile)).toBeNull();
  },
);
it.each(journeys)(
  'restores a valid $site street checkpoint and falls back to $pad only when blocked',
  (journey) => {
    const { pad } = journey;
    const { open, save, port, up, spin, centre, system } = atBerth(journey);
    const run = open(99);
    // Match the Main street replay turn, about 104 m from the boarding marker.
    const field = run.visit.outdoors;
    const anchor = field?.restoreStreet({
      x: 30,
      z: 60,
      yaw: Math.PI,
      orbit: Math.PI,
      pitch: 0.2,
    });
    const access = run.visit.access;
    if (!anchor || !field || !access.restore(anchor) || !access.walker)
      throw Error('Missing street mark');
    const walker = access.walker;
    const range = () => field.guidance(walker.pose.position).distance;
    for (let i = 0; i < 120 * 15 && range() < 103; i++)
      access.tick(1 / 120, { ...neutralWalk, forward: 1, run: true });
    for (let i = 0; i < 42; i++) access.tick(1 / 120, neutralWalk);
    expect(range()).toBeGreaterThan(103);
    save(run);
    const next = open(600);
    expect(next.fleet.parked?.walkingFrame).toBeDefined();
    next.visit.restore(next.sim, next.profile);
    expect(next.visit.access.walker?.canStand(), next.visit.message).toBe(true);
    expect(next.visit.outdoors?.roaming).toBe(true);
    expect(next.station.occupancy.get(`${port.station}/${pad}`)).toBe(next.sim.player.id);
    // Simulate an older street save where the regenerated settlement now
    // has a solid building. Keep the ship and pad, never restore inside it.
    const building = system.stations
      ?.find((s) => s.id === port.station)
      ?.boxes.find(
        (part) =>
          part.buildingId &&
          part.center[1] - part.size[1] / 2 < 0.4 &&
          part.size[0] > 4 &&
          part.size[2] > 4 &&
          part.size[1] > 5,
      );
    const parked = run.fleet.parked;
    if (!building || !parked?.anchor) throw Error('Missing solid lot or parked record');
    delete parked.walkingY;
    parked.anchor.x = parked.anchor.z = 0;
    const occupied = new Vector3(building.center[0], 0, building.center[2])
      .applyQuaternion(spin)
      .add(centre)
      .normalize();
    parked.walkingFrame = new Quaternion()
      .setFromUnitVectors(up, occupied)
      .multiply(spin)
      .normalize()
      .toArray();
    run.fleet.checkpoint(() => {});
    const obsolete = open(700);
    expect(obsolete.fleet.parked?.anchor).toBeTruthy();
    obsolete.visit.restore(obsolete.sim, obsolete.profile);
    expect(obsolete.visit.access.mode).toBe('seated');
    expect(obsolete.visit.outdoors?.roaming).toBe(false);
    expect(obsolete.visit.endpoint(obsolete.sim, obsolete.profile)).toMatchObject({
      station: port.station,
      port: pad,
      anchor: null,
    });
  },
);
