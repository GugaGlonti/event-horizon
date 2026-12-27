import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { localDialogue, radioContacts } from '@/engine/characters/crewDialogue';
import {
  AccessPose,
  entryX,
  PeregrineBoarding,
  seatZ,
  surveyDeckY,
} from '@/engine/characters/peregrineBoarding';
import { contacts, freightCrate, type WorkshopTarget } from '@/engine/characters/surveyWorkshop';
import { activeShip } from '@/engine/fleet/shipFit';
import { CHARACTER_LAB_ID } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { BoardingHud } from '@/features/characters/BoardingHud';
import { gate, readVisit } from '@/features/characters/hangarVisit';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { serviceDeck } from './boardingFixture';

const mark = { x: entryX, z: seatZ, orbit: Math.PI, pitch: 0.23, yaw: -Math.PI / 2 };
const ticks = (path: PeregrineBoarding, seconds: number, input = neutralWalk) => {
  for (let i = 0; i < seconds * 120; i++) path.tick(1 / 120, input);
};

describe('P-8 boarding', () => {
  it('only accepts boarding after landing near the ship', () => {
    const path = new PeregrineBoarding('p8');
    expect(path.restore(mark)).toBe(true);
    path.tick(1 / 120, { ...neutralWalk, jump: true });
    expect(path.walker?.grounded).toBe(false);
    expect(path.request()).toBe(false);
    expect(path.mode).toBe('walking');
    ticks(path, 1);
    expect(path.request()).toBe(true);
  });

  it('keeps both jumps continuous and closes the canopy on ten round trips', () => {
    const path = new PeregrineBoarding('p8');
    const pose = new AccessPose();
    const previous = path.sample(pose, 1).position.clone();
    let longest = 0;
    for (let i = 0; i < 20; i++) {
      const boarding = i % 2 === 1;
      expect(path.request()).toBe(true);
      for (let j = 0; j < 960; j++) {
        path.tick(1 / 120, neutralWalk);
        path.sample(pose, 1);
        longest = Math.max(longest, previous.distanceTo(pose.position));
        previous.copy(pose.position);
        if (
          pose.leap > 0.9 &&
          pose.flight < 1 &&
          Math.sign(Math.sin(pose.yaw)) !== (boarding ? 1 : -1)
        )
          throw new Error('Facing away from the destination');
      }
      expect(path.mode).toBe(boarding ? 'seated' : 'walking');
      expect(pose.canopy).toBe(0);
      expect(pose.position.y).toBeCloseTo(boarding ? 0.251 : surveyDeckY, 5);
    }
    // The vertical launch impulse and horizontal run stay below 8.4 m/s.
    expect(longest).toBeLessThan(0.07);
  });
  it.each([
    ['wing', 3.35, -1.43],
    ['wing', -3.35, -1.43],
    ['nose', 0, -4.65],
    ['nose', -0.5, -3.2],
    ['rear', 0, 4.65],
    ['rear', -3.25, 4.2],
    ['rear', 3.2, 1.75],
    ['rear', -3.2, 1.75],
    ['wing', 0, -1.43],
  ] as const)('boards via %s from (%i, %i) and ignores a second request', (route, x, z) => {
    const path = new PeregrineBoarding('p8');
    const start = { ...mark, x, z };
    expect(path.restore(start)).toBe(true);
    expect(path.request()).toBe(true);
    const jump = path.approach;
    if (!jump) throw new Error('Missing approach');
    expect(jump.route).toBe(route);
    const pose = new AccessPose();
    jump.sample(pose, 0);
    expect(pose.position).toMatchObject({ x, z });
    expect(jump.sample(pose, jump.sill).canopy).toBe(0);
    expect(jump.sample(pose, jump.sill + 0.7).canopy).toBe(1);
    expect(jump.sample(pose, jump.sill + 1.05).leap).toBe(1);
    if (z === 1.75) {
      // Clear the overhang on foot before rising above the trailing edge.
      for (let t = 0; t < jump.sill; t += 1 / 120) {
        jump.sample(pose, t);
        if (!pose.groundRun) break;
        expect(pose.position.y).toBeCloseTo(surveyDeckY);
      }
      expect(pose.position.z).toBeGreaterThan(4);
    }
    ticks(path, jump.sill + 0.2);
    expect(path.request()).toBe(false);
    expect(path.mode).toBe('entering');
    ticks(path, 8);
    expect(path.mode).toBe('seated');
    expect(path.sample(pose, 1).controls).toBe(1);
  });

  it('runs out from the tight space beside the engine before turning', () => {
    for (const x of [-1, 1]) {
      const path = new PeregrineBoarding('p8');
      expect(path.restore({ ...mark, x, z: 1, yaw: 0 })).toBe(true);
      expect(path.request()).toBe(true);
      ticks(path, 0.32);
      const moving = path.sample(new AccessPose(), 1);
      expect(moving.groundRun).toBe(true);
      expect(moving.position.z).toBeLessThan(0.5);
      ticks(path, 7);
      expect(path.mode).toBe('seated');
    }
  });

  it('keeps the canopy closed through the climb and mirrors the same nose approach', () => {
    const path = new PeregrineBoarding('p8');
    const mirror = new PeregrineBoarding('p8');
    expect(path.restore({ ...mark, x: 0.2, z: -4.4 })).toBe(true);
    expect(path.request()).toBe(true);
    const pose = new AccessPose();
    const remote = new AccessPose();
    let climbed = false;
    for (let i = 0; i < 175 && path.traversing; i++) {
      ticks(path, 1 / 30);
      const { anchor, returning } = path.transfer;
      mirror.mirror(path.mode, path.progress, returning, anchor);
      path.sample(pose, 1);
      mirror.sample(remote, 1);
      expect(remote.position.distanceTo(pose.position)).toBeLessThan(1e-8);
      expect(remote.canopy).toBeCloseTo(pose.canopy, 6);
      if (pose.climb) {
        climbed = true;
        expect(pose.canopy).toBe(0);
        expect(pose.incline).toBeGreaterThan(0.15);
      }
    }
    expect(climbed).toBe(true);
    expect(path.mode).toBe('seated');
  });

  it('waits for clearance and continues in the original direction', () => {
    const blocks = [gate];
    const path = new PeregrineBoarding('p8', blocks);
    for (const mode of ['walking', 'seated']) {
      expect(path.request()).toBe(false);
      blocks.pop();
      expect(path.request()).toBe(true);
      ticks(path, 1);
      blocks.push(gate);
      ticks(path, 6);
      expect(path.blocked).toMatch(/obstructed/);
      const t = path.progress;
      ticks(path, 1);
      expect(path.progress).toBe(t);
      expect(path.request()).toBe(false);
      blocks.pop();
      ticks(path, 8);
      expect(path.mode).toBe(mode);
      expect(path.blocked).toBe('');
      blocks.push(gate);
    }
  });
  describe.each([1, -1])('P-8 clearance on side %i', (side) => {
    // Mirror the exit across the fuselage, keeping the camera facing aft.
    const start = { ...mark, x: side * entryX, yaw: side * mark.yaw };

    it.each([false, true])(
      'can back away from the engine after diagonal contact (run=%s)',
      (run) => {
        const path = new PeregrineBoarding('p8');
        expect(path.restore(start)).toBe(true);
        const dog = path.walker;
        if (!dog) throw new Error('Missing walker');
        ticks(path, 3, { ...neutralWalk, forward: 1, right: side, run });
        expect(dog.blocked).toBe('solid');
        expect(dog.pose.position.z).toBeCloseTo(0, 1);
        expect(dog.canStand()).toBe(true);

        const retreat = { ...neutralWalk, forward: -1, right: -side };
        for (let i = 0; i < 240; i++) {
          path.tick(1 / 120, retreat);
          expect(dog.canStand()).toBe(true);
        }
        const { x, z } = dog.pose.position;
        expect(Math.hypot(x - start.x, z - start.z)).toBeLessThan(0.85);
      },
    );

    it('walks under the outer wing in both directions', () => {
      const path = new PeregrineBoarding('p8');
      expect(path.restore(start)).toBe(true);
      ticks(path, 5.5, { ...neutralWalk, forward: 1 });
      expect(path.walker?.pose.position.z).toBeGreaterThan(3.4);
      expect(path.walker?.pose.position.x).toBeCloseTo(start.x);
      ticks(path, 5.5, { ...neutralWalk, forward: -1 });
      expect(path.walker?.pose.position.z).toBeLessThan(-1);
      expect(path.walker?.pose.position.x).toBeCloseTo(start.x);
    });
  });

  it('validates support, under-wing space, gear and reach independently of the flight sphere', () => {
    const path = new PeregrineBoarding('p8', [], serviceDeck);
    for (const [x, z] of [
      [0, -2.225],
      [1.88, 0.695],
      [-11.5, 0], // guard rail on the port edge of the disc
      [-12, 0], // beyond the disc
      [NaN, 0],
    ] as const)
      expect(path.restore({ ...mark, x, z })).toBe(false);
    // The old square guard no longer blocks the walk across the disc.
    expect(new PeregrineBoarding('p8', [], serviceDeck).restore({ ...mark, x: 8.29, z: 1 })).toBe(
      true,
    );
    expect(path.restore({ ...mark, x: 3.2, z: 6.1 })).toBe(true);
    expect(path.request()).toBe(false);
    expect(path.blocked).toMatch(/near the Peregrine/);
  });
});

