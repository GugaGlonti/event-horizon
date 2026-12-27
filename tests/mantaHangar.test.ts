import { expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { walkingRoute } from '@/engine/characters/portDirectory';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { REALMS } from '@/engine/realms/realmDirectory';
import { resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { siteScenario, sites } from '@/engine/realms/structureSites';
import { mantaDepth, mantaProfile } from '@/engine/stations/mantaHangar';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { SOLARA_STATION as mantaStation } from '@/engine/stations/stations';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { mantaInterior } from '@/features/stations/mantaBay';
import { mantaHull, mantaLip } from '@/features/stations/mantaHull';

import { mantaPromenade } from '@/features/stations/mantaPromenade';

const lab = resolveRealm('structure-lab', true);
if (!lab) throw Error('Missing lab');
const solara = lab.systems.find((s) => s.id === 'solara');
if (!solara) throw Error('Missing Solara');

it('uses one Solara station for Main, multiplayer and all laboratory starts', () => {
  const site = sites.find((s) => s.id === 'orbital');
  if (!site) throw Error('Missing Manta bookmarks');
  validateRealm({ ...lab, scenarios: site.views.map((v) => siteScenario(site, v, 'Day')) });
  expect(solara.stations).toContain(mantaStation);
  const multiplayer = new MultiplayerWorld('solara');
  expect(multiplayer.system.definition.stations).toContain(mantaStation);
  for (const { id } of REALMS) {
    const realm = resolveRealm(id, true);
    if (!realm) throw Error(`Missing realm ${id}`);
    for (const world of realm.systems) {
      const matches = world.stations?.filter((s) => s.id === mantaStation.id) ?? [];
      if (!matches.length) continue;
      expect(matches, id).toHaveLength(1);
      expect(matches[0], id).toBe(mantaStation);
    }
  }
  expect(mantaStation.boxes.length).toBeLessThanOrEqual(512);
  expect(mantaStation.ports).toHaveLength(6);
  expect(mantaStation.ports.every((p) => p.kind === 'hangar')).toBe(true);
});

it('keeps the portal, overhead, descent and exit clear but stops hull and deck crossings', () => {
  const world = new SystemRuntime(solara, 6);
  const pose = stationPose(world, mantaStation);
  const at = (x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyQuaternion(pose.orientation).add(pose.position);
  for (const p of mantaStation.ports) {
    const { position, approach, overhead, exit } = portPose(world, mantaStation, p);
    for (const [a, b] of [
      [approach, overhead],
      [overhead, position],
      [position, exit],
    ] as const)
      expect(traceStation(world, a, b, 5.25), p.id).toBeNull();
    expect(
      traceStation(world, position, position.clone().add(new Vector3(0, -10, 0)), 1),
    ).toBeTruthy();
  }
  for (const x of [-410, -235, -118, 0, 118, 235, 410]) {
    const { height } = mantaProfile(x);
    expect(traceStation(world, at(x, height + 30, 0), at(x, height - 1, 0), 1)).toBeTruthy();
  }
  expect(traceStation(world, at(0, 0, 320), at(0, 0, -320), 10)).toBeNull();
  expect(traceStation(world, at(0, -75, 320), at(0, -75, 110), 1)).toBeTruthy();
});

it('assigns the aligned Manta lane when requesting an unspecified berth inside the portal', () => {
  const world = new MultiplayerWorld('solara');
  const { id, ship } = world.addPlayer('inbound', 'Inbound');
  const operations = world.simulation.stations;
  if (!operations) throw Error('Missing station operations');
  for (const port of mantaStation.ports) {
    const pose = portPose(world.system, mantaStation, port);
    const start = pose.position.clone().lerp(pose.approach, 0.3);
    const velocity = pose.velocity
      .clone()
      .addScaledVector(pose.position.clone().sub(start).normalize(), 60);
    ship.controller.relocate(start, pose.orientation);
    ship.controller.resolveMotion(start, velocity);
    ship.sync();
    expect(operations.request(id, mantaStation.id), port.id).toBeNull();
    expect(operations.state(id).portId).toBe(port.id);
    expect(operations.cancel(id)).toBe(true);
  }
});

it('clears each departure with all six berths occupied', () => {
  const world = new SystemRuntime(solara, 6);
  const pilots = new MultiplayerWorld('solara');
  const ops = new StationSimulation(world, pilots.simulation.ships);
  for (const [i, p] of mantaStation.ports.entries()) {
    const id = String(i);
    pilots.addPlayer(id, `Test ${id}`);
    expect(ops.restorePadLanding(id, mantaStation.id, p.id)).toBe(true);
  }
  expect(ops.occupancy.size).toBe(6);
  for (const [i, p] of mantaStation.ports.entries())
    expect(ops.takeoff(String(i)), p.id).toBeNull();
});

it('bakes finite inspectable batches with an 840 m full span', () => {
  const hull = mantaHull();
  const parts = [
    hull,
    mantaLip(),
    ...Object.values(mantaInterior()),
    ...Object.values(mantaPromenade()),
  ];
  try {
    hull.computeBoundingBox();
    expect(hull.boundingBox?.min.x).toBe(-420);
    expect(hull.boundingBox?.max.x).toBe(420);
    for (const g of parts) {
      expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      expect(g.userData.sources[0].start).toBe(0);
    }
  } finally {
    for (const g of parts) g.dispose();
  }
});

it.each([-1, 1])(
  'walks from the ship to wing %i and returns via the lift',
  (side) => {
    const deck = new Concourse('orbital', 'standard', 'hangar-1');
    const walker = new CharacterController(deck, dogs['crew-pilot'], 6, -4.6);
    let time = 0;
    const p = walker.pose.position;
    const tick = () => {
      time += 1 / 120;
      deck.step(time, 1 / 120, p, false);
      deck.mantaLifts?.carry(walker);
    };
    function reach(x: number, z: number, guide?: 'orbital' | 'maintenance') {
      for (let i = 0; i < 120 * (guide ? 180 : 50); i++) {
        if (Math.hypot(p.x - 41 - x, p.z - 60 - z) < 0.18) return;
        const target = guide ? walkingRoute(deck, guide, p)[0] : { x: x + 41, z: z + 60 };
        if (!target) throw Error('Missing turn');
        const heading = Math.atan2(p.x - target.x, p.z - target.z) - walker.pose.orbit;
        tick();
        walker.step(
          { ...neutralWalk, forward: Math.cos(heading), right: -Math.sin(heading), run: true },
          1 / 120,
        );
      }
      throw Error(
        `Blocked at ${p.toArray()} heading to ${x},${z}, next ${walkingRoute(deck, guide ?? 'orbital', p)[0]?.label}`,
      );
    }
    expect(p.y).toBeCloseTo(surveyDeckY);
    if (side > 0) {
      reach(130, -60, 'orbital');
      expect(deck.room(p)).toBe('Gate 01 Lounge');
    } else {
      reach(-23, -64.6);
      reach(-23, -43);
      reach(-23, -32);
      expect(p.y).toBeCloseTo(-6);
      reach(side * 69, -32);
      reach(side * 69, -56.25);
      reach(side * 92, -56.25);
    }
    expect(p.y).toBeCloseTo(40);
    reach(side * 146, -52);
    expect(deck.room(p)).toContain('observation gallery');
    for (let i = 0; i < 120 * 8; i++) {
      tick();
      walker.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    }
    expect(p.z - 60).toBeLessThan(-55);
    expect(p.z - 60).toBeGreaterThan(0.65 - mantaDepth(p.x - 41, 6));
    expect(p.y).toBeCloseTo(40);
    const desk = deck.plan.maintenance;
    if (!desk) throw Error('Missing maintenance desk');
    reach(desk[0] - 41, desk[1] + 1.35 - 60, 'maintenance');
    expect(p.y).toBeCloseTo(surveyDeckY);
  },
  20000,
);
