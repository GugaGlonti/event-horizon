import { expect, it } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { bankFrame } from '@/engine/characters/fieldWalk';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { actionSchema, snapshotSchema } from '@/engine/network/protocol';
import { walkSchema } from '@/engine/network/walking';
import { bodyRotation, tangentFrame } from '@/engine/planetary/coordinates';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { performGameplayAction } from '@/engine/simulation/shipActions';
import { RemoteFrame } from '@/features/multiplayer/remoteFrame';

function advance(world: MultiplayerWorld, seconds = 8) {
  for (let i = 0; i < world.tickRate * seconds; i++) world.step();
}
const exit = { kind: 'pilot', op: 'exit' } as const;
const board = { kind: 'pilot', op: 'board' } as const;
it.each(Object.values(walkingPorts))(
  'holds $name and reports a walking pilot until reboarding',
  ({ system, station, ports }) => {
    const world = new MultiplayerWorld(system);
    const p = world.addPlayer('pilot', 'Pilot');
    const observer = world.addPlayer('other', 'Observer');
    expect(world.pilotAction(p.id, exit)).toBe(false);
    const stations = world.simulation.stations;
    expect(stations?.restorePadLanding(p.id, station, ports[0])).toBe(true);
    expect(world.pilotAction(p.id, exit)).toBe(true);
    expect(world.pilotAction(p.id, { kind: 'pilot', op: 'reverse' })).toBe(false);
    expect(world.pilotAction(p.id, exit)).toBe(false);
    advance(world);
    expect(p.walk?.access.mode).toBe('walking');
    const snap = world.snapshot(observer.id, 1e10);
    expect(snapshotSchema.parse(snap).ships.find((s) => s.id === p.id)?.walk?.actor?.grounded).toBe(
      true,
    );
    expect(world.snapshot(observer.id, 1e10, false, 0, false).ships.some((s) => s.walk)).toBe(
      false,
    );
    expect(world.snapshot(observer.id, 1).ships.find((s) => s.id === p.id)?.walk).toBeUndefined();
    expect(stations?.occupancy.get(`${station}/${ports[0]}`)).toBe(p.id);
    expect(world.pilotAction(observer.id, board)).toBe(false);
    expect(world.pilotAction(p.id, board)).toBe(true);
    advance(world);
    expect(p.walk?.access.mode).toBe('seated');
    expect(
      world.snapshot(observer.id, 1e10).ships.find((s) => s.id === p.id)?.walk,
    ).toBeUndefined();
    stations?.remove(p.id);
    expect(world.pilotAction(p.id, exit)).toBe(false);
  },
);
it('brakes a local terrain approach on the server and lets the pilot walk, reboard and launch', () => {
  const world = new MultiplayerWorld('solara');
  const pilot = world.addPlayer('pilot', 'Pilot');
  const { ship } = pilot;
  const point = world.system.positions.get('pelagos-survey')?.clone();
  const field = world.simulation.environment;
  if (!point || !field) throw Error('Missing survey site');
  const sample = field.sample(point, new SurfaceSample());
  point.addScaledVector(sample.up, 35 - sample.altitude);
  ship.controller.relocate(point, tangentFrame(sample.up), 0, 'travel');
  ship.controller.resolveMotion(point, sample.velocity.clone().addScaledVector(sample.up, -10));
  ship.sync();
  for (let seq = 1; seq <= world.tickRate * 25; seq++) {
    pilot.inputs.accept({
      ...neutralInput(seq),
      paused: false,
      autopilot: { kind: 'contact', id: 'pelagos', revision: 1 },
    });
    world.step();
    if (seq === 1) expect(pilot.autopilot.readout?.stage).toBe('Landing');
    if (ship.controller.surface.phase === 'landed') break;
  }
  expect(ship.controller.surface).toMatchObject({ phase: 'landed', bodyId: 'pelagos' });
  expect(world.simulation.stations?.leases.has(pilot.id)).toBe(false);
  expect(world.pilotAction(pilot.id, exit)).toBe(true);
  advance(world);
  expect(pilot.walk?.access.mode).toBe('walking');
  const patrol = pilot.walk?.snapshot().patrol;
  expect(patrol?.health).toBe(100);
  expect(walkSchema.parse(pilot.walk?.snapshot(false)).patrol).toEqual(patrol);
  expect(world.pilotAction(pilot.id, board)).toBe(true);
  advance(world);
  expect(pilot.walk?.access.mode).toBe('seated');
  expect(performGameplayAction(world.simulation, pilot.id, { kind: 'takeoff' })).toBeNull();
  advance(world, 4);
  expect(ship.controller.surface.phase).toBe('flying');
});