describe('Survey Hangar 1', () => {
  let session: FlightSession;
  let detach = () => {};
  let record: string | null;
  const launch = (resume = false, id = resume ? 'landed-p8' : 'worn-p8') => {
    detach();
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
    useCombatStore.setState(useCombatStore.getInitialState(), true);
    const lab = resolveRealm(CHARACTER_LAB_ID, true);
    const start = lab?.scenarios.find((item) => item.id === id);
    if (!lab || !start) throw new Error('Missing lab start');
    session = new FlightSession(lab, start, start.systemId, start.time, true, resume);
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    if (!session.visit) throw new Error('No hangar visit');
    session.visit.rig = 'ready';
    return session.visit;
  };
  function press(code: string) {
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }));
  }
  function advance(seconds: number) {
    for (let frame = 0; frame < seconds * 10; frame++) session.advance(0.1);
  }
  beforeEach(() => {
    record = null;
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('sessionStorage', {
      getItem: () => record,
      setItem: (_: string, value: string) => {
        record = value;
      },
      removeItem: () => {
        record = null;
      },
    });
  });
  afterEach(() => {
    detach();
    vi.unstubAllGlobals();
  });
  function approach(target: WorkshopTarget) {
    const visit = launch();
    visit.crew.pip = visit.crew.socket = 'ready';
    expect(session.requestAccess()).toBe(true);
    advance(8);
    const walk = (code: string, axis: 'x' | 'z', until: number) => {
      press(code);
      for (let i = 0; i < 100 && (visit.access.walker?.pose.position[axis] ?? 0) < until; i++)
        advance(0.1);
      window.dispatchEvent(Object.assign(new Event('keyup'), { code }));
      advance(0.2);
    };
    walk('KeyA', 'x', 5.09);
    walk('KeyW', 'z', target.body.center.z - 0.11);
    expect(visit.target?.id).toBe(target.id);
    return visit;
  }

  it('yields the station PA to a call and drops an expired arrival after another visit', () => {
    const visit = launch();
    expect(visit.access.restore(mark)).toBe(true);
    const { comms } = session;
    comms.enabled = true;
    comms.update(visit, 1);
    expect(comms.notice()?.text).toMatch(/Survey Hangar One/);
    comms.busy = true;
    comms.update(visit, 2);
    expect(comms.notice()).toBeNull();
    comms.update(undefined, 3);
    comms.update(visit, 4);
    comms.busy = false;
    comms.update(visit, 11);
    expect(comms.notice()).toBeNull();
    comms.update(undefined, 12);
    comms.update(visit, 13);
    expect(comms.notice()?.text).toMatch(/Survey/);
    comms.update(undefined, 14);
    expect(comms.notice()).toBeNull();
  });

  it('leaves the lab berth in the same worn ship instead of restarting the scenario', () => {
    const visit = launch();
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(readVisit()?.anchor).toBeTruthy();
    const before = session.fleet.getSnapshot().profile;
    if (!before) throw new Error('Missing lab fleet');
    press('Escape');
    session.returnToSpace();
    expect(visit.access.mode).toBe('seated');
    expect(readVisit()).toBeNull();
    expect(session.controller.surface.phase).toBe('flying');
    expect(session.position.toArray()).toEqual(session.exploration.world.arrival().position);
    expect(session.fleet.getSnapshot().profile).toEqual({
      ...before,
      ships: [{ ...activeShip(before), site: null }],
    });
  });

  it('binds E and clicks to one offer even when a prop and a speaker overlap', () => {
    const visit = launch();
    visit.crew.pip = 'ready';
    expect(visit.access.restore({ ...mark, x: 5.2, z: -0.15, orbit: 0 })).toBe(true);
    const pilot = visit.access.walker;
    const crate = visit.resolve();
    if (!pilot || !crate) throw new Error('Missing inspection');
    expect(crate.target).toBe(freightCrate);
    expect(crate.frame).toBe(visit.deck);
    pilot.pose.orbit -= 0.02;
    expect(visit.resolve()).toBe(crate);
    visit.presented = crate;
    pilot.pose.orbit = Math.PI;
    const pip = visit.resolve();
    expect(pip?.target).toBe(contacts[0]);
    press('KeyE');
    expect(visit.focus).toBeNull();
    expect(session.activate(crate)).toBe(false);
    pilot.pose.orbit = 0;
    const again = visit.resolve();
    if (!again) throw new Error('Missing second inspection');
    expect(again.target).toBe(freightCrate);
    expect(again).not.toBe(crate);
    expect(session.activate(crate)).toBe(false);
    visit.presented = again;
    press('KeyE');
    expect(visit.focus?.target).toBe(freightCrate);
    expect(session.activate(again)).toBe(false);
    press('Escape');
    expect(visit.result).toMatchObject({
      target: 'freight-crate',
      verb: 'examine',
      outcome: 'closed',
      sequence: 1,
    });
    expect(session.activate(again)).toBe(false);
    expect(visit.entries).not.toContain('freight-crate');
  });

  it('offers F to board and E to talk together without redirecting either key', () => {
    const visit = launch();
    visit.crew.pip = 'ready';
    expect(visit.access.restore({ ...mark, x: 4.49, z: 0.44, orbit: -Math.PI / 2 })).toBe(true);
    expect(visit.resolve()?.target.id).toBe('pip');
    const hud = () => renderToStaticMarkup(createElement(BoardingHud, { session }));
    expect(hud()).toContain('F · Board Peregrine');
    expect(hud()).toContain('E · Talk to Pip');
    press('KeyE');
    expect(visit.focus?.target.id).toBe('pip');
    advance(0.3);
    press('KeyF');
    expect(visit.focus?.target.id).toBe('pip');
    expect(visit.access.mode).toBe('walking');
    press('Escape');
    press('KeyF');
    expect(visit.access.mode).toBe('entering');
    advance(0.3);
    press('KeyF');
    press('KeyE');
    expect(visit.access.mode).toBe('entering');
    expect(hud()).not.toMatch(/Reverse|F · Board|E · Talk/);
    advance(8);
    expect(visit.access.mode).toBe('seated');
  });

  it('exits with F and ignores repeated access requests until the pilot lands', () => {
    const visit = launch();
    const mode = session.controller.flightMode;
    press('KeyF');
    expect(visit.access.mode).toBe('exiting');
    expect(session.controller.flightMode).toBe(mode);
    advance(0.6);
    press('KeyF');
    press('KeyG');
    expect(session.requestAccess()).toBe(false);
    expect(visit.access.mode).toBe('exiting');
    advance(5);
    expect(visit.access.mode).toBe('walking');
    expect(session.controller.flightMode).toBe(mode);
  });

  it('checks a door sightline, consumes one opening and rejects stale and airborne actions at the ship', () => {
    const visit = launch(false, 'rime-wing');
    expect(visit.access.restore({ ...mark, x: 8.6, z: -4.6 })).toBe(true);
    const walker = visit.access.walker;
    const door = visit.resolve();
    const site = visit.station;
    if (!walker || !door || !site) throw new Error('Missing pressure door');
    expect(door.target.id).toBe('pressure-door');
    press('KeyF');
    expect(visit.result).toBeFalsy();
    expect(visit.access.mode).toBe('walking');
    const screen = { center: site.door.center.clone(), half: site.door.blocker.half };
    screen.center.x = 9.4;
    site.obstacles.push(screen);
    expect(session.activate(door)).toBe(false);
    site.obstacles.pop();
    const clear = visit.resolve();
    if (!clear) throw new Error('Missing unobstructed door');
    expect(session.activate(door)).toBe(false);
    expect(session.activate(clear)).toBe(true);
    expect(session.activate(clear)).toBe(false);
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyE', repeat: true }));
    expect(visit.result).toMatchObject({
      target: 'pressure-door',
      outcome: 'accepted',
      sequence: 1,
    });
    advance(1);
    expect(site.door.fraction).toBe(1);
    const cross = visit.resolve();
    if (!cross) throw new Error('Missing crossing');
    expect(cross.prompt).toBe('Door open · Cross');
    expect(session.activate(cross)).toBe(false);
    walker.pose.position.set(entryX, surveyDeckY, seatZ);
    expect(session.activate(cross)).toBe(false);
    expect(visit.resolve()).toBeNull();
    walker.grounded = false;
    press('KeyF');
    expect(visit.access.mode).toBe('walking');
    walker.grounded = true;
    press('KeyE');
    expect(visit.access.mode).toBe('walking');
    press('KeyF');
    expect(visit.access.mode).toBe('entering');
    expect(visit.result).toMatchObject({ target: 'lift', verb: 'board', sequence: 2 });
  });

  it('rejects a stale crew reply and a prompt held across a reload', () => {
    const visit = approach(contacts[0]);
    const pip = visit.resolve();
    if (!pip) throw new Error('Missing speaker');
    expect(session.activate(pip)).toBe(true);
    const focus = visit.focus;
    if (!focus) throw new Error('Missing conversation');
    expect(session.askCrew(focus)).toBe(true);
    expect(session.askCrew(focus)).toBe(false);
    session.dismissInteraction();
    const old = visit.resolve();
    if (!old) throw new Error('Missing new offer');
    const next = launch(true);
    next.crew.pip = 'ready';
    advance(0.1);
    expect(next.resolve()?.target.id).toBe('pip');
    expect(session.activate(old)).toBe(false);
    expect(session.askCrew(focus)).toBe(false);
    expect(next.focus).toBeNull();
  });

  it('keeps radio calls separate from physical meetings with the same speaker', () => {
    const visit = approach(contacts[0]);
    const profile = session.fleet.getSnapshot().profile;
    const before = structuredClone(profile);
    press('KeyY');
    const menu = session.radioView;
    if (!menu) throw new Error('Missing radio');
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Digit5', repeat: true }));
    expect(session.radioView).toBe(menu);
    press('Digit5');
    const shared = localDialogue('pip', 'orbital').replies[0].id;
    const slot = radioContacts[0]?.replies.findIndex((reply) => reply.id === shared);
    if (slot !== 0 && slot !== 1) throw new Error('Missing shared reply');
    press(slot === 0 ? 'Digit5' : 'Digit6');
    const call = session.radioView;
    expect(call?.call?.line.id).toBe(shared);
    expect(session.speech.current?.path.space).toBe('radio');
    expect(session.speech.current?.line.id).toBe(shared);
    expect(visit.focus).toBeNull();
    press('KeyE');
    expect(session.radioView).toBeNull();
    const meeting = visit.focus;
    if (!meeting || !call) throw new Error('No handoff');
    expect(session.speech.current?.line.id).toBe(localDialogue('pip', 'orbital').greeting.id);
    expect(session.radioOption(call, 1)).toBe(false);
    expect(session.toggleRadio()).toBe(false);
    expect(session.askCrew(meeting)).toBe(true);
    expect(session.askCrew(meeting)).toBe(false);
    const original = session.speech.current;
    session.replayCrew(meeting);
    expect(session.speech.current).not.toBe(original);
    expect(session.speech.current?.path.space).toBe('hangar');
    expect(session.speech.current?.line.id).toBe(shared);
    press('Escape');
    expect(session.speech.current).toBeNull();
    const events = session.interactions.since(0);
    expect(events.map((r) => [r.sequence, r.channel, r.outcome])).toEqual([
      [1, 'radio', 'accepted'],
      [2, 'radio', 'cancelled'],
      [3, 'on-foot', 'accepted'],
      [4, 'on-foot', 'closed'],
    ]);
    const replies = events.filter((r) => r.outcome === 'accepted');
    for (const reply of replies)
      expect(reply).toMatchObject({
        target: 'pip',
        lineId: shared,
        systemId: 'solara',
        shipId: profile?.activeId,
        berth: visit.deck.id,
      });
    expect(session.fleet.getSnapshot().profile).toEqual(before);
    launch(true);
    expect(session.interactions.since(0)).toEqual([]);
    expect(session.radioOption(menu, 1)).toBe(false);
  });

  it('revokes radio choices on pause, map, blur, loss of berth, transfer and ship loss', () => {
    launch();
    function call() {
      press('KeyY');
      press('Digit6');
      const view = session.radioView;
      if (view?.call?.contact.speaker !== 'socket') throw new Error('Missing call');
      return view;
    }
    const first = call();
    press('Escape');
    expect(session.radioView).toBeNull();
    expect(session.toggleRadio()).toBe(false);
    press('Escape');
    expect(session.radioOption(first, 0)).toBe(false);
    call();
    press('KeyM');
    expect(session.radioView).toBeNull();
    press('KeyM');
    call();
    window.dispatchEvent(new Event('blur'));
    expect(session.radioView).toBeNull();
    window.dispatchEvent(new Event('focus'));
    call();
    press('KeyF');
    expect(session.radioView).toBeNull();
    expect(session.toggleRadio()).toBe(false);
    advance(8);
    const lost = call();
    session.combat.simulation.stations?.occupancy.delete(serviceDeck.id);
    expect(session.radioOption(lost, 1)).toBe(false);
    expect(session.interactions.latest?.outcome).toBe('cancelled');
    launch();
    const destroyed = call();
    session.combat.simulation.player.health.hull = 0;
    expect(session.radioOption(destroyed, 1)).toBe(false);
    expect(session.interactions.latest?.outcome).toBe('cancelled');
  });

  function terminal() {
    const visit = launch();
    const target = visit.station?.contacts.find((c) => c.id === 'maintenance');
    if (!target) throw Error('Missing repair counter');
    const { x, z } = target.body.center;
    expect(visit.access.restore({ ...mark, x, z: z + 1.4, orbit: 0 })).toBe(true);
    advance(0.1);
    expect(session.interact(target)).toBe(true);
    const quote = visit.focus?.quote;
    if (!quote) throw new Error('Missing maintenance quote');
    return { visit, quote, target };
  }

  it.each([contacts[0], contacts[1]])(
    'reserves $id until dismissal, blur or loss of contact',
    (anchor) => {
      const visit = approach(anchor);
      const target = visit.target;
      if (target?.verb !== 'talk') throw new Error('Named contact missing');
      const before = session.fleet.getSnapshot().profile;
      const player = visit.access.walker;
      if (!player) throw new Error('Pilot missing');
      const start = player.pose.position.clone();
      expect(session.interact(contacts[2])).toBe(false);
      visit.crew[target.id] = 'failed';
      expect(session.interact(target)).toBe(false);
      visit.crew[target.id] = 'ready';
      press('KeyE');
      const reservation = visit.focus;
      expect(reservation?.target).toBe(target);
      press('KeyE');
      press('KeyM');
      press('KeyW');
      advance(1);
      expect(visit.focus).toBe(reservation);
      expect(player.pose.position).toEqual(start);
      expect(useExplorationStore.getState().overlay).toBeNull();
      expect(session.requestAccess()).toBe(false);
      press('Escape');
      expect(useFlightStore.getState().pauseMenuOpen).toBe(false);
      expect(visit.focus).toBeNull();
      advance(0.3);
      expect(player.pose.position).toEqual(start);
      expect(session.interact(target)).toBe(true);
      window.dispatchEvent(new Event('blur'));
      expect(visit.focus).toBeNull();
      window.dispatchEvent(new Event('focus'));
      expect(session.interact(target)).toBe(true);
      player.pose.position.x = 4;
      advance(0.1);
      expect(visit.focus).toBeNull();
      expect(visit.result?.outcome).toBe('cancelled');
      expect(session.interact(target)).toBe(false);
      expect(session.fleet.getSnapshot().profile).toEqual(before);
    },
  );

  it('commits each confirmed price once to the live ship and ledger and restores without an open panel', () => {
    const { visit, quote } = terminal();
    expect(quote.hull).toBeCloseTo(0.48);
    expect(quote.fuel).toBeCloseTo(0.4);
    expect(session.fleetCommand({ kind: 'service', service: 'fuel' })).toBe(false);
    expect(session.confirmMaintenance({ ...quote }, 'repair')).toBe(false);
    expect(session.confirmMaintenance(quote, 'repair')).toBe(true);
    expect(session.confirmMaintenance(quote, 'repair')).toBe(false);
    expect(session.confirmMaintenance(quote, 'fuel')).toBe(false);
    const next = visit.focus?.quote;
    if (!next) throw new Error('Missing refreshed quote');
    expect(next.repair).toBe(0);
    expect(session.confirmMaintenance(next, 'fuel')).toBe(true);
    const save = readVisit();
    if (!save) throw new Error('Missing workshop checkpoint');
    expect(save.profile.credits).toBe(
      quote.credits - Number(quote.repair) - Number(quote.fuelPrice),
    );
    expect(save.profile.career.ledger.map((row) => row.delta)).toEqual([
      -Number(quote.fuelPrice),
      -Number(quote.repair),
    ]);
    expect(activeShip(save.profile)).toMatchObject({ hull: 1, fuel: 1, id: quote.shipId });
    const restored = launch(true);
    expect(restored.focus).toBeNull();
    expect(restored.access.stableAnchor()).toEqual(save.anchor);
    expect(session.fleet.getSnapshot().profile?.credits).toBe(save.profile.credits);
    expect(session.confirmMaintenance(next, 'fuel')).toBe(false);
    expect(session.combat.simulation.player.health.hull).toBe(100);
    expect(session.controller.fuelFraction).toBe(1);
  });

  it('rejects changed condition, insufficient funds, a cancelled quote and loss of berth', () => {
    const { visit, quote, target } = terminal();
    session.combat.simulation.player.health.hull -= 2;
    expect(session.confirmMaintenance(quote, 'repair')).toBe(false);
    expect(visit.focus?.feedback).toMatch(/changed/);
    expect(session.fleet.getSnapshot().profile?.credits).toBe(quote.credits);
    session.dismissInteraction();
    session.fleet.checkpoint((profile) => {
      profile.credits = 0;
    });
    const lowBalanceLedger = session.fleet.getSnapshot().profile?.career.ledger;
    session.interact(target);
    const low = visit.focus?.quote;
    if (!low) throw new Error('Missing low balance');
    expect(session.confirmMaintenance(low, 'fuel')).toBe(false);
    expect(visit.focus?.feedback).toMatch(/Insufficient/);
    const cancelled = visit.focus?.quote;
    if (!cancelled) throw new Error('No price');
    press('Escape');
    expect(session.confirmMaintenance(cancelled, 'fuel')).toBe(false);
    session.interact(target);
    const lost = visit.focus?.quote;
    if (!lost) throw new Error('No price');
    session.combat.simulation.stations?.occupancy.delete(serviceDeck.id);
    expect(session.confirmMaintenance(lost, 'fuel')).toBe(false);
    expect(visit.focus).toBeNull();
    expect(session.fleet.getSnapshot().profile?.career.ledger).toEqual(lowBalanceLedger);
  });
  it('cancels the reserved terminal on destruction and requires insurance', () => {
    const { visit, quote } = terminal();
    session.combat.simulation.player.health.hull = 0;
    advance(0.1);
    expect(visit.focus).toBeNull();
    expect(session.confirmMaintenance(quote, 'repair')).toBe(false);
    expect(session.combat.simulation.stations?.leases.size).toBe(0);
    expect(readVisit()?.profile.ships[0]?.status).toBe('destroyed');
  });

  it('checks the live lease, transfer, ownership, model and landing', () => {
    const visit = launch();
    const { player, stations } = session.combat.simulation;
    const profile = session.fleet.getSnapshot().profile;
    if (!profile || !stations) throw new Error('Missing profile');
    player.transferring = true;
    expect(session.requestAccess()).toBe(false);
    player.transferring = false;
    const copy = structuredClone(profile);
    activeShip(copy).id = copy.activeId = 'other';
    expect(visit.unavailable(session.combat.simulation, copy)).toMatch(/unavailable/);
    activeShip(copy).model = 'mule';
    expect(visit.unavailable(session.combat.simulation, copy)).toMatch(/fitted hull/);
    stations.occupancy.set(serviceDeck.id, 'other');
    expect(session.requestAccess()).toBe(false);
    expect(visit.message).toMatch(/Hangar 1/);
    launch(false, 'hangar-approach');
    expect(session.requestAccess()).toBe(false);
    expect(session.boardingBlocker).toMatch(/settle/);
  });
  it('retains the live worn ship, fuel, berth and fleet until seated and ready to take off', () => {
    const visit = launch();
    advance(0.1);
    const sim = session.combat.simulation;
    const before = readVisit();
    const player = sim.player;
    const position = player.position.clone();
    const check = () => {
      expect(session.shipAction({ kind: 'takeoff' })).toBe(false);
      expect(session.launchFleet(1)).toBe(false);
      expect(session.fleetCommand({ kind: 'buy-ship', model: 'peregrine' })).toBe(false);
      session.contextAction();
      session.reset();
      expect(sim.player).toBe(player);
      expect(sim.ships.size).toBe(1);
      expect(sim.stations?.leases.size).toBe(1);
      expect(sim.stations?.occupancy.get(serviceDeck.id)).toBe(player.id);
      expect(player.position.distanceTo(position)).toBeLessThan(0.001);
      expect(session.controller.surface.phase).toBe('landed');
    };
    expect(session.requestAccess()).toBe(true);
    advance(2);
    check();
    press('Escape');
    const t = visit.access.progress;
    advance(2);
    expect(visit.access.progress).toBe(t);
    press('Escape');
    advance(6);
    expect(visit.access.mode).toBe('walking');
    check();
    press('KeyM');
    expect(useExplorationStore.getState().overlay).toBe('local');
    session.goToMapDestination('solara', 'solara-orbital');
    expect(session.requestAccess()).toBe(false);
    session.exploration.closeMap();
    expect(session.requestAccess()).toBe(true);
    advance(3.4);
    check();
    advance(0.4);
    expect(visit.access.mode).toBe('seated');
    expect(readVisit()?.profile.ships).toEqual(before?.profile.ships);
    expect(session.shipAction({ kind: 'takeoff' })).toBe(true);
    advance(0.3);
    expect(readVisit()).toBeNull();
  });
  it('restores a stable seat on exit and the exact supported anchor on entry, rebuilding occupancy', () => {
    launch();
    session.requestAccess();
    advance(1.8);
    const before = readVisit();
    expect(before?.anchor).toBeNull();
    expect(launch(true).access.mode).toBe('seated');
    session.requestAccess();
    advance(8);
    const visit = session.visit;
    if (!visit) throw new Error('Missing visit');
    visit.access.tick(0.01, { ...neutralWalk, orbit: 1 });
    const foot = visit.access.stableAnchor();
    expect(foot?.orbit).not.toBe(mark.orbit);
    expect(session.requestAccess()).toBe(true);
    advance(2);
    const old = session.combat.simulation.stations;
    const restored = launch(true);
    expect(restored.access.stableAnchor()).toEqual(foot);
    expect(restored.access.mode).toBe('walking');
    expect(session.combat.simulation.stations).not.toBe(old);
    expect(session.combat.simulation.stations?.leases.size).toBe(1);
    expect(readVisit()?.profile.ships).toEqual(before?.profile.ships);
  });
  it('rejects forged sites and returns an unsupported position to the same paid hull', () => {
    launch();
    const before = session.fleet.getSnapshot().profile?.credits;
    expect(session.fleetCommand({ kind: 'service', service: 'fuel' })).toBe(true);
    session.requestAccess();
    advance(8);
    detach();
    detach = () => {};
    const save = readVisit();
    if (!save) throw new Error('Expected visit');
    expect(save.profile.credits).toBeLessThan(before ?? 0);
    expect(activeShip(save.profile).fuel).toBe(1);
    record = JSON.stringify({ ...save, port: 'hangar-2' });
    expect(readVisit()).toBeNull();
    record = JSON.stringify({ ...save, anchor: { ...mark, x: 510 } });
    const visit = launch(true);
    expect(visit.access.mode).toBe('seated');
    expect(visit.message).toMatch(/position unavailable/);
    expect(session.fleet.getSnapshot().profile?.activeId).toBe(save.shipId);
    expect(session.fleet.getSnapshot().profile?.credits).toBe(save.profile.credits);
  });
  it('keeps walking and reboarding available with browser storage disabled', () => {
    vi.stubGlobal('sessionStorage', undefined);
    const visit = launch();
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(visit.saving).toBe(false);
    expect(visit.access.mode).toBe('walking');
    expect(session.requestAccess()).toBe(true);
    advance(8);
    expect(visit.access.mode).toBe('seated');
    expect(readVisit()).toBeNull();
  });
  it('retains the loss across reload until the existing insurance action is confirmed', () => {
    launch();
    session.requestAccess();
    advance(2);
    session.combat.simulation.player.health.hull = 0;
    advance(0.1);
    const saved = readVisit();
    if (!saved) throw new Error('Missing loss');
    launch(true);
    advance(6);
    expect(session.combat.simulation.stations?.leases.size).toBe(0);
    expect(session.combat.simulation.player.health.destroyed).toBe(true);
    session.respawn();
    expect(session.combat.simulation.player.health.destroyed).toBe(false);
    expect(session.fleet.getSnapshot().profile?.credits).toBeLessThan(saved.profile.credits);
    expect(readVisit()).toBeNull();
  });
  it.each(['exiting', 'walking', 'entering'])(
    'recovers model failure and insured ship loss while %s',
    (mode) => {
      const stage = () => {
        const visit = launch();
        expect(session.requestAccess()).toBe(true);
        advance(mode === 'exiting' ? 2 : 8);
        if (mode === 'entering') {
          session.requestAccess();
          advance(3);
        }
        expect(visit.access.mode).toBe(mode);
        return visit;
      };
      const failed = stage();
      failed.rig = 'failed';
      advance(0.1);
      expect(failed.access.mode).toBe('seated');
      expect(session.requestAccess()).toBe(false);
      const visit = stage();
      const sim = session.combat.simulation;
      sim.player.health.hull = 0;
      advance(0.1);
      expect(visit.access.mode).toBe('seated');
      expect(sim.stations?.leases.size).toBe(0);
      expect(readVisit()?.profile.ships[0]?.status).toBe('destroyed');
      advance(6);
      session.respawn();
      expect(sim.player.health.destroyed).toBe(false);
      expect(sim.ships.size).toBe(1);
    },
  );
});
