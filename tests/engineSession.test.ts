import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRACTICE_TARGET } from '@/engine/combat/config';
import { Vector3 } from '@/engine/math/linear';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
} from '@/engine/navigation/HyperspaceController';
import { MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { computerVoices } from '@/features/characters/computerVoice';
import { missileInbound } from '@/features/combat/audio/missileThreat';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { ContextStub } from './helpers/audioStubs';

let windowTarget: EventTarget;
let documentTarget: EventTarget & { hidden: boolean; hasFocus: () => boolean };
const cleanups: (() => void)[] = [];
function setup(rendererFirst = false, session = new FlightSession()) {
  const update = vi.spyOn(session.engineAudio, 'update').mockImplementation(() => {});
  const unlock = vi.spyOn(session.engineAudio, 'unlock').mockImplementation(() => {});
  const stop = vi.spyOn(session.engineAudio, 'stop');
  const dispose = vi.spyOn(session.engineAudio, 'dispose');
  const focus = vi.fn();
  if (rendererFirst) session.markReady();
  cleanups.push(session.attach({ focus } as unknown as HTMLElement));
  if (!rendererFirst) session.markReady();
  return { session, update, unlock, stop, dispose, focus };
}
function key(type: string, code: string) {
  windowTarget.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }));
}
beforeEach(() => {
  useFlightStore.setState(useFlightStore.getInitialState(), true);
  useCombatStore.setState(useCombatStore.getInitialState(), true);
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  windowTarget = new EventTarget();
  documentTarget = Object.assign(new EventTarget(), {
    hidden: false,
    hasFocus: () => true,
  });
  vi.stubGlobal('window', windowTarget);
  vi.stubGlobal('document', documentTarget);
  vi.stubGlobal('AudioContext', undefined);
});
afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  cleanups.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('engine audio session boundaries', () => {
  it('uses the launch gesture to prepare enabled audio before the first flight key', async () => {
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } });
    const { unlock } = setup();
    await Promise.resolve();
    expect(unlock).toHaveBeenCalledOnce();
  });

  it('skips launch audio on muted or discarded mounts', async () => {
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } });
    const discarded = setup();
    cleanups.pop()?.();
    await Promise.resolve();
    expect(discarded.unlock).not.toHaveBeenCalled();
    useFlightStore.setState({ engineSound: false });
    const muted = setup();
    await Promise.resolve();
    expect(muted.unlock).not.toHaveBeenCalled();
  });

  it('announces Main damage, recovery and only a fresh local kill with speech muted', () => {
    const { session } = setup();
    expect(session.realm.metadata.id).toBe(MAIN_REALM_ID);
    useFlightStore.setState({ speechEnabled: false, computerVoice: 'ATLAS' });
    const sim = session.combat.simulation;
    const { player } = sim;
    const { health } = player;
    health.invulnerability = 0;
    const sample = () => {
      session.advance(0);
      return session.comms.notice()?.text;
    };
    expect(sample()).toBeUndefined();
    expect(session.comms.voice).toBe('ATLAS');
    sim.damage(player, health.shields);
    expect(sample()).toBe('Shields down.');
    sim.damage(player, health.config.hull / 2);
    expect(sample()).toBe('Hull integrity at fifty percent.');
    session.comms.stop();
    expect(sample()).toBeUndefined();
    health.step(health.config.regenerationDelay + 0.1);
    expect(sample()).toBe('Shields online.');
    session.comms.stop();
    health.step(health.config.shields / health.config.regeneration);
    expect(sample()).toBe('Shields restored.');
    sim.damage(player, 1);
    expect(sample()).toBeUndefined();
    for (const owner of ['other', player.id]) {
      const enemy = sim.spawn(PRACTICE_TARGET, player.position, player.orientation, true);
      if (!enemy) throw Error('Missing target');
      sim.damage(enemy, 500, owner);
      expect(sample()).toBe(owner === player.id ? 'Target neutralized.' : undefined);
      session.comms.stop();
      expect(sample()).toBeUndefined();
    }
  });

  it('recognizes missile locks and direct network intercepts, excluding friendly fire and misses', () => {
    const { session } = setup();
    const sim = session.combat.simulation;
    const { player } = sim;
    const missile = {
      id: 100,
      kind: 'missile' as const,
      owner: 'hostile',
      team: 'hostile' as const,
      targetId: 'other' as string | null,
      heading: new Vector3(),
      inheritedVelocity: new Vector3(),
      position: player.position.clone().add(new Vector3(100, 0, 0)),
      previous: new Vector3(),
      velocity: new Vector3(-100, 0, 0),
      speed: 100,
      damage: 5,
      turnRate: 1,
      life: 3,
      radius: 1,
      range: 300,
    };
    sim.projectiles.push(missile);
    session.advance(0);
    expect(session.comms.notice()).toBeNull();
    missile.targetId = player.id;
    session.advance(0);
    expect(session.comms.notice()?.text).toBe('Missile inbound.');
    missile.targetId = null;
    missile.owner = 'guest';
    expect(missileInbound(sim, 'guest')).toBe(false);
    missile.owner = 'other';
    expect(missileInbound(sim, 'guest')).toBe(true);
    missile.velocity.y = 70;
    expect(missileInbound(sim, 'guest')).toBe(false);
  });

  it.each([false, true])(
    'starts flight after input and renderer are ready (renderer first: %s)',
    (rendererFirst) => {
      const { focus, unlock } = setup(rendererFirst);
      expect(useFlightStore.getState()).toMatchObject({
        phase: 'flying',
        engineSound: true,
        pauseMenuOpen: false,
      });
      expect(focus).toHaveBeenCalledOnce();
      expect(unlock).not.toHaveBeenCalled();
      windowTarget.dispatchEvent(new Event('click'));
      expect(unlock).toHaveBeenCalledOnce();
    },
  );

  it('waits for a visible, focused window before enabling flight', () => {
    documentTarget.hidden = true;
    documentTarget.hasFocus = () => false;
    const { focus } = setup();
    expect(useFlightStore.getState().phase).toBe('ready');
    expect(focus).not.toHaveBeenCalled();
    documentTarget.hidden = false;
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(useFlightStore.getState().phase).toBe('ready');
    windowTarget.dispatchEvent(new Event('focus'));
    expect(useFlightStore.getState().phase).toBe('flying');
    expect(focus).toHaveBeenCalledOnce();
  });

  it.each(['Escape', 'blur', 'visibility'])(
    'cancels a docking approach on the %s input pause path',
    (path) => {
      const { session } = setup();
      session.shipAction({ kind: 'request-pad', stationId: 'solara-orbital' });
      expect(session.stationReadout.phase).toBe('requested');
      if (path === 'Escape') key('keydown', 'Escape');
      else if (path === 'blur') windowTarget.dispatchEvent(new Event('blur'));
      else {
        documentTarget.hidden = true;
        documentTarget.dispatchEvent(new Event('visibilitychange'));
        documentTarget.hidden = false;
      }
      expect(useFlightStore.getState().phase).toBe(path === 'Escape' ? 'paused' : 'flying');
      expect(session.stationReadout.phase).toBe('none');
      if (path === 'Escape') key('keydown', 'Escape');
      else if (path === 'blur') windowTarget.dispatchEvent(new Event('focus'));
      else documentTarget.dispatchEvent(new Event('visibilitychange'));
      expect(useFlightStore.getState().phase).toBe('flying');
      session.advance(1 / 120);
      expect(session.stationReadout.phase).toBe('none');
    },
  );
  it.each([MAIN_REALM_ID, 'flight-range'])(
    'reports measured thrust, cruise and braking in %s',
    (realmId) => {
      const realm = resolveRealm(realmId, true);
      const start = realm?.scenarios.find((scenario) => scenario.id === 'continuous');
      if (!realm || (realmId === 'flight-range' && !start)) throw Error('Missing realm or start');
      const { session, update, unlock } = setup(false, new FlightSession(realm, start));
      expect(unlock).not.toHaveBeenCalled();
      key('keydown', 'KeyW');
      expect(unlock).toHaveBeenCalledOnce();
      for (let frame = 0; frame < 10; frame++) session.advance(0.1);
      const input = update.mock.lastCall?.[0];
      expect(input).toMatchObject({
        speed: session.controller.speed,
        maxSpeed: session.controller.travelMaxSpeed,
        requestedThrottle: session.controller.throttleSetting,
        throttle: session.controller.enginePower,
        braking: 0,
      });
      expect(input?.driveEffort).toBeGreaterThan(0.8);
      key('keyup', 'KeyW');
      // Releasing W can leave the drive accelerating until it reaches the selected speed.
      for (let frame = 0; frame < 120 && session.controller.driveEffort > 0.001; frame++) {
        session.advance(0.1);
      }
      expect(input?.speed).toBeGreaterThan(0);
      expect(input?.driveEffort).toBeCloseTo(0);
      key('keydown', 'KeyS');
      useFlightStore.getState().toggleCamera();
      session.advance(0.1);
      expect(session.controller.brakingEffort).toBeGreaterThan(0);
      expect(update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          driveEffort: 0,
          braking: session.controller.brakingEffort,
          cockpit: true,
        }),
        0.1,
        true,
      );
    },
  );

  it('stops on blur/visibility, mute, reset, renderer failure and teardown', () => {
    const { session, update, stop, dispose } = setup();
    windowTarget.dispatchEvent(new Event('blur'));
    expect(stop).toHaveBeenCalled();
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(false);
    windowTarget.dispatchEvent(new Event('focus'));
    documentTarget.hidden = true;
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(useFlightStore.getState().phase).toBe('flying');
    documentTarget.hidden = false;
    documentTarget.dispatchEvent(new Event('visibilitychange'));

    session.toggleEngineSound();
    session.advance(0.1);
    expect(useFlightStore.getState().engineSound).toBe(false);
    expect(update.mock.lastCall?.[2]).toBe(false);
    key('keydown', 'Escape');
    session.reset();
    expect(useFlightStore.getState().engineSound).toBe(false);
    session.toggleEngineSound();
    key('keydown', 'Escape');
    session.rendererFailed();
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(false);
    cleanups.pop()?.();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it.each(computerVoices)('keeps the short collision caption for %s with speech muted', (voice) => {
    const { session } = setup();
    useFlightStore.setState({
      speechEnabled: false,
      computerVoice: voice,
      collisionWarning: { name: 'Solara Orbital', seconds: 2 },
    });
    session.advance(1 / 120);
    expect(session.comms.notice()?.text).toBe('Collision!');
  });

  it('plays collision alerts with other audio muted and stops them immediately on pause', () => {
    ContextStub.instances = [];
    vi.stubGlobal('AudioContext', ContextStub);
    useFlightStore.setState({ engineSound: false });
    useCombatStore.setState({ sound: false });
    const { session } = setup();
    const collisionWarning = { name: 'Solara Orbital', seconds: 2 };
    useFlightStore.setState({ collisionWarning });
    session.advance(1 / 120);
    expect(ContextStub.instances).toHaveLength(0);
    windowTarget.dispatchEvent(new Event('click'));
    session.advance(1 / 120);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]?.loop).toBe(true);
    key('keydown', 'KeyM');
    session.advance(1 / 120);
    expect(useExplorationStore.getState().overlay).toBe('local');
    expect(context.sources[0]?.stop).not.toHaveBeenCalled();
    key('keydown', 'KeyM');
    session.advance(1 / 120);
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]?.stop).not.toHaveBeenCalled();
    key('keydown', 'Escape');
    expect(context.sources[0]?.stop).toHaveBeenCalledOnce();

    session.toggleCollisionSound();
    key('keydown', 'Escape');
    useFlightStore.setState({ collisionWarning });
    session.advance(1 / 120);
    expect(context.sources).toHaveLength(1);
    expect(useFlightStore.getState().collisionWarning).toEqual(collisionWarning);
    expect(useFlightStore.getState().collisionSound).toBe(false);
  });

  it('keeps full engine audio on the map, preserving voices through departure and muting on pause', () => {
    const { session, stop, update } = setup();
    session.advance(0.1);
    stop.mockClear();
    session.exploration.openMap('local');
    expect(useFlightStore.getState().phase).toBe('flying');
    session.advance(0.1);
    expect(update).toHaveBeenLastCalledWith(expect.anything(), 0.1, true);
    session.exploration.openMap('galaxy');
    session.advance(0.1);
    expect(update).toHaveBeenLastCalledWith(expect.anything(), 0.1, true);
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    session.advance(0.1);
    expect(stop).not.toHaveBeenCalled();
    key('keydown', 'Escape');
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(false);
    key('keydown', 'Escape');
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(true);
    session.toggleEngineSound();
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(false);
  });

  it('carries engines through alignment, fades during ignition and restores engines on arrival', async () => {
    const { session, update, unlock } = setup();
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    expect(unlock).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(session.exploration.jump.prepared).toBe(true));
    session.advance(0);
    expect(update.mock.lastCall?.[2]).toBe(true);
    expect(update.mock.lastCall?.[3]).toBe(1);
    // Sample mid-charge. At ignition the converter has already taken over.
    const midpoint =
      session.exploration.jump.duration('ALIGNMENT') +
      (HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.ignitionStart) / 2;
    for (let frame = 0; frame < Math.round(midpoint * 10); frame++) session.advance(0.1);
    expect(update.mock.lastCall?.[3]).toBeGreaterThan(0);
    expect(update.mock.lastCall?.[3]).toBeLessThan(0.65);
    windowTarget.dispatchEvent(new Event('blur'));
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(false);
    windowTarget.dispatchEvent(new Event('focus'));
    session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(true);
    for (let frame = 0; frame < 30; frame++) session.advance(0.1);
    expect(update.mock.lastCall?.[2]).toBe(false);
    const jump = session.exploration.jump;
    const frames = Math.ceil((jump.journeyDuration + 0.5) * 60);
    let exitLevel = 0;
    let overlap = 0;
    let held = false;
    const hyper = vi.spyOn(session.exploration.audio, 'update');
    useFlightStore.getState().toggleCamera();
    for (let frame = 0; frame < frames; frame++) {
      if (jump.phase === 'EXITING' && !held) {
        session.advance(0.1);
        expect(update.mock.lastCall?.[2]).toBe(false);
        expect(jump.elapsed).toBe(0);
        held = true;
      }
      session.exploration.markArrivalReady(session.exploration.world.definition.id);
      session.advance(1 / 60);
      if (jump.phase !== 'EXITING') continue;
      const call = update.mock.lastCall;
      if (jump.progress <= HYPERSPACE_EXIT.brakingStart) {
        expect(call?.[2]).toBe(false);
        continue;
      }
      expect(hyper.mock.lastCall?.[2]).toBe(true);
      expect(call?.[0]).toMatchObject({
        speed: session.controller.travelMaxSpeed,
        throttle: 1,
        driveEffort: 0,
        cockpit: true,
      });
      expect(call?.[2]).toBe(true);
      expect(call?.[4]).toBe(true);
      const level = call?.[3] ?? 0;
      expect(level).toBeGreaterThanOrEqual(exitLevel);
      expect(level - exitLevel).toBeLessThan(0.02);
      exitLevel = level;
      overlap++;
    }
    expect(overlap).toBeGreaterThan(150);
    expect(exitLevel).toBeCloseTo(1, 3);
    expect(session.exploration.world.definition.id).toBe('vesper');
    expect(useFlightStore.getState().phase).toBe('flying');
    expect(update.mock.lastCall?.[2]).toBe(true);
  });
});
