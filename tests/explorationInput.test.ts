import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
} from '@/engine/navigation/HyperspaceController';
import { jumpBodyRadius, travelDirection } from '@/engine/navigation/hyperspaceRoute';
import { tangentFrame } from '@/engine/planetary/coordinates';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { MAX_SUBLIGHT_THROTTLE, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { portPose } from '@/engine/stations/stationGeometry';
import { approachForecast } from '@/features/exploration/approachWeather';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { weatherAddress } from '@/features/exploration/mapWeather';
import { FLIGHT_CONFIG } from '@/features/flight/config';
import { FlightSession } from '@/features/flight/FlightSession';
import { spaceDisplay } from '@/features/flight/instrumentModes';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useSceneStore } from '@/stores/sceneStore';

let session: FlightSession;
let windowTarget: EventTarget;
let doc: EventTarget & { hidden: boolean };
let detach = () => {};
function key(code: string, repeat = false, modifiers: KeyboardEventInit = {}) {
  const event = Object.assign(
    new Event('keydown', { cancelable: true }),
    { code, repeat },
    modifiers,
  );
  windowTarget.dispatchEvent(event);
  return event;
}
function release(code: string) {
  windowTarget.dispatchEvent(Object.assign(new Event('keyup'), { code }));
}
function advance(seconds: number) {
  for (let frame = 0; frame < seconds * 120; frame += 1) {
    session.exploration.markArrivalReady(session.exploration.world.definition.id);
    session.advance(1 / 120);
  }
}

function stageBlockedDeparture() {
  const world = session.exploration.world;
  const star = world.definition.bodies.find((body) => body.kind === 'star');
  if (!star) throw new Error('Missing star fixture.');
  const start = new Vector3(0, 0, jumpBodyRadius(world, star, 0) - 60);
  session.exploration.openMap('galaxy');
  session.controller.relocate(start, new Quaternion());
  session.exploration.syncPose(start, new Quaternion());
  session.exploration.selectDestination('vesper');
  expect(session.exploration.beginJump()).toBe(false);
  expect(useExplorationStore.getState().departure).toMatchObject({ ready: false });
}

beforeEach(() => {
  useFlightStore.setState(useFlightStore.getInitialState(), true);
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  useExplorationStore.setState({ soundEnabled: false });
  windowTarget = new EventTarget();
  doc = Object.assign(new EventTarget(), {
    hidden: false,
    hasFocus: () => true,
  });
  vi.stubGlobal('window', windowTarget);
  vi.stubGlobal('document', doc);
  const target = { focus: vi.fn() } as unknown as HTMLElement;
  session = new FlightSession();
  detach = session.attach(target);
  session.markReady();
});
afterEach(() => {
  detach();
  vi.unstubAllGlobals();
});

