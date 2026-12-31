import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { ShipAi } from '@/engine/combat/ShipAi';
import { COMBAT_ARENA_ID, realmMetadata } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { CombatSession } from '@/features/combat/CombatSession';
import { AI_CONFIG, ENEMY_SHIP, PLAYER_SHIP } from '@/features/combat/config';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const dt = 1 / 120;
let session: FlightSession;
let target: EventTarget;
let detach = () => {};
function key(code: string, type = 'keydown') {
  target.dispatchEvent(
    Object.assign(new Event(type, { cancelable: true }), { code, repeat: false }),
  );
}
function advance(seconds: number) {
  for (let tick = 0; tick < seconds * 120; tick++) session.advance(dt);
}

beforeEach(() => {
  useFlightStore.setState(useFlightStore.getInitialState(), true);
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  useCombatStore.setState(useCombatStore.getInitialState(), true);
  useCombatStore.setState({ sound: false });
  useExplorationStore.setState({ soundEnabled: false });
  target = new EventTarget();
  vi.stubGlobal('window', target);
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
  );
  session = new FlightSession();
  detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
  session.markReady();
});
afterEach(() => {
  detach();
  vi.unstubAllGlobals();
});

function flyRealm(id: string = COMBAT_ARENA_ID, start?: string) {
  const realm = resolveRealm(id, true);
  if (!realm) throw new Error('Missing realm');
  detach();
  const scenario = start ? realm.scenarios.find((s) => s.id === start) : realm.scenarios[0];
  if (start && !scenario) throw new Error('Missing scenario');
  session = new FlightSession(realm, scenario);
  detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
  session.markReady();
}

