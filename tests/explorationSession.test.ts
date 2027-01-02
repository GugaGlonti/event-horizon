import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 as Point } from '@/engine/math/linear';
import { HYPERSPACE_TIMING } from '@/engine/navigation/HyperspaceController';
import { routeOrientation } from '@/engine/navigation/hyperspaceRoute';
import { weatherAt } from '@/engine/planetary/environment';
import { stormCellsAt } from '@/engine/planetary/stormCells';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { ExplorationSession } from '@/features/exploration/ExplorationSession';
import { useExplorationStore } from '@/stores/explorationStore';

const callbacks = () => ({
  onPause: vi.fn(),
  onMapChange: vi.fn(),
  onDepart: vi.fn(),
  onCommit: vi.fn(),
  onRestore: vi.fn(),
  onError: vi.fn(),
  onGuide: vi.fn(),
});
function definition(id: string) {
  const system = SYSTEMS.find((candidate) => candidate.id === id);
  if (!system) throw new Error('Missing fixture.');
  return system;
}
function tick(session: ExplorationSession, seconds: number) {
  const pose = new Vector3().fromArray(session.world.arrival().position);
  for (let frame = 0; frame < Math.ceil(seconds * 60); frame += 1) {
    session.markArrivalReady(session.world.definition.id);
    session.advance(1 / 60, pose, new Quaternion(), false);
  }
}
const sessions: ExplorationSession[] = [];
function create(loader?: (id: string, signal: AbortSignal) => Promise<StarSystemDefinition>) {
  const events = callbacks();
  const session = new ExplorationSession(events, loader);
  sessions.push(session);
  session.mount(new Vector3().fromArray(session.world.arrival().position));
  return { session, events };
}
beforeEach(() => {
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  useExplorationStore.setState({ soundEnabled: false });
});
afterEach(() => {
  for (const session of sessions) session.dispose();
  sessions.length = 0;
});