function land(world: MultiplayerWorld, p: ReturnType<MultiplayerWorld['addPlayer']>) {
  const body = world.system.definition.bodies.find((b) => b.id === 'pelagos');
  if (!body) throw Error('Missing Pelagos');
  const frame = bankFrame(body);
  const spin = bodyRotation(body, world.system.time);
  const center = world.system.positions.get(body.id);
  if (!center) throw Error('Missing center');
  const pos = frame.center.clone().applyQuaternion(spin).add(center);
  const c = p.ship.controller;
  c.relocate(pos, spin.multiply(frame.rotation));
  Object.assign(c.surface, {
    phase: 'landed',
    bodyId: body.id,
    anchor: frame.up.toArray(),
    orientation: frame.rotation.toArray(),
  });
  p.ship.sync();
}
it.each(Object.values(boardingLayouts))(
  'uses the $code boarding route and body frame online',
  ({ model, entryX }) => {
    const world = new MultiplayerWorld('solara');
    const fleet = createFleet(() => crypto.randomUUID(), model);
    const p = world.addPlayer('pilot', 'Pilot', undefined, undefined, fleet);
    land(world, p);
    expect(world.pilotAction(p.id, exit)).toBe(true);
    advance(world);
    const actor = p.walk?.snapshot().actor;
    if (!p.walk || !actor) throw Error('Missing actor');
    expect(p.walk.access.mode).toBe('walking');
    expect(actor.pose.position[0]).toBeCloseTo(entryX);
    const frame = new RemoteFrame();
    expect(frame.set(world.system, actor)).toBe(true);
    expect(frame.worldPoint.distanceTo(p.walk.location)).toBeLessThan(1e-6);
    expect(world.pilotAction(p.id, board)).toBe(true);
    advance(world);
    expect(p.walk.access.mode).toBe('seated');
  },
);
it('keeps terrain motion authoritative and releases held walking on timeout', () => {
  const world = new MultiplayerWorld('solara');
  const p = world.addPlayer('pilot', 'Pilot');
  land(world, p);
  const c = p.ship.controller;
  expect(world.pilotAction(p.id, { kind: 'suit', suit: 'expedition' })).toBe(true);
  expect(world.pilotAction(p.id, exit)).toBe(true);
  advance(world);
  expect(p.walk?.access.mode).toBe('walking');
  const walk = { ...neutralWalk, right: -1 };
  const input = { ...neutralInput(1), paused: false, fire: true, walk };
  expect(p.inputs.accept({ ...input, walk: { ...walk, position: [1, 2, 3] } })).toBe(false);
  expect(actionSchema.safeParse({ ...board, shipId: 'other' }).success).toBe(false);
  if (!p.walk) throw Error('Missing terrain pilot');
  const before = p.walk.location.clone();
  for (let i = 1; i <= world.tickRate * 2; i++) {
    expect(p.inputs.accept({ ...input, seq: i })).toBe(true);
    world.step();
  }
  expect(p.ship.command.fire).toBe(false);
  expect(p.walk?.snapshot().suit).toBe('expedition');
  expect(before.distanceTo(p.walk.location)).toBeGreaterThan(1);
  expect(world.pilotAction(p.id, board)).toBe(false);
  advance(world, 1);
  const walker = p.walk.access.walker;
  if (!walker) throw Error('Missing walker');
  const stopped = walker.pose.position.clone();
  advance(world, 1);
  expect(walker.pose.position.distanceTo(stopped)).toBeLessThan(0.001);
  expect(c.surface.phase).toBe('landed');
});

