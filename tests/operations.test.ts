import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { capitalConfig, carrier, destroyer } from '@/engine/combat/capital';
import { CombatShip } from '@/engine/combat/combatTypes';
import { AI_CONFIG, PLAYER_SHIP } from '@/engine/combat/config';
import { battleCredit, quote, visit } from '@/engine/fleet/commerce';
import {
  applyFleetRequest,
  applyOwnedShip,
  checkpointShip,
  createFleet,
  type FleetContext,
} from '@/engine/fleet/fleetOperations';
import {
  type FleetCommand,
  type FleetProfile,
  fleetProfileSchema,
} from '@/engine/fleet/fleetTypes';
import { activeShip, fitFor, fitStats } from '@/engine/fleet/shipFit';
import { Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { actionSchema } from '@/engine/network/protocol';
import {
  type Directory,
  directorySchema,
  type Radio,
  type SocialOperation,
} from '@/engine/network/social';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { portPose } from '@/engine/stations/stationGeometry';
import { FleetRepository } from '../server/FleetRepository';

const home: FleetContext = {
  dock: {
    port: 'hangar',
    site: { systemId: 'solara', stationId: 'solara-orbital' },
    trade: 'orbital',
  },
};
const flight = { dock: null, systemId: 'solara' };
const execute = (profile: FleetProfile, command: FleetCommand, context = home) =>
  applyFleetRequest(
    profile,
    { command, revision: profile.revision, requestId: randomUUID() },
    context,
    randomUUID,
  );

it('loads pre-career pilots, enforces cargo constraints and prevents forged trade prices', () => {
  const old = { ...createFleet(randomUUID), career: undefined };
  const p = fleetProfileSchema.parse(old);
  const buy = { kind: 'trade', good: 'circuits', side: 'buy', units: 1 } as const;
  expect(execute(p, buy, flight).ok).toBe(false);
  expect(execute(p, { ...buy, units: 32 }).profile).toEqual(p);
  const paid = execute(p, buy);
  expect(paid.ok).toBe(true);
  const cargo = activeShip(paid.profile);
  expect(fitStats(fitFor(paid.profile, cargo)).mass).toBeCloseTo(
    fitStats(fitFor(p, activeShip(p))).mass + 1,
  );
  expect(execute(paid.profile, { kind: 'cargo', ship: cargo.id, tonnes: 2 }).ok).toBe(false);
  expect(execute(paid.profile, { ...buy, side: 'sell' }).profile.credits).toBeLessThan(p.credits);
  expect(quote('industrial', 'circuits', p.career).sell).toBeGreaterThan(
    quote('orbital', 'circuits', p.career).buy,
  );
  expect(
    actionSchema.safeParse({
      kind: 'fleet',
      request: { requestId: randomUUID(), revision: 0, command: { ...buy, cost: 0 } },
    }).success,
  ).toBe(false);
});

it('requires a real trip and destination berth, and burns the sealed load once', () => {
  const p = createFleet(randomUUID);
  const loaded = execute(p, { kind: 'contract', job: 'courier' }).profile;
  const claim = { kind: 'settle' } as const;
  expect(execute(loaded, claim).ok).toBe(false);
  visit(loaded.career, 'vesper');
  expect(execute(loaded, claim).ok).toBe(false);
  expect(
    execute(loaded, claim, {
      dock: {
        port: 'external',
        site: { systemId: 'vesper', stationId: carrier },
        trade: 'orbital',
      },
    }).ok,
  ).toBe(false);
  const there: FleetContext = {
    dock: { port: 'hangar', trade: 'industrial', site: { systemId: 'vesper', stationId: 'depot' } },
  };
  const paid = execute(loaded, claim, there);
  expect(paid.profile.credits).toBe(p.credits + 1800);
  expect(activeShip(paid.profile).parcel).toBeUndefined();
  expect(paid.profile.career.reputation.accord).toBe(1);
  expect(execute(paid.profile, claim, there).ok).toBe(false);
});

it('respects ore capacity and destroys contracts and inventory just once per loss', () => {
  let p = execute(createFleet(randomUUID), { kind: 'contract', job: 'salvage' }).profile;
  p = execute(p, { kind: 'trade', side: 'buy', good: 'grain', units: 2 }).profile;
  battleCredit(p, 2, undefined, 'solara');
  expect(p.career.contract?.progress).toBe(0);
  p = execute(p, { kind: 'trade', side: 'sell', good: 'grain', units: 1 }).profile;
  battleCredit(p, 2, undefined, 'solara');
  expect(activeShip(p).goods?.ore).toBe(1);
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  applyOwnedShip(sim.player, p);
  sim.damage(sim.player, 5000);
  for (let i = 0; i < 2; i++) checkpointShip(p, sim.player, null);
  expect(activeShip(p).goods).toBeUndefined();
  expect(p.career).toMatchObject({ losses: 1, contract: null, history: [{ result: 'lost' }] });
});

it('uses actual guns, command-driven wing pilots and a single victory before anchoring', () => {
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  const p = execute(createFleet(randomUUID), { kind: 'wing', pilot: 'miso' }).profile;
  applyOwnedShip(sim.player, p);
  sim.player.controller.setFlightMode('combat');
  expect(sim.fleet.start(sim, sim.player, 8)).toBe(false);
  expect(sim.fleet.start(sim, sim.player, 5)).toBe(true);
  expect(sim.fleet.start(sim, sim.player, 2)).toBe(false);
  sim.cycleTarget();
  expect(sim.targetId).toBe(destroyer);
  const command = { flight: createFlightInput(), fire: true };
  sim.step(command, 1 / 120);
  expect(sim.ships.get('wing-player')?.config.name).toBe('Miso');
  expect(sim.projectiles.some((s) => s.owner === carrier)).toBe(true);
  sim.player.order = 'regroup';
  sim.step(command, 1 / 120);
  expect(sim.ships.get('wing-player')?.targetId).toBeNull();
  for (let i = 0; i < 120 * 50 && sim.fleet.active; i++) sim.step(command, 1 / 120);
  expect(sim.player.battleResult).toMatch(/strike|won/);
  expect(sim.ships.has(destroyer)).toBe(false);
  sim.player.battleResult = undefined;
  for (let i = 0; i < 120 * 5; i++) sim.step(command, 1 / 120);
  expect(sim.player.battleResult).toBeUndefined();
  expect(sim.ships.get(carrier)?.stationary).toBe(true);
});
it('hits the dorsal guns through depleted shields, then fails the defense on loss of the carrier', () => {
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  sim.player.controller.setFlightMode('combat');
  sim.fleet.start(sim, sim.player, 3);
  const command = { flight: createFlightInput(), fire: false };
  sim.step(command, 1 / 120);
  const target = sim.ships.get(destroyer),
    ally = sim.ships.get(carrier);
  if (!target || !ally) throw new Error('Missing fleet');
  const dorsal = target.position.clone().add(new Vector3(0, 49, 0));
  sim.damage(target, 800, 'player', dorsal);
  expect(target.sections).toEqual({ battery: 0, drive: 100, generator: 100 });
  sim.damage(ally, 5000, destroyer);
  sim.step(command, 1 / 120);
  expect(sim.player.battleResult).toBe('lost');
  expect(sim.ships.size).toBe(1);
});
it('recovers two pilots on separate decks and releases only the departing pilot’s berth', () => {
  const world = new MultiplayerWorld('solara');
  const pilots = [world.addPlayer('a', 'Alpha'), world.addPlayer('b', 'Bravo')];
  const waiting = world.addPlayer('c', 'Charlie');
  const sim = world.simulation;
  const station = sim.stations;
  const cv = new CombatShip(carrier, 'player', capitalConfig(carrier));
  const position = waiting.ship.position.clone().add(new Vector3(700, 120, 0));
  cv.controller.lockPose(position, waiting.ship.orientation);
  cv.sync();
  sim.ships.set(cv.id, cv);
  expect(station?.facility(carrier)).toBeUndefined();
  cv.stationary = true;
  const facility = station?.facility(carrier);
  if (!station || !facility) throw new Error('Missing recovery carrier');
  for (const [index, pilot] of pilots.entries()) {
    const port = facility.ports[index];
    if (!port) throw new Error('Missing recovery deck');
    const pose = portPose(world.system, facility, port);
    pilot.ship.controller.relocate(pose.approach, pose.orientation);
    pilot.ship.sync();
    expect(station.request(pilot.id, carrier)).toBeNull();
    expect(station.state(pilot.id).portId).toBe(port.id);
  }
  expect(station.request(waiting.id, carrier)).toMatch(/occupied/);
  const command = { flight: createFlightInput(), fire: false };
  for (let i = 0; i < 120 * 20; i++) sim.step(command, 1 / 120);
  for (const pilot of pilots) expect(station.state(pilot.id).phase).toBe('docked');
  world.removePlayer('a');
  expect(station.occupancy.size).toBe(1);
  expect(station.state('b').phase).toBe('docked');
});
it('guards squad roles, invitation scope, private channels and stale revisions', () => {
  const db = new FleetRepository(':memory:');
  const join = (scope: string) => {
    const { seat, profile } = db.open(randomUUID());
    const messages: Radio[] = [];
    let directory: Directory | undefined;
    const id = db.social.connect(seat.owner, profile.career, {
      ship: seat.session,
      system: 'solara',
      scope,
      send: (m) => {
        if ('me' in m) directory = directorySchema.parse(m);
        else messages.push(m);
      },
    });
    const state = () => {
      if (!directory) throw new Error('No directory');
      return directory;
    };
    const act = (request: SocialOperation, revision = state().revision) =>
      db.coordinate(seat, id, { kind: 'social', request, revision }, []);
    return { id, state, act, messages };
  };
  try {
    const a = join('main'),
      b = join('main'),
      c = join('test'),
      d = join('main');
    a.act({ op: 'create', tag: 'SOL', name: 'Solar' });
    expect(() => a.act({ op: 'invite', target: c.id })).toThrow();
    expect(() => a.act({ op: 'invite', target: b.id }, 0)).toThrow();
    a.act({ op: 'invite', target: b.id });
    b.act({ op: 'respond', target: b.state().invites[0]?.id ?? '', accept: true });
    expect(() => b.act({ op: 'rank', target: a.id, role: 'pilot' })).toThrow();
    a.act({ op: 'rank', target: b.id, role: 'officer' });
    expect(() => b.act({ op: 'rank', target: a.id, role: 'commander' })).toThrow();
    b.act({ op: 'send', channel: 'squad', text: 'Form up' });
    expect(a.messages[0]?.text).toBe('Form up');
    expect(d.messages).toHaveLength(0);
    b.act({ op: 'policy', policy: 'contacts' });
    expect(() => a.act({ op: 'send', channel: 'direct', target: b.id, text: 'Hi' })).toThrow();
    b.act({ op: 'contact', target: a.id, add: true });
    a.act({ op: 'send', channel: 'direct', target: b.id, text: 'Hi' });
    expect(b.messages.at(-1)?.text).toBe('Hi');
    expect(c.state().pilots).toHaveLength(1);
  } finally {
    db.close();
  }
});

it('reserves one medical evacuation per victory, with a deck pickup and a permanent handoff', () => {
  const p = createFleet(randomUUID);
  const deck: FleetContext = {
    dock: { port: 'external', site: { systemId: 'solara', stationId: carrier }, trade: 'orbital' },
  };
  const offer = { kind: 'contract', job: 'rescue' } as const;
  expect(execute(p, offer, deck).ok).toBe(false);
  battleCredit(p, 0, 'won', 'solara');
  expect(execute(p, offer, home).ok).toBe(false);
  const loaded = execute(p, offer, deck);
  expect(loaded.ok).toBe(true);
  const aboard = loaded.profile;
  expect(fleetProfileSchema.safeParse(aboard).success).toBe(true);
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  applyOwnedShip(sim.player, aboard);
  checkpointShip(aboard, sim.player, deck.dock?.site ?? null);
  expect(activeShip(aboard).site).toBeNull();
  expect(aboard.career.contract?.progress).toBe(0);
  checkpointShip(aboard, sim.player, home.dock?.site ?? null);
  expect(aboard.career.contract?.progress).toBe(1);
  expect(execute(aboard, { kind: 'settle' }, deck).ok).toBe(false);
  const paid = execute(aboard, { kind: 'settle' });
  expect(paid.ok).toBe(true);
  expect(activeShip(paid.profile).parcel).toBeUndefined();
  expect(execute(paid.profile, offer, deck).ok).toBe(false);
});

it('skips squadmates during a PvP lock and prevents direct friendly gun damage', () => {
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  sim.pvp = true;
  sim.player.squad = 'shared';
  sim.player.controller.setFlightMode('combat');
  const other = new CombatShip('other', 'player', PLAYER_SHIP);
  other.controller.relocate(new Vector3(0, 0, -80), sim.player.orientation);
  other.controller.setFlightMode('combat');
  other.sync();
  other.squad = sim.player.squad;
  sim.ships.set(other.id, other);
  sim.targetAhead();
  expect(sim.targetId).toBeNull();
  const cmd = { flight: createFlightInput(), fire: true };
  for (let i = 0; i < 60; i++) sim.step(cmd, 1 / 120);
  expect(other.health.shields).toBe(other.config.defense.shields);
  other.squad = null;
  sim.targetAhead();
  expect(sim.targetId).toBe(other.id);
  for (let i = 0; i < 60; i++) sim.step(cmd, 1 / 120);
  expect(other.health.shields).toBeLessThan(other.config.defense.shields);
});