describe('exploration transactions', () => {
  it('uses the verified launch bearing for the chart estimate and the active turn clock', () => {
    const { session, events } = create();
    const target = definition('vesper');
    session.selectDestination(target.id);
    const estimate = session.estimatedTurnSeconds(target);
    expect(session.beginJump()).toBe(true);
    expect(session.jump.turnSeconds).toBeCloseTo(estimate);
    const launch = events.onDepart.mock.calls[0]?.[1] as Vector3;
    const pose = new Vector3().fromArray(session.world.arrival().position);
    const { x, y, z, w } = routeOrientation(launch);
    const aligned = new Quaternion(x, y, z, w);
    session.cancelJump();
    session.syncPose(pose, aligned);
    expect(session.beginJump()).toBe(true);
    const short = session.jump.journeyDuration;
    expect(session.jump.turnSeconds).toBeCloseTo(HYPERSPACE_TIMING.minTurnSeconds);
    session.cancelJump();
    session.syncPose(
      pose,
      aligned.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)),
    );
    expect(session.beginJump()).toBe(true);
    expect(session.jump.journeyDuration).toBeGreaterThan(short + 5);
    expect(session.jump.turnSeconds).toBeCloseTo(session.estimatedTurnSeconds(target));
  });

  it('keeps map focus and the selected destination across charts without pausing', () => {
    const { session, events } = create();
    session.openMap('galaxy');
    session.selectDestination('vesper');
    session.openMap('local');
    session.selectTarget('pelagos');
    expect(useExplorationStore.getState().overlay).toBe('local');
    session.openMap('galaxy');
    expect(useExplorationStore.getState()).toMatchObject({
      overlay: 'galaxy',
      destinationId: 'vesper',
    });
    expect(events.onPause).not.toHaveBeenCalled();
    expect(events.onMapChange.mock.calls).toEqual([[true]]);
    session.closeMap();
    expect(events.onMapChange).toHaveBeenLastCalledWith(false);
    session.openMap();
    expect(useExplorationStore.getState()).toMatchObject({
      overlay: 'local',
      destinationId: 'vesper',
    });
  });

  it('opens the local chart in realms without galaxy travel', () => {
    const realm = resolveRealm('planetary-lab', true);
    if (!realm) throw new Error('Missing Planets & Terrain.');
    const session = new ExplorationSession(callbacks(), undefined, realm);
    sessions.push(session);
    expect(session.openMap()).toBe(true);
    expect(session.openMap('galaxy')).toBe(false);
    expect(useExplorationStore.getState().overlay).toBe('local');
  });

  it('uses the live simulation clock for survey forecasts while previewing another system', () => {
    const { session } = create();
    const position = new Vector3().fromArray(session.world.arrival().position);
    session.openMap('galaxy');
    session.selectDestination('vesper');
    session.synchronizeTime(985650);
    session.advance(0.1, position, new Quaternion(), true);
    expect(useExplorationStore.getState().chart.time).toBeCloseTo(985650.1);
    session.advance(0.1, position, new Quaternion(), false);
    expect(useExplorationStore.getState().chart.time).toBeCloseTo(985650.1);
    expect(session.world.definition.id).toBe('solara');
  });

  it('publishes route distance, remaining time and source identity, and freezes the HUD on hold', async () => {
    const { session } = create();
    session.selectDestination('vesper');
    session.beginJump();
    await vi.waitFor(() => expect(session.jump.prepared).toBe(true));
    const initial = useExplorationStore.getState().jump;
    expect(initial.distance).toBeGreaterThan(0);
    expect(initial.distanceTraveled).toBe(0);
    expect(initial.remainingSeconds).toBe(initial.totalSeconds);
    tick(session, 1);
    expect(useExplorationStore.getState().jump.remainingSeconds).toBeLessThan(
      initial.remainingSeconds,
    );
    session.suspend();
    const held = useExplorationStore.getState().jump;
    tick(session, 30);
    expect(useExplorationStore.getState().jump).toEqual(held);
    session.resumeJourney();
    tick(session, session.jump.journeyDuration + 1);
    const arrived = useExplorationStore.getState().jump;
    expect(arrived.sourceId).toBe('solara');
    expect(arrived.distanceTraveled).toBeCloseTo(initial.distance);
    expect(arrived.remainingSeconds).toBe(0);
  });

  it('returns a blocked plan to flight with a launch waypoint and waits for explicit engagement', () => {
    const { session, events } = create();
    session.openMap('galaxy');
    session.syncPose(new Vector3(0, 0, 1300), new Quaternion());
    session.selectDestination('vesper');
    expect(session.beginJump()).toBe(false);
    expect(session.jump.phase).toBe('IDLE');
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(useExplorationStore.getState().error).toBeNull();
    const guidance = useExplorationStore.getState().departure;
    expect(guidance?.ready).toBe(false);
    expect(guidance?.waypoint).not.toBeNull();
    expect(events.onGuide).toHaveBeenCalledOnce();
    expect(events.onDepart).not.toHaveBeenCalled();
    expect(events.onCommit).not.toHaveBeenCalled();
    if (!guidance?.waypoint) throw new Error('Missing guidance.');
    session.syncPose(new Vector3().fromArray(guidance.waypoint), new Quaternion());
    expect(useExplorationStore.getState().departure?.ready).toBe(true);
    expect(session.jump.phase).toBe('IDLE');
    expect(session.beginJump()).toBe(true);
    expect(useExplorationStore.getState().departure).toBeNull();
    expect(events.onDepart).toHaveBeenCalledOnce();
  });

  it('tracks a locked exit in manual flight and offers a fresh lock after re-entering the obstruction', () => {
    const { session, events } = create();
    const orientation = new Quaternion();
    session.syncPose(new Vector3(0, 0, 1300), orientation);
    session.selectDestination('vesper');
    expect(session.beginJump()).toBe(false);
    expect(session.lockDepartureWaypoint()).toBe(true);
    const original = session.departureLock?.point.clone();
    const moved = new Vector3(1300, 0, 0);
    session.syncPose(moved, orientation);
    const updated = session.departureLock?.point;
    if (!updated) throw new Error('Missing updated waypoint.');
    expect(updated).not.toEqual(original);
    expect(useExplorationStore.getState().departure?.waypoint).toEqual(updated.toArray());

    session.syncPose(updated.clone().multiplyScalar(1.01), orientation);
    expect(session.departureLock).toBeNull();
    expect(useExplorationStore.getState().departure).toMatchObject({
      ready: true,
      waypoint: null,
      destinationId: 'vesper',
    });
    session.syncPose(moved, orientation);
    expect(useExplorationStore.getState().departure?.ready).toBe(false);
    expect(useExplorationStore.getState().departure?.waypoint).toBeTruthy();
    expect(session.departureLock).toBeNull();
    expect(events.onDepart).not.toHaveBeenCalled();
  });

  it('never reserves network travel while blocked and rechecks clearance before confirmation', () => {
    const { session, events } = create();
    session.authorizeJump = vi.fn(async () => true);
    session.syncPose(new Vector3(0, 0, 1300), new Quaternion());
    session.selectDestination('vesper');
    session.beginJump();
    expect(session.authorizeJump).not.toHaveBeenCalled();
    const waypoint = useExplorationStore.getState().departure?.waypoint;
    if (!waypoint) throw new Error('Missing guidance.');
    session.syncPose(new Vector3().fromArray(waypoint), new Quaternion());
    expect(useExplorationStore.getState().departure?.ready).toBe(true);
    session.syncPose(new Vector3(0, 0, 1300), new Quaternion());
    expect(session.beginJump()).toBe(false);
    expect(events.onDepart).not.toHaveBeenCalled();
    session.selectDestination('aether');
    expect(useExplorationStore.getState().departure).toBeNull();
  });

  it('guides out of the atmosphere instead of around the whole long departure capsule', () => {
    const { session } = create();
    const center = session.world.positions.get('pelagos');
    if (!center) throw new Error('Missing planet.');
    const radial = new Vector3()
      .fromArray(session.world.arrival().position)
      .sub(center)
      .normalize();
    const position = new Vector3().copy(center).addScaledVector(radial, 195000);
    session.syncPose(position, new Quaternion());
    session.selectDestination('vesper');
    expect(session.beginJump()).toBe(false);
    const guidance = useExplorationStore.getState().departure;
    expect(guidance?.distance).toBeLessThan(10000);
    if (!guidance?.waypoint) throw new Error('Missing atmosphere escape.');
    session.syncPose(new Vector3().fromArray(guidance.waypoint), new Quaternion());
    expect(useExplorationStore.getState().departure?.ready).toBe(true);
  });

  it('travels Solara → Vesper → Aether → Solara, commits once per journey and restores flight', async () => {
    const { session, events } = create();
    const source = session.world.definition.bodies.find((b) => b.id === 'pelagos');
    if (!source) throw new Error('Missing Pelagos');
    const continuous = structuredClone(source);
    const first = structuredClone(stormCellsAt(continuous, session.world.time));
    for (const destination of ['vesper', 'aether', 'solara']) {
      session.selectDestination(destination);
      expect(session.beginJump()).toBe(true);
      await vi.waitFor(() => expect(session.jump.prepared).toBe(true));
      tick(session, session.jump.journeyDuration + HYPERSPACE_TIMING.COOLDOWN + 1);
      expect(session.world.definition.id).toBe(destination);
      expect(session.navigation.targetId).toBe(definition(destination).defaultTargetId);
      expect(session.jump.phase).toBe('IDLE');
      stormCellsAt(continuous, session.world.time);
    }
    const returned = session.world.definition.bodies.find((b) => b.id === 'pelagos');
    if (!returned) throw new Error('Missing Pelagos after jump');
    const time = session.world.time;
    const cells = stormCellsAt(returned, time);
    expect(cells).toEqual(stormCellsAt(continuous, time));
    const survivor = cells.find((c) => first.some((prior) => prior.path.id === c.path.id));
    if (!survivor) throw new Error('Expected a surviving storm');
    expect(survivor.center).not.toEqual(first.find((c) => c.path.id === survivor.path.id)?.center);
    const point = new Point().copy(survivor.center);
    expect(weatherAt(returned, time, point)).toEqual(weatherAt(continuous, time, point));
    expect(events.onCommit).toHaveBeenCalledTimes(3);
    expect(events.onRestore).toHaveBeenCalledTimes(3);
  });

  it('leaves the source system intact when preparation rejects, then permits a retry', async () => {
    let failing = true;
    const { session, events } = create(async (id) => {
      if (failing) throw new Error('Preparation failed.');
      return definition(id);
    });
    const source = session.world;
    session.selectDestination('vesper');
    session.beginJump();
    await vi.waitFor(() => expect(session.jump.phase).toBe('IDLE'));
    expect(session.world).toBe(source);
    expect(events.onCommit).not.toHaveBeenCalled();
    expect(useExplorationStore.getState().error).toBe('Preparation failed.');
    failing = false;
    expect(session.beginJump()).toBe(true);
    await vi.waitFor(() => expect(session.jump.prepared).toBe(true));
    tick(session, session.jump.journeyDuration + 1);
    expect(session.world.definition.id).toBe('vesper');
  });

  it.each(['identity', 'configuration'])('recovers from invalid destination %s', async (fault) => {
    const { session } = create(async () =>
      fault === 'identity'
        ? definition('aether')
        : {
            ...definition('vesper'),
            spawns: [
              { id: 'unsafe', bodyId: 'nacre', offset: [0, 0, 0], orientation: [0, 0, 0, 1] },
            ],
            arrivalId: 'unsafe',
          },
    );
    session.selectDestination('vesper');
    session.beginJump();
    await vi.waitFor(() => expect(session.jump.phase).toBe('IDLE'));
    expect(session.world.definition.id).toBe('solara');
    expect(useExplorationStore.getState().error).toBeTruthy();
  });

  it.each(['cancel', 'dispose'])('ignores late preparation results after %s', async (action) => {
    let finish = (_definition: StarSystemDefinition) => {};
    const loader = vi.fn(
      () =>
        new Promise<StarSystemDefinition>((resolve) => {
          finish = resolve;
        }),
    );
    const { session, events } = create(loader);
    session.selectDestination('vesper');
    session.beginJump();
    await vi.waitFor(() => expect(loader).toHaveBeenCalledOnce());
    if (action === 'dispose') session.dispose();
    else session.cancelJump();
    finish(definition('vesper'));
    await Promise.resolve();
    await Promise.resolve();
    tick(session, session.jump.journeyDuration + HYPERSPACE_TIMING.COOLDOWN + 1);
    expect(session.world.definition.id).toBe('solara');
    expect(session.jump.phase).toBe('IDLE');
    expect(events.onCommit).not.toHaveBeenCalled();
    expect(events.onRestore).not.toHaveBeenCalled();
  });

  it('recovers from a loader throwing synchronously before returning a promise', async () => {
    const { session } = create(() => {
      throw new Error('Synchronous preparation failure.');
    });
    session.selectDestination('vesper');
    expect(session.beginJump()).toBe(true);
    await vi.waitFor(() => expect(session.jump.phase).toBe('IDLE'));
    expect(session.world.definition.id).toBe('solara');
    expect(useExplorationStore.getState().error).toMatch(/Synchronous/);
  });

  it('invalidates a timed-out preparation so a late resolution cannot commit', async () => {
    let finish = (_definition: StarSystemDefinition) => {};
    const loader = vi.fn(
      () =>
        new Promise<StarSystemDefinition>((resolve) => {
          finish = resolve;
        }),
    );
    const { session, events } = create(loader);
    session.selectDestination('vesper');
    session.beginJump();
    await vi.waitFor(() => expect(loader).toHaveBeenCalledOnce());
    tick(
      session,
      session.jump.duration('ALIGNMENT') +
        HYPERSPACE_TIMING.ACCELERATING +
        HYPERSPACE_TIMING.preparationTimeout +
        1,
    );
    expect(session.jump.phase).toBe('IDLE');
    expect(useExplorationStore.getState().error).toMatch(/timed out/);
    finish(definition('vesper'));
    await Promise.resolve();
    await Promise.resolve();
    tick(session, session.jump.journeyDuration + 1);
    expect(session.world.definition.id).toBe('solara');
    expect(events.onCommit).not.toHaveBeenCalled();
  });

  it('keeps the active phase and elapsed time during a hold', async () => {
    const { session } = create();
    session.selectDestination('vesper');
    session.beginJump();
    await vi.waitFor(() => expect(session.jump.prepared).toBe(true));
    tick(session, session.jump.duration('ALIGNMENT') / 2);
    const elapsed = session.jump.elapsed;
    session.suspend();
    tick(session, 100);
    expect(session.jump.elapsed).toBe(elapsed);
    expect(session.jump.phase).toBe('ALIGNMENT');
    session.resumeJourney();
    tick(session, session.jump.journeyDuration + 1);
    expect(session.world.definition.id).toBe('vesper');
    expect(session.jump.busy).toBe(false);
  });

  it('blocks menus and overlapping jumps, and cancellation after arrival retains a safe destination', async () => {
    const { session, events } = create();
    session.openMap('galaxy');
    session.selectDestination('vesper');
    session.beginJump();
    expect(useExplorationStore.getState().overlay).toBeNull();
    expect(session.openMap('local')).toBe(false);
    expect(session.beginJump()).toBe(false);
    await vi.waitFor(() => expect(session.jump.prepared).toBe(true));
    tick(
      session,
      session.jump.duration('ALIGNMENT') +
        HYPERSPACE_TIMING.ACCELERATING +
        session.jump.duration('HYPERSPACE') +
        0.1,
    );
    expect(session.jump.phase).toBe('EXITING');
    session.cancelJump();
    tick(session, session.jump.journeyDuration + 1);
    expect(session.world.definition.id).toBe('vesper');
    expect(session.jump.phase).toBe('IDLE');
    expect(events.onCommit).toHaveBeenCalledOnce();
    expect(events.onRestore).not.toHaveBeenCalled();
  });
});