it('keeps a nearby walker visible across a tangent frame change even when their ship is out of range', () => {
  const world = new MultiplayerWorld('solara');
  const p = world.addPlayer('pilot', 'Pilot');
  const observer = world.addPlayer('viewer', 'Viewer');
  land(world, p);
  expect(world.pilotAction(p.id, exit)).toBe(true);
  advance(world);
  if (!p.walk) throw Error('Missing walker');
  for (let i = 1; i <= world.tickRate * 12 && !p.walk.site.outdoors?.roaming; i++) {
    p.inputs.accept({
      ...neutralInput(i),
      paused: false,
      walk: { ...neutralWalk, forward: 1, run: true },
    });
    world.step();
  }
  expect(p.walk.site.outdoors?.roaming).toBe(true);
  observer.ship.position.copy(p.walk.location);
  expect(observer.ship.position.distanceTo(p.ship.position)).toBeGreaterThan(12);
  const actor = world.snapshot(observer.id, 10).ships.find((ship) => ship.id === p.id)?.walk?.actor;
  if (!actor) throw Error('Walker was culled with the parked ship');
  const frame = new RemoteFrame();
  expect(frame.set(world.system, actor)).toBe(true);
  expect(frame.worldPoint.distanceTo(observer.ship.position)).toBeLessThan(1e-6);
  expect(world.pilotAction(p.id, board)).toBe(false);
});
it('keeps Rime exposure active through a connection drop and recovers in the same seat', () => {
  const { system, station, ports } = walkingPorts.rime;
  const world = new MultiplayerWorld(system);
  const p = world.addPlayer('pilot', 'Pilot');
  expect(world.simulation.stations?.restorePadLanding(p.id, station, ports[0])).toBe(true);
  expect(world.pilotAction(p.id, exit)).toBe(true);
  advance(world);
  if (!p.walk) throw Error('Missing outdoor visit');
  const injured = p.walk.snapshot().health;
  expect(injured).toBeLessThan(100);
  expect(world.pilotAction(p.id, { kind: 'suit', suit: 'expedition' })).toBe(true);
  advance(world, 1);
  expect(p.walk.snapshot().health).toBe(injured);
  expect(world.pilotAction(p.id, { kind: 'suit', suit: 'flight' })).toBe(true);
  p.connected = false;
  expect(world.pilotAction(p.id, board)).toBe(false);
  for (let i = 0; i < world.tickRate * 60 && p.walk.access.away; i++) world.step();
  expect(p.walk.snapshot()).toMatchObject({ mode: 'seated', health: 100, recovered: true });
  expect(world.simulation.stations?.occupancy.get(`${station}/${ports[0]}`)).toBe(p.id);
});

