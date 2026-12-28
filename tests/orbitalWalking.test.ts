import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/deck';
import { toBerth, toHub } from '@/engine/characters/eclipseApron';
import { orbitalHalls } from '@/engine/characters/orbitalWalk';
import { ResidentPath } from '@/engine/characters/residentPath';
import { ResidentPopulation } from '@/engine/characters/residentPopulation';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { walkingRoute } from '@/engine/characters/walkingRoutes';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { snapshotSchema } from '@/engine/network/protocol';
import { eclipseDeck, eclipsePads, listeningDome, structuralPod } from '@/engine/stations/eclipse';
import { walkingTrail } from './helpers/walkingTrail';

describe.each(Object.values(orbitalHalls))('$name', ({ site, gate, roomZ, name }) => {
  it('connects the ship to the room, retains the berth during reconnect grace, and allows boarding after walking back', () => {
    const port = walkingPorts[site];
    const world = new MultiplayerWorld(port.system);
    const pilot = world.addPlayer('pilot', 'Pilot');
    const stations = world.simulation.stations;
    expect(stations?.restorePadLanding(pilot.id, port.station, port.ports[0])).toBe(true);
    const action = (op: 'exit' | 'door' | 'board') =>
      world.pilotAction(pilot.id, { kind: 'pilot', op });
    const advance = (seconds: number) => {
      for (let i = 0; i < world.tickRate * seconds; i++) world.step();
    };
    expect(action('exit')).toBe(true);
    advance(8);
    const station = pilot.walk?.site.station;
    const walker = pilot.walk?.access.walker;
    if (!station || !walker) throw Error('Missing walker');
    expect(station.site).toBe(site);
    expect(station.surface).toBe(false);
    const p = walker.pose.position;
    let seq = 0;
    const trail = walkingTrail();
    function travel(returning = false) {
      for (let tick = 0; tick < world.tickRate * (site === 'eclipse' ? 95 : 45); tick++) {
        if (!station || !walker) throw Error('Missing walker');
        if (!returning) trail.record(p);
        const route = returning ? [] : walkingRoute(station, site, p);
        const step = returning ? trail.next(p) : route[0];
        if (!returning && !step) throw Error('Missing route');
        const distance = step ? Math.hypot(step.x - p.x, step.z - p.z) : 0;
        if (!step || (route.length === 1 && distance < 0.24)) {
          pilot.inputs.clear();
          advance(0.5);
          return;
        }
        if (station.door.inReach(p) && station.door.fraction === 0)
          expect(action('door')).toBe(true);
        const heading = Math.atan2(p.x - step.x, p.z - step.z) - walker.pose.orbit;
        const walk = {
          ...neutralWalk,
          forward: step === p ? 0 : Math.cos(heading),
          right: step === p ? 0 : -Math.sin(heading),
          run: distance > 0.6,
        };
        if (!pilot.inputs.accept({ ...neutralInput(++seq), paused: false, walk }))
          throw Error('Rejected input');
        world.step();
      }
      throw Error(`Stopped at ${p.toArray()} returning=${returning}`);
    }
    travel();
    expect(station.room(p)).toBe(name);
    expect(station.sheltered(p)).toBe(true);
    expect(p.z).toBeCloseTo(roomZ, 0);
    expect(p.x).toBeCloseTo(gate, 0);
    expect(action('board')).toBe(false);
    pilot.connected = false;
    pilot.inputs.clear();
    advance(2);
    expect(stations?.occupancy.get(station.id)).toBe(pilot.id);
    pilot.connected = true;
    const restored = snapshotSchema.parse(world.snapshot(pilot.id, 1e7));
    const actor = restored.ships.find((s) => s.id === pilot.id)?.walk?.actor;
    expect(actor?.pose.position).toEqual(p.toArray());
    expect(actor?.body).toBe(port.body);
    expect(actor?.rotating).toBe(false);
    travel(true);
    expect(action('board')).toBe(true);
    advance(8);
    expect(pilot.walk?.access.mode).toBe('seated');
  }, 30000);
  it('uses clear resident patrols and retires the distant workshop shift', () => {
    const deck = new Concourse(site);
    const residents = new ResidentPopulation(deck, null);
    const walker = new CharacterController(deck, dogs['crew-pilot'], gate, roomZ);
    residents.step(0, 1 / 120, walker.pose);
    const rounds = residents.deck;
    expect(rounds.length).toBeGreaterThanOrEqual(3);
    const path = new ResidentPath();
    path.obstacles = deck.obstacles;
    for (const { route } of rounds) expect(path.clear(route.start, route.end), route.id).toBe(true);
  });
});

it('crosses above and beneath the refinery bridge and descends toward the ship', () => {
  const deck = new Concourse('foundry');
  const { gate, roomZ } = orbitalHalls.foundry;
  const walker = new CharacterController(deck, dogs['crew-pilot'], gate, roomZ);
  const p = walker.pose.position;
  function reach(x: number, z: number, guide = false) {
    for (let i = 0; i < 120 * 20; i++) {
      if (Math.hypot(p.x - gate - x, p.z - roomZ - z) < (guide ? 0.65 : 0.15)) return;
      const target = guide ? walkingRoute(deck, 'ship', p)[0] : { x: gate + x, z: roomZ + z };
      if (!target) throw Error('Missing turn');
      const heading = Math.atan2(p.x - target.x, p.z - target.z) - walker.pose.orbit;
      walker.step(
        { ...neutralWalk, forward: Math.cos(heading), right: -Math.sin(heading), run: true },
        1 / 120,
      );
    }
    throw Error(`Blocked at ${p.toArray()} heading to ${x},${z}`);
  }
  reach(0, -29);
  expect(p.y).toBeCloseTo(surveyDeckY);
  reach(0, -10.9);
  reach(-4.2, -10.9);
  reach(-4.2, -22.5);
  reach(3, -22.5);
  expect(p.y).toBeCloseTo(surveyDeckY + 4.5);
  reach(-4.2, -22.5);
  reach(-4.2, -43);
  expect(p.y).toBeCloseTo(surveyDeckY + 4.5);
  reach(0, 0, true);
  expect(p.y).toBeCloseTo(surveyDeckY);
});