describe('network-approved journey preparation', () => {
  it('locks the requested destination and cancels pending approval when the chart closes', async () => {
    const { session, events } = create();
    let approve!: (allowed: boolean) => void;
    session.authorizeJump = () =>
      new Promise<boolean>((resolve) => {
        approve = resolve;
      });
    session.openMap('galaxy');
    session.selectDestination('vesper');
    session.beginJump();
    session.selectDestination('aether');
    expect(useExplorationStore.getState().destinationId).toBe('vesper');
    session.closeMap();
    approve(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(session.jump.phase).toBe('IDLE');
    expect(events.onDepart).not.toHaveBeenCalled();
    expect(events.onError).toHaveBeenCalledOnce();
  });
  it('keeps a journey on hold when approval arrives during suspension', async () => {
    const { session } = create();
    let approve!: (allowed: boolean) => void;
    session.authorizeJump = () =>
      new Promise<boolean>((resolve) => {
        approve = resolve;
      });
    session.selectDestination('vesper');
    session.beginJump();
    session.suspend();
    approve(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(session.isSuspended).toBe(true);
    tick(session, 8);
    expect(session.jump.phase).toBe('ALIGNMENT');
    expect(session.jump.elapsed).toBe(0);
    session.resumeJourney();
    await vi.waitFor(() => expect(session.jump.prepared).toBe(true));
    tick(session, session.jump.journeyDuration + 1);
    expect(session.world.definition.id).toBe('vesper');
  });
});