it('holds the shared Haven shutter through reconnect and restores collision after departure', () => {
  const { system, station, ports } = walkingPorts.haven;
  const world = new MultiplayerWorld(system);
  const visitors = ports.map((pad, i) => {
    const pilot = world.addPlayer(`visitor${i}`, `Visitor ${i}`);
    expect(world.simulation.stations?.restorePadLanding(pilot.id, station, pad)).toBe(true);
    expect(world.pilotAction(pilot.id, exit)).toBe(true);
    return pilot;
  });
  advance(world);
  const wings = visitors.map((v) => {
    const wing = v.walk?.site.station?.wing;
    if (!wing) throw Error('Missing clinic');
    return wing;
  });
  const a = visitors[0]?.walk?.access.walker;
  const b = visitors[1]?.walk?.access.walker;
  const [left, right] = wings;
  if (!a || !b || !left || !right) throw Error('Missing visitors');
  a.pose.position.set(
    left.location.x,
    left.front.body.center.y - left.front.body.half.y,
    left.location.z + 2,
  );
  advance(world, 1);
  expect(left.fraction).toBe(1);
  expect(right.fraction).toBe(1);
  expect(right.shutter.center.y).toBeGreaterThan(2);
  expect(
    snapshotSchema.parse(world.snapshot('visitor1', 1e7)).ships.find((s) => s.id === 'visitor1')
      ?.walk?.shutter,
  ).toBe(1);
  const guest = visitors[1];
  if (!guest) throw Error('Missing second pilot');
  b.pose.position.set(right.location.x, a.pose.position.y, right.location.z + 2);
  b.pose.yaw = b.pose.orbit = 0;
  let seq = 0;
  const forward = (seconds: number) => {
    for (let i = 0; i < Math.round(world.tickRate * seconds); i++) {
      expect(
        guest.inputs.accept({
          ...neutralInput(++seq),
          paused: false,
          walk: { ...neutralWalk, forward: 1, run: true },
        }),
      ).toBe(true);
      world.step();
    }
  };
  // The doorway and the legacy attendant field are server-owned.
  expect(guest.inputs.accept({ ...neutralInput(1), walk: { ...neutralWalk, shutter: 1 } })).toBe(
    false,
  );
  expect(
    guest.inputs.accept({ ...neutralInput(1), walk: { ...neutralWalk, attendant: { offset: 0 } } }),
  ).toBe(false);
  forward(0.55);
  a.pose.position.z += 3;
  // The room neutralizes input without releasing the pilot or berth during grace.
  guest.connected = false;
  guest.inputs.clear();
  advance(world, 3);
  expect(left.fraction).toBe(1);
  expect(Math.abs(b.pose.position.z - right.location.z)).toBeLessThan(0.25);
  expect(b.canStand()).toBe(true);
  expect(right.obstacles).not.toContain(right.attendant.body);
  expect(world.pilotAction(guest.id, board)).toBe(false);
  guest.connected = true;
  guest.inputs.clear();
  const resumed = snapshotSchema.parse(world.snapshot(guest.id, 1e7));
  const resumedWalk = resumed.ships.find((s) => s.id === guest.id)?.walk;
  expect(resumedWalk?.actor?.pose.position).toEqual(b.pose.position.toArray());
  expect(resumedWalk?.shutter).toBe(1);
  expect(resumedWalk?.attendant).toBeUndefined();
  expect(resumed.ships.find((s) => s.id === 'visitor0')?.walk?.attendant).toBeUndefined();
  expect(world.simulation.stations?.occupancy.get(`${station}/${ports[1]}`)).toBe(guest.id);
  // Walk off the sill with ordinary movement rather than relocating the pilot.
  forward(1.5);
  expect(b.pose.position.z).toBeLessThan(right.location.z - 4);
  advance(world, 3);
  expect(b.canStand()).toBe(true);
  expect(wings.map((w) => w.fraction)).toEqual([0, 0]);
  expect(right.shutter.center.y).toBeLessThan(1);
});

it.each([
  ['solara', 'solara-orbital', 'port-east'],
  ['vesper', 'vesper-outpost', 'port-west'],
  ['meridian', 'concord-capital-0-spaceport', 'pad-3'],
  ['solara', 'lyra-outpost-0-spaceport', 'pad-1'],
])(
  'preserves new landing access and occupancy through reconnect at %s/%s/%s',
  (system, id, port) => {
    const world = new MultiplayerWorld(system);
    const p = world.addPlayer('pilot', 'Pilot');
    const observer = world.addPlayer('other', 'Observer');
    const stations = world.simulation.stations;
    expect(stations?.restorePadLanding(p.id, id, port)).toBe(true);
    expect(world.pilotAction(p.id, exit)).toBe(true);
    advance(world);
    expect(p.walk?.access.mode).toBe('walking');
    p.connected = false;
    advance(world, 1);
    expect(stations?.restorePadLanding(observer.id, id, port)).toBe(false);
    p.connected = true;
    const actor = snapshotSchema
      .parse(world.snapshot(observer.id, 1e10))
      .ships.find((s) => s.id === p.id)?.walk?.actor;
    expect(actor?.grounded).toBe(true);
    expect(stations?.occupancy.get(`${id}/${port}`)).toBe(p.id);
    expect(world.pilotAction(p.id, board)).toBe(true);
    advance(world);
    expect(p.walk?.access.mode).toBe('seated');
  },
);

