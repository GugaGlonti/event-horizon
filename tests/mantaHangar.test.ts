import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 as ThreeVector } from 'three';
import { expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/deck';
import { walkingRoute } from '@/engine/characters/walkingRoutes';
import { Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { REALMS } from '@/engine/realms/realmDirectory';
import { resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { siteScenario, sites } from '@/engine/realms/structureSites';
import { mantaBay, mantaDepth, mantaPads, mantaProfile } from '@/engine/stations/mantaHangar';
import { mantaPlatform } from '@/engine/stations/mantaPlatform';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { SOLARA_STATION as mantaStation } from '@/engine/stations/stations';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { mantaInterior } from '@/features/stations/mantaBay';
import { mantaHull, mantaLip, radial, vaultAngle } from '@/features/stations/mantaHull';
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
  expect(mantaStation.ports).toHaveLength(12);
  for (const spot of mantaStation.ports) expect(spot.clearance).toEqual([16, 8, 16]);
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
});

it('leaves both former slopes clear up to the vertical bulkheads', () => {
  const world = new SystemRuntime(solara, 6);
  const pose = stationPose(world, mantaStation);
  const { deck, throat, aperture } = mantaBay;
  const radius = 1;
  for (const end of [-1, 1]) {
    const at = (x: number, y: number, z: number) =>
      new Vector3(x, y, end * z).applyQuaternion(pose.orientation).add(pose.position);
    for (let y = deck - 1; y > -aperture + 2; y--) {
      const width = Math.sqrt(aperture ** 2 - y ** 2);
      for (const x of [-0.75 * width, 0, 0.75 * width]) {
        const hit = traceStation(world, at(x, y, 320), at(x, y, 90), radius);
        if (!hit) throw Error(`Missed end wall at ${x}, ${y}, ${end * throat}`);
        expect(320 - 230 * hit.fraction - radius).toBeCloseTo(throat, 3);
      }
    }
    // A ship just above the deck no longer catches the former safety rail.
    const y = deck + 5.5;
    expect(traceStation(world, at(0, y, 170), at(0, y, 86), 5.25)).toBeNull();
  }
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

it('clears each departure with all twelve berths occupied', () => {
  const world = new SystemRuntime(solara, 6);
  const pilots = new MultiplayerWorld('solara');
  const ops = new StationSimulation(world, pilots.simulation.ships);
  for (const [i, p] of mantaStation.ports.entries()) {
    const id = String(i);
    pilots.addPlayer(id, `Test ${id}`);
    expect(ops.restorePadLanding(id, mantaStation.id, p.id)).toBe(true);
  }
  expect(ops.occupancy.size).toBe(12);
  for (const [i, p] of mantaStation.ports.entries())
    expect(ops.takeoff(String(i)), p.id).toBeNull();
});

it('pairs each lobby with two outboard stairs and keeps the wall walks clear', () => {
  const keys = new Set(mantaPads.map((p) => `${p.lift.side}/${p.lift.bank}`));
  expect(keys.size).toBe(6);
  for (const key of keys) {
    const pair = mantaPads.filter((p) => `${p.lift.side}/${p.lift.bank}` === key);
    expect(pair).toHaveLength(2);
    const [a, b] = pair;
    if (!a || !b) throw Error('Missing paired disc');
    expect((a.position[2] + b.position[2]) / 2).toBe(a.lift.bank);
    for (const pad of pair) {
      const step = mantaPlatform(pad.id).stair(1);
      expect(Math.sign(step.x)).toBe(pad.lift.side);
      expect(pad.position[2] + step.z).toBeCloseTo(pad.lift.z);
      expect(Math.abs(pad.position[0] + step.x)).toBeLessThan(66);
    }
  }
});

it.each([-1, 1])(
  'walks the uninterrupted outer aisle on side %i',
  (side) => {
    const deck = new Concourse('orbital', 'empty', 'hangar-1');
    const lift = deck.mantaLifts;
    if (!lift) throw Error('Missing wall walk');
    const walker = new CharacterController(
      deck,
      dogs['crew-pilot'],
      side * 69 - lift.originX,
      86 - lift.originZ,
    );
    for (let i = 0; i < 120 * 65 && walker.pose.position.z + lift.originZ > -86; i++) {
      walker.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    }
    expect(walker.pose.position.z + lift.originZ).toBeLessThanOrEqual(-86);
    expect(walker.pose.position.y).toBeCloseTo(-6);
  },
  20000,
);

it.each(mantaPads)(
  'walks from pad $number to its numbered lift and back',
  (pad) => {
    const deck = new Concourse('orbital', 'empty', pad.id);
    const walker = new CharacterController(deck, dogs['crew-pilot'], 6, -4.6);
    const { stair } = mantaPlatform(pad.id);
    const [x, , z] = pad.position;
    const aisle = pad.lift.side * 69 - x;

    const liftZ = pad.lift.z - z;
    const p = walker.pose.position;
    function reach(x: number, z: number) {
      for (let i = 0; i < 120 * 30; i++) {
        if (Math.hypot(p.x - x, p.z - z) < 0.16) return;
        const heading = Math.atan2(p.x - x, p.z - z) - walker.pose.orbit;
        walker.step(
          { ...neutralWalk, forward: Math.cos(heading), right: -Math.sin(heading), run: true },
          1 / 120,
        );
      }
      throw Error(`Blocked at ${p.toArray()} on the way to ${x}, ${z}`);
    }
    expect(p.y).toBeCloseTo(surveyDeckY);
    const way = [
      ...(pad.lift.side < 0
        ? ([
            [5, -6],
            [-6, -6],
            [-8, 0],
          ] as const)
        : ([[8, 0]] as const)),
      ...[0, 0.25, 0.5, 0.75, 1].map((t) => [stair(t).x, stair(t).z] as const),
      [aisle, liftZ] as const,
    ];
    for (const [x, z] of way) reach(x, z);
    expect(p.y).toBeCloseTo(-6);
    expect(p.x + pad.position[0]).toBeCloseTo(pad.lift.side * 69, 0);
    for (const [x, z] of way.reverse()) reach(x, z);
    reach(6, -4.6);
    expect(p.y).toBeCloseTo(surveyDeckY);
  },
  15000,
);

it('backs the planet occluder with inward-facing triangles from both approaches', () => {
  const { radius, rear, throat } = mantaBay;
  const parts = mantaInterior();
  const material = new MeshBasicMaterial();
  const bay = new Mesh(parts.bay, material);
  const limit = Math.acos((radius * Math.cos(vaultAngle) + 1) / radius);
  const ray = new Raycaster();
  try {
    for (const sign of [-1, 1]) {
      const eye = new ThreeVector(65 * sign, -42, sign * (throat + 1.99 * radius));
      for (const z of [rear + 1, 0, throat - 1]) {
        for (const angle of [-limit, -0.5, 0, 0.5, limit]) {
          const direction = new ThreeVector(...radial(radius, angle, z)).sub(eye);
          ray.far = direction.length() + 0.001;
          ray.set(eye, direction.normalize());
          expect(ray.intersectObject(bay).length).toBeGreaterThan(0);
        }
      }
    }
  } finally {
    material.dispose();
    for (const part of Object.values(parts)) part.dispose();
  }
});

it('closes the gap between each curved side wall and its portal up to the gallery roof', () => {
  const parts = mantaPromenade();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const gallery = new Mesh(parts.gallery, material);
  const ray = new Raycaster();
  ray.far = 1.5;
  try {
    for (const z of [mantaBay.rear, mantaBay.throat]) {
      for (const side of [-1, 1]) {
        // Probe only the end faces. Distant walls and the outer hull cannot hide a hole.
        for (const [x, y] of [
          [75, -47],
          [79, -38],
          [83, -28],
          [86, -18],
          [88, -6],
          [87, 2],
          [89, 6],
        ] as const) {
          ray.set(
            new ThreeVector(side * x, y, z + Math.sign(z)),
            new ThreeVector(0, 0, -Math.sign(z)),
          );
          expect(
            ray.intersectObject(gallery).length,
            `wall at ${side * x},${y},${z}`,
          ).toBeGreaterThan(0);
        }
        ray.set(new ThreeVector(side * 86, 5.8, z - Math.sign(z)), new ThreeVector(0, 1, 0));
        expect(ray.intersectObject(gallery).length, `roof at ${side},${z}`).toBeGreaterThan(0);
      }
    }
  } finally {
    material.dispose();
    for (const part of Object.values(parts)) part.dispose();
  }
});

it('closes all four window ends against the collar and keeps the first full pane exposed', () => {
  const parts = mantaPromenade();
  const material = new MeshBasicMaterial();
  const hull = new Mesh(mantaHull(), material);
  const glass = new Mesh(parts.glass, new MeshBasicMaterial({ side: DoubleSide }));
  const ray = new Raycaster();
  ray.far = 4;
  try {
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const probe = (x: number, y: number) => {
          ray.set(
            new ThreeVector(side * x, y, end * (mantaDepth(x, y) + 2)),
            new ThreeVector(0, 0, -end),
          );
          return ray.intersectObjects([hull, glass])[0]?.object;
        };
        for (const x of [94, 96, 98, 100]) expect(probe(x, 2) === hull).toBe(true);
        // The hull wraps around the top and bottom of the rounded opening.
        for (const y of [-1.6, 5.6]) expect(probe(101, y) === hull).toBe(true);
        for (const x of [102, 104, 107]) expect(probe(x, 2) === glass).toBe(true);
      }
    }
  } finally {
    material.dispose();
    glass.material.dispose();
    hull.geometry.dispose();
    for (const part of Object.values(parts)) part.dispose();
  }
});

it('mirrors the hull paint coordinates across the spine and both entrances', () => {
  const hull = new Mesh(mantaHull(), new MeshBasicMaterial({ side: DoubleSide }));
  const probe = new Raycaster();
  try {
    for (const x of [0, 1, 50, 95, 140, 230, 365]) {
      const { depth } = mantaProfile(x);
      for (const up of [-1, 1]) {
        let rise: number | undefined;
        for (const side of [-1, 1]) {
          for (const end of [-1, 1]) {
            probe.set(
              new ThreeVector(side * x, up * 150, end * depth * 0.6),
              new ThreeVector(0, -up, 0),
            );
            const uv = probe.intersectObject(hull)[0]?.uv;
            if (!uv) throw Error(`Missing Manta paint at ${probe.ray.origin.toArray()}`);
            expect(Math.abs(uv.x - depth)).toBeLessThan(0.1);
            expect(uv.y).toBeGreaterThan(0);
            rise ??= uv.y;
            expect(Math.abs(uv.y - rise)).toBeLessThan(0.1);
          }
        }
      }
    }
  } finally {
    hull.geometry.dispose();
    hull.material.dispose();
  }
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
    const berth = mantaPads[0];
    if (!berth) throw Error('Missing berth');
    const [ox, , oz] = berth.position;
    let time = 0;
    const p = walker.pose.position;
    const tick = () => {
      time += 1 / 120;
      deck.step(time, 1 / 120, p, false);
      deck.mantaLifts?.carry(walker);
    };
    function reach(x: number, z: number, guide?: 'orbital' | 'ship') {
      for (let i = 0; i < 120 * (guide ? 180 : 50); i++) {
        if (Math.hypot(p.x + ox - x, p.z + oz - z) < 0.18) return;
        const target = guide ? walkingRoute(deck, guide, p)[0] : { x: x - ox, z: z - oz };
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
      reach(ox + 5, oz - 6);
      reach(ox - 6, oz - 6);
      reach(ox - 8, oz);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const turn = mantaPlatform(berth.id).stair(t);
        reach(ox + turn.x, oz + turn.z);
      }
      reach(side * 69, berth.lift.z);
      expect(p.y).toBeCloseTo(-6);
      reach(side * 92, berth.lift.z);
    }
    expect(p.y).toBeCloseTo(40);
    reach(side * 146, -52);
    expect(deck.room(p)).toContain('observation gallery');
    for (let i = 0; i < 120 * 8; i++) {
      tick();
      walker.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    }
    expect(p.z + oz).toBeLessThan(-55);
    expect(p.z + oz).toBeGreaterThan(0.65 - mantaDepth(p.x + ox, 6));
    expect(p.y).toBeCloseTo(40);
    reach(deck.layout.entryX + ox, deck.layout.entryZ + oz, 'ship');
    expect(p.y).toBeCloseTo(surveyDeckY);
  },
  60000,
);