describe('exploration input integration', () => {
  it('pins the display across camera changes without changing the route, controls or selected throttle', () => {
    const site = session.exploration.world.positions.get('pelagos-survey');
    const center = session.exploration.world.positions.get('pelagos');
    if (!site || !center) throw Error('Missing survey site');
    const up = site.clone().sub(center).normalize();
    session.controller.relocate(
      site.clone().addScaledVector(up, 1500),
      tangentFrame(up),
      25,
      'travel',
    );
    advance(0.25);
    const display = () => usePlanetaryStore.getState().display;
    expect(display().bodyId).toBe('pelagos');
    key('KeyW');
    advance(0.25);
    const throttle = session.controller.throttleSetting;
    expect(throttle).toBeGreaterThan(0);
    key('KeyZ');
    expect(display().manual).toBe(true);
    expect(session.controller.throttleSetting).toBe(throttle);
    advance(0.15);
    expect(session.controller.throttleSetting).toBeGreaterThan(throttle);
    release('KeyW');
    const forecast = session.collisionForecast;
    const profile = useFlightStore.getState().terrainProfile;
    key('Backslash');
    expect(display().vision).toBeNull();
    key('KeyT');
    key('KeyT', true);
    expect(display().vision).toBe(false);
    expect(session.collisionForecast).toBe(forecast);
    expect(useFlightStore.getState().terrainProfile).toBe(profile);
    key('KeyZ', true);
    key('KeyC');
    advance(0.2);
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    expect(display().manual).toBe(true);
    expect(display().vision).toBe(false);
    key('KeyM');
    key('KeyT');
    key('KeyZ');
    expect(display().vision).toBe(false);
    expect(display().manual).toBe(true);
    session.goToMapDestination('solara', 'pelagos-survey');
    advance(0.25);
    const revision = session.autopilotRoute?.revision;
    expect(revision).toBeDefined();
    key('KeyT');
    expect(display().vision).toBeNull();
    key('KeyZ');
    expect(display().manual).toBe(false);
    advance(0.15);
    expect(session.autopilotRoute?.revision).toBe(revision);
    expect(session.autopilotContactId).toBe('pelagos-survey');
  });

  it.each(['Tab', 'click'] as const)(
    'uses %s to lock an obstructed departure and automatically jumps at the waypoint',
    async (input) => {
      const confirm = input === 'Tab' ? () => key('Tab') : session.contextAction;
      stageBlockedDeparture();
      confirm();
      expect(session.exploration.jump.phase).toBe('IDLE');
      expect(useFlightStore.getState().contextAction?.kind).toBe('engage-autopilot');
      confirm();
      advance(0.25);
      expect(session.autopilotRoute?.path).toHaveLength(1);
      expect(session.exploration.jump.phase).toBe('IDLE');
      expect(session.autopilotCruiseSpeed).toBe(session.controller.travelMaxSpeed);
      for (let second = 0; second < 50 && !session.exploration.jump.busy; second++) advance(1);
      expect(session.exploration.jump.phase).toBe('ALIGNMENT');
      expect(useExplorationStore.getState().departure).toBeNull();
      expect(session.autopilotRoute).toBeNull();
      for (let second = 0; second < 25 && session.exploration.jump.busy; second++) {
        await Promise.resolve();
        advance(1);
      }
      expect(session.exploration.world.definition.id).toBe('vesper');
      expect(session.exploration.jump.busy).toBe(false);
      expect(useFlightStore.getState().phase).toBe('flying');
    },
  );

  it.each(['before', 'after'] as const)(
    'hands back the jump to Tab when steering takes over %s the lane clears',
    (takeover) => {
      stageBlockedDeparture();
      key('Tab');
      // Keep the ship stationary through the turn so takeover can be tested on either side
      // of the clearance boundary, even with automatic cruise on engagement.
      key('KeyS');
      key('Tab');
      // Allow the slower 180-degree reversal to settle before applying forward thrust.
      advance(9);
      expect(new Vector3(0, 0, -1).applyQuaternion(session.orientation).z).toBeGreaterThan(0.999);
      release('KeyS');
      expect(session.controller.throttleSetting).toBe(0);
      key('KeyW');
      advance(1);
      release('KeyW');
      const waypoint = session.exploration.departureLock?.point.clone();
      if (!waypoint) throw new Error('Missing launch waypoint.');
      if (takeover === 'after') {
        for (let i = 0; i < 1200 && !useExplorationStore.getState().departure?.ready; i++)
          advance(1 / 120);
        expect(useExplorationStore.getState().departure?.ready).toBe(true);
        expect(session.exploration.departureLock?.point).toEqual(waypoint);
      }
      expect(session.autopilotDepartureId).toBe('vesper');
      key('ArrowRight');
      expect(session.autopilotRoute).toBeNull();
      expect(Boolean(session.exploration.departureLock)).toBe(takeover === 'before');
      release('ArrowRight');
      advance(8);
      expect(session.position.z).toBeGreaterThan(waypoint.z);
      expect(session.exploration.departureLock).toBeNull();
      expect(useExplorationStore.getState()).toMatchObject({
        destinationId: 'vesper',
        departure: { ready: true, waypoint: null, distance: 0 },
        jump: { phase: 'IDLE' },
      });
      expect(useFlightStore.getState().contextAction?.kind).not.toBe('engage-autopilot');
      key('Tab');
      expect(session.exploration.jump.phase).toBe('ALIGNMENT');
      expect(session.exploration.jump.destinationId).toBe('vesper');
    },
  );

  it('launches on verified clearance without flying out to the padded gate', () => {
    stageBlockedDeparture();
    key('Tab');
    key('Tab');
    const waypoint = session.exploration.departureLock?.point.clone();
    if (!waypoint) throw new Error('Missing waypoint');
    advance(0.25);
    session.controller.relocate(waypoint.clone().add(new Vector3(0, 0, -100)), new Quaternion());
    session.combat.simulation.player.sync();
    advance(0.25);
    expect(session.exploration.jump.phase).toBe('ALIGNMENT');
    expect(session.autopilotRoute).toBeNull();
  });

  it('retires a stale autopilot offer when the lane opens between HUD updates', () => {
    stageBlockedDeparture();
    key('Tab');
    const waypoint = session.exploration.departureLock?.point;
    if (!waypoint) throw new Error('Missing launch waypoint.');
    session.controller.relocate(waypoint, new Quaternion());
    session.combat.simulation.player.sync();
    expect(useFlightStore.getState().contextAction?.kind).toBe('engage-autopilot');
    key('Tab');
    expect(session.autopilotDepartureId).toBeNull();
    expect(session.exploration.jump.phase).toBe('IDLE');
    expect(useExplorationStore.getState().departure).toMatchObject({ ready: true, waypoint: null });
    expect(useFlightStore.getState().contextAction?.kind).not.toBe('engage-autopilot');
    key('Tab');
    expect(session.exploration.jump.phase).toBe('ALIGNMENT');
  });

  it('keeps the automatic departure through map browsing and closing during clearance', async () => {
    stageBlockedDeparture();
    key('Tab');
    key('Tab');
    const waypoint = session.exploration.departureLock?.point;
    if (!waypoint) throw new Error('Missing departure waypoint');
    let approve!: (allowed: boolean) => void;
    session.exploration.authorizeJump = () =>
      new Promise((resolve) => {
        approve = resolve;
      });
    key('KeyM');
    advance(0.25);
    expect(session.autopilotDepartureId).toBe('vesper');
    session.controller.relocate(waypoint, new Quaternion());
    session.combat.simulation.player.sync();
    advance(0.25);
    expect(session.exploration.awaitingJumpClearance).toBe(true);
    key('Escape');
    expect(useExplorationStore.getState().overlay).toBeNull();
    approve(true);
    await Promise.resolve();
    expect(session.exploration.jump.phase).toBe('ALIGNMENT');
  });

  it('cancels pending automatic clearance without losing the course or a later manual request', async () => {
    stageBlockedDeparture();
    const approvals: ((allowed: boolean) => void)[] = [];
    session.exploration.authorizeJump = () =>
      new Promise<boolean>((resolve) => approvals.push(resolve));
    const cancelTravel = vi.spyOn(session.multiplayer.network, 'cancelTravel');
    key('Tab');
    key('Tab');
    const waypoint = session.exploration.departureLock?.point;
    if (!waypoint) throw new Error('Missing launch waypoint.');
    session.controller.relocate(waypoint, new Quaternion());
    session.combat.simulation.player.sync();
    advance(0.25);
    expect(session.exploration.awaitingJumpClearance).toBe(true);
    key('KeyR');
    release('KeyR');
    expect(cancelTravel).toHaveBeenCalledOnce();
    expect(session.exploration.awaitingJumpClearance).toBe(false);
    expect(useFlightStore.getState().phase).toBe('flying');
    expect(useExplorationStore.getState()).toMatchObject({
      destinationId: 'vesper',
      departure: { ready: true, waypoint: null },
    });
    key('Tab');
    expect(approvals).toHaveLength(2);
    approvals[0]?.(true);
    await Promise.resolve();
    expect(session.exploration.jump.phase).toBe('IDLE');
    expect(session.exploration.awaitingJumpClearance).toBe(true);
    approvals[1]?.(true);
    await Promise.resolve();
    expect(session.exploration.jump.phase).toBe('ALIGNMENT');
  });

  it('fires in Main without a switch and ignores G and Shift alone', () => {
    expect(session.controller.weaponsEnabled).toBe(true);
    key('Space');
    key('KeyG');
    key('ShiftLeft');
    advance(0.2);
    expect(session.controller.flightMode).toBe('travel');
    expect(session.controller.snapshot().assistance).toBe(true);
    expect(session.controller.isBoosting).toBe(false);
    expect(session.combat.simulation.events.some((event) => event.kind === 'fired')).toBe(true);
  });

  it('updates the Main stop estimate when Shift changes during a held brake', () => {
    session.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion(), 100000);
    session.combat.simulation.player.sync();
    key('KeyS');
    advance(0.2);
    const normal = useFlightStore.getState().telemetry.brakingDistance;
    key('ShiftLeft');
    advance(0.2);
    const shifted = useFlightStore.getState().telemetry.brakingDistance;
    expect(shifted).toBeLessThan(normal * 0.55);
    release('ShiftLeft');
    advance(0.2);
    const released = useFlightStore.getState().telemetry;
    expect(released.brakingDistance).toBeGreaterThan(shifted);
    expect(released.speed).toBeLessThan(100000);
    expect(session.controller.isBoosting).toBe(false);
  });

  it.each([false, true])('warns without overriding pilot speed (autopilot %s)', (auto) => {
    // Start clear of the orbital station on the manual heading.
    session.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion());
    session.combat.simulation.player.sync();
    session.controller.relocate(
      new Vector3(0, 1_500_000, 0),
      new Quaternion(),
      session.controller.travelMaxSpeed,
    );
    session.combat.simulation.player.sync();
    session.controller.setFuel(0.3);
    session.exploration.selectTarget('cairn');
    if (auto) key('Tab');
    advance(0.3);
    expect(session.autopilotActive).toBe(auto);
    expect(useFlightStore.getState().destinationFuel?.warning).toBe(false);
    session.controller.setFuel(0.01);
    advance(0.2);
    expect(useFlightStore.getState().destinationFuel?.warning).toBe(true);
    expect(session.autopilotActive).toBe(auto);
    expect(session.autopilotCruiseSpeed ?? session.controller.speed).toBeCloseTo(
      session.controller.travelMaxSpeed,
    );
    key('KeyS');
    advance(1);
    release('KeyS');
    expect(session.controller.speed).toBeLessThan(session.controller.travelMaxSpeed);
    key('KeyX');
    expect(useFlightStore.getState().destinationFuel).toBeNull();
  });

  it('accelerates after double W, cancels with S and still stops on double S', () => {
    session.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion());
    session.combat.simulation.player.sync();
    const tap = (code: string) => {
      key(code);
      windowTarget.dispatchEvent(Object.assign(new Event('keyup'), { code }));
    };
    tap('KeyW');
    tap('KeyW');
    session.advance(1 / 240);
    expect(session.controller.throttleSetting).toBe(0);
    session.advance(1 / 240);
    expect(session.controller.throttleSetting).toBeGreaterThan(0);
    const initial = session.controller.speed;
    advance(0.25);
    expect(session.controller.speed).toBeGreaterThan(initial);
    expect(session.controller.getTelemetry().boosting).toBe(false);
    const speed = session.controller.speed;
    tap('KeyS');
    advance(0.2);
    expect(session.controller.speed).toBeCloseTo(speed);
    tap('KeyS');
    advance(1 / 120);
    expect(session.controller.throttleSetting).toBe(0);
    expect(session.controller.speed).toBeGreaterThan(0);
    advance(2);
    expect(session.controller.speed).toBeLessThan(speed);
    expect(session.controller.throttleSetting).toBe(0);
  });

  it('ends hands-free acceleration at the fitted limit', () => {
    const limit = session.controller.travelMaxSpeed;
    session.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion(), limit - 100);
    session.combat.simulation.player.sync();
    key('KeyW');
    release('KeyW');
    key('KeyW');
    release('KeyW');
    expect(session.automaticThrottle).toBe('accelerate');
    key('ShiftLeft');
    release('ShiftLeft');
    advance(0.5);
    expect(session.controller.speed).toBeCloseTo(limit);
    expect(session.automaticThrottle).toBeNull();
    expect(session.fastThrottle).toBe(false);
  });

  it('toggles automatic braking after release and clears it at rest', () => {
    session.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion(), 5000);
    session.combat.simulation.player.sync();
    for (const code of ['KeyS', 'KeyS', 'ShiftRight']) {
      key(code);
      release(code);
    }
    advance(0.25);
    expect(session.automaticThrottle).toBe('brake');
    expect(session.fastThrottle).toBe(true);
    const fast = useFlightStore.getState().telemetry.brakingDistance;
    key('ShiftLeft');
    release('ShiftLeft');
    advance(0.2);
    expect(session.fastThrottle).toBe(false);
    expect(useFlightStore.getState().telemetry.brakingDistance).toBeGreaterThan(fast);
    key('ShiftRight');
    release('ShiftRight');
    advance(8);
    expect(session.controller.speed).toBeCloseTo(0);
    expect(session.automaticThrottle).toBeNull();
    expect(session.fastThrottle).toBe(false);
  });

  it('cycles all four views with C and ignores held-key repeats', () => {
    expect(useFlightStore.getState().cameraMode).toBe('chase');
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    key('KeyC', true);
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('rear');
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('cinematic');
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('chase');
  });

  it('requests hand flight on Shift+Tab and ignores repeat before cancellation', () => {
    const before = session.exploration.navigation.targetId;
    key('ShiftLeft');
    expect(key('Tab', false, { shiftKey: true }).defaultPrevented).toBe(true);
    expect(key('Tab', true, { shiftKey: true }).defaultPrevented).toBe(true);
    expect(session.exploration.navigation.targetId).toBe(before);
    release('ShiftLeft');
    expect(session.stationReadout.approach?.manual).toBe(true);
    expect(session.controller.flightLocked).toBe(false);
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(session.stationReadout.phase).toBe('none');
    expect(session.exploration.navigation.targetId).toBe(before);
    expect(key('Tab', true).defaultPrevented).toBe(true);
    expect(session.autopilotActive).toBe(false);
    expect(key('Tab', false, { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(key('Tab', false, { altKey: true }).defaultPrevented).toBe(false);
  });

  it('switches approach control with Shift+Tab without carrying over a held key', () => {
    const change = () => key('Tab', false, { shiftKey: true });
    change();
    advance(0.2);
    const original = session.stationReadout;
    expect(original.approach?.manual).toBe(true);
    key('KeyD');
    advance(0.15);
    change();
    advance(0.2);
    expect(session.stationReadout.approach?.manual).toBe(false);
    expect(session.controller.flightLocked).toBe(true);
    expect(session.stationReadout.portId).toBe(original.portId);
    change();
    advance(0.2);
    expect(session.stationReadout.approach?.manual).toBe(true);
    expect(session.controller.flightLocked).toBe(false);
    expect(session.combat.simulation.player.command.flight.strafe).toBe(0);
    release('KeyD');
    key('Tab');
    expect(session.stationReadout.phase).toBe('none');
  });

  it('guards focus and scrolling only while the pilot owns the keyboard', () => {
    const keys = ['Tab', 'F6', 'F10', 'ContextMenu', 'Home', 'PageDown', 'Slash', 'Backspace'];
    function check(captured: boolean) {
      for (const code of keys)
        expect(key(code, false, { shiftKey: true }).defaultPrevented, code).toBe(captured);
    }
    check(true);
    key('KeyM');
    check(false);
    key('Escape');
    check(true);
    key('Escape');
    check(false);
    key('Escape');
    windowTarget.dispatchEvent(new Event('blur'));
    check(false);
    windowTarget.dispatchEvent(new Event('focus'));
    check(true);
    detach();
    detach = () => {};
    check(false);
  });

  it('uses Tab for station selection while leaving focused-control and map focus alone', () => {
    const before = session.exploration.navigation.targetId;
    key('Tab');
    const selected = session.exploration.navigation.targetId;
    expect(selected).not.toBe(before);
    expect(selected).toBe(session.stationReadout.stationId);
    expect(session.stationReadout.phase).toBe('none');
    expect(useFlightStore.getState().contextAction?.kind).toBe('engage-autopilot');
    const focused = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab' });
    Object.defineProperty(focused, 'target', { value: { tagName: 'BUTTON' } });
    windowTarget.dispatchEvent(focused);
    expect(focused.defaultPrevented).toBe(false);
    expect(session.exploration.navigation.targetId).toBe(selected);
    key('KeyM');
    key('Tab');
    expect(session.exploration.navigation.targetId).toBe(selected);
    expect(useFlightStore.getState().contextFeedback).toBeNull();
  });

  it('uses Tab to select a navigation target if the ship gains speed near a berth', () => {
    expect(useFlightStore.getState().contextAction?.kind).toBe('target');
    const pilot = session.combat.simulation.player;
    const speed = DOCKING_CONFIG.requestMaxSpeed + 100;
    session.controller.resolveMotion(pilot.position, new Vector3(0, 0, speed));
    pilot.sync();

    const before = session.exploration.navigation.targetId;
    session.offerReticleTarget({ id: 'solara-orbital', name: 'Solara Orbital', mode: 'travel' });
    key('Tab');

    expect(session.exploration.navigation.targetId).not.toBe(before);
    expect(session.stationReadout.phase).toBe('none');
    expect(useFlightStore.getState().contextAction).toMatchObject({
      kind: 'engage-autopilot',
      target: { kind: 'contact', id: session.exploration.navigation.targetId },
    });
    expect(useFlightStore.getState().contextFeedback).toMatchObject({
      status: 'confirmed',
      message: 'Navigation target selected',
    });
    expect(useFlightStore.getState().notice).toBeNull();
  });

  it('switches a manual lock to the new reticle contact and engages it on the next Tab', () => {
    session.offerReticleTarget({ id: 'pelagos', name: 'Pelagos', mode: 'travel' });
    key('Tab');
    session.offerReticleTarget({ id: 'lyra', name: 'Lyra', mode: 'travel' });
    expect(useFlightStore.getState().contextAction).toMatchObject({
      kind: 'target',
      targetId: 'lyra',
    });
    key('Tab');
    expect(session.exploration.navigationLock).toBe('lyra');
    expect(session.autopilotActive).toBe(false);
    expect(useFlightStore.getState().contextAction).toMatchObject({
      kind: 'engage-autopilot',
      target: { kind: 'contact', id: 'lyra' },
    });
    // The reticle stops suggesting a contact once it becomes the current lock.
    session.offerReticleTarget(null);
    key('Tab');
    expect(session.autopilotContactId).toBe('lyra');
  });

  it('switches between a chart destination and a ship without clearing the lock', () => {
    session.combat.encounter.begin(true);
    advance(0.1);
    const ship = [...session.combat.simulation.ships.values()].find((s) => s.team === 'hostile');
    if (!ship) throw new Error('Missing practice ship');
    session.exploration.selectTarget('pelagos-survey');
    session.offerReticleTarget({ id: ship.id, name: ship.config.name, mode: 'travel' });
    key('Tab');
    expect(session.combat.simulation.targetId).toBe(ship.id);
    expect(session.autopilotActive).toBe(false);
    expect(session.exploration.navigationLock).toBe('pelagos-survey');
    session.offerReticleTarget({ id: 'solara-orbital', name: 'Solara Orbital', mode: 'travel' });
    key('Tab');
    expect(session.shipLock).toBeUndefined();
    expect(session.exploration.navigationLock).toBe('solara-orbital');
    expect(session.autopilotActive).toBe(false);
    key('Tab');
    expect(session.autopilotContactId).toBe('solara-orbital');
  });

  it('keeps Tab available to disengage before switching to a new reticle contact', () => {
    session.offerReticleTarget({ id: 'pelagos', name: 'Pelagos', mode: 'travel' });
    expect(useFlightStore.getState().contextAction).toMatchObject({ kind: 'target' });
    key('Tab');
    expect(session.exploration.navigationLock).toBe('pelagos');
    expect(session.autopilotContactId).toBeNull();
    key('Tab');
    expect(session.autopilotContactId).toBe('pelagos');
    session.offerReticleTarget({ id: 'lyra', name: 'Lyra', mode: 'travel' });
    // Crossing another marker must not steal the disengage action.
    key('Tab');
    expect(session.exploration.navigationLock).toBe('pelagos');
    expect(session.autopilotContactId).toBeNull();
    key('Tab');
    expect(session.exploration.navigationLock).toBe('lyra');
    expect(session.autopilotContactId).toBeNull();
  });

  it.each([
    ['solara-orbital', 'solara-orbital'],
    ['pelagos-capital-0', 'pelagos-capital-0-spaceport'],
    ['cairn-outpost-0-spaceport', 'cairn-outpost-0-spaceport'],
  ])(
    'continues the %s approach through capture without a docking key',
    (target, stationId) => {
      const world = session.exploration.world;
      const station = world.definition.stations?.find((entry) => entry.id === stationId);
      const port = station?.ports[0];
      if (!station || !port) throw new Error('Missing docking fixture');
      if (station.surfaceAnchor) {
        const pose = portPose(world, station, port);
        const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().copy(pose.orientation));
        session.controller.relocate(
          pose.approach.addScaledVector(up, 3500),
          pose.orientation,
          0,
          'travel',
        );
        session.combat.simulation.player.sync();
      }
      session.exploration.selectTarget(target);
      key('Tab');
      advance(0.25);
      expect(session.autopilotRoute?.port).toBeTruthy();
      expect(useFlightStore.getState().contextAction?.kind).toBe('release-autopilot');
      for (let i = 0; i < 65 && session.stationReadout.phase !== 'landed'; i++) advance(1);
      expect(session.stationReadout).toMatchObject({ stationId, phase: 'landed' });
      expect(session.autopilotRoute).toBeNull();
      expect(useFlightStore.getState().contextAction).toMatchObject({
        kind: 'ship',
        action: { kind: 'takeoff' },
      });
    },
    15000,
  );

  it.each([0, 60, 120])(
    'keeps a %i m/s inbound approach inside the hangar lane moving toward the berth',
    (speed) => {
      const world = session.exploration.world;
      const station = world.definition.stations?.find((entry) => entry.id === 'solara-orbital');
      const port = station?.ports[0];
      if (!station || !port) throw new Error('Missing hangar');
      const pose = portPose(world, station, port);
      const start = pose.overhead.clone().lerp(pose.approach, 0.5);
      const inbound = pose.overhead.clone().sub(start).normalize();
      const velocity = pose.velocity.clone().addScaledVector(inbound, speed);
      session.controller.relocate(start, pose.orientation, 0, 'travel');
      session.controller.resolveMotion(start, velocity);
      const player = session.combat.simulation.player;
      player.sync();
      session.exploration.selectTarget(station.id);
      key('Tab');
      advance(1 / 120);
      expect(player.position.distanceTo(pose.position)).toBeLessThan(
        start.distanceTo(pose.position),
      );
      expect(player.velocity.distanceTo(velocity)).toBeLessThanOrEqual(
        DOCKING_CONFIG.approachAcceleration / 120 + 1e-6,
      );
      advance(0.25);
      expect(session.stationReadout).toMatchObject({ phase: 'aligning', portId: port.id });
      advance(20);
      expect(session.stationReadout.phase).toBe('landed');
    },
  );

  it('hands a clear autopilot arrival to the station at speed and brakes before capture', () => {
    session.exploration.selectTarget('solara-orbital');
    key('Tab');
    for (let i = 0; i < 300 && session.stationReadout.phase === 'none'; i++) advance(0.1);
    expect(session.stationReadout.speed).toBeGreaterThan(100);
    expect(session.stationReadout.speed).toBeLessThanOrEqual(DOCKING_CONFIG.requestMaxSpeed + 1e-6);
    for (let i = 0; i < 200 && session.stationReadout.phase !== 'final'; i++) advance(0.1);
    expect(session.stationReadout.phase).toBe('final');
    expect(session.stationReadout.speed).toBeLessThanOrEqual(DOCKING_CONFIG.captureMaxSpeed);
    advance(14);
    expect(session.stationReadout.phase).toBe('landed');
  });

  it('intercepts the entrance from high above the pad before landing', () => {
    const world = session.exploration.world;
    const station = world.definition.stations?.find(
      (entry) => entry.id === 'pelagos-capital-0-spaceport',
    );
    const port = station?.ports[0];
    if (!station || !port) throw new Error('Missing pad');
    const pose = portPose(world, station, port);
    const up = pose.position.clone().set(0, 1, 0).applyQuaternion(pose.orientation);
    const start = pose.position.clone().addScaledVector(up, 1500);
    session.controller.relocate(start, pose.orientation, 0, 'travel');
    session.controller.resolveMotion(start, pose.velocity);
    const player = session.combat.simulation.player;
    player.sync();
    session.exploration.selectTarget(station.id);
    key('Tab');
    let drift = 0;
    for (let i = 0; i < 350 && session.stationReadout.phase !== 'landed'; i++) {
      advance(0.1);
      const current = portPose(world, station, port);
      up.set(0, 1, 0).applyQuaternion(current.orientation);
      const offset = player.position.clone().sub(current.position);
      drift = Math.max(drift, offset.addScaledVector(up, -offset.dot(up)).length());
    }
    expect(session.stationReadout.phase).toBe('landed');
    expect(drift).toBeGreaterThan(350);
    expect(drift).toBeLessThan(410);
  });

  it('changes berths when the selected hangar is claimed during the approach', () => {
    const stations = session.combat.simulation.stations;
    if (!stations) throw new Error('Station fixture missing');
    session.exploration.selectTarget('solara-orbital');
    key('Tab');
    advance(1);
    const original = session.autopilotRoute?.port;
    const berth = session.stationReadout.ports.find((port) => port.name === original);
    if (!berth) throw new Error('Missing approach berth');
    stations.occupancy.set(`solara-orbital/${berth.id}`, 'guest');
    advance(0.5);
    expect(session.autopilotRoute?.port).not.toBe(original);
    for (let i = 0; i < 30 && session.stationReadout.phase === 'none'; i++) advance(1);
    expect(session.stationReadout.phase).not.toBe('none');
    expect(session.stationReadout.portName).not.toBe(original);
    expect(stations.occupancy.get(`solara-orbital/${berth.id}`)).toBe('guest');
  });

  it('reports a full destination and never requests clearance at a different station', () => {
    const stations = session.combat.simulation.stations;
    if (!stations) throw new Error('Station fixture missing');
    const stationId = 'cairn-outpost-0-spaceport';
    const station = session.exploration.world.definition.stations?.find((s) => s.id === stationId);
    if (!station) throw new Error('Missing outpost');
    for (const port of station.ports) stations.occupancy.set(`${stationId}/${port.id}`, 'guest');
    session.exploration.selectTarget('cairn-outpost-0');
    key('Tab');
    advance(0.25);
    expect(session.autopilotRoute?.stage).toBe('Waiting for berth');
    expect(session.stationReadout.phase).toBe('none');
    stations.occupancy.clear();
    advance(0.5);
    expect(session.autopilotRoute?.port).toBeTruthy();
  });

  it('carries held cruise through the handoff and allows cancellation with Tab', () => {
    session.exploration.selectTarget('solara-orbital');
    key('Tab');
    key('KeyW');
    for (let i = 0; i < 30 && session.stationReadout.phase === 'none'; i++) advance(1);
    expect(useFlightStore.getState().contextAction?.kind).toBe('release-autopilot');
    expect(session.autopilotRoute?.stage).toBe('Landing');
    key('Tab');
    advance(1);
    expect(session.stationReadout.phase).toBe('none');
    expect(session.autopilotRoute).toBeNull();
  });

  it('flies the selected route through capture while the map stays open', () => {
    session.exploration.selectTarget('solara-orbital');
    key('Tab');
    advance(0.25);
    key('KeyM');
    for (let i = 0; i < 65 && session.stationReadout.phase !== 'landed'; i++) advance(1);
    expect(session.stationReadout).toMatchObject({ stationId: 'solara-orbital', phase: 'landed' });
    expect(session.autopilotActive).toBe(false);
    expect(useExplorationStore.getState().overlay).toBe('local');
  }, 15000);

  it('keeps the selection for manual flight when the pilot closes the map without GO', () => {
    key('KeyM');
    session.exploration.selectTarget('pelagos-capital-0');
    key('Escape');
    expect(session.exploration.navigationLock).toBe('pelagos-capital-0');
    expect(session.autopilotActive).toBe(false);
    key('Tab');
    expect(session.autopilotStation?.id).toBe('pelagos-capital-0-spaceport');
  });

  it('ignores an empty local selection and invalid remote contacts without losing the map', () => {
    key('KeyM');
    for (const [system, contact] of [
      ['solara', null],
      ['vesper', 'pelagos'],
      ['invalid', null],
    ] as const) {
      session.goToMapDestination(system, contact);
      expect(useExplorationStore.getState().overlay).toBe('local');
      expect(session.autopilotActive).toBe(false);
    }
  });

  it('starts a spaceport route from the paused chart and preserves it on repeat selection', () => {
    const port = 'pelagos-capital-0-spaceport';
    key('KeyG');
    key('Escape');
    key('KeyM');
    session.goToMapDestination('solara', port);
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(useFlightStore.getState()).toMatchObject({
      phase: 'flying',
      pauseMenuOpen: false,
    });
    expect(session.exploration.navigationLock).toBe(port);
    expect(session.autopilotContactId).toBe(port);
    advance(0.25);
    const revision = session.autopilotRoute?.revision;
    expect(revision).toBeDefined();
    key('KeyM');
    session.goToMapDestination('solara', port);
    advance(0.25);
    expect(session.autopilotRoute?.revision).toBe(revision);
    key('KeyD');
    expect(session.autopilotActive).toBe(false);
  });

  it('continues the same route through both charts and yields to steering after closing', () => {
    session.exploration.selectTarget('pelagos');
    key('Tab');
    key('KeyW');
    advance(0.5);
    const revision = session.autopilotRoute?.revision;
    expect(revision).toBeDefined();
    const position = session.position.clone();
    key('KeyM');
    key('ArrowRight');
    advance(1);
    expect(session.autopilotContactId).toBe('pelagos');
    expect(session.position.distanceTo(position)).toBeGreaterThan(1);
    session.exploration.openMap('galaxy');
    key('Tab');
    advance(1);
    expect(session.autopilotRoute?.revision).toBe(revision);
    key('KeyM');
    advance(0.25);
    expect(session.autopilotRoute?.revision).toBe(revision);
    key('KeyD');
    expect(session.autopilotRoute).toBeNull();
  });

  it('releases autopilot on a target change but keeps the new route across focus loss', () => {
    session.exploration.selectTarget('pelagos');
    key('Tab');
    key('KeyM');
    session.exploration.selectTarget('pelagos');
    expect(session.autopilotContactId).toBe('pelagos');
    session.exploration.selectTarget('cairn');
    expect(session.autopilotContactId).toBeNull();
    key('Escape');
    key('Tab');
    key('KeyM');
    expect(session.autopilotContactId).toBe('cairn');
    advance(0.25);
    const revision = session.autopilotRoute?.revision;
    const start = session.position.clone();
    windowTarget.dispatchEvent(new Event('blur'));
    advance(1);
    expect(session.position.distanceTo(start)).toBeGreaterThan(1);
    windowTarget.dispatchEvent(new Event('focus'));
    expect(session.autopilotContactId).toBe('cairn');
    expect(session.autopilotRoute?.revision).toBe(revision);
    key('KeyD');
    expect(session.autopilotContactId).toBe('cairn');
    key('Escape');
    key('KeyD');
    expect(session.autopilotActive).toBe(false);
  });

  it('keeps autopilot engaged while adjusting throttle and releases it on steering', () => {
    session.exploration.selectTarget('pelagos');
    advance(0.25);
    expect(session.controller.throttleSetting).toBe(0);
    key('Tab');
    advance(0.25);
    expect(session.autopilotRoute?.path).toHaveLength(1);
    expect(session.autopilotCruiseSpeed).toBe(session.controller.travelMaxSpeed);
    advance(1);
    const before = session.controller.speed;
    key('KeyS');
    advance(0.25);
    expect(session.autopilotRoute).not.toBeNull();
    const selected = session.controller.speed;
    expect(selected).toBeGreaterThan(0);
    expect(selected).toBeLessThan(before);
    release('KeyS');
    key('KeyW');
    advance(0.1);
    release('KeyW');
    advance(1 / 120);
    const adjusted = session.controller.speed;
    expect(adjusted).toBeGreaterThan(0);
    expect(session.autopilotCruiseSpeed).toBeCloseTo(adjusted, 0);
    expect(adjusted).toBeLessThan(before);

    key('KeyD');
    expect(session.autopilotRoute).toBeNull();
    expect(session.exploration.navigation.targetId).toBe('pelagos');
    key('Tab');
    expect(useFlightStore.getState().contextFeedback?.message).toContain('Release steering');
    release('KeyD');
    key('Tab');
    advance(0.25);
    expect(session.autopilotRoute).not.toBeNull();
    key('Escape');
    expect(session.autopilotRoute).toBeNull();
    key('Escape');
    advance(0.25);
    expect(session.controller.throttleSetting).toBeGreaterThan(0);
    expect(session.autopilotRoute).toBeNull();
  });

  it('uses Tab at the approach to reserve a clear spot, cancel, land and take off', () => {
    const { player, stations } = session.combat.simulation;
    const station = stations?.facility('solara-orbital');
    const spot = station?.ports[0];
    if (!station || !spot || !stations) throw Error('Missing station');
    const pose = portPose(stations.world, station, spot);
    session.controller.relocate(pose.approach, pose.orientation, 0, 'travel');
    session.controller.resolveMotion(pose.approach, pose.velocity);
    player.sync();
    session.offerReticleTarget({ id: station.id, name: station.name, mode: 'travel' });
    advance(0.15);
    const offer = useFlightStore.getState().contextAction;
    expect(offer).toMatchObject({
      kind: 'ship',
      label: `Land at ${spot.name}`,
      action: { kind: 'request-pad', stationId: station.id, portId: spot.id },
    });
    expect(stations.leases.size).toBe(0);
    const berth = `${station.id}/${spot.id}`;
    stations.occupancy.set(berth, 'other');
    key('Tab');
    expect(stations.leases.size).toBe(0);
    expect(stations.occupancy.get(berth)).toBe('other');
    expect(useFlightStore.getState().contextFeedback?.status).toBe('blocked');
    stations.occupancy.delete(berth);
    advance(0.15);
    key('Tab');
    expect(stations.state(player.id).portId).toBe(spot.id);
    expect(useFlightStore.getState().contextAction?.label).toBe('Cancel landing');
    key('Tab');
    expect(stations.leases.size).toBe(0);
    key('Tab');
    for (let i = 0; i < 350 && session.controller.surface.phase !== 'landed'; i++) advance(0.1);
    expect(session.controller.surface.phase).toBe('landed');
    advance(0.2);
    expect(useFlightStore.getState().contextAction?.label).toBe('Take off');
    key('Tab');
    expect(stations.state(player.id).phase).toBe('taking-off');
  });

  it('offers Tab over a slow low hover, keeps route priority and yields to manual lift', () => {
    const { player, environment } = session.combat.simulation;
    const site = session.exploration.world.positions.get('pelagos-survey');
    if (!site || !environment) throw Error('Missing survey site');
    const hover = (height: number, drift = 0) => {
      const sample = environment.sample(site, new SurfaceSample());
      const point = site.clone().addScaledVector(sample.up, height - sample.altitude);
      session.controller.relocate(point, tangentFrame(sample.up), 0, 'travel');
      const driftAxis = sample.up
        .clone()
        .crossVectors(sample.up, new Vector3(1, 0, 0))
        .normalize();
      session.controller.resolveMotion(
        point,
        sample.velocity.clone().addScaledVector(driftAxis, drift),
      );
      player.sync();
      advance(0.15);
    };
    hover(55);
    expect(useFlightStore.getState().contextAction?.label).not.toBe('Land here');
    hover(30, 25);
    expect(useFlightStore.getState().contextAction?.label).not.toBe('Land here');
    hover(30);
    session.exploration.selectTarget('solara-orbital');
    advance(0.15);
    expect(useFlightStore.getState().contextAction?.kind).toBe('engage-autopilot');
    key('KeyX');
    advance(0.15);
    expect(useFlightStore.getState().contextAction).toMatchObject({
      label: 'Land here',
      bodyId: 'pelagos',
    });
    session.controller.landingClearance = false;
    key('Tab');
    expect(session.autopilotActive).toBe(false);
    expect(useFlightStore.getState().contextFeedback?.status).toBe('blocked');
    advance(0.15);
    key('Tab');
    advance(0.2);
    expect(session.autopilotRoute?.stage).toBe('Landing');
    key('KeyR');
    advance(0.1);
    release('KeyR');
    expect(session.autopilotActive).toBe(false);
    hover(25);
    key('Tab');
    advance(0.2);
    key('Tab');
    expect(session.autopilotActive).toBe(false);
    key('Tab');
    for (let i = 0; i < 200 && session.controller.surface.phase !== 'landed'; i++) advance(0.1);
    expect(session.controller.surface).toMatchObject({ phase: 'landed', bodyId: 'pelagos' });
    expect(session.autopilotActive).toBe(false);
    expect(session.combat.simulation.stations?.leases.size).toBe(0);
    key('Tab');
    expect(session.controller.surface.phase).toBe('taking-off');
  });

  it('only takes off on Tab when no route is selected', () => {
    expect(session.combat.simulation.stations?.restorePadLanding('player', 'solara-orbital')).toBe(
      true,
    );
    advance(0.25);
    expect(session.stationReadout.phase).toBe('landed');
    key('KeyG');
    advance(0.25);
    expect(session.stationReadout.phase).toBe('landed');
    key('Tab');
    expect(session.stationReadout.phase).toBe('taking-off');
  });

  it('keeps the existing gear position between the two clearance thresholds in manual flight', () => {
    const world = session.exploration.world;
    const site = world.positions.get('pelagos-survey');
    const center = world.positions.get('pelagos');
    if (!site || !center) throw new Error('Missing survey site');
    const up = site.clone().sub(center).normalize();
    const attitude = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up);
    for (const [clearance, down] of [
      [65, false],
      [50, false],
      [35, true],
      [50, true],
      [65, false],
    ] as const) {
      const point = site
        .clone()
        .addScaledVector(up, clearance + session.controller.landingClearanceMetres);
      session.controller.relocate(point, attitude, 0, 'travel');
      advance(0.15);
      expect(session.autopilotActive).toBe(false);
      expect(session.automaticGear).toBe(down);
    }
  });

  it('lands on Pelagos from the local chart and cycles the gear without a pilot command', () => {
    key('KeyM');
    session.goToMapDestination('solara', 'pelagos');
    expect(session.autopilotContactId).toBe('pelagos');
    expect(session.automaticGear).toBe(false);
    let extendedAt: number | null = null;
    for (let i = 0; i < 800 && session.autopilotActive; i++) {
      advance(0.1);
      if (session.automaticGear && extendedAt === null) {
        expect(session.controller.surface.phase).toBe('flying');
        extendedAt = session.planetaryReadout.clearance;
      }
    }
    expect(extendedAt).toBeGreaterThan(30);
    expect(extendedAt).toBeLessThanOrEqual(40);
    expect(session.controller.surface.phase).toBe('landed');
    expect(session.autopilotActive).toBe(false);
    expect(session.automaticGear).toBe(true);
    expect(usePlanetaryStore.getState().display.landing).toBe(true);
    key('Tab');
    advance(2);
    expect(usePlanetaryStore.getState().display.landing).toBe(false);
    expect(session.controller.surface.phase).toBe('taking-off');
    expect(session.automaticGear).toBe(true);
    key('KeyR');
    advance(4);
    release('KeyR');
    expect(session.planetaryReadout.clearance).toBeGreaterThan(60);
    expect(session.automaticGear).toBe(false);
  }, 15000);

  it('flies from a berth to touchdown and returns from the surface on one engagement per leg', () => {
    expect(session.combat.simulation.stations?.restorePadLanding('player', 'solara-orbital')).toBe(
      true,
    );
    for (const id of ['pelagos-survey', 'solara-orbital']) {
      session.exploration.selectTarget(id);
      key('Tab');
      const phases = new Set<string>();
      let approach = false;
      for (let i = 0; i < 110 && session.autopilotContactId; i++) {
        advance(1);
        phases.add(session.autopilotRoute?.stage ?? 'done');
        approach ||= usePlanetaryStore.getState().display.approach;
      }
      const debug = JSON.stringify([
        id,
        [...phases],
        session.autopilotRoute,
        useFlightStore.getState().contextFeedback,
        session.planetaryReadout?.altitude,
      ]);
      if (id === 'pelagos-survey') {
        expect(approach, debug).toBe(true);
        expect(session.controller.surface.phase, debug).toBe('landed');
        expect(phases.has('Taking off')).toBe(true);
        expect(phases.has('Landing')).toBe(true);
      } else {
        expect(session.stationReadout.phase, debug).toBe('landed');
        expect(usePlanetaryStore.getState().display.bodyId).toBeNull();
        expect(phases.has('Taking off')).toBe(true);
      }
      expect(session.autopilotRoute).toBeNull();
    }
  }, 30000);

  it('keeps the plotted world after manual takeover without re-engaging autopilot', async () => {
    session.exploration.openMap();
    session.goToMapDestination('vesper', 'rime');
    key('ArrowRight');
    release('ArrowRight');
    expect(session.autopilotActive).toBe(false);
    expect(session.exploration.beginJump()).toBe(true);
    for (let second = 0; second < 30 && session.exploration.jump.busy; second++) {
      await Promise.resolve();
      advance(1);
    }
    expect(session.exploration.navigationLock).toBe('rime');
    expect(session.autopilotActive).toBe(false);
    const center = session.exploration.world.positions.get('rime');
    if (!center) throw new Error('Missing Rime');
    expect(session.position.distanceTo(center)).toBeGreaterThan(800_000);
    expect(session.position.distanceTo(center)).toBeLessThan(1_100_000);
    expect(session.controller.speed).toBeCloseTo(SUBLIGHT_CONFIG.boostMaxSpeed, 0);
  });

  it('previews remote weather without changing flight and drops the old site on arrival', async () => {
    const { exploration } = session;
    exploration.selectTarget('pelagos-survey');
    const remote = SYSTEMS.find((system) => system.id === 'vesper');
    if (!remote) throw new Error('Missing Vesper');
    const address = weatherAddress(remote, 'rime-regional-0');
    if (!address?.site) throw new Error('Missing Rime Survey');
    const { world } = exploration;
    const time = world.time;
    const position = session.position.clone();
    const revision = session.activeRouteRevision;
    const preview = approachForecast(session, remote, address.body, address.site, time);
    expect(preview?.eta).toBeGreaterThan(0);
    expect(exploration.world).toBe(world);
    expect(world.time).toBe(time);
    expect(session.position).toEqual(position);
    expect(exploration.navigationLock).toBe('pelagos-survey');
    expect(session.activeRouteRevision).toBe(revision);
    expect(session.autopilotActive).toBe(false);
    expect(exploration.jump.phase).toBe('IDLE');

    exploration.selectDestination('vesper');
    expect(exploration.beginJump()).toBe(true);
    await vi.waitFor(() => expect(exploration.jump.prepared).toBe(true));
    advance(exploration.jump.journeyDuration + HYPERSPACE_TIMING.COOLDOWN + 1);
    const current = exploration.world.definition;
    const { systemId, navigation, chart } = useExplorationStore.getState();
    expect(systemId).toBe(remote.id);
    expect(navigation.targetId).toBe(current.defaultTargetId);
    expect(chart.time).toBeGreaterThan(time);
    expect(weatherAddress(current, 'pelagos-survey')).toBeNull();
    expect(weatherAddress(current, address.site.id)?.body.id).toBe('rime');
  });

  it('flies from Solara to Rime Survey and lands while the tab is hidden', async () => {
    session.exploration.openMap();
    const source = session.exploration.world.definition;
    session.goToMapDestination('vesper', 'rime-regional-0');
    windowTarget.dispatchEvent(new Event('blur'));
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(useExplorationStore.getState().departure?.contactName).toBe('Rime Survey');
    for (let second = 0; second < 90 && !session.exploration.jump.busy; second++) advance(1);
    expect(session.exploration.jump.destinationId).toBe('vesper');
    for (let second = 0; second < 30 && session.exploration.jump.busy; second++) {
      await Promise.resolve();
      advance(1);
    }
    const world = session.exploration.world;
    expect(world.definition.id).toBe('vesper');
    expect(session.autopilotContactId).toBe('rime-regional-0');
    expect(useFlightStore.getState().phase).toBe('flying');
    key('KeyD');
    expect(session.autopilotActive).toBe(true);
    const center = world.positions.get('rime');
    if (!center) throw new Error('Missing Rime');
    const offset = session.position.clone().sub(center);
    expect(offset.length()).toBeGreaterThan(800_000);
    expect(offset.length()).toBeLessThan(1_100_000);
    expect(offset.normalize().dot(travelDirection(source, world.definition))).toBeLessThan(-0.95);
    for (let second = 0; second < 540 && session.autopilotContactId; second++) advance(1);
    expect(session.stationReadout).toMatchObject({
      stationId: 'rime-regional-0-spaceport',
      phase: 'landed',
    });
    expect(session.autopilotActive).toBe(false);
  }, 60000);

  it('clears the berth and launches a plotted jump without another confirmation', () => {
    expect(session.combat.simulation.stations?.restorePadLanding('player', 'solara-orbital')).toBe(
      true,
    );
    session.exploration.openMap('galaxy');
    session.goToMapDestination('vesper', null);
    advance(0.5);
    expect(session.stationReadout.phase).toBe('taking-off');
    for (let i = 0; i < 55 && !session.exploration.jump.busy; i++) advance(1);
    expect(session.exploration.jump.destinationId).toBe('vesper');
    expect(session.exploration.jump.busy).toBe(true);
  }, 15000);

  it.each(['Tab', 'KeyW'])('holds on double S and resumes the same cruise with %s', (resume) => {
    session.exploration.selectTarget('pelagos');
    key('Tab');
    advance(1);
    key('KeyH');
    release('KeyH');
    advance(0.25);
    expect(session.autopilotRoute?.stage).not.toBe('Position hold');
    expect(session.controller.speed).toBeGreaterThan(1);

    key('KeyS');
    advance(0.1);
    release('KeyS');
    const cruise = session.controller.throttleSetting;
    expect(cruise).toBeGreaterThan(0);
    expect(cruise).toBeLessThan(1);
    key('KeyS');
    release('KeyS');
    advance(7);
    expect(session.autopilotRoute?.stage).toBe('Position hold');
    expect(session.controller.throttleSetting).toBe(0);
    session.offerReticleTarget({ id: 'lyra', name: 'Lyra', mode: 'travel' });
    expect(useFlightStore.getState().contextAction?.kind).toBe('resume-autopilot');

    key('KeyH');
    release('KeyH');
    key('KeyS');
    release('KeyS');
    key('KeyS');
    release('KeyS');
    advance(0.25);
    expect(session.autopilotRoute?.stage).toBe('Position hold');
    key(resume);
    advance(0.2);
    release(resume);
    expect(session.autopilotContactId).toBe('pelagos');
    expect(session.autopilotRoute?.stage).not.toBe('Position hold');
    expect(session.autopilotCruiseSpeed).toBe(session.controller.travelMaxSpeed);
    expect(useFlightStore.getState().contextAction?.kind).toBe('release-autopilot');
    key('Tab');
    expect(session.autopilotRoute).toBeNull();
    expect(session.exploration.navigationLock).toBe('pelagos');
  });

  it('keeps the hold through map input and clears the route on X', () => {
    session.exploration.selectTarget('pelagos');
    key('Tab');
    advance(1);
    key('KeyS');
    release('KeyS');
    key('KeyS');
    release('KeyS');
    advance(0.25);
    key('KeyM');
    key('Tab');
    key('KeyW');
    release('KeyW');
    advance(0.5);
    key('Escape');
    expect(session.autopilotRoute?.stage).toBe('Position hold');
    key('KeyX');
    expect(session.autopilotRoute).toBeNull();
    expect(session.exploration.navigationLock).toBeNull();
  });

  it('uses Tab to take off from a landed surface state and reports the transition', () => {
    session.controller.surface.phase = 'landed';
    key('KeyG');
    expect(session.controller.surface.phase).toBe('landed');
    key('Tab');
    expect(session.controller.surface.phase).toBe('taking-off');
    expect(useFlightStore.getState().contextAction).toMatchObject({
      kind: 'guidance',
      label: 'Taking off',
    });
    expect(useFlightStore.getState().contextFeedback?.message).toBe('Takeoff initiated');
  });

  it('retries obstructed clearance and captures the selected berth when it clears', () => {
    const operations = session.combat.simulation.stations;
    if (!operations) throw new Error('Station fixture missing.');
    const request = vi
      .spyOn(operations, 'request')
      .mockReturnValueOnce('Docking berth obstructed.');
    session.exploration.selectTarget('solara-orbital');
    key('Tab');
    for (let i = 0; i < 65 && session.stationReadout.phase !== 'landed'; i++) advance(1);
    expect(request).toHaveBeenCalledTimes(2);
    expect(session.stationReadout.phase).toBe('landed');
  }, 15000);

  it('does not request docking with F in either flight mode', () => {
    key('KeyF');
    expect(session.stationReadout.phase).toBe('none');
    key('KeyG');
    for (const code of ['KeyK', 'KeyU', 'KeyP', 'KeyI', 'KeyJ', 'KeyH', 'KeyF']) key(code);
    expect(session.stationReadout.phase).toBe('none');
  });

  it.each(['galaxy', 'local'] as const)(
    'keeps flying at the selected throttle without accepting pilot input in %s',
    (view) => {
      key('KeyW');
      advance(1);
      const throttle = session.controller.throttleSetting,
        position = session.position.clone();
      key('KeyM');
      expect(useExplorationStore.getState().overlay).toBe('local');
      if (view === 'galaxy') session.exploration.openMap(view);
      expect(useExplorationStore.getState().overlay).toBe(view);
      expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
      const { ship } = useExplorationStore.getState().chart;
      advance(0.5);
      expect(session.controller.throttleSetting).toBe(throttle);
      key('KeyG');
      key('KeyS');
      advance(0.5);
      expect(session.position.distanceTo(position)).toBeGreaterThan(1);
      expect(useExplorationStore.getState().chart.ship).not.toEqual(ship);
      expect(session.controller.flightMode).toBe('travel');
      expect(session.controller.throttleSetting).toBe(throttle);
      key('KeyM', true);
      expect(useExplorationStore.getState().overlay).toBe(view);
      key('KeyM');
      expect(useExplorationStore.getState().overlay).toBeNull();
      expect(useFlightStore.getState().phase).toBe('flying');
      key('KeyW', true);
      advance(1);
      expect(session.controller.throttleSetting).toBe(throttle);
      expect(session.controller.enginePower).toBeCloseTo(throttle);
    },
  );

  it('stows a pinned local display at the jump handoff before the next telemetry sample', () => {
    session.exploration.selectDestination('vesper');
    usePlanetaryStore.setState({
      display: { ...spaceDisplay, bodyId: 'pelagos', manual: true, vision: true },
    });
    expect(session.exploration.beginJump()).toBe(true);
    key('KeyZ');
    expect(usePlanetaryStore.getState().display).toEqual(spaceDisplay);
  });

  it('cycles cameras through every jump phase and keeps the selected view on arrival', async () => {
    const { jump } = session.exploration;
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    await vi.waitFor(() => expect(jump.prepared).toBe(true));
    for (const [phase, cameraMode] of [
      ['ALIGNMENT', 'cockpit'],
      ['ACCELERATING', 'rear'],
      ['HYPERSPACE', 'cinematic'],
      ['EXITING', 'chase'],
    ] as const) {
      expect(jump.phase).toBe(phase);
      const elapsed = jump.elapsed;
      expect(key('KeyC').defaultPrevented).toBe(true);
      key('KeyC', true);
      key('KeyC', false, { ctrlKey: true });
      key('KeyM');
      key('KeyW');
      expect(useFlightStore.getState()).toMatchObject({ cameraMode, phase: 'paused' });
      expect(useExplorationStore.getState().overlay).toBeNull();
      expect(jump.elapsed).toBe(elapsed);
      if (phase === 'EXITING') {
        expect(jump.waiting).toBe(true);
        session.cycleJumpCamera();
        expect(jump.coverage).toBe(1);
        expect(jump.arrivalReady).toBe(false);
      }
      // Stop on the first frame of the next phase, before the renderer signals readiness.
      for (let frame = 0; frame < 120 * jump.duration(phase) + 1 && jump.phase === phase; frame++)
        advance(1 / 120);
    }
    expect(jump.phase).toBe('COOLDOWN');
    expect(useFlightStore.getState()).toMatchObject({ cameraMode: 'cockpit', phase: 'flying' });
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('rear');
  });

  it('blocks camera changes in maps and while a jump is paused or unfocused', () => {
    const camera = () => useFlightStore.getState().cameraMode;
    key('KeyM');
    key('KeyC');
    expect(camera()).toBe('chase');
    key('Escape');
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    key('Escape');
    key('KeyC');
    session.cycleJumpCamera();
    expect(camera()).toBe('chase');
    key('Escape');
    windowTarget.dispatchEvent(new Event('blur'));
    key('KeyC');
    session.cycleJumpCamera();
    expect(camera()).toBe('chase');
    windowTarget.dispatchEvent(new Event('focus'));
    key('KeyC');
    expect(camera()).toBe('cockpit');
  });

  it('cycles the journey chart without restoring flight controls or opening the map', () => {
    const display = () => useSceneStore.getState().jumpDisplay;
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    advance(session.exploration.jump.duration('ALIGNMENT') + HYPERSPACE_TIMING.ACCELERATING + 1);
    expect(display()).toBe('compact');
    key('KeyL');
    key('KeyL', true);
    expect(display()).toBe('cinematic');
    key('Escape');
    key('KeyL');
    expect(display()).toBe('cinematic');
    key('Escape');
    key('KeyL');
    expect(display()).toBe('expanded');
    key('KeyL');
    expect(display()).toBe('compact');
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(session.exploration.jump.phase).toBe('HYPERSPACE');
  });

  it.each(['KeyL', 'KeyY'])('leaves %s unbound both in flight and inside the map', (code) => {
    key(code);
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(useFlightStore.getState().phase).toBe('flying');
    key('KeyM');
    key(code);
    expect(useExplorationStore.getState().overlay).toBe('local');
  });

  it.each(['Escape', 'Resume'])('resumes via %s with the same throttle and velocity', (action) => {
    session.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion());
    session.combat.simulation.player.sync();
    key('KeyW');
    advance(1);
    windowTarget.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyW' }));
    advance(2);
    const before = session.controller.snapshot();
    const speed = session.controller.speed;
    expect(speed).toBeGreaterThan(30);

    key('Escape');
    advance(3);
    expect(session.controller.snapshot()).toEqual(before);
    if (action === 'Escape') key('Escape');
    else {
      key('KeyM');
      expect(useExplorationStore.getState().overlay).toBe('local');
      session.resumeFromMenu();
      expect(useFlightStore.getState().pauseMenuOpen).toBe(true);
      key('Escape');
      session.resumeFromMenu();
      session.resumeFromMenu();
    }

    expect(useFlightStore.getState().phase).toBe('flying');
    expect(session.controller.snapshot()).toEqual(before);
    advance(1);
    expect(session.controller.throttleSetting).toBe(before.selectedThrottle);
    expect(session.controller.speed).toBeCloseTo(speed, 1);
    advance(5);
    expect(session.controller.speed).toBeCloseTo(
      before.selectedThrottle * session.controller.throttleSpeed,
      0,
    );
  });

  it.each(['pelagos', 'cairn', 'lyra', 'aureole', 'solara-star', 'solara-orbital'])(
    'locks %s while flying with the local chart open',
    (id) => {
      key('KeyM');
      session.exploration.selectTarget(id);
      expect(useExplorationStore.getState()).toMatchObject({
        overlay: 'local',
        navigation: { targetId: id },
      });
      expect(useFlightStore.getState().phase).toBe('flying');
      key('Escape');
      expect(session.exploration.navigationLock).toBe(id);
      expect(useFlightStore.getState().phase).toBe('flying');
    },
  );

  it('resumes behind the map on focus and preserves an Escape-opened pause menu', () => {
    useFlightStore.setState({ pauseWhenUnfocused: true });
    session.exploration.openMap('local');
    const world = session.exploration.world;
    const time = world.time;
    windowTarget.dispatchEvent(new Event('blur'));
    advance(0.5);
    expect(world.time).toBe(time);
    windowTarget.dispatchEvent(new Event('focus'));
    key('KeyG');
    advance(0.5);
    expect(world.time).toBeGreaterThan(time);
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying' });
    session.exploration.openMap('galaxy');
    session.exploration.closeMap();
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });

    key('Escape');
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: true });
    key('KeyM');
    const pausedAt = world.time;
    advance(0.5);
    expect(world.time).toBe(pausedAt);
    key('Escape');
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: true });
    key('Escape', true);
    expect(useFlightStore.getState().phase).toBe('paused');
    key('Escape');
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
  });

  it('keeps cruising without held input until both focus and visibility return', () => {
    key('KeyW');
    advance(0.5);
    const throttle = session.controller.throttleSetting;
    const start = session.position.clone();
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    windowTarget.dispatchEvent(new Event('blur'));
    key('KeyM');
    advance(0.5);
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(session.position.distanceTo(start)).toBeGreaterThan(1);
    expect(session.controller.throttleSetting).toBe(throttle);
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    key('KeyS');
    advance(0.5);
    expect(session.controller.throttleSetting).toBe(throttle);
    windowTarget.dispatchEvent(new Event('focus'));
    key('KeyS');
    advance(0.25);
    expect(session.controller.throttleSetting).toBeLessThan(throttle);
  });

  it('holds a guided route in place when focus pausing is enabled', () => {
    useFlightStore.setState({ pauseWhenUnfocused: true });
    session.exploration.selectTarget('pelagos');
    key('Tab');
    advance(0.25);
    const revision = session.autopilotRoute?.revision;
    expect(revision).toBeDefined();
    windowTarget.dispatchEvent(new Event('blur'));
    const time = session.exploration.world.time;
    advance(1);
    expect(session.exploration.world.time).toBe(time);
    windowTarget.dispatchEvent(new Event('focus'));
    advance(0.25);
    expect(session.exploration.world.time).toBeGreaterThan(time);
    expect(session.autopilotRoute?.revision).toBe(revision);
  });

  it('resumes piloting only after focus and visibility return, without opening the menu', () => {
    useFlightStore.setState({ pauseWhenUnfocused: true });
    key('KeyW');
    advance(1);
    const throttle = session.controller.throttleSetting;
    windowTarget.dispatchEvent(new Event('blur'));
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: false });
    windowTarget.dispatchEvent(new Event('focus'));
    expect(useFlightStore.getState().phase).toBe('paused');
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
    key('KeyW', true);
    advance(0.5);
    expect(session.controller.throttleSetting).toBe(throttle);

    key('Escape');
    windowTarget.dispatchEvent(new Event('blur'));
    windowTarget.dispatchEvent(new Event('focus'));
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: true });
  });

  it('keeps targets on T, clears them with X and releases the map shortcut on disposal', () => {
    const initial = session.exploration.navigation.targetId;
    key('KeyT');
    expect(session.exploration.navigation.targetId).toBe(initial);
    key('KeyX');
    expect(session.exploration.navigation.targetId).toBeNull();
    key('KeyM');
    key('Escape');
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
    detach();
    key('KeyM');
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(useFlightStore.getState().rendererReady).toBe(false);
  });

  it('uses the normal Escape menu to pause and resume an offline jump', async () => {
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    const { jump } = session.exploration;
    await vi.waitFor(() => expect(jump.prepared).toBe(true));
    const position = session.position.clone();
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(key('Tab', false, { shiftKey: true }).defaultPrevented).toBe(true);
    expect(key('Space', true).defaultPrevented).toBe(true);
    key('KeyW');
    key('ArrowDown');
    key('KeyM');
    advance(session.exploration.jump.duration('ALIGNMENT') + 0.1);
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(session.controller.enginePower).toBe(0);
    expect(session.position.distanceTo(position)).toBeGreaterThan(1);
    const held = session.position.clone();
    const elapsed = jump.elapsed;

    key('Escape');
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: true });
    expect(useExplorationStore.getState().jump.suspended).toBe(true);
    windowTarget.dispatchEvent(new Event('blur'));
    windowTarget.dispatchEvent(new Event('focus'));
    advance(20);
    expect(jump.elapsed).toBe(elapsed);
    expect(session.position.equals(held)).toBe(true);
    expect(jump.phase).toBe('ACCELERATING');

    key('Escape');
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: false });
    expect(useExplorationStore.getState().jump.suspended).toBe(false);
    advance(jump.journeyDuration);
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
    expect(session.exploration.world.definition.id).toBe('vesper');
  });

  it('continues a multiplayer jump through arrival with the Escape menu open', async () => {
    session.multiplayer.enabled = true;
    session.exploration.authorizeJump = async () => true;
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    key('Escape');
    const { jump } = session.exploration;
    await vi.waitFor(() => expect(jump.prepared).toBe(true));
    expect(useFlightStore.getState().pauseMenuOpen).toBe(true);
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('chase');

    key('Escape');
    expect(useFlightStore.getState().pauseMenuOpen).toBe(false);
    key('KeyC');
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    key('Escape');
    expect(useFlightStore.getState().pauseMenuOpen).toBe(true);
    session.cycleJumpCamera();
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    windowTarget.dispatchEvent(new Event('blur'));
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    advance(0.5);
    expect(useExplorationStore.getState().jump.suspended).toBe(false);
    expect(jump.elapsed).toBeCloseTo(0.5);
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    windowTarget.dispatchEvent(new Event('focus'));

    advance(jump.journeyDuration);
    expect(session.exploration.world.definition.id).toBe('vesper');
    expect(useFlightStore.getState()).toMatchObject({ phase: 'paused', pauseMenuOpen: true });
    key('Escape');
    expect(useFlightStore.getState()).toMatchObject({ phase: 'flying', pauseMenuOpen: false });
  });

  it.each(['focus', 'visibility'] as const)(
    'resumes a held jump automatically when %s returns last',
    async (last) => {
      useFlightStore.setState({ pauseWhenUnfocused: true });
      session.exploration.selectDestination('vesper');
      expect(session.exploration.beginJump()).toBe(true);
      const { jump } = session.exploration;
      await vi.waitFor(() => expect(jump.prepared).toBe(true));
      advance(session.exploration.jump.duration('ALIGNMENT') + 0.1);
      const elapsed = jump.elapsed;

      windowTarget.dispatchEvent(new Event('blur'));
      doc.hidden = true;
      doc.dispatchEvent(new Event('visibilitychange'));
      const restoreFocus = () => windowTarget.dispatchEvent(new Event('focus'));
      const restoreVisibility = () => {
        doc.hidden = false;
        doc.dispatchEvent(new Event('visibilitychange'));
      };
      if (last === 'focus') restoreVisibility();
      else restoreFocus();
      advance(10);
      expect(jump.elapsed).toBe(elapsed);
      expect(useExplorationStore.getState().jump.suspended).toBe(true);

      if (last === 'focus') restoreFocus();
      else restoreVisibility();
      expect(useExplorationStore.getState().jump.suspended).toBe(false);
      expect(jump.elapsed).toBe(elapsed);
      advance(0.5);
      expect(jump.elapsed).toBeCloseTo(elapsed + 0.5);
      expect(jump.phase).toBe('ACCELERATING');

      advance(jump.journeyDuration);
      expect(session.exploration.world.definition.id).toBe('vesper');
      expect(useFlightStore.getState().phase).toBe('flying');
    },
  );

  it('resumes when focus returns while a jump is still awaiting network approval', async () => {
    useFlightStore.setState({ pauseWhenUnfocused: true });
    let approve!: (allowed: boolean) => void;
    session.exploration.authorizeJump = () =>
      new Promise<boolean>((resolve) => {
        approve = resolve;
      });
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    windowTarget.dispatchEvent(new Event('blur'));
    expect(session.exploration.isSuspended).toBe(true);
    windowTarget.dispatchEvent(new Event('focus'));
    approve(true);
    await vi.waitFor(() => expect(session.exploration.jump.prepared).toBe(true));

    advance(0.5);
    expect(session.exploration.jump.phase).toBe('ALIGNMENT');
    expect(session.exploration.jump.elapsed).toBeCloseTo(0.5);
    expect(useExplorationStore.getState().jump.suspended).toBe(false);
  });

  it('suspends jumps on visibility loss and reset cancels the pending transaction', () => {
    useFlightStore.setState({ pauseWhenUnfocused: true });
    session.exploration.selectDestination('vesper');
    session.exploration.beginJump();
    advance(1);
    const elapsed = session.exploration.jump.elapsed;
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    advance(60);
    expect(session.exploration.jump.elapsed).toBe(elapsed);
    expect(useExplorationStore.getState().jump.suspended).toBe(true);
    session.reset();
    expect(session.exploration.jump.phase).toBe('IDLE');
    expect(session.position.toArray()).toEqual([...session.exploration.world.arrival().position]);
    expect(useFlightStore.getState().telemetry.speed).toBe(0);
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    advance(1);
    expect(session.exploration.jump.phase).toBe('IDLE');
  });

  it('aborts a moving departure at its displayed pose without returning to the launch point', () => {
    session.exploration.selectDestination('vesper');
    expect(session.exploration.beginJump()).toBe(true);
    const launch = session.position.clone();
    const movingProgress =
      HYPERSPACE_ENTRY.ignitionStart + (1 - HYPERSPACE_ENTRY.ignitionStart) * 0.6;
    advance(
      session.exploration.jump.duration('ALIGNMENT') +
        HYPERSPACE_TIMING.ACCELERATING * movingProgress,
    );
    const abortPosition = session.position.clone();
    expect(abortPosition.distanceTo(launch)).toBeGreaterThan(100);
    session.exploration.cancelJump();
    advance(1);
    const physics = new Vector3();
    session.controller.copyTransform(physics, new Quaternion());
    expect(session.position.distanceTo(abortPosition)).toBeLessThan(1e-9);
    expect(physics.distanceTo(abortPosition)).toBeLessThan(1e-9);
    expect(session.controller.speed).toBe(0);
  });

  it('exits at fitted maximum speed, preserving camera and keyboard control', async () => {
    useFlightStore.getState().toggleCamera();
    key('KeyG');
    expect(session.controller.flightMode).toBe('travel');
    session.exploration.selectDestination('vesper');
    session.exploration.beginJump();
    await vi.waitFor(() => expect(session.exploration.jump.prepared).toBe(true));
    for (let frame = 0; frame < 4000 && session.exploration.jump.phase !== 'COOLDOWN'; frame += 1)
      advance(1 / 120);
    expect(session.exploration.world.definition.id).toBe('vesper');
    const source = SYSTEMS.find((system) => system.id === 'solara');
    if (!source) throw new Error('Missing fixture.');
    const direction = travelDirection(source, session.exploration.world.definition);
    expect(new Vector3(0, 0, -1).applyQuaternion(session.orientation).dot(direction)).toBeCloseTo(
      1,
    );
    expect(session.controller.speed).toBeCloseTo(SUBLIGHT_CONFIG.boostMaxSpeed);
    expect(session.controller.throttleSetting).toBe(MAX_SUBLIGHT_THROTTLE);
    expect(session.controller.isBoosting).toBe(false);
    expect(useFlightStore.getState().cameraMode).toBe('cockpit');
    expect(useFlightStore.getState().phase).toBe('flying');
    expect(useExplorationStore.getState().arrival).toMatch(/Welcome to Vesper/);
    advance(1);
    expect(session.controller.speed).toBeCloseTo(HYPERSPACE_MOTION.resumeSpeedMps, 1);
    expect(session.controller.flightMode).toBe('travel');
    const setting = session.controller.throttleSetting;
    key('KeyS');
    advance(1);
    expect(session.controller.throttleSetting).toBeLessThan(setting);
  });

  it('holds an opaque destination until that scene reports readiness, then restores flight', async () => {
    session.exploration.selectDestination('vesper');
    session.exploration.beginJump();
    await vi.waitFor(() => expect(session.exploration.jump.prepared).toBe(true));
    for (let frame = 0; frame < 4000 && session.exploration.jump.phase !== 'EXITING'; frame += 1)
      session.advance(1 / 120);
    expect(session.exploration.world.definition.id).toBe('vesper');
    session.exploration.markArrivalReady('solara');
    for (let frame = 0; frame < 120; frame += 1) session.advance(1 / 120);
    expect(session.exploration.jump.progress).toBe(0);
    expect(session.exploration.jump.coverage).toBe(1);
    expect(useFlightStore.getState().phase).toBe('paused');
    session.exploration.markArrivalReady('vesper');
    for (
      let frame = 0;
      frame < Math.ceil(HYPERSPACE_TIMING.EXITING * 120) + 1 &&
      session.exploration.jump.phase !== 'COOLDOWN';
      frame += 1
    )
      advance(1 / 120);
    expect(useFlightStore.getState().phase).toBe('flying');
    expect(session.controller.speed).toBeCloseTo(HYPERSPACE_MOTION.resumeSpeedMps);
  });
});

describe('logical flight arrivals', () => {
  it('stops momentum while preserving fuel, assistance, and trip distance', () => {
    const controller = new FlightController(FLIGHT_CONFIG);
    controller.setAssistance(false);
    for (let step = 0; step < 20; step += 1)
      controller.step({ ...createFlightInput(), throttle: 1, boost: true }, 0.1);
    const previous = controller.getTelemetry();
    controller.relocate(new Vector3(1e12, 200, -1e12), new Quaternion(0, 0, 0, 2));
    const position = new Vector3(),
      orientation = new Quaternion();
    controller.copyTransform(position, orientation);
    expect(position.toArray()).toEqual([1e12, 200, -1e12]);
    expect(orientation.length()).toBe(1);
    expect(controller.getTelemetry()).toMatchObject({
      speed: 0,
      throttle: 0,
      boosting: false,
      assistance: false,
      fuel: previous.fuel,
      distance: previous.distance,
    });
    expect(() => controller.relocate(new Vector3(Number.NaN, 0, 0), new Quaternion())).toThrow();
    const after = new Vector3();
    controller.copyTransform(after, orientation);
    expect(after.equals(position)).toBe(true);
  });
});