it('keeps pilots arriving from different Solara pads relevant in the shared gallery', () => {
  const world = new MultiplayerWorld('solara');
  const pilots = [world.addPlayer('west', 'West'), world.addPlayer('east', 'East')];
  for (const p of pilots) {
    expect(
      world.simulation.stations?.restorePadLanding(p.id, 'solara-orbital', `port-${p.id}`),
    ).toBe(true);
  }
  advance(world, 1);
  for (const p of pilots) {
    const c = p.walk?.site.station?.mantaLifts;
    if (!p.walk || !c) throw Error('Missing lifts');
    // Set up both authority controllers on the same stretch of supported floor,
    // a metre apart. The clients never supply a station-relative position.
    expect(
      p.walk.access.restore({
        x: 130 - c.originX + Math.sign(c.originX) * 0.5,
        z: -60 - c.originZ,
        yaw: 0,
        orbit: 0,
        pitch: 0.23,
      }),
    ).toBe(true);
  }
  advance(world, 1);
  for (const p of pilots) {
    const near = snapshotSchema.parse(world.snapshot(p.id, 3));
    expect(near.ships.filter((s) => s.walk?.actor?.grounded)).toHaveLength(2);
    expect(world.pilotAction(p.id, board)).toBe(false);
    expect(world.simulation.stations?.occupancy.get(`solara-orbital/port-${p.id}`)).toBe(p.id);
  }
});

it('applies mouse displacement once across server substeps and packet gaps', () => {
  const world = new MultiplayerWorld('solara');
  const pilot = world.addPlayer('pilot', 'Pilot');
  land(world, pilot);
  expect(world.pilotAction(pilot.id, exit)).toBe(true);
  advance(world);
  const pose = pilot.walk?.access.walker?.pose;
  if (!pose) throw Error('Missing walker');
  const start = pose.orbit;
  const walk = { ...neutralWalk, aim: true, run: true, lookYaw: 0.17, lookPitch: -0.14 };
  const command = { ...neutralInput(1), paused: false, walk };
  expect(pilot.inputs.accept({ ...command, walk: { ...walk, lookYaw: 4 } })).toBe(false);
  expect(pilot.inputs.accept(command)).toBe(true);
  world.step();
  world.step();
  expect(pose.orbit).toBeCloseTo(start + 0.17, 7);
  expect(pose.aiming).toBe(true);
  const snapshot = snapshotSchema.parse(world.snapshot(pilot.id, 1e10));
  expect(snapshot.ships.find((s) => s.id === pilot.id)?.walk?.actor?.pose.aiming).toBe(true);
  pilot.inputs.accept(neutralInput(2));
  world.step();
  expect(pose.aiming).toBe(false);
});

it('accepts a single press once on authority, cancels stale fire and preserves ammunition after boarding', () => {
  const world = new MultiplayerWorld('solara');
  const pilot = world.addPlayer('pilot', 'Pilot');
  land(world, pilot);
  expect(world.pilotAction(pilot.id, exit)).toBe(true);
  advance(world);
  const send = (seq: number, weapon?: 'fire' | 'reload') =>
    pilot.inputs.accept({
      ...neutralInput(seq),
      paused: false,
      walk: { ...neutralWalk, aim: true, weapon },
    });
  expect(send(1)).toBe(true);
  advance(world, 1);
  expect(send(2, 'fire')).toBe(true);
  expect(send(2, 'fire')).toBe(false);
  advance(world, 1);
  expect(pilot.loadout.pistol.loaded).toBe(11);
  expect(send(3, 'fire')).toBe(true);
  pilot.inputs.accept(neutralInput(4));
  advance(world, 1);
  expect(pilot.loadout.pistol.loaded).toBe(11);
  send(5, 'reload');
  world.step();
  expect(world.pilotAction(pilot.id, board)).toBe(true);
  advance(world);
  expect(pilot.loadout.pistol).toEqual({ loaded: 11, reserve: 48 });
  expect(pilot.walk?.access.arsenal.state).toBe('holstered');
});