describe('integrated combat lifecycle', () => {
  it('tracks closing, crossing and opening on the current Main lock without changing flight', () => {
    const { simulation } = session.combat;
    const { player } = simulation;
    const ahead = simulation.spawn(
      ENEMY_SHIP,
      player.position.clone().add(new Vector3(300, 400, 0)),
      new Quaternion(),
    );
    const aft = simulation.spawn(
      ENEMY_SHIP,
      player.position.clone().add(new Vector3(-300, -400, 0)),
      new Quaternion(),
    );
    if (!ahead || !aft) throw Error('Missing targets');
    player.velocity.set(60, 80, 0);
    ahead.velocity.set(30, 40, 1000);
    const before = player.controller.snapshot();
    const read = () => useCombatStore.getState().readout.target;
    key('KeyN');
    expect(read()).toMatchObject({ id: ahead.id, distance: 500, closingSpeed: 50, ownSpeed: 100 });
    const band = read()?.turnBand;
    expect(band).toBeTruthy();
    ahead.velocity.set(60, 80, -400);
    session.combat.publish();
    expect(read()?.closingSpeed).toBe(0);
    key('KeyN', 'keyup');
    key('KeyN');
    expect(read()).toMatchObject({ id: aft.id, closingSpeed: -100, turnBand: band });
    aft.position.copy(player.position);
    session.combat.publish();
    expect(read()?.closingSpeed).toBe(0);
    key('KeyX');
    expect(read()).toBeNull();
    expect(player.controller.snapshot()).toEqual(before);
  });

  it('projects local radar contacts in the ship frame and clears stale tracks', () => {
    const { simulation } = session.combat;
    const { player, targetRange } = simulation;
    const { x, y, z, w } = player.orientation;
    const position = new Vector3(targetRange / 4, targetRange / 8, -targetRange / 2)
      .applyQuaternion(new Quaternion(x, y, z, w))
      .add(player.position);
    const ship = simulation.spawn(ENEMY_SHIP, position, new Quaternion());
    if (!ship) throw Error('Missing radar contact');
    const sample = () => {
      session.combat.publish();
      return useCombatStore.getState().readout.radar.contacts.find((track) => track.id === ship.id);
    };
    const track = sample();
    expect(track?.hostile).toBe(true);
    expect(track?.right).toBeCloseTo(0.25);
    expect(track?.aft).toBeCloseTo(-0.5);
    expect(track?.elevation).toBeCloseTo(0.125);
    ship.transferring = true;
    expect(sample()).toBeUndefined();
    ship.transferring = false;
    ship.position.x += 3 * targetRange;
    expect(sample()).toBeUndefined();
  });
  it.each(['event-horizon', 'fleet-lab', 'transition-range', 'sandbox', 'flight-range'])(
    'blocks manual patrols and practice without changing modes in %s',
    (id) => {
      if (id !== 'event-horizon') flyRealm(id);
      const { simulation } = session.combat;
      const before = simulation.ships.size;
      const mode = session.controller.flightMode;
      key('KeyB');
      expect(session.startEncounter(true)).toBe(false);
      expect(session.startLabEncounter(3)).toBe(false);
      expect(session.combat.startEncounter()).toBe(false);
      expect(session.controller.flightMode).toBe(mode);
      expect(session.combat.encounter.mode).toBe('dormant');
      expect(simulation.ships.size).toBe(before);
      expect(session.combat.status).not.toMatch(/patrol/i);
    },
  );

  it('allows weapons testing without hostiles in the flight trial', () => {
    flyRealm('flight-range');
    expect(session.startEncounter(true)).toBe(false);
    key('KeyG');
    key('Digit2');
    expect(session.combat.requestedWeapon).toBe(2);
    key('Digit1');
    key('Space');
    advance(0.1);
    expect(session.combat.simulation.projectiles.length).toBeGreaterThan(0);
    expect(session.controller.flightMode).toBe('travel');
    expect(session.controller.shieldsEnabled).toBe(true);
    flyRealm('flight-range', 'inspection');
    expect(session.controller.flightMode).toBe('travel');
    expect(session.controller.weaponsEnabled).toBe(true);
  });

  it('uses the same manual planet advisory in Main and the range and clears it on target change', () => {
    const cue = () => useFlightStore.getState().planetBraking;
    advance(0.2);
    expect(cue()).toMatchObject({ bodyId: 'pelagos', path: 'stationary', brakeIn: null });
    key('KeyW');
    advance(1);
    expect(cue()).toMatchObject({ bodyId: 'pelagos', path: 'approach' });
    expect(cue()?.stopDistance).toBe(useFlightStore.getState().telemetry.brakingDistance);
    expect(cue()?.brakeIn).toBeGreaterThan(0);
    key('KeyW', 'keyup');
    session.exploration.selectTarget('lyra');
    expect(cue()).toBeNull();
    advance(0.2);
    expect(cue()).toBeNull();
    flyRealm('flight-range', 'solara-approach');
    advance(0.2);
    expect(cue()).toMatchObject({ bodyId: 'pelagos', path: 'flyby', brakeIn: null });
    expect(cue()?.stopDistance).toBeCloseTo(601636, -1);
    expect(session.controller.speed).toBeCloseTo(100000, 1);
    session.exploration.selectTarget(null);
    expect(cue()).toBeNull();
    advance(0.2);
    expect(cue()).toBeNull();
    flyRealm('flight-range', 'solara');
    key('KeyW');
    advance(1);
    expect(cue()).toMatchObject({ bodyId: 'cairn', path: 'approach' });
    expect(cue()?.brakeIn).toBeGreaterThan(10);
    flyRealm('flight-range', 'course');
    advance(0.2);
    expect(cue()).toBeNull();
  });

  it('starts clear of every patrol, engages only the approached group and resets safely', () => {
    flyRealm();
    const { simulation, encounter } = session.combat;
    expect(session.scenario?.id).toBe('patrol');
    expect(session.startLabEncounter(1)).toBe(false);
    const homes = encounter.slots.map((slot) => slot.home);
    expect(homes).toHaveLength(10);
    const enemies = () => [...simulation.ships.values()].filter((s) => s.team === 'hostile');
    advance(20);
    expect(enemies()).toHaveLength(10);
    expect(
      enemies().every(
        (s) => s.position.distanceTo(simulation.player.position) > AI_CONFIG.detectionRange,
      ),
    ).toBe(true);
    expect(simulation.projectiles).toHaveLength(0);
    expect(simulation.player.health.shields).toBe(100);
    expect(simulation.targetId).toBeNull();
    expect(useCombatStore.getState().readout.hostiles).toBe(0);
    expect(useCombatStore.getState().readout.status).toContain('Safe start');
    key('KeyW');
    for (let tick = 0; tick < 2400 && session.position.z > -4450; tick++) session.advance(dt);
    key('KeyW', 'keyup');
    advance(0.2);
    expect(enemies().filter((s) => ['attack', 'evade', 'pursue'].includes(s.aiState))).toHaveLength(
      2,
    );
    key('KeyN');
    expect(simulation.targetId).toBeTruthy();
    expect(useCombatStore.getState().readout.hostiles).toBe(2);
    session.reset();
    expect(simulation.player.position.length()).toBe(0);
    expect(simulation.targetId).toBeNull();
    expect(encounter.slots.map((slot) => slot.home)).toEqual(homes);
    expect(enemies()).toHaveLength(10);
  });

  it('retries an occupied patrol home and restores the same slot away from the pilot', () => {
    flyRealm();
    const { simulation, encounter } = session.combat;
    const slot = encounter.slots[0];
    const enemy = slot && simulation.ships.get(slot.id);
    if (!slot?.home || !enemy) throw Error('Missing patrol');
    enemy.health.invulnerability = 0;
    simulation.damage(enemy, 500, 'player');
    simulation.player.health.invulnerability = 100;
    session.controller.relocate(new Vector3().fromArray(slot.home), new Quaternion(), 0);
    advance(12.1);
    expect(simulation.ships.has(slot.id)).toBe(false);
    expect(encounter.nextRespawn).toBeGreaterThan(0);
    session.controller.relocate(new Vector3(), new Quaternion(), 0);
    advance(2);
    const replacement = simulation.ships.get(slot.id);
    expect(replacement?.home.toArray()).toEqual(slot.home);
    expect(replacement?.health.invulnerability).toBeGreaterThan(2);
  });

  it.each(['duel', 'dogfight'])('presses a moving target and permits escape in %s', (mode) => {
    for (const speed of [150, 600]) {
      flyRealm(COMBAT_ARENA_ID, mode);
      const sim = session.combat.simulation;
      const { player } = sim;
      player.controller.relocate(player.position, player.orientation, speed, 'travel');
      player.sync();
      player.health.invulnerability = 50;
      const fighters = [...sim.ships.values()].filter((s) => s.team === 'hostile');
      expect(fighters).toHaveLength(mode === 'duel' ? 1 : 3);
      const idle = { flight: createFlightInput(), fire: false };
      let hits = 0,
        spacing = Infinity,
        excursion = 0;
      const states = new Set<string>();
      for (let tick = 0; tick < 40 * 120; tick++) {
        sim.step(idle, dt);
        for (const e of sim.events) {
          if (e.kind === 'impact' && e.targetId === player.id) hits++;
        }
        sim.events.length = 0;
        for (const ship of fighters) {
          states.add(ship.aiState);
          excursion = Math.max(excursion, ship.position.distanceTo(ship.home));
          for (const other of fighters)
            if (other !== ship)
              spacing = Math.min(spacing, ship.position.distanceTo(other.position));
        }
      }
      if (speed === 150) expect(hits).toBeGreaterThan(0);
      else {
        expect(states.has('pursue')).toBe(true);
        expect(hits).toBe(0);
      }
      expect(states.has('disengage')).toBe(true);
      expect(excursion).toBeLessThan(AI_CONFIG.disengageRange);
      if (mode === 'dogfight') expect(spacing).toBeGreaterThan(30);
      for (const ship of fighters) {
        expect(ship.aiState).toBe('patrol');
        expect(ship.command.fire).toBe(false);
      }
    }
  });

  it('counts only confirmed damage and freezes the Duel review through victory until reset', () => {
    flyRealm(COMBAT_ARENA_ID, 'duel');
    const sim = session.combat.simulation;
    const target = sim.ships.get(sim.targetId ?? '');
    if (!target) throw Error('Missing duelist');
    const read = () => {
      session.combat.publish();
      return useCombatStore.getState().readout.review;
    };
    target.stationary = true;
    const place = (x: number) => {
      target.controller.relocate(new Vector3(x, 0, -400), new Quaternion(), 0, 'travel');
      target.sync();
    };
    place(0);
    sim.damage(target, 100, 'player');
    advance(0.5);
    expect(read()?.dealt).toBe(0);
    expect(read()?.onTarget).toBeCloseTo(0.5);
    place(300);
    advance(0.4);
    place(0);
    advance(0.1);
    expect(read()?.recovery).toBeCloseTo(0.4);
    target.health.invulnerability = sim.player.health.invulnerability = 0;
    sim.damage(sim.player, 12, target.id);
    sim.damage(target, 20, 'player');
    advance(0.2);
    expect(read()).toMatchObject({ dealt: 20, taken: 12 });
    sim.damage(target, 500, 'player');
    advance(dt);
    const result = read();
    expect(result).toMatchObject({ dealt: 100, taken: 12, outcome: 'Cleared' });
    advance(1);
    expect(read()).toEqual(result);
    session.reset();
    expect(read()).toMatchObject({ dealt: 0, taken: 0, elapsed: 0 });
    flyRealm(COMBAT_ARENA_ID, 'dogfight');
    expect(read()).toBeUndefined();
  });

  it('runs finite practice, duel, dogfight and survival presets without manual enemies', () => {
    flyRealm(COMBAT_ARENA_ID, 'practice');
    key('Space');
    advance(1.5);
    key('Space', 'keyup');
    expect(session.combat.encounter.mode).toBe('complete');
    expect(session.combat.simulation.kills).toBe(1);
    for (const [mode, sizes] of [
      ['duel', [1]],
      ['dogfight', [3]],
      ['survival', [2, 3, 5, 7, 10]],
    ] as const) {
      flyRealm(COMBAT_ARENA_ID, mode);
      const { simulation, encounter } = session.combat;
      for (const [index, count] of sizes.entries()) {
        if (index) {
          expect(encounter.nextRespawn).toBe(8);
          advance(8);
        }
        expect(simulation.ships.size).toBe(count + 1);
        for (const ship of simulation.ships.values()) {
          if (ship.team !== 'hostile') continue;
          ship.health.invulnerability = 0;
          simulation.damage(ship, 500, 'player');
        }
        advance(dt);
      }
      expect(encounter.mode).toBe('complete');
      expect(encounter.nextRespawn).toBeNull();
      expect(simulation.ships.size).toBe(1);
    }
  });

  it('ignores B in custom open space and clears staged patrols on reset', () => {
    flyRealm(COMBAT_ARENA_ID, 'arena');
    const simulation = session.combat.simulation;
    const rocks = () => simulation.obstacles.filter((obstacle) => obstacle.kind === 'asteroid');
    advance(10);
    expect(simulation.ships.size).toBe(1);
    expect(rocks()).toHaveLength(0);
    key('KeyB');
    expect(simulation.ships.size).toBe(1);
    expect(session.startLabEncounter(5)).toBe(true);
    expect(simulation.ships.size).toBe(6);
    expect(rocks()).toHaveLength(8);
    expect(session.controller.flightMode).toBe('travel');
    session.reset();
    session.markReady();
    advance(10);
    expect(session.combat.encounter.mode).toBe('dormant');
    expect(simulation.ships.size).toBe(1);
    expect(rocks()).toHaveLength(0);
  });

  it('keeps the fixed debris field and configurable patrol in Combat Arena', () => {
    const arena = resolveRealm('combat-arena', true);
    const debris = arena?.scenarios.find((scenario) => scenario.id === 'debris');
    if (!arena || !debris) throw new Error('Missing debris range');
    detach();
    session = new FlightSession(arena, debris);
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    const simulation = session.combat.simulation;
    const rocks = () => simulation.obstacles.filter((obstacle) => obstacle.kind === 'asteroid');
    expect(rocks()).toHaveLength(8);
    expect(session.startLabEncounter(3)).toBe(true);
    expect(simulation.ships.size).toBe(4);
    expect(rocks()).toHaveLength(8);
  });

  it('preserves shield charge while an AI contact changes its steering command', () => {
    flyRealm(COMBAT_ARENA_ID, 'arena');
    session.startEncounter(true);
    const simulation = session.combat.simulation;
    const contact = simulation.targetId && simulation.ships.get(simulation.targetId);
    if (!contact) throw new Error('Practice contact');
    const charge = contact.health.shields;
    contact.controller.setFlightMode('travel');
    session.combat.publish();
    expect(useCombatStore.getState().readout.target?.shields).toBe(1);
    expect(contact.health.shields).toBe(charge);
    contact.controller.setFlightMode('combat');
    session.combat.publish();
    expect(useCombatStore.getState().readout.target?.shields).toBe(1);
  });

  it('honors Escape with a HUD or map button focused while preserving Tab focus navigation', () => {
    key('KeyG');
    const buttonKey = (code: string) => {
      const event = Object.assign(new Event('keydown', { cancelable: true }), { code });
      Object.defineProperty(event, 'target', { value: { tagName: 'BUTTON' } });
      target.dispatchEvent(event);
      return event;
    };
    expect(buttonKey('Tab').defaultPrevented).toBe(false);
    buttonKey('Space');
    advance(0.1);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
    buttonKey('Escape');
    expect(useFlightStore.getState().phase).toBe('paused');
    expect(useFlightStore.getState().pauseMenuOpen).toBe(true);
    buttonKey('Escape');
    key('KeyM');
    buttonKey('Escape');
    expect(useExplorationStore.getState().overlay).toBeNull();
  });
  it('selects, cycles and clears combat targets using shared target shortcuts', () => {
    // The arena has no map. Provide a stationary contact in the mapped system.
    session.combat.encounter.begin(true);
    key('KeyG');
    advance(dt);
    session.combat.simulation.targetAhead();
    const id = session.combat.simulation.targetId;
    key('KeyX');
    expect(session.combat.simulation.targetId).toBeNull();
    key('KeyN');
    expect(session.combat.simulation.targetId).toBe(id);
    key('KeyX');
    if (!id) throw new Error('Practice contact missing');
    session.offerReticleTarget({ id, name: 'Practice target', mode: 'combat' });
    const tab = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab' });
    target.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(session.combat.simulation.targetId).toBe(id);
    key('KeyM');
    key('KeyX');
    expect(session.combat.simulation.targetId).toBe(id);
    const menuTab = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab' });
    target.dispatchEvent(menuTab);
    expect(menuTab.defaultPrevented).toBe(false);
  });

  it('offers only the reticle contact and revalidates it against sensor range', () => {
    flyRealm(COMBAT_ARENA_ID, 'arena');
    session.startEncounter(true);
    const simulation = session.combat.simulation;
    const id = simulation.targetId;
    const contact = id && simulation.ships.get(id);
    if (!contact) throw new Error('Practice contact missing.');
    expect(useFlightStore.getState().contextAction).toBeNull();
    key('KeyX');
    expect(useFlightStore.getState().contextAction).toBeNull();
    session.offerReticleTarget({ id, name: 'Practice target', mode: 'combat' });
    expect(useFlightStore.getState().contextAction).toMatchObject({
      label: 'Lock Practice target',
      targetId: id,
    });
    key('Tab');
    expect(simulation.targetId).toBe(id);
    expect(useFlightStore.getState().contextAction).toBeNull();
    expect(useFlightStore.getState().contextFeedback).toMatchObject({ status: 'confirmed' });

    key('KeyX');
    contact.position.x += simulation.targeting.range * 2;
    key('Tab');
    expect(simulation.targetId).toBeNull();
    expect(useFlightStore.getState().contextAction).toBeNull();
  });

  it('switches a combat lock only to a newly aimed contact', () => {
    flyRealm(COMBAT_ARENA_ID, 'arena');
    session.startEncounter();
    const simulation = session.combat.simulation;
    const original = simulation.targetId;
    const contact = [...simulation.ships.values()].find(
      (ship) => ship.team === 'hostile' && ship.id !== original,
    );
    if (!contact) throw new Error('Second combat contact missing.');
    key('Tab');
    expect(simulation.targetId).toBe(original);
    session.offerReticleTarget({ id: contact.id, name: 'Second contact', mode: 'combat' });
    expect(useFlightStore.getState().contextAction).toMatchObject({
      kind: 'combat-target',
      label: 'Lock Second contact',
      targetId: contact.id,
    });
    key('Tab');
    expect(simulation.targetId).toBe(contact.id);
  });

  it('runs reinforcement timers in maps and cancels pending respawns on hyperspace departure', () => {
    // Seed a wave directly to exercise cleanup on a hyperspace-capable route.
    session.combat.encounter.begin(false);
    advance(dt);
    session.combat.simulation.player.health.invulnerability = 100;
    const ship = [...session.combat.simulation.ships.values()].find(
      (ship) => ship.team === 'hostile',
    );
    if (!ship) throw new Error('Expected hostile');
    ship.health.invulnerability = 0;
    session.combat.simulation.damage(ship, 1000);
    advance(0.1);
    const remaining = session.combat.encounter.nextRespawn;
    if (remaining === null) throw new Error('Expected pending reinforcement');
    key('KeyM');
    advance(0.5);
    expect(session.combat.encounter.nextRespawn).toBeLessThan(remaining);
    key('Escape');
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    expect(session.combat.encounter.mode).toBe('dormant');
    expect(session.combat.encounter.slots).toHaveLength(0);
    session.exploration.cancelJump();
    expect(session.combat.encounter.mode).toBe('dormant');
    expect(session.combat.simulation.targetId).toBeNull();
    expect(session.combat.simulation.events).toHaveLength(0);
  });

  it('fires the Main starter pulse cannon 15 times in the first second of held Space', () => {
    detach();
    session = new FlightSession(undefined, undefined, 'solara', 0, true);
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    expect(session.combat.simulation.player.config.fit?.model).toBe('peregrine');
    key('Space');
    advance(1);
    key('Space', 'keyup');
    expect(session.combat.simulation.projectiles).toHaveLength(15);
  });

  it('publishes combat readouts at 10 Hz while active', () => {
    let updates = 0;
    const unsubscribe = useCombatStore.subscribe((state, previous) => {
      if (state.readout !== previous.readout) updates++;
    });
    advance(1);
    unsubscribe();
    expect(updates).toBeGreaterThanOrEqual(9);
    expect(updates).toBeLessThanOrEqual(10);
  });
  it('starts and wins a practice encounter with real fire input, then starts a patrol', () => {
    flyRealm(COMBAT_ARENA_ID, 'arena');
    session.startEncounter(true);
    key('Space');
    advance(1.5);
    key('Space', 'keyup');
    expect(session.combat.simulation.kills).toBe(1);
    expect(session.combat.simulation.ships.size).toBe(1);
    expect(useCombatStore.getState().readout.status).toContain('Sector clear');
    expect(session.startLabEncounter(5)).toBe(true);
    expect(session.combat.simulation.ships.size).toBe(6);
    const first = session.combat.simulation.targetId;
    key('KeyN');
    expect(session.combat.simulation.targetId).not.toBe(first);
  });
  it('publishes selected weapons immediately and suppresses selection in maps and jumps', () => {
    key('KeyG');
    key('Digit2');
    expect(useCombatStore.getState().readout.weapon).toBe(2);
    key('KeyM');
    key('Digit4');
    expect(session.combat.simulation.player.weapon).toBe(2);
    key('Escape');
    key('Digit3');
    expect(useCombatStore.getState().readout.weapon).toBe(3);
    key('Space');
    advance(0.8);
    key('Space', 'keyup');
    expect(session.combat.simulation.tracers.length).toBeGreaterThan(0);
    session.exploration.selectDestination('vesper');
    session.exploration.beginJump();
    key('Digit1');
    key('Space');
    advance(0.1);
    expect(session.combat.simulation.player.weapon).toBe(3);
    expect(session.combat.simulation.tracers).toHaveLength(0);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
    session.exploration.cancelJump();
    session.reset();
    expect(useCombatStore.getState().readout.weapon).toBe(1);
  });

  it.each(['escape', 'blur', 'map', 'visibility'] as const)(
    'cancels a railgun charge immediately on %s without firing after resume',
    (reason) => {
      key('KeyG');
      key('Digit3');
      key('Space');
      advance(0.4);
      expect(session.combat.simulation.player.railgunCharge).toBeCloseTo(0.4);
      expect(useCombatStore.getState().readout.weaponCharge).toBeGreaterThan(0);
      if (reason === 'escape') key('Escape');
      if (reason === 'blur') target.dispatchEvent(new Event('blur'));
      if (reason === 'map') key('KeyM');
      if (reason === 'visibility') {
        Object.assign(document, { hidden: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.assign(document, { hidden: false });
      }
      expect(session.combat.simulation.player.railgunCharge).toBe(0);
      expect(useCombatStore.getState().readout.weaponCharge).toBe(0);
      advance(1);
      expect(session.combat.simulation.tracers).toHaveLength(0);
      if (reason === 'map' || reason === 'escape') key('Escape');
      if (reason === 'blur') target.dispatchEvent(new Event('focus'));
      if (reason === 'visibility') document.dispatchEvent(new Event('visibilitychange'));
      advance(0.6);
      expect(session.combat.simulation.player.railgunCharge).toBe(0);
      expect(session.combat.simulation.tracers).toHaveLength(0);
      key('Digit4');
      expect(useCombatStore.getState().readout.weapon).toBe(4);
      key('Space');
      advance(dt);
      expect(session.combat.simulation.projectiles).toHaveLength(12);
    },
  );

  it('advances combat, celestial time and projectiles in maps while clearing held fire', () => {
    // The arena has no map. Provide a stationary contact in the mapped system.
    session.combat.encounter.begin(true);
    key('KeyG');
    advance(dt);
    session.combat.simulation.targetAhead();
    key('Space');
    advance(0.1);
    const time = session.combat.simulation.time;
    const celestialTime = session.exploration.world.time;
    expect(session.combat.simulation.projectiles.length).toBeGreaterThan(0);
    key('KeyM');
    key('Space');
    advance(5);
    expect(session.combat.simulation.time).toBeCloseTo(time + 5);
    expect(session.exploration.world.time).toBeCloseTo(celestialTime + 5);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
    key('KeyB');
    expect(session.combat.simulation.ships.size).toBe(2);
    key('Escape');
    advance(3);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
  });
  it('closes the live map on destruction and keeps the wreck paused', () => {
    const { simulation } = session.combat;
    key('KeyM');
    simulation.player.health.invulnerability = 0;
    simulation.damage(simulation.player, 500);
    advance(dt);
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(session.destruction).not.toBeNull();
    expect(useFlightStore.getState().phase).toBe('paused');
  });

  it('cleans up departures and cancelled jumps, rebuilds celestial colliders, and preserves damage', () => {
    session.combat.encounter.begin(false);
    key('KeyG');
    key('Space');
    advance(0.1);
    session.combat.simulation.player.health.invulnerability = 0;
    session.combat.simulation.damage(session.combat.simulation.player, 25);
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    expect(session.combat.simulation.ships.size).toBe(1);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
    session.exploration.cancelJump();
    expect(session.combat.simulation.obstacles.length).toBe(
      session.exploration.world.definition.bodies.length,
    );
    expect(session.combat.simulation.player.health.shields).toBe(75);
    advance(0.1);
    expect(session.combat.simulation.ships.size).toBe(1);
  });
  it.each([true, false])(
    'pauses on death and respawns safely with combat audio set to %s',
    (sound) => {
      flyRealm(COMBAT_ARENA_ID, 'arena');
      useCombatStore.setState({ sound });
      const cue = vi.spyOn(session.combat.audio, 'playDestructionCue');
      expect(session.startLabEncounter(5)).toBe(true);
      key('Space');
      session.combat.simulation.player.health.invulnerability = 0;
      session.combat.simulation.damage(session.combat.simulation.player, 500);
      session.advance(0);
      const time = session.combat.simulation.time;
      const worldTime = session.exploration.world.time;
      const wreck = session.destruction;
      if (!wreck) throw new Error('Expected local wreck');
      expect(useFlightStore.getState().phase).toBe('paused');
      expect(useCombatStore.getState()).toMatchObject({
        readout: { dead: true },
        respawnReady: false,
      });
      key('KeyM');
      expect(useExplorationStore.getState().overlay).toBeNull();
      key('Escape');
      expect(useFlightStore.getState().phase).toBe('paused');
      session.respawn();
      expect(session.combat.simulation.player.health.destroyed).toBe(true);

      Object.assign(document, { hidden: true });
      document.dispatchEvent(new Event('visibilitychange'));
      const elapsed = wreck.age;
      advance(3);
      expect(wreck.age).toBe(elapsed);
      expect(cue).not.toHaveBeenCalled();
      Object.assign(document, { hidden: false });
      document.dispatchEvent(new Event('visibilitychange'));
      advance(1.5);
      expect(wreck.age).toBeCloseTo(elapsed + 1.5);
      expect(useCombatStore.getState().respawnReady).toBe(false);
      expect(cue.mock.calls).toEqual(sound ? [['collapse'], ['explosion']] : []);
      advance(1);
      expect(useCombatStore.getState().respawnReady).toBe(true);
      const expectedCues = sound ? [['collapse'], ['explosion'], ['reveal']] : [];
      expect(cue.mock.calls).toEqual(expectedCues);
      const stop = vi.spyOn(session.combat.audio, 'stop');
      target.dispatchEvent(new Event('blur'));
      expect(stop).toHaveBeenCalledOnce();
      target.dispatchEvent(new Event('focus'));
      advance(0.1);
      expect(cue.mock.calls).toEqual(expectedCues);
      expect(session.combat.simulation.time).toBe(time);
      expect(session.exploration.world.time).toBe(worldTime);
      expect(session.combat.simulation.projectiles).toHaveLength(0);
      session.respawn();
      expect(session.destruction).toBeNull();
      expect(useCombatStore.getState().respawnReady).toBe(false);
      expect(useFlightStore.getState().phase).toBe('flying');
      expect(session.combat.simulation.player.health.hull).toBe(100);
      expect(session.combat.simulation.player.health.invulnerability).toBe(3);
      expect(session.controller.speed).toBe(0);
      expect(session.combat.simulation.ships.size).toBe(1);
    },
  );
  it('stops audio immediately on focus loss and clears held fire before any further render', () => {
    const stop = vi.spyOn(session.combat.audio, 'stop');
    key('KeyG');
    key('Space');
    target.dispatchEvent(new Event('blur'));
    expect(stop).toHaveBeenCalled();
    expect(useFlightStore.getState().phase).toBe('flying');
    expect(useFlightStore.getState().pauseMenuOpen).toBe(false);
    target.dispatchEvent(new Event('focus'));
    advance(0.2);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
  });

  it('releases encounter state and input on detach and can attach again in Strict Mode', () => {
    flyRealm(COMBAT_ARENA_ID, 'arena');
    expect(session.startLabEncounter(5)).toBe(true);
    key('Space');
    advance(0.1);
    detach();
    expect(session.combat.simulation.ships.size).toBe(1);
    expect(session.combat.simulation.projectiles).toHaveLength(0);
    expect(session.combat.simulation.effects).toHaveLength(0);
    key('KeyB');
    expect(session.combat.simulation.ships.size).toBe(1);
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    expect(session.startLabEncounter(5)).toBe(true);
    expect(session.combat.simulation.ships.size).toBe(6);
  });
});

describe('system encounters and complete dogfights', () => {
  it.each(SYSTEMS.map((system) => [system.id, system] as const))(
    'keeps %s clear until requested and safely replenishes a manual patrol',
    (_, definition) => {
      const world = new SystemRuntime(definition);
      const controller = new FlightController(PLAYER_SHIP.flight);
      const arrival = world.arrival();
      controller.relocate(
        new Vector3().fromArray(arrival.position),
        new Quaternion().fromArray(arrival.orientation),
      );
      const combat = new CombatSession(
        controller,
        createFlightInput(),
        realmMetadata(COMBAT_ARENA_ID),
      );
      combat.setWorld(world);
      combat.simulation.player.health.invulnerability = 100;
      const tick = () => {
        world.update(world.time + dt);
        combat.step(createFlightInput(), false, dt);
      };
      for (let step = 0; step < 120 * 8; step++) tick();
      expect(combat.simulation.ships.size).toBe(1);
      expect(combat.simulation.obstacles.some((body) => body.kind === 'asteroid')).toBe(false);
      expect(combat.startEncounter()).toBe(true);
      expect(combat.simulation.ships.size).toBe(6);
      const enemy = [...combat.simulation.ships.values()].find((ship) => ship.team === 'hostile');
      if (!enemy) throw new Error('Expected enemy');
      for (const ship of combat.simulation.ships.values()) ship.stationary = true;
      const id = enemy.id;
      enemy.health.invulnerability = 0;
      combat.simulation.damage(enemy, 1000, 'player');
      tick();
      for (let step = 0; step < 120 * 12 - 1; step++) tick();
      expect(combat.simulation.ships.has(id)).toBe(false);
      tick();
      const replacement = combat.simulation.ships.get(id);
      expect(replacement).toBeDefined();
      expect(replacement).not.toBe(enemy);
      expect(replacement?.health.shields).toBe(ENEMY_SHIP.defense.shields);
      expect(replacement?.health.invulnerability).toBe(3);
      for (const body of world.definition.bodies) {
        const center = world.positions.get(body.id);
        if (!center || !replacement) throw new Error('Expected body and replacement');
        expect(replacement.position.distanceTo(center)).toBeGreaterThan(
          body.radius + replacement.radius + 100,
        );
      }
      expect(combat.simulation.kills).toBe(1);
      combat.dispose();
    },
  );
  it.each(SYSTEMS.map((system) => [system.id, system] as const))(
    'spawns five safe enemies and a reachable practice target in %s',
    (_, definition) => {
      const world = new SystemRuntime(definition);
      const controller = new FlightController(PLAYER_SHIP.flight);
      const arrival = world.arrival();
      controller.relocate(
        new Vector3().fromArray(arrival.position),
        new Quaternion().fromArray(arrival.orientation),
      );
      const combat = new CombatSession(
        controller,
        createFlightInput(),
        realmMetadata(COMBAT_ARENA_ID),
      );
      combat.setWorld(world);
      expect(combat.startEncounter()).toBe(true);
      expect(combat.simulation.ships.size).toBe(6);
      for (const ship of combat.simulation.ships.values()) {
        for (const body of world.definition.bodies) {
          const center = world.positions.get(body.id) as Vector3;
          expect(ship.position.distanceTo(center)).toBeGreaterThan(body.radius + ship.radius);
        }
      }
      combat.reset(world);
      expect(combat.startEncounter(true)).toBe(true);
      for (let tick = 0; tick < 180; tick++) {
        world.update(world.time + dt);
        combat.step(createFlightInput(), true, dt);
      }
      expect(combat.simulation.kills).toBe(1);
      combat.dispose();
    },
  );
  it('can finish a moving five-ship dogfight using commands through the player controller', () => {
    const simulation = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    simulation.player.controller.setFlightMode('travel');
    const pilot = new ShipAi();
    for (let index = 0; index < 5; index++)
      simulation.spawn(
        ENEMY_SHIP,
        new Vector3((index - 2) * 130, (index % 2) * 80, -600),
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI),
      );
    simulation.cycleTarget();
    for (
      let tick = 0;
      tick < 120 * 180 && simulation.ships.size > 1 && !simulation.player.health.destroyed;
      tick++
    ) {
      const enemy = simulation.targetId ? simulation.ships.get(simulation.targetId) : null;
      if (!enemy) break;
      pilot.step(
        simulation.player,
        enemy,
        [],
        {
          ...AI_CONFIG,
          attackRange: 1500,
          detectionRange: 3000,
          disengageRange: 10000,
          evadeDistance: 80,
          evadeOnHit: false,
          reactionTime: 0,
          aimError: 0,
          maneuverability: 1,
          aggressiveness: 0.5,
          retreatHull: 0,
        },
        dt,
      );
      simulation.step(simulation.player.command, dt);
    }
    expect(simulation.player.health.destroyed).toBe(false);
    expect(simulation.kills).toBe(5);
    expect(simulation.ships.size).toBe(1);
  });
});
