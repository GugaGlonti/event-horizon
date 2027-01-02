import { afterEach, describe, expect, it, vi } from 'vitest';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { skyAt } from '@/engine/planetary/telemetry';
import { CHARACTER_LAB_ID } from '@/engine/realms/realmDirectory';
import { MAIN_REALM, resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { rimeSurveyStarts } from '@/engine/realms/rimeSurvey';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { portPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const site = walkingPorts.rime;
const lab = resolveRealm(CHARACTER_LAB_ID, true);
if (!lab) throw new Error('Missing Characters & Interiors');

describe('Rime Survey laboratory starts', () => {
  it('keeps the original quick visit and the two parked pads in the isolated lab', () => {
    expect(resolveRealm(CHARACTER_LAB_ID)).toBeUndefined();
    expect(MAIN_REALM.scenarios).toHaveLength(0);
    expect(lab.scenarios).toEqual(expect.arrayContaining([...rimeSurveyStarts]));
    expect(lab.scenarios.find((s) => s.id === 'rime-wing')?.time).toBe(30);
    for (const port of site.ports) {
      expect(lab.scenarios).toContainEqual(
        expect.objectContaining({
          id: `rime-survey-${port}`,
          parked: true,
          location: { kind: 'berth', station: site.station, port },
        }),
      );
    }
  });

  it.each([
    ['approach', -2.45],
    ['approach-day', 30.13],
    ['approach-night', -18.13],
    ['approach-snow', 19.79],
  ] as const)('uses the moving pad and real sky for %s', (suffix, elevation) => {
    const scenario = lab.scenarios.find((s) => s.id === `rime-survey-${suffix}`);
    const system = lab.systems.find((s) => s.id === site.system);
    const body = system?.bodies.find((b) => b.id === site.body);
    const station = system?.stations?.find((s) => s.id === site.station);
    const anchor = station?.surfaceAnchor;
    const port = station?.ports.find((p) => p.id === 'pad-1');
    if (!scenario || !system || !body || !station || !anchor || !port)
      throw new Error('Missing survey site');
    const world = new SystemRuntime(system, scenario.time);
    const pose = scenarioPose(world, scenario.location);
    const berth = portPose(world, station, port);
    const relative = new Vector3()
      .fromArray(pose.position)
      .sub(berth.position)
      .applyQuaternion(berth.orientation.clone().invert());
    expect(relative.distanceTo(new Vector3(35, 18, 163))).toBeLessThan(1e-6);
    expect(pose.orientation).toEqual(berth.orientation.toArray());
    const sky = skyAt(world, body, surfaceDirection(anchor.latitude, anchor.longitude));
    expect(sky.solarElevation).toBeCloseTo(elevation, 1);
    if (suffix === 'approach-snow') {
      expect(sky.weather.kind).toBe('blizzard');
      expect(sky.weather.visibility).toBeCloseTo(20, 0);
      expect(sky.weather.intensity).toBeGreaterThan(0.9);
    } else expect(sky.weather.intensity).toBe(0);
  });

  it('requires a valid parked visit before admitting a walking start', () => {
    const anchor = rimeSurveyStarts.find((s) => s.id === 'rime-survey-hall')?.walkingStart;
    const approach = rimeSurveyStarts.find((s) => s.id === 'rime-survey-approach');
    const relay = rimeSurveyStarts.find((s) => s.id === 'rime-survey-relay');
    if (!anchor || !approach || !relay) throw new Error('Missing survey starts');
    for (const invalid of [
      { ...approach, walkingStart: anchor },
      { ...relay, walkingStart: { ...anchor, z: NaN } },
    ]) {
      expect(() => validateRealm({ ...lab, scenarios: [invalid] })).toThrow(/walking start/);
    }
  });
});

describe('Rime Survey solo inspections', () => {
  let detach = () => {};
  function start(id: string) {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    vi.stubGlobal('HTMLElement', class {});
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
    useCombatStore.setState(useCombatStore.getInitialState(), true);
    const scenario = rimeSurveyStarts.find((s) => s.id === `rime-survey-${id}`);
    if (!scenario) throw new Error('Missing scenario');
    const session = new FlightSession(lab, scenario, scenario.systemId, scenario.time, true);
    detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    session.markReady();
    if (session.visit) session.visit.rig = 'ready';
    return session;
  }
  afterEach(() => {
    detach();
    vi.unstubAllGlobals();
  });

  it('matches surface velocity until the first manual command', () => {
    const session = start('approach');
    for (let i = 0; i < 60; i++) session.advance(0.1);
    const world = session.exploration.world;
    const station = world.definition.stations?.find((s) => s.id === site.station);
    const pad = station?.ports[0];
    if (!station || !pad) throw new Error('Missing first pad');
    const frame = portPose(world, station, pad);
    const local = session.position
      .clone()
      .sub(frame.position)
      .applyQuaternion(frame.orientation.invert());
    expect(local.distanceTo(new Vector3(35, 18, 163))).toBeLessThan(0.25);
    expect(session.holdingApproach).toBe(true);
    window.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyW' }),
    );
    session.advance(0.1);
    expect(session.holdingApproach).toBe(false);
  });

  it.each(['hall', 'relay', 'emergency'])(
    'restores a supported %s start after leasing the pad',
    (id) => {
      const session = start(id);
      session.advance(0.1);
      expect(session.combat.simulation.stations?.leases.get('player')?.portId).toBe('pad-1');
      expect(session.visit?.access.mode).toBe('walking');
      expect(session.visit?.access.walker?.grounded).toBe(true);
      expect(session.visit?.station?.wing?.emergency()).toBe(id === 'emergency');
    },
  );
});