it.each(['helios', 'haven'] as const)(
  'checks medical and firearm access on the authority at %s',
  (key) => {
    const { system, station, ports } = walkingPorts[key];
    const world = new MultiplayerWorld(system);
    const owner = world.addPlayer('owner', 'Owner');
    const other = world.addPlayer('guest', 'Guest');
    expect(world.simulation.stations?.restorePadLanding(owner.id, station, ports[0])).toBe(true);
    expect(world.simulation.stations?.restorePadLanding(other.id, station, ports[1])).toBe(true);
    expect(world.pilotAction(owner.id, exit)).toBe(true);
    advance(world);
    const walk = owner.walk;
    const walker = walk?.access.walker;
    const wing = walk?.site.station?.wing;
    const outdoors = walk?.site.outdoors;
    if (!walker || !wing?.shop || !outdoors || !walk) throw Error('Missing shop');
    const send = (seq: number, weapon: NonNullable<typeof neutralWalk.weapon>) =>
      owner.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        walk: { ...neutralWalk, weapon },
      });
    outdoors.pilot.health = 40;
    expect(send(1, 'medshot')).toBe(true);
    expect(send(1, 'medshot')).toBe(false);
    advance(world, 1.1);
    expect(outdoors.pilot.health).toBe(90);
    expect(send(2, 'adrenaline')).toBe(true);
    advance(world, 0.8);
    expect(owner.loadout.inventory.boost).toBeGreaterThan(14);
    owner.connected = false;
    owner.inputs.clear();
    advance(world, 2);
    owner.connected = true;
    const bag = owner.loadout.inventory;
    expect(bag.boost).toBeCloseTo(12.8, 1);
    expect(bag.adrenaline.doses).toBe(2);
    expect(bag.medshot.doses).toBe(2);
    const refill = { kind: 'pilot', op: 'refill' } as const;
    expect(world.pilotAction(owner.id, refill)).toBe(false);
    const p = walker.pose.position;
    const { x, shopX, frontZ } = wing.location;
    const height = wing.front.body.center.y - wing.front.body.half.y;
    p.set(x, height, frontZ + 1.6);
    walker.pose.orbit = 0;
    expect(world.pilotAction(owner.id, refill)).toBe(true);
    expect(bag.medshot.doses).toBe(3);
    expect(bag.adrenaline.doses).toBe(3);
    expect(bag.adrenaline.remaining).toBeGreaterThan(20);
    p.set(shopX, height, frontZ + 1.6);
    expect(walk.access.inventoryAccess).toBe(true);
    expect(send(3, 'carry-scout')).toBe(true);
    advance(world, 1);
    expect(bag.carried.rifle).toBe('scout');
    const snapshot = snapshotSchema.parse(world.snapshot(other.id, 1e10));
    expect(
      snapshot.ships.find((s) => s.id === owner.id)?.walk?.pistol?.inventory.carried.rifle,
    ).toBe('scout');
    // Step away before the queued selection reaches the authority.
    expect(send(4, 'carry-patrol')).toBe(true);
    p.set(shopX, height, wing.location.z + 1);
    world.step();
    expect(bag.carried.pistol).toBe('pistol');
    const { entryX, entryZ } = walk.access.layout;
    p.set(entryX + 100, height, entryZ);
    expect(walk.access.inventoryAccess).toBe(false);
    expect(send(5, 'store-rifle')).toBe(true);
    world.step();
    expect(bag.carried.rifle).toBe('scout');
    bag.grenades.he = 0;
    p.set(shopX, height, frontZ + 1.6);
    expect(send(6, 'restock')).toBe(true);
    world.step();
    expect(bag.grenades.he).toBe(0);
    for (const side of [-1, 1]) {
      bag.grenades.he = 0;
      p.set(shopX + side * 4.5, height, wing.location.z - 5.8);
      expect(send(side === -1 ? 7 : 8, 'restock')).toBe(true);
      world.step();
      expect(bag.grenades.he).toBe(5);
    }
  },
);
