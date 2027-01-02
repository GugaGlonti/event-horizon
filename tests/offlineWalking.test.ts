import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standard } from '@/engine/characters/appearance';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { surveyDeckY } from '@/engine/characters/deck';
import { BankWalk, bank, bankFrame, landingFrame } from '@/engine/characters/fieldWalk';
import { orbitalHalls } from '@/engine/characters/orbitalWalk';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { FLAK_CAPACITY, MISSILE_CAPACITY } from '@/engine/fleet/definitions';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { activeShip } from '@/engine/fleet/shipFit';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { terrainNormal } from '@/engine/planetary/terrain';
import { offlineFleetKey, PilotFleet } from '@/features/fleet/PilotFleet';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

describe('Solo Main pilot', () => {
  let session: FlightSession;
  let detach = () => {};
  let record: string | null;
  const launch = (system = 'solara') => {
    detach();
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
    useCombatStore.setState(useCombatStore.getInitialState(), true);
    session = new FlightSession(undefined, undefined, system, 0, true);
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    if (session.visit) session.visit.rig = 'ready';
    return session.visit;
  };
  const advance = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) session.advance(0.1);
  };
  const press = (code: string) =>
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }));
  beforeEach(() => {
    record = null;
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key === offlineFleetKey ? record : null),
      setItem: (key: string, value: string) => {
        if (key === offlineFleetKey) record = value;
      },
    });
  });
  afterEach(() => {
    detach();
    detach = () => {};
    vi.unstubAllGlobals();
  });
  it('migrates a pistol-only save once and leaves the next reader’s record unchanged', () => {
    const ammo = { loaded: 3, reserve: 17 };
    record = JSON.stringify({ ...createFleet(() => crypto.randomUUID()), ammo });
    const first = new PilotFleet(true, true);
    expect(first.loadout).toMatchObject({
      selected: 'pistol',
      pistol: ammo,
      rifle: { loaded: 5, reserve: 25 },
    });
    const migrated = record;
    expect(JSON.parse(migrated)).not.toHaveProperty('ammo');
    const second = new PilotFleet(true, true);
    expect(second.loadout).toEqual(first.loadout);
    expect(record).toBe(migrated);
    first.checkpoint(() => {});
    expect(first.storageAvailable).toBe(true);
  });

  it('keeps both 15.4 magazines and the last selection when issuing the harness', () => {
    const loadout = {
      selected: 'rifle',
      pistol: { loaded: 4, reserve: 12 },
      rifle: { loaded: 1, reserve: 9 },
    };
    record = JSON.stringify({ ...createFleet(() => crypto.randomUUID()), loadout });
    const first = new PilotFleet(true, true);
    expect(first.loadout).toMatchObject({
      ...loadout,
      inventory: {
        carried: { pistol: 'pistol', rifle: 'rifle' },
        scout: 12,
        patrol: 16,
        medshot: { doses: 3 },
        adrenaline: { doses: 3 },
      },
    });
    const migrated = record;
    expect(new PilotFleet(true, true).loadout).toEqual(first.loadout);
    expect(record).toBe(migrated);
  });

  it('15.7 restores a partial Spectre and Lancer from a 15.6 pilot exactly once', () => {
    const inventory = {
      carried: { pistol: 'patrol', rifle: 'scout' },
      patrol: 9,
      scout: 3,
      cooldowns: { pistol: 0, rifle: 0, patrol: 0.14, scout: 0.87, melee: 0 },
      medshot: { doses: 2, remaining: 8 },
      adrenaline: { doses: 1, remaining: 20 },
      boost: 5,
    };
    const loadout = {
      selected: 'rifle',
      inventory,
      pistol: { loaded: 1, reserve: 2 },
      rifle: { loaded: 4, reserve: 8 },
    };
    record = JSON.stringify({ ...createFleet(() => crypto.randomUUID()), loadout });
    const fleet = new PilotFleet(true, true);
    expect(fleet.loadout).toMatchObject(loadout);
    expect(fleet.loadout.inventory.grenades).toEqual({
      he: 5,
      fire: 3,
      emp: 3,
      smoke: 3,
      gravity: 2,
      flash: 3,
    });
    fleet.loadout.inventory.grenades.smoke = 0;
    fleet.loadout.inventory.throwable = 'smoke';
    fleet.loadout.inventory.vulcan = 31;
    fleet.checkpoint(() => {});
    expect(new PilotFleet(true, true).loadout).toEqual(fleet.loadout);
  });

  function visitSurvey() {
    launch();
    const world = session.exploration.world;
    const body = world.definition.bodies.find((b) => b.id === 'pelagos');
    const zone = body?.landingZones?.find((z) => z.id === 'pelagos-survey');
    if (!body || !zone) throw Error('Missing survey site');
    const up = surfaceDirection(zone.latitude, zone.longitude);
    const frame = landingFrame(body, up.toArray(), tangentFrame(terrainNormal(body, up)).toArray());
    if (!frame) throw Error('Missing landing');
    expect(new BankWalk(body, frame, world).place(world, session.combat.simulation)).toBe(true);
    advance(0.2);
    const visit = session.visit;
    const actor = visit?.access.encounter?.actors[0];
    if (!actor || !visit) throw Error('Missing Main patrol');
    visit.rig = 'ready';
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(visit.access.mode).toBe('walking');
    return { visit, actor };
  }
  it('walks an armed patrol over Main survey terrain in the live walking frame', () => {
    const { visit } = visitSurvey();
    const encounter = visit.access.encounter;
    if (!encounter) throw Error('Missing Main survey encounter');
    encounter.clear(visit.access.arsenal);
    const patrol = [
      { x: 12, z: -8 },
      { x: 12, z: -19 },
    ];
    const guard = encounter.spawn({
      family: 'reptile',
      weapon: 'vulcan',
      x: 12,
      z: -8,
      yaw: 0,
      difficulty: 1,
      seed: 1,
      patrol,
    });
    advance(7);
    expect(guard.z).toBeLessThan(-11);
    expect(guard.gun.drawn).toBe(true);
    expect(guard.walker.grounded && guard.walker.canStand()).toBe(true);
    expect(Number.isFinite(guard.pose.incline + guard.pose.bank + guard.pose.barrelFloor)).toBe(
      true,
    );
  });
  it('runs a raven attack pass through the normal Main survey encounter', () => {
    const { visit } = visitSurvey();
    const encounter = visit.access.encounter;
    const player = visit.access.walker?.pose.position;
    if (!encounter || !player) throw Error('Missing Main walker');
    encounter.clear(visit.access.arsenal);
    encounter.victim.hp = 100;
    const bird = encounter.spawn({
      x: player.x + 17,
      z: player.z + 6,
      yaw: Math.atan2(17, 6),
      seed: 1,
      difficulty: 0.6,
      family: 'bird',
      weapon: 'pistol',
    });
    advance(3);
    expect(bird.flight?.phase).toBe('Fly');
    expect(bird.flight?.airShots).toBeGreaterThan(0);
    advance(4);
    expect(bird.flight?.phase).toBe('Grounded');
    expect(bird.walker.canStand()).toBe(true);
  });
  it('encounters the Pelagos Survey patrol on a normal Main field visit without a chapter', () => {
    const { visit, actor } = visitSurvey();
    expect(actor.orders.family).toBe('dog');
    expect(visit.access.encounter?.boards).toEqual([]);
    visit.keys.setAim(true);
    advance(0.7);
    visit.keys.trigger();
    advance(0.25);
    expect(actor.gun.time).toBeGreaterThan(0.9);
    expect(actor.state).not.toBe('Patrol');
  });
  function landInField() {
    launch();
    const world = session.exploration.world;
    const body = world.definition.bodies.find((b) => b.id === 'pelagos');
    if (!body) throw new Error('Missing planet');
    const frame = bankFrame(body);
    frame.rotation = tangentFrame(terrainNormal(body, frame.up), 0.81);
    const start = new BankWalk(body, frame, world);
    expect(start.place(world, session.combat.simulation)).toBe(true);
    advance(0.2);
    const visit = session.visit;
    if (!visit?.field) throw new Error('Missing field visit');
    visit.rig = 'ready';
    return { visit, frame, body };
  }

  it('carries both magazines and the last weapon from dry terrain to a second landing and a restored visit', () => {
    const { visit, body } = landInField();
    expect(session.requestAccess()).toBe(true);
    advance(8);
    visit.keys.setAim(true);
    advance(0.7);
    visit.keys.trigger();
    advance(0.4);
    expect(visit.access.arsenal.ammo.loaded).toBe(11);
    visit.keys.releaseTrigger(false);
    visit.keys.select('rifle');
    advance(1.6);
    visit.keys.setAim(true);
    advance(0.5);
    visit.keys.trigger();
    advance(0.2);
    const expected = {
      inventory: visit.access.arsenal.loadout.inventory,
      selected: 'rifle',
      pistol: { loaded: 11, reserve: 48 },
      rifle: { loaded: 4, reserve: 25 },
    };
    expect(visit.access.arsenal.loadout).toEqual(expected);
    expect(session.requestAccess()).toBe(true);
    expect(visit.access.arsenal.state).toBe('holstered');
    advance(8);
    session.contextAction();
    advance(1);
    const world = session.exploration.world;
    const up = surfaceDirection(bank.latitude, bank.longitude + 35 / body.radius);
    const site = landingFrame(body, up.toArray(), tangentFrame(terrainNormal(body, up)).toArray());
    if (!site) throw Error('missing second landing site');
    expect(new BankWalk(body, site, world).place(world, session.combat.simulation)).toBe(true);
    advance(0.3);
    const next = session.visit;
    if (!next) throw Error('missing second visit');
    expect(next).not.toBe(visit);
    next.rig = 'ready';
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(next.access.arsenal.loadout).toEqual(expected);
    const restored = launch();
    expect(restored?.access.arsenal.loadout).toEqual(expected);
    expect(restored?.access.arsenal.state).toBe('holstered');
  });

  describe.each(Object.values(boardingLayouts))('$name boarding', (layout) => {
    function systemFor(berth?: string) {
      return Object.values(walkingPorts).find((p) => p.station === berth)?.system ?? 'solara';
    }
    function start(berth?: string) {
      const fleet = createFleet(() => crypto.randomUUID(), layout.model);
      if (berth) activeShip(fleet).site = { systemId: systemFor(berth), stationId: berth };
      record = JSON.stringify(fleet);
      launch(systemFor(berth));
      if (!berth) {
        const world = session.exploration.world;
        const body = world.definition.bodies.find((b) => b.id === 'pelagos');
        if (!body) throw new Error('Missing terrain');
        const field = new BankWalk(body, bankFrame(body), world, undefined, layout);
        expect(field.place(world, session.combat.simulation)).toBe(true);
      }
      advance(0.2);
      const visit = session.visit;
      if (!visit) throw new Error('No walkable visit');
      visit.rig = 'ready';
      expect(visit.access.layout).toBe(layout);
      expect(visit.access.shipId).toBe(fleet.activeId);
      return visit;
    }
    it.each([
      'solara-orbital',
      'kharon-orbital',
      'nivalis-orbital',
      'pelagos-capital-0-spaceport',
      undefined,
    ])('exits, restores, boards and takes off at %s', (station) => {
      const visit = start(station);
      const origin = session.controller.surface.anchor;
      expect(session.requestAccess(), session.boardingBlocker || visit.access.blocked).toBe(true);
      advance(8);
      expect(visit.access.mode).toBe('walking');
      expect(visit.access.walker?.pose.position).toMatchObject({
        x: layout.entryX,
        z: layout.entryZ,
      });
      expect(visit.access.inReach).toBe(true);
      expect(visit.select()).toBeNull();
      const saved = launch(systemFor(station));
      if (!saved) throw new Error('Missing walk restore');
      expect(saved.access.layout).toBe(layout);
      expect(saved.access.shipId).toBe(visit.access.shipId);
      expect(saved.access.mode).toBe('walking');
      // Leave the full boarding area, then approach facing the other way.
      // The Silver Run tree stands directly ahead of the nose exits.
      const lateral = layout.entryZ < -4;
      const walkTicks = layout.model === 'peregrine' ? 560 : lateral ? 625 : 410;
      const walk = (forward: number) => {
        for (let tick = 0; tick < walkTicks; tick++)
          saved.access.tick(1 / 120, {
            ...neutralWalk,
            ...(lateral ? { right: forward } : { forward }),
          });
        advance(0.3);
      };
      walk(-1);
      expect(saved.access.distance).toBeGreaterThan(1.7);
      expect(session.requestAccess()).toBe(false);
      walk(1);
      expect(saved.access.inReach).toBe(true);
      expect(saved.select()).toBeNull();
      expect(session.controller.surface.anchor).toEqual(origin);
      expect(session.requestAccess(), saved.access.blocked).toBe(true);
      advance(8);
      expect(saved.access.mode).toBe('seated');
      expect(session.combat.simulation.player.config.fit?.model).toBe(layout.model);
      session.contextAction();
      advance(0.2);
      expect(session.controller.surface.phase).toBe('taking-off');
    });
  });
  it('repairs, refuels and rearms the active ship on Reset flight and saves the result', () => {
    launch();
    const player = session.combat.simulation.player;
    const credits = session.fleet.getSnapshot().profile?.credits;
    player.health.hull *= 0.5;
    player.health.shields *= 0.25;
    player.missiles = 0;
    player.flak = 2;
    session.controller.setFuel(0);
    press('Escape');
    expect(useFlightStore.getState().pauseMenuOpen).toBe(true);
    session.reset();

    const ammo = { missiles: MISSILE_CAPACITY, flak: FLAK_CAPACITY };
    const checkShip = () => {
      const ship = session.combat.simulation.player;
      expect(ship.controller.fuelFraction).toBe(1);
      expect(ship.health.hull).toBe(ship.config.defense.hull);
      expect(ship.health.shields).toBeCloseTo(ship.config.defense.shields * 0.25);
      expect(ship).toMatchObject(ammo);
    };
    checkShip();
    expect(useFlightStore.getState().telemetry.fuel).toBe(1);
    expect(useCombatStore.getState().readout).toMatchObject({
      hull: 1,
      shields: 0.25,
      systems: ammo,
    });
    const profile = session.fleet.getSnapshot().profile;
    if (!profile) throw new Error('Missing Main fleet');
    expect(profile.credits).toBe(credits);
    expect(activeShip(profile)).toMatchObject({ hull: 1, fuel: 1, shields: 0.25, ...ammo });
    expect(profile.equipment.some((part) => part.condition < 100)).toBe(true);
    launch();
    checkShip();
  });

  it('keeps emergency fuel and ammunition limits when respawning without insurance funds', () => {
    const fleet = createFleet(() => crypto.randomUUID());
    fleet.credits = 0;
    record = JSON.stringify(fleet);
    launch();
    session.combat.simulation.player.health.hull = 0;
    advance(6);
    session.reset();
    expect(session.combat.simulation.player.health.destroyed).toBe(true);
    session.respawn();
    expect(session.combat.simulation.player.health.destroyed).toBe(false);
    expect(session.controller.fuelFraction).toBe(0.55);
    expect(session.combat.simulation.player).toMatchObject({ missiles: 2, flak: 4 });
  });

  it('switches boarding paths on retrieval and locks the active hull during an excursion', () => {
    const fleet = createFleet(() => crypto.randomUUID(), 'peregrine', 250000);
    activeShip(fleet).site = { systemId: 'solara', stationId: 'solara-orbital' };
    record = JSON.stringify(fleet);
    const starter = launch();
    expect(starter?.access.layout.model).toBe('peregrine');
    expect(session.fleetCommand({ kind: 'buy-ship', model: 'nomad' })).toBe(true);
    const ship = session.fleet.getSnapshot().profile?.ships.find((s) => s.model === 'nomad');
    if (!ship) throw new Error('Missing Nomad');
    expect(session.fleetCommand({ kind: 'retrieve', ship: ship.id })).toBe(true);
    const visit = session.visit;
    if (!visit) throw new Error('Lost berth after retrieval');
    expect(visit.access.layout).toBe(boardingLayouts.nomad);
    expect(session.fleet.parked?.shipId).toBe(ship.id);
    const prior = record;
    expect(new PilotFleet(true, true).parked).toMatchObject({
      model: 'nomad',
      shipId: ship.id,
      anchor: null,
    });
    expect(record).toBe(prior);
    visit.rig = 'ready';
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(session.fleetCommand({ kind: 'retrieve', ship: fleet.activeId })).toBe(false);
    expect(visit.access.mode).toBe('walking');
    visit.keys.select('carry-patrol');
    advance(0.7);
    visit.keys.trigger();
    advance(0.3);
    visit.keys.releaseTrigger(false);
    visit.keys.select('store-rifle');
    advance(0.2);
    visit.keys.select('adrenaline');
    advance(1);
    expect(visit.access.arsenal.loaded).toBe(15);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(session.fleetCommand({ kind: 'retrieve', ship: fleet.activeId })).toBe(true);
    const expected = {
      carried: { pistol: 'patrol', rifle: null },
      patrol: 15,
      adrenaline: { doses: 2 },
    };
    expect(session.visit?.access.arsenal.bag).toMatchObject(expected);
    expect(session.fleet.storageAvailable).toBe(true);
    expect(new PilotFleet(true, true).loadout.inventory).toMatchObject(expected);
    expect(session.visit?.access.layout).toBe(boardingLayouts.peregrine);
    expect(session.visit?.access.mode).toBe('seated');
  });
  function landOnLyra() {
    launch();
    session.exploration.openMap('local');
    session.goToMapDestination('solara', 'lyra');
    for (let i = 0; i < 2000 && session.autopilotActive; i++) advance(0.1);
    advance(0.2);
    expect(session.controller.surface.phase, JSON.stringify(session.autopilotRoute)).toBe('landed');
    const visit = session.visit;
    if (!visit?.field) throw new Error('No field on Lyra');
    expect(visit.field.body.id).toBe('lyra');
    visit.rig = 'ready';
    return { visit, field: visit.field };
  }

  it('reports the seal only outside and clears exposure when the pilot restores protection', () => {
    landOnLyra();
    expect(session.equipSuit('expedition')).toBe(true);
    advance(0.2);
    expect(session.speech.helmet).toBe(false);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(session.speech.helmet).toBe(true);
    expect(session.comms.notice()?.kind).toBe('suit');
    expect(session.equipSuit('flight')).toBe(true);
    advance(0.2);
    expect(session.speech.helmet).toBe(false);
    expect(session.comms.notice()?.text).toMatch(/exposure/);
    expect(session.equipSuit('pressure')).toBe(true);
    advance(0.2);
    expect(session.speech.helmet).toBe(true);
    expect(session.comms.notice()?.kind).toBe('warning');
    expect(session.equipSuit('expedition')).toBe(true);
    advance(0.2);
    expect(session.comms.notice()).toBeNull();
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(session.speech.helmet).toBe(false);
  });

  it('exposes a pilot on foot, saves partial health and restores health only on boarding', () => {
    const { visit, field } = landOnLyra();
    expect(field.pilot.suit).toBe('flight');
    advance(1);
    expect(field.pilot.health).toBe(100);
    expect(session.requestAccess()).toBe(true);
    expect(session.equipSuit('thermal')).toBe(false);
    advance(8);
    expect(visit.access.mode).toBe('walking');
    const before = field.pilot.health;
    advance(1);
    expect(field.pilot.health).toBeCloseTo(before - 12);
    expect(session.equipSuit('pressure')).toBe(true);
    advance(1);
    expect(field.pilot.health).toBeCloseTo(before - 14);
    expect(session.equipSuit('thermal')).toBe(true);
    advance(1);
    expect(field.pilot.health).toBeCloseTo(before - 24);
    expect(session.equipSuit('expedition')).toBe(true);
    const resumed = launch();
    if (!resumed?.field) throw new Error('Missing resumed visit');
    advance(1);
    expect(resumed.field.pilot.suit).toBe('expedition');
    expect(resumed.field.pilot.health).toBeCloseTo(before - 24);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(resumed.access.mode).toBe('seated');
    expect(resumed.field.pilot.health).toBe(100);
  });

  it('preserves automatic protection for legacy walks and recovers at the original landing', () => {
    const { visit } = landOnLyra();
    const anchor = session.controller.surface.anchor;
    expect(session.equipSuit('expedition')).toBe(true);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    for (let i = 0; i < 1200; i++)
      visit.access.tick(1 / 120, { ...neutralWalk, right: -1, run: true });
    expect(visit.field?.roaming).toBe(true);
    detach();
    detach = () => {};
    const legacy = JSON.parse(record ?? '{}');
    delete legacy.surfaceSuit;
    delete legacy.parked.pilotHealth;
    record = JSON.stringify(legacy);
    const restored = launch();
    if (!restored?.field) throw new Error('Missing legacy walk');
    advance(1);
    expect(restored.field.pilot.suit).toBe('expedition');
    expect(restored.field.pilot.health).toBe(100);
    restored.access.tick(1 / 120, { ...neutralWalk, jump: true });
    expect(session.equipSuit('flight')).toBe(false);
    advance(6);
    expect(session.equipSuit('flight')).toBe(true);
    advance(9);
    expect(restored.access.mode).toBe('seated');
    expect(restored.field.roaming).toBe(false);
    expect(restored.field.pilot.health).toBe(100);
    expect(restored.message).toMatch(/incapacitated/);
    expect(session.controller.surface.anchor).toEqual(anchor);
    expect(session.fleet.parked?.anchor).toBeNull();
    expect(session.equipSuit('expedition')).toBe(true);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(restored.access.mode).toBe('walking');
  });

  it('keeps the Rime concourse sheltered while the open pad is cold', () => {
    const site = walkingPorts.rime;
    launch(site.system);
    const sim = session.combat.simulation;
    expect(sim.stations?.restorePadLanding(sim.player.id, site.station, site.ports[0])).toBe(true);
    advance(0.2);
    const visit = session.visit;
    if (!visit?.outdoors) throw new Error('Missing port');
    visit.rig = 'ready';
    expect(visit.outdoors.conditions?.thermal).toBe('cold');
    expect(session.requestAccess()).toBe(true);
    advance(9);
    expect(visit.sheltered).toBe(false);
    expect(visit.outdoors.pilot.health).toBeLessThan(100);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(
      visit.access.restore({ x: 18, z: -4.6, yaw: -Math.PI / 2, orbit: Math.PI, pitch: 0.23 }),
    ).toBe(true);
    expect(visit.sheltered).toBe(true);
    advance(2);
    expect(visit.outdoors.pilot.health).toBe(100);
  });

  it('walks kilometres on Lyra after autopilot landing, reloads and returns to the parked ship', () => {
    const { visit, field } = landOnLyra();
    expect(session.equipSuit('expedition')).toBe(true);
    expect(field.conditions).toMatchObject({ air: 'vacuum', thermal: 'cold' });
    expect(session.fleetContext.dock).toBeNull();
    visit.rig = 'ready';
    expect(session.requestAccess(), session.boardingBlocker).toBe(true);
    advance(8);
    expect(visit.access.mode).toBe('walking');
    const anchor = session.controller.surface.anchor;
    // Angle the camera slightly to pass between the two moraine fields.
    for (let i = 0; i < 7; i++)
      visit.access.tick(1 / 120, { ...neutralWalk, orbit: (-0.09 * 120) / (2.35 * 7) });
    const run = { ...neutralWalk, right: -1, forward: -1, run: true };
    const travel = (access: typeof visit.access, reached: () => boolean, home?: BankWalk) => {
      for (let i = 0; i < 640 * 120; i++) {
        // Correct for drift around rocks when the ship is nearby again.
        const pose = access.walker?.pose;
        if (home && pose && access.distance < 350) {
          const angle = pose.orbit - home.exitBearing(pose.position);
          run.right = Math.sin(angle);
          run.forward = Math.cos(angle);
        }
        access.tick(1 / 120, run);
        if (i % 12 === 0 && reached()) break;
      }
      advance(0.5);
    };
    travel(visit.access, () => visit.access.distance > 2100);
    const distance = visit.access.distance;
    expect(distance).toBeGreaterThan(2100);
    expect(session.viewerPosition.distanceTo(session.position)).toBeGreaterThan(2000);
    expect(session.renderViewer.length()).toBeLessThan(900);
    expect(session.requestAccess()).toBe(false);
    detach();
    detach = () => {};
    const saved = session.fleet.parked;
    if (saved?.version !== 2) throw new Error('Missing terrain endpoint');
    expect(saved.walkingFrame).toBeDefined();
    const resumed = launch();
    if (!resumed?.field) throw new Error('Missing restored field');
    advance(0.2);
    expect(resumed.field.body.id).toBe('lyra');
    expect(resumed.field.pilot.suit).toBe('expedition');
    expect(resumed.field.conditions).toMatchObject({
      air: 'vacuum',
      thermal: 'cold',
    });
    expect(resumed.access.mode).toBe('walking');
    expect(resumed.access.distance).toBeCloseTo(distance, 5);
    expect(session.viewerSky.solarElevation).not.toBe(session.planetaryReadout.solarElevation);
    expect(session.controller.surface.anchor).toEqual(anchor);
    expect(session.viewerPosition.distanceTo(session.position)).toBeGreaterThan(2000);
    run.right = 1;
    run.forward = 1;
    travel(resumed.access, () => resumed.access.distance < 1, resumed.field);
    expect(resumed.access.inReach).toBe(true);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(resumed.access.mode).toBe('seated');
    expect(session.controller.surface.anchor).toEqual(anchor);
    session.contextAction();
    advance(0.2);
    expect(session.controller.surface.phase).toBe('taking-off');
  }, 15000);

  it('exits on open ground, follows rotation, resumes on foot and boards without a pad', () => {
    const { visit, frame, body } = landInField();
    const initial = visit.field?.conditions;
    advance(0.2);
    expect(visit.field?.conditions).toBeDefined();
    expect(visit.field?.conditions).not.toBe(initial);
    const id = visit.access.shipId;
    expect(session.fleetContext.dock).toBeNull();
    expect(session.combat.simulation.stations?.leases.size).toBe(0);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(visit.access.mode).toBe('walking');
    expect(session.shipAction({ kind: 'takeoff' })).toBe(false);
    const world = session.exploration.world;
    const center = world.positions.get(body.id);
    if (!center) throw new Error('Missing center');
    const local = session.combat.simulation.player.position
      .clone()
      .sub(center)
      .applyQuaternion(bodyRotation(body, world.time).invert());
    expect(local.distanceTo(frame.center)).toBeLessThan(1e-5);
    // A legacy return route must not invalidate the parked hull or the walking pose.
    detach();
    detach = () => {};
    const parked = session.fleet.parked;
    if (!parked?.anchor) throw Error('Missing saved walk');
    record = JSON.stringify({
      ...session.fleet.getSnapshot().profile,
      parked: { ...parked, destination: 'ship' },
    });
    const resumed = launch();
    expect(resumed?.access.mode).toBe('walking');
    expect(resumed?.access.shipId).toBe(id);
    expect(resumed?.field?.orientation).toEqual(frame.rotation.toArray());
    expect(resumed?.destination).toBeUndefined();
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(session.visit?.access.mode).toBe('seated');
    session.contextAction();
    advance(0.2);
    expect(session.controller.surface.phase).toBe('taking-off');
    expect(session.visit).toBeUndefined();
    expect(session.fleet.parked).toBeNull();
  });

  it('rejects invalid terrain restores and falls back to the parked seat for an unsupported pilot', () => {
    landInField();
    const profile = session.fleet.getSnapshot().profile;
    const parked = session.fleet.parked;
    if (parked?.version !== 2) throw new Error('Missing local terrain save');
    for (const change of [
      { body: 'missing' },
      { system: 'vesper' },
      { direction: [0, 0, 0] },
      { orientation: [0, 0, 0, 1] },
      { shipId: 'other' },
      { model: 'mule' },
    ]) {
      detach();
      detach = () => {};
      record = JSON.stringify({ ...profile, parked: { ...parked, ...change } });
      expect(launch()).toBeUndefined();
      expect(session.controller.surface.phase).toBe('flying');
    }
    const anchor = { x: 0, z: 0, pitch: 0, yaw: 0, orbit: 0 };
    for (const change of [
      { anchor: { ...anchor, x: 999 } },
      { anchor, walkingFrame: [0, 0, 0, 0] },
      {
        anchor,
        walkingFrame: tangentFrame(surfaceDirection(bank.latitude, bank.longitude)).toArray(),
      },
    ]) {
      detach();
      detach = () => {};
      record = JSON.stringify({ ...profile, parked: { ...parked, ...change } });
      const visit = launch();
      expect(visit?.access.mode).toBe('seated');
      expect(visit?.field?.roaming).toBe(false);
      expect(session.controller.surface.phase).toBe('landed');
      expect(session.fleetContext.dock).toBeNull();
    }
  });

  it('keeps the pilot seated when the hull is on the bank but the pilot would land in water', () => {
    launch();
    const world = session.exploration.world;
    const body = world.definition.bodies.find((b) => b.id === bank.body);
    if (!body) throw new Error('Missing planet');
    const up = surfaceDirection(bank.latitude, bank.longitude - 29 / body.radius);
    const frame = landingFrame(body, up.toArray(), tangentFrame(terrainNormal(body, up)).toArray());
    if (!frame) throw new Error('Missing dry riverbank');
    const start = new BankWalk(body, frame, world);
    expect(start.place(world, session.combat.simulation)).toBe(true);
    advance(0.2);
    expect(session.controller.surface.phase).toBe('landed');
    expect(session.boardingBlocker).toMatch(/dry/);
    expect(session.requestAccess()).toBe(false);
    expect(session.visit?.access.mode).toBe('seated');
    expect(launch()?.exitBlocked).toBe(true);
    session.contextAction();
    advance(0.2);
    expect(session.controller.surface.phase).toBe('taking-off');
  });

  it.each(['hangar', 'field'])('returns from a %s walk to space and clears the save', (site) => {
    if (site === 'field') landInField();
    else {
      const fleet = createFleet(() => crypto.randomUUID(), 'nomad');
      activeShip(fleet).site = { systemId: 'solara', stationId: 'solara-orbital' };
      record = JSON.stringify(fleet);
      launch();
    }
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(session.fleet.parked?.anchor).toBeTruthy();
    const { player, stations } = session.combat.simulation;
    const shipId = session.fleet.getSnapshot().profile?.activeId;
    session.returnToSpace();
    expect(session.visit?.access.mode).toBe('walking');
    press('Escape');
    const arrival = session.exploration.world.arrival();
    session.returnToSpace();
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
    expect(session.exploration.isSuspended).toBe(false);
    expect(session.visit).toBeUndefined();
    expect(stations?.leases.has(player.id)).toBe(false);
    expect(stations?.occupancy.size).toBe(0);
    expect(session.controller.surface.phase).toBe('flying');
    expect(player.position.toArray()).toEqual(arrival.position);
    expect(player.previous).toEqual(player.position);
    const saved = new PilotFleet(true, true);
    expect(saved.parked).toBeNull();
    expect(saved.getSnapshot().profile).toMatchObject({
      activeId: shipId,
      ships: [{ site: null }],
    });
    press('KeyW');
    advance(0.5);
    expect(session.controller.speed).toBeGreaterThan(0);
    expect(launch()).toBeUndefined();
    expect(session.controller.surface.phase).toBe('flying');
  });

  it('cancels a terrain visit if the original landing anchor is lost', () => {
    const { visit } = landInField();
    expect(session.requestAccess()).toBe(true);
    advance(0.4);
    session.controller.surface.anchor = null;
    advance(0.2);
    expect(visit.access.away).toBe(false);
    expect(session.requestAccess()).toBe(false);
    expect(session.fleet.parked).toBeNull();
  });
  it('migrates a legacy fleet and keeps a stable endpoint in the same record as the fitting', () => {
    const old = createFleet(() => crypto.randomUUID());
    activeShip(old).site = { systemId: 'solara', stationId: 'solara-orbital' };
    record = JSON.stringify(old);
    const visit = launch();
    expect(visit?.offline).toBe(true);
    expect(session.fleet.offlineLook).toEqual(standard);
    expect(session.fleet.fitPilot({ ...standard, coat: 'Cinnamon' })).toBe(true);
    visit?.toggleGate();
    expect(visit?.obstructed).toBe(false);
    expect(session.requestAccess()).toBe(true);
    advance(2);
    expect(launch()?.access.mode).toBe('seated');
    expect(session.requestAccess()).toBe(true);
    advance(8);
    session.connectMultiplayer('Pilot');
    expect(session.multiplayer.enabled).toBe(false);
    expect(session.shipAction({ kind: 'takeoff' })).toBe(false);
    expect(session.requestAccess()).toBe(true);
    advance(2);
    expect(launch()?.access.mode).toBe('walking');
    expect(session.fleet.offlineLook?.coat).toBe('Cinnamon');
    expect(session.fleet.getSnapshot().profile?.activeId).toBe(old.activeId);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    session.contextAction();
    advance(1);
    expect(session.visit).toBeUndefined();
    expect(session.fleet.parked).toBeNull();
  });
  const surfacePads = [walkingPorts.helios, walkingPorts.haven, walkingPorts.rime].flatMap((site) =>
    site.ports.map((pad) => ({ site, pad })),
  );
  it.each(surfacePads)(
    'walks out of $site.name $pad, reloads in town and returns up the same ramp',
    ({ site, pad }) => {
      launch(site.system);
      const sim = session.combat.simulation;
      expect(sim.stations?.restorePadLanding(sim.player.id, site.station, pad)).toBe(true);
      advance(0.2);
      const visit = session.visit;
      if (!visit?.outdoors) throw new Error('Missing street exit');
      visit.rig = 'ready';
      expect(
        visit.access.restore({ x: 18, z: 26, yaw: -Math.PI / 2, orbit: Math.PI, pitch: 0.23 }),
      ).toBe(true);
      const access = visit.access;
      for (let i = 0; i < 600 && (access.walker?.pose.position.x ?? 0) < 30; i++)
        access.tick(1 / 120, { ...neutralWalk, run: true, right: -1 });
      for (let i = 0; i < 3000 && access.distance < 105; i++)
        access.tick(1 / 120, { ...neutralWalk, run: true, forward: 1 });
      advance(0.5);
      expect(access.distance).toBeGreaterThan(104);
      expect(visit.outdoors.roaming).toBe(true);
      expect(visit.outdoors.current().city).toBeDefined();
      const streetY = access.walker?.pose.position.y;
      const restored = launch(site.system);
      if (!restored?.outdoors) throw new Error('Missing street restore');
      expect(session.fleet.parked?.walkingY).toBe(streetY);
      expect(restored.access.walker?.pose.position.y).toBe(streetY);
      expect(restored.station?.pad).toBe(pad);
      expect(restored.outdoors.roaming).toBe(true);
      expect(restored.access.distance).toBeCloseTo(access.distance, 1);
      expect(restored.target).toBeNull();
      expect(session.requestAccess()).toBe(false);
      const back = restored.access;
      for (
        let i = 0;
        i < 3000 && (restored.outdoors.roaming || (back.walker?.pose.position.z ?? 0) > 26);
        i++
      )
        back.tick(1 / 120, { ...neutralWalk, run: true, forward: -1 });
      expect(restored.outdoors.roaming).toBe(false);
      for (let i = 0; i < 600 && (back.walker?.pose.position.x ?? 0) > 18; i++)
        back.tick(1 / 120, { ...neutralWalk, run: true, right: 1 });
      expect(back.walker?.pose.position.x).toBeCloseTo(18, 1);
      expect(back.walker?.pose.position.z).toBeCloseTo(26, 1);
      advance(0.5);
      expect(launch(site.system)?.outdoors?.roaming).toBe(false);
    },
  );

  it.each(['pad-1', 'pad-2', 'pad-3'])(
    'restores %s against its own rotating lease after walking to Pip in Arrivals',
    (pad) => {
      expect(launch()).toBeUndefined();
      const sim = session.combat.simulation;
      expect(
        sim.stations?.restorePadLanding(sim.player.id, 'pelagos-capital-0-spaceport', pad),
      ).toBe(true);
      advance(0.2);
      const visit = session.visit;
      if (!visit?.station) throw new Error('Missing port');
      const pip = visit.station.contacts.find((actor) => actor.id === 'pip');
      if (!pip) throw new Error('Missing courier');
      const { x, z } = pip.body.center;
      expect(visit.access.restore({ x, z: z + 1.5, pitch: 0.23, orbit: 0, yaw: 0 })).toBe(true);
      const restored = launch();
      if (!restored) throw new Error('Missing restore');
      expect(restored.room).toBe('Port Helios terminal');
      expect(session.fleet.parked?.port).toBe(pad);
      expect(restored.entries).toEqual(expect.arrayContaining(['pip', 'socket', 'juniper']));
      restored.crew.pip = 'ready';
      advance(0.2);
      expect(restored.target?.id).toBe('pip');
      if (!restored.target) throw new Error('Missing courier');
      expect(session.interact(restored.target)).toBe(true);
      session.dismissInteraction();
      session.combat.simulation.stations?.remove('player');
      advance(0.2);
      expect(restored.access.away).toBe(false);
      expect(session.requestAccess()).toBe(false);
    },
  );
  it('only allows live walking routes and restores the route with the pilot', () => {
    const profile = createFleet(() => crypto.randomUUID());
    activeShip(profile).site = { systemId: 'solara', stationId: 'solara-orbital' };
    record = JSON.stringify(profile);
    const visit = launch();
    if (!visit?.station) throw Error('Missing station');
    expect(session.guideTo(visit, 'orbital')).toBe(false);
    expect(
      visit.access.restore({
        x: visit.access.layout.entryX,
        z: visit.access.layout.entryZ,
        orbit: 0,
        yaw: 0,
        pitch: 0.23,
      }),
    ).toBe(true);
    advance(0.1);
    expect(session.guideTo(visit, 'apron')).toBe(false);
    expect(session.guideTo(visit, 'orbital')).toBe(true);
    expect(visit.focus).toBeNull();
    const restored = launch();
    if (!restored) throw new Error('Missing restore');
    expect(restored.destination).toBe('orbital');
    expect(restored.focus).toBeNull();
    expect(restored.result).toBeNull();
    expect(session.fleet.getSnapshot().profile?.credits).toBe(profile.credits);
    expect(session.guideTo(visit, 'ship')).toBe(false);
    expect(session.guideTo(restored, 'ship')).toBe(true);
    expect(session.guideTo(restored)).toBe(true);
    expect(restored.destination).toBeUndefined();
  });

  it.each([
    ['orbital', 0, 40 - surveyDeckY],
    ['eclipse', orbitalHalls.eclipse.roomZ, 0],
    ['foundry', -88.5, 0],
    ['foundry', -88.5, 4.5],
  ] as const)('resumes %s at z=%s on level %s with the original berth', (site, z, level) => {
    const port = walkingPorts[site];
    launch(port.system);
    const sim = session.combat.simulation;
    expect(sim.stations?.restorePadLanding(sim.player.id, port.station, port.ports[0])).toBe(true);
    advance(0.2);
    const visit = session.visit;
    if (!visit?.station) throw Error('Missing berth visit');
    const anchor = {
      x: site === 'orbital' ? 171 : orbitalHalls[site].gate,
      z,
      orbit: 0,
      yaw: 0,
      pitch: 0.23,
    };
    expect(visit.access.restore(anchor, surveyDeckY + level)).toBe(true);
    visit.destination = site;
    advance(0.5);
    const resumed = launch(port.system);
    expect(resumed?.access.shipId).toBe(visit.access.shipId);
    expect(resumed?.station?.id).toBe(visit.station.id);
    expect(resumed?.room).toBe(site === 'orbital' ? 'Gate 01 Lounge' : orbitalHalls[site].name);
    expect(resumed?.destination).toBe(site);
    expect(resumed?.access.walker?.pose.position.y).toBeCloseTo(surveyDeckY + level);
    expect(resumed?.access.walker?.canStand()).toBe(true);
  });

  it.each([
    ['solara', 'solara-orbital', 'port-west'],
    ['nivalis', 'nivalis-orbital', 'port-east'],
    ['kharon', 'kharon-orbital', 'port-east'],
    ['vesper', 'vesper-outpost', 'freight-1'],
    ['ignis', 'ignis-orbital', 'port-west'],
    ['solara', 'lyra-outpost-0-spaceport', 'pad-1'],
    ['meridian', 'concord-capital-0-spaceport', 'pad-3'],
  ])('saves the occupied berth and pilot at %s/%s/%s', (system, station, pad) => {
    launch(system);
    const sim = session.combat.simulation;
    expect(sim.stations?.restorePadLanding(sim.player.id, station, pad)).toBe(true);
    advance(0.2);
    const visit = session.visit;
    if (!visit?.station) throw Error('Missing visit');
    visit.rig = 'ready';
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(visit.access.mode).toBe('walking');
    const resumed = launch(system);
    expect(resumed?.station?.id).toBe(`${station}/${pad}`);
    expect(resumed?.access.mode).toBe('walking');
    expect(resumed?.access.shipId).toBe(visit.access.shipId);
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(resumed?.access.mode).toBe('seated');
    session.contextAction();
    advance(0.5);
    expect(session.controller.surface.phase).not.toBe('landed');
  });

  it('keeps the Solara ship when its old terminal seat is outside Gate 01', () => {
    const profile = createFleet(() => crypto.randomUUID());
    const station = walkingPorts.orbital.station;
    activeShip(profile).site = { systemId: 'solara', stationId: station };
    record = JSON.stringify({
      ...profile,
      parked: {
        version: 1,
        station,
        shipId: profile.activeId,
        port: 'hangar-1',
        anchor: { x: -20, z: -68, orbit: 0, yaw: 0, pitch: 0.23 },
      },
    });
    const visit = launch();
    expect(visit?.station?.id).toBe('solara-orbital/hangar-1');
    expect(visit?.access.shipId).toBe(profile.activeId);
    expect(visit?.access.mode).toBe('seated');
    expect(visit?.message).toContain('parked seat');
  });

  it('recovers a retired apron clinic pose at the same parked ship', () => {
    const profile = createFleet(() => crypto.randomUUID());
    const station = 'pelagos-regional-2-spaceport';
    activeShip(profile).site = { systemId: 'solara', stationId: station };
    record = JSON.stringify({
      ...profile,
      parked: {
        version: 1,
        shipId: profile.activeId,
        station,
        port: 'pad-1',
        anchor: { x: 18, z: 38, orbit: 0, yaw: 0, pitch: 0.23 },
        destination: 'clinic',
      },
    });
    const visit = launch();
    expect(visit?.access.shipId).toBe(profile.activeId);
    expect(visit?.deck.id).toBe(`${station}/pad-1`);
    expect(visit?.access.mode).toBe('seated');
    expect(visit?.message).toContain('parked seat');
  });

  it('drops a retired walking route without discarding the saved ship or the foot position', () => {
    const profile = createFleet(() => crypto.randomUUID());
    activeShip(profile).site = { systemId: 'solara', stationId: 'pelagos-capital-0-spaceport' };
    record = JSON.stringify({
      ...profile,
      parked: {
        version: 1,
        shipId: profile.activeId,
        station: 'pelagos-capital-0-spaceport',
        port: 'pad-1',
        anchor: { x: 15.7, z: -7, orbit: 0, yaw: 0, pitch: 0.23 },
        destination: 'maintenance',
      },
    });
    const visit = launch();
    expect(visit?.access.mode).toBe('walking');
    expect(visit?.access.shipId).toBe(profile.activeId);
    expect(visit?.destination).toBeUndefined();
    expect(visit?.entries).toEqual([
      'pip',
      'socket',
      'juniper',
      'clinic',
      'power',
      'gun-shop',
      'apron',
    ]);
  });

  it.each([
    ['solara', 'pelagos-regional-2-spaceport', 'clinic'],
    ['vesper', 'rime-regional-0-spaceport', 'relay'],
  ] as const)('resumes inside the appropriate public room in %s', (system, station, target) => {
    for (const pad of ['pad-1', 'pad-2']) {
      launch(system);
      const sim = session.combat.simulation;
      expect(sim.stations?.restorePadLanding(sim.player.id, station, pad)).toBe(true);
      advance(0.1);
      const visit = session.visit;
      if (!visit?.station?.wing) throw new Error('No public room');
      expect(visit.deck.id).toBe(`${station}/${pad}`);
      expect(
        visit.access.restore({
          x: visit.station.wing.location.x,
          z: visit.station.wing.location.frontZ + 1.65,
          yaw: 0,
          orbit: 0,
          pitch: 0.23,
        }),
      ).toBe(true);
      const resumed = launch(system);
      if (!resumed?.station?.wing) throw new Error('No resume');
      expect(resumed.access.shipId).toBe(visit.access.shipId);
      expect(resumed.deck.id).toBe(visit.deck.id);
      expect(resumed.room).toBe(resumed.station.wing.name);
      advance(0.2);
      expect(resumed.station.wing.requested()).toBe(true);
      expect(session.interact(resumed.station.wing.front)).toBe(false);
      resumed.station.wing.ready = true;
      advance(0.2);
      expect(resumed.target?.id).toBe(target);
      expect(session.interact(resumed.station.wing.front)).toBe(true);
      expect(session.fleet.parked?.port).toBe(pad);
      session.dismissInteraction();
      session.combat.simulation.stations?.remove('player');
      advance(0.2);
      expect(resumed.access.away).toBe(false);
    }
  });
  it('runs the local lighting test once per reservation without changing the fleet', () => {
    launch();
    const sim = session.combat.simulation;
    expect(
      sim.stations?.restorePadLanding(sim.player.id, 'pelagos-capital-0-spaceport', 'pad-3'),
    ).toBe(true);
    advance(0.2);
    const visit = session.visit;
    if (!visit?.station?.wing) throw new Error('No clinic');
    visit.rig = 'ready';
    const wing = visit.station.wing;
    const before = session.fleet.getSnapshot().profile?.credits;
    expect(
      visit.access.restore({
        x: wing.location.sideX,
        z: wing.location.sideZ + 1.65,
        orbit: 0,
        yaw: 0,
        pitch: 0.23,
      }),
    ).toBe(true);
    advance(0.1);
    wing.ready = true;
    advance(0.1);
    expect(session.interact(wing.side)).toBe(true);
    const focus = visit.focus;
    if (!focus) throw new Error('Panel missing');
    expect(session.switchApronLights(focus)).toBe(true);
    expect(wing.emergency()).toBe(true);
    expect(session.switchApronLights(focus)).toBe(false);
    session.dismissInteraction();
    expect(session.switchApronLights(focus)).toBe(false);
    expect(session.interact(wing.side)).toBe(true);
    if (!visit.focus) throw new Error('Focus missing');
    expect(session.switchApronLights(visit.focus)).toBe(true);
    expect(wing.emergency()).toBe(false);
    expect(session.fleet.getSnapshot().profile?.credits).toBe(before);
  });

  it('rejects a Vesper berth in a saved Solara ship', () => {
    const profile = createFleet(() => crypto.randomUUID());
    const station = 'rime-regional-0-spaceport';
    activeShip(profile).site = { systemId: 'solara', stationId: station };
    record = JSON.stringify({
      ...profile,
      parked: { version: 1, shipId: profile.activeId, station, port: 'pad-1', anchor: null },
    });
    expect(new PilotFleet(true, true).parked).toBeNull();
  });
  it('opens an external berth, keeps open space closed and rejects cross-hull anchors', () => {
    expect(launch()).toBeUndefined();
    expect(session.requestAccess()).toBe(false);
    const sim = session.combat.simulation;
    expect(sim.stations?.restorePadLanding(sim.player.id, 'solara-orbital', 'port-east')).toBe(
      true,
    );
    advance(0.2);
    expect(session.visit?.station?.pad).toBe('port-east');
    if (session.visit) session.visit.rig = 'ready';
    expect(session.requestAccess()).toBe(true);
    const profile = session.fleet.getSnapshot().profile;
    record = JSON.stringify({
      ...profile,
      parked: {
        version: 1,
        shipId: 'other',
        station: 'solara-orbital',
        port: 'hangar-1',
        anchor: null,
      },
    });
    expect(new PilotFleet(true, true).parked).toBeNull();
  });
  it('does not expose local fittings to the server fleet or require browser storage', () => {
    vi.stubGlobal('localStorage', undefined);
    const fleet = new PilotFleet(true, true);
    expect(fleet.fitPilot({ ...standard, coat: 'Silver' })).toBe(true);
    expect(fleet.storageAvailable).toBe(false);
    fleet.connect(true);
    expect(fleet.offlineLook).toBeUndefined();
    expect(fleet.fitPilot(standard)).toBe(false);
    fleet.disconnect();
    expect(fleet.offlineLook?.coat).toBe('Silver');
    expect(fleet.getSnapshot().profile).not.toHaveProperty('parked');
  });
});