it.each([
  ['eclipse', 16, 2],
  ['eclipse', 16, -3],
  ['eclipse', -37, 4],
  ['eclipse', -37, -4],
  ['eclipse', -35, -4.4],
  ['eclipse', -9.6, -4.2],
  ['foundry', -4.2, -28],
] as const)('guides from a side aisle in %s at (%s,%s)', (site, x, z) => {
  const deck = new Concourse(site);
  const { gate, roomZ } = orbitalHalls[site];
  const walker = new CharacterController(
    deck,
    dogs['crew-pilot'],
    gate + x,
    roomZ + z,
    0,
    surveyDeckY,
  );
  const p = walker.pose.position;
  expect(walker.canStand()).toBe(true);
  for (let i = 0; i < 120 * 19; i++) {
    if (deck.room(p) === (deck.site === 'eclipse' ? 'Transfer bridge' : 'Boarding gallery')) return;
    const target = walkingRoute(deck, 'ship', p)[0];
    if (!target) throw Error('Missing turn');
    const heading = Math.atan2(p.x - target.x, p.z - target.z) - walker.pose.orbit;
    walker.step(
      { ...neutralWalk, forward: Math.cos(heading), right: -Math.sin(heading), run: true },
      1 / 120,
    );
  }
  throw Error(`Blocked at ${p.x - gate},${p.z - roomZ}`);
});

it.each(eclipsePads)(
  'walks through the receiver collar, circles the plotter and follows the guide from %s',
  (pad) => {
    const deck = new Concourse('eclipse', 'standard', pad);
    const start = toBerth(pad, -29, 7.5);
    const walker = new CharacterController(
      deck,
      dogs['crew-pilot'],
      start.x,
      start.z,
      0,
      surveyDeckY,
    );
    const p = walker.pose.position;
    function reach(x: number, z: number, guide = false) {
      const target = toBerth(pad, x, z);
      for (let i = 0; i < 120 * (guide ? 57 : 14); i++) {
        if (Math.hypot(p.x - target.x, p.z - target.z) < 0.2) return;
        const next = guide ? walkingRoute(deck, 'eclipse', p)[0] : target;
        if (!next) throw Error('Missing dome guide');
        const a = Math.atan2(p.x - next.x, p.z - next.z) - walker.pose.orbit;
        walker.step(
          { ...neutralWalk, forward: Math.cos(a), right: -Math.sin(a), run: true },
          1 / 120,
        );
        if (!walker.grounded || Math.abs(p.y - surveyDeckY) > 0.001) throw Error('Dome deck lost');
      }
      throw Error(`Blocked at ${JSON.stringify(toHub(pad, p))}`);
    }
    reach(-32, 0);
    reach(-52, 0);
    expect(deck.room(p)).toBe('Receiver passage');
    const { x } = listeningDome;
    reach(x + 10, 0);
    expect(deck.room(p)).toBe('Listening dome');
    for (let i = 1; i <= 12; i++)
      reach(x + 10 * Math.cos((i * Math.PI) / 4), 10 * Math.sin((i * Math.PI) / 4));
    reach(0, eclipseDeck.roomZ, true);
    expect(deck.room(p)).toBe(deck.terminal?.name);
  },
  30000,
);

it.each(eclipsePads)('walks to both structural pod wings and back from %s', (pad) => {
  for (const sign of [-1, 1]) {
    const deck = new Concourse('eclipse', 'standard', pad);
    const start = toBerth(pad, 0, 4.6);
    const walker = new CharacterController(
      deck,
      dogs['crew-pilot'],
      start.x,
      start.z,
      0,
      surveyDeckY,
    );
    const p = walker.pose.position;
    function reach(x: number, z: number, guide = false) {
      const target = toBerth(pad, x, z);
      for (let tick = 0; tick < 120 * 36; tick++) {
        if (Math.hypot(p.x - target.x, p.z - target.z) < 0.2) return;
        const next = guide ? walkingRoute(deck, 'eclipse', p)[0] : target;
        if (!next) throw Error('Missing crossing');
        const a = Math.atan2(p.x - next.x, p.z - next.z) - walker.pose.orbit;
        walker.step(
          { ...neutralWalk, forward: Math.cos(a), right: -Math.sin(a), run: true },
          1 / 120,
        );
      }
      throw Error(`Blocked at ${JSON.stringify(toHub(pad, p))}`);
    }
    const bank = sign === 1 ? 31 : -29;
    reach(0, 7.5);
    reach(bank, 7.5);
    for (const z of [structuralPod.side - 0.8, -structuralPod.side + 0.8]) {
      reach(bank, z);
      expect(deck.room(p)).toBe('Structural pod');
      expect(p.y).toBeCloseTo(surveyDeckY);
    }
    reach(0, eclipseDeck.roomZ, true);
    reach(-28, eclipseDeck.roomZ);
    reach(-28, eclipseDeck.roomZ + 4.5);
    reach(-28, eclipseDeck.roomZ - 4.5);
    expect(p.y).toBeCloseTo(surveyDeckY);
  }
});
