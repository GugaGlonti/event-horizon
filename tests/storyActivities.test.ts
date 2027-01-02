import { Quaternion as ViewQuaternion, Vector3 as ViewVector } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENEMY_SHIP } from '@/engine/combat/config';
import { WeaponSight } from '@/engine/combat/targeting';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { nearbyActivity } from '@/engine/fleet/story/activities';
import { discoverySchedule } from '@/engine/fleet/story/labSchedule';
import {
  type Action,
  eligible,
  emptyStory,
  type Observation,
  type Progress,
  readProgress,
  transition,
} from '@/engine/fleet/story/progress';
import { compileSchedule } from '@/engine/fleet/story/schedule';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { rimeSurveyStarts } from '@/engine/realms/rimeSurvey';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { collisionCue } from '@/features/flight/collisionCue';
import { FlightSession } from '@/features/flight/FlightSession';
import { flightProfile } from '@/features/flight/flightProfile';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { placeSightFlight } from '../scripts/planetaryFixtures';

function need<T>(value: T | undefined | null) {
  if (value == null) throw Error('Missing fixture');
  return value;
}
const missions = compileSchedule(discoverySchedule, SYSTEMS);
const job = need(missions.find((m) => m.entry?.kind === 'activity'));
const chapter = need(missions.find((m) => m.entry?.kind === 'chapter'));
const start = () => {
  let seq = 0;
  const profile = createFleet(() => `ship-${++seq}`);
  const story: Progress = { ...emptyStory(), met: [job.beat] };
  return { profile, story };
};
type State = ReturnType<typeof start>;
const take = { kind: 'accept' } as const;
const fly = { kind: 'drive', speed: 40, throttle: 0.18 } as const;
const send = { kind: 'dialogue', node: 'socket.trace', command: { confirm: 'send' } } as const;
function act({ profile, story }: State, action: Action, overrides: Partial<Observation> = {}) {
  return transition(
    job,
    profile,
    story,
    {
      beat: job.beat,
      revision: profile.revision,
      attempt: story.attempts,
      step: story.active?.step ?? null,
      action,
    },
    {
      system: 'solara',
      port: null,
      dock: null,
      flying: true,
      ship: profile.activeId,
      activityDistance: 30000,
      terminal: true,
      ...overrides,
    },
  );
}
function ok(s: State, action: Action) {
  const next = act(s, action);
  if (!next.ok) throw Error(next.message);
  return next;
}

describe('optional signals', () => {
  it('only considers reachable local offers, breaking distance ties in schedule order', () => {
    const { profile, story } = start();
    const other = { ...job, beat: 'other', site: { ...job.site, station: 'other-site' } };
    const pick = (system: string, distance: number, progress = story) =>
      nearbyActivity([job, other], profile, progress, system, (station) =>
        station === job.site.station ? distance : 14000,
      );
    expect(pick('solara', 14000)).toBe(job);
    expect(pick('solara', 15000)).toBe(other);
    expect(pick('solara', NaN)).toBe(other);
    expect(pick('vesper', 0)).toBeNull();
    expect(
      pick('solara', 0, {
        ...story,
        pending: { beat: 'pip-check', revision: 1, history: [], node: 'pip.wind' },
      }),
    ).toBeNull();
    expect(pick('solara', 0, ok({ profile, story }, take).story)).toBeNull();
    profile.career.contract = { job: 'survey', destination: 'vesper', progress: 0 };
    expect(pick('solara', 0)).toBeNull();
    expect(act({ profile, story }, take).ok).toBe(false);
  });
  it('cannot make an optional result mandatory or collect cargo by radio', () => {
    const data = structuredClone(discoverySchedule);
    data.ending = ['trace-sent'];
    expect(() => compileSchedule(data, SYSTEMS)).toThrow(/unreachable/);
    const bad = structuredClone(discoverySchedule);
    need(bad.cards.find((c) => c.id === job.card.id)).tonnes = 1;
    expect(() => compileSchedule(bad, SYSTEMS)).toThrow(/pickup/);
    const row = need(bad.rows.find((m) => m.beat === job.beat));
    expect(() =>
      compileSchedule(
        { ...discoverySchedule, rows: [{ ...row, entry: { ...row.entry, replay: 'farm' } }] },
        SYSTEMS,
      ),
    ).toThrow();
  });
  it('requires an observed live offer in range, an actual flight sample and confirmed delivery', () => {
    const s = start();
    expect(act({ ...s, story: emptyStory() }, take).ok).toBe(false);
    for (const override of [
      { activityDistance: undefined },
      { activityDistance: 30001 },
      { activityDistance: NaN },
      { activityDistance: -1 },
      { flying: false },
      { system: 'vesper' },
      { port: 'hangar-1' },
      { ship: 'wrong' },
    ])
      expect(act(s, take, override).ok).toBe(false);
    const first = ok(s, take);
    expect(eligible(chapter, first.story)).toBe(false);
    expect(act(first, send).ok).toBe(false);
    expect(act(first, { ...fly, speed: 39 }).ok).toBe(false);
    expect(act(first, { ...fly, throttle: 0.17 }).ok).toBe(false);
    const quit = ok(ok(first, fly), { kind: 'abandon' });
    expect(quit.profile.credits).toBe(s.profile.credits);
    expect(eligible(chapter, quit.story)).toBe(true);
    const retry = ok(quit, take);
    expect(retry.story.active).toMatchObject({ attempt: 2, step: 'sample', tonnes: 0 });
    const ready = ok(retry, fly);
    ready.story = readProgress(JSON.parse(JSON.stringify(ready.story)), ready.profile, missions);
    expect(act(ready, send, { terminal: false }).ok).toBe(false);
    expect(act(ready, { kind: 'choose', outcome: 'delivered' }).ok).toBe(false);
    const paid = ok(ready, send);
    expect(paid.profile.credits).toBe(s.profile.credits + 260);
    expect(paid.story.receipts[0]).toMatchObject({
      beat: job.beat,
      facts: ['trace-sent'],
      attempt: 2,
    });
    expect(act(paid, send).ok).toBe(false);
    expect(act(paid, take).ok).toBe(false);
    expect(eligible(chapter, paid.story)).toBe(true);
    expect(nearbyActivity(missions, paid.profile, paid.story, 'solara', () => 0)).toBeNull();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  useFlightStore.setState(useFlightStore.getInitialState(), true);
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
});
function lab() {
  const data = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  const realm = need(resolveRealm('story-lab', true));
  const s = new FlightSession(
    realm,
    need(realm.scenarios.find((c) => c.id === job.beat)),
    undefined,
    undefined,
    true,
  );
  useFlightStore.setState({
    rendererReady: true,
    phase: 'flying',
    pauseMenuOpen: false,
  });
  return s;
}
function acceptSignal(s: FlightSession) {
  for (let i = 0; i < 720; i++) s.activities.step();
  expect(
    s.storyAction({
      beat: job.beat,
      revision: need(s.fleet.getSnapshot().profile).revision,
      attempt: 0,
      step: null,
      action: take,
    }),
  ).toBe(true);
  expect(s.fleet.story?.active?.beat).toBe(job.beat);
}

describe('nonblocking radio activity', () => {
  it('matches a Rime whiteout in Main, a radio mission and the survey replay', () => {
    const keys = new EventTarget();
    vi.stubGlobal('window', keys);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    const scene = need(rimeSurveyStarts.find((s) => s.id === 'rime-survey-approach-snow'));
    const time = need(scene.time);
    const flight = (s: FlightSession, accept = false) => {
      useFlightStore.setState({ phase: 'ready', pauseMenuOpen: false });
      const detach = s.attach({ focus: vi.fn() } as unknown as HTMLElement);
      try {
        s.markReady();
        if (accept) acceptSignal(s);
        // Match the authored start after the radio offer, before the first flight input.
        const system = need(s.realm.systems.find((entry) => entry.id === scene.systemId));
        const world = new SystemRuntime(system, time);
        s.exploration.adoptWorld(world, time);
        s.combat.setWorld(world);
        const pose = scenarioPose(world, scene.location);
        const position = new Vector3().fromArray(pose.position);
        const rotation = new Quaternion().fromArray(pose.orientation);
        s.controller.relocate(position, rotation, 0, 'travel');
        s.controller.resolveMotion(position, new Vector3().fromArray(pose.velocity));
        s.combat.simulation.player.sync();
        s.exploration.syncPose(
          new ViewVector().fromArray(pose.position),
          new ViewQuaternion().fromArray(pose.orientation),
        );
        const instruments = () => {
          const state = useFlightStore.getState();
          const warning = collisionCue(state);
          const profile = flightProfile(
            state.terrainProfile,
            state.planetBraking,
            warning?.severity ?? null,
            {
              expanded: false,
              orbital: false,
              recessed: state.cameraMode === 'cockpit',
            },
          );
          return {
            camera: state.cameraMode,
            warning,
            call: s.comms.notice()?.kind,
            range: profile?.axis.range,
            brakePoint: profile?.axis.brakePoint,
            stop: profile?.stop,
            impact: profile?.impact,
            closest: profile?.closest,
          };
        };
        const samples = [];
        for (const [type, code, ticks] of [
          ['keydown', 'KeyV', 48],
          ['keyup', 'KeyV', 24],
          ['keydown', 'KeyR', 96],
          ['keyup', 'KeyR', 36],
        ] as const) {
          keys.dispatchEvent(Object.assign(new Event(type), { code }));
          for (let i = 0; i < ticks; i++) s.advance(1 / 120);
          const surface = planetaryTelemetry(s.controller);
          expect(surface.weather?.kind).toBe('blizzard');
          if (accept) expect(s.fleet.story?.active?.beat).toBe(job.beat);
          samples.push({
            instruments: instruments(),
            flight: s.controller.snapshot(),
            weather: surface.weather,
            shear: surface.windShear,
            vertical: surface.verticalSpeed,
          });
        }
        expect(samples[0]?.vertical).toBeLessThan(0);
        expect(samples.at(-1)?.vertical).toBeGreaterThan(0);
        // Exercise an active warning too. A clear path alone would match even without a display.
        s.exploration.synchronizeTime(242);
        placeSightFlight(s.combat.simulation, 'ridge');
        const ridge = [];
        for (const camera of ['chase', 'cockpit']) {
          if (camera === 'cockpit') useFlightStore.getState().toggleCamera();
          for (let i = 0; i < 60; i++) s.advance(1 / 120);
          const cues = instruments();
          expect(cues.camera).toBe(camera);
          expect(cues.warning?.target).toMatch(/rime/i);
          expect(cues.impact).toBeGreaterThan(0);
          expect(cues.stop).toBeGreaterThan(0);
          if (accept) expect(s.fleet.story?.active?.beat).toBe(job.beat);
          ridge.push(cues);
        }
        return { samples, ridge };
      } finally {
        detach();
        useFlightStore.setState(useFlightStore.getInitialState(), true);
        useExplorationStore.setState(useExplorationStore.getInitialState(), true);
      }
    };
    const mission = flight(lab(), true);
    expect(flight(new FlightSession(undefined, undefined, scene.systemId, time, true))).toEqual(
      mission,
    );
    const realm = need(resolveRealm('character-lab', true));
    expect(flight(new FlightSession(realm, scene, scene.systemId, time, true))).toEqual(mission);
  });

  it('matches Main throttle, braking, maneuvering and fuel with a radio mission active', () => {
    const keys = new EventTarget();
    vi.stubGlobal('window', keys);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    const mission = lab();
    const fly = (s: FlightSession, accept: boolean) => {
      useFlightStore.setState({ phase: 'ready', pauseMenuOpen: false });
      const detach = s.attach({ focus: vi.fn() } as unknown as HTMLElement);
      try {
        s.markReady();
        if (accept) acceptSignal(s);
        const samples = [];
        let timeStamp = 0;
        for (const [type, code, ticks] of [
          ['keydown', 'KeyW', 150],
          ['keyup', 'KeyW', 10],
          ['keydown', 'KeyS', 5],
          ['keyup', 'KeyS', 10],
          ['keydown', 'KeyW', 1],
          ['keyup', 'KeyW', 1],
          ['keydown', 'KeyW', 0],
          ['keyup', 'KeyW', 5],
          ['keydown', 'ShiftLeft', 0],
          ['keyup', 'ShiftLeft', 5],
          ['keydown', 'KeyS', 1],
          ['keyup', 'KeyS', 1],
          ['keydown', 'KeyS', 0],
          ['keyup', 'KeyS', 5],
          ['keydown', 'ShiftRight', 0],
          ['keyup', 'ShiftRight', 5],
        ] as const) {
          const event = Object.assign(new Event(type), { code });
          Object.defineProperty(event, 'timeStamp', { value: timeStamp });
          keys.dispatchEvent(event);
          for (let i = 0; i < ticks; i++) s.advance(0.1);
          timeStamp += ticks * 100;
          samples.push([
            s.controller.speed,
            s.controller.throttleSetting,
            s.controller.fuelFraction,
            s.automaticThrottle,
            s.fastThrottle,
          ]);
        }
        expect(samples[0]?.[0]).toBeGreaterThan(900);
        expect(samples.at(-1)?.slice(-2)).toEqual(['brake', true]);
        // After the stop, compare a powered turn and a lateral correction.
        for (let i = 0; i < 100; i++) s.advance(0.1);
        for (const [type, code, ticks] of [
          ['keydown', 'KeyW', 36],
          ['keydown', 'KeyE', 20],
          ['keyup', 'KeyW', 0],
          ['keyup', 'KeyE', 4],
          ['keydown', 'KeyA', 5],
          ['keyup', 'KeyA', 6],
        ] as const) {
          keys.dispatchEvent(Object.assign(new Event(type), { code }));
          for (let i = 0; i < ticks; i++) s.advance(0.1);
          const state = s.controller.snapshot();
          expect(state.selectedThrottle).toBeGreaterThanOrEqual(0);
          samples.push([...state.velocity, ...state.orientation]);
        }
        expect(s.controller.speed).toBeGreaterThan(50);
        const { simulation } = s.combat;
        const { player } = simulation;
        const position = player.position
          .clone()
          .addScaledVector(player.velocity, 300 / player.velocity.length());
        const contact = simulation.spawn(
          ENEMY_SHIP,
          position,
          player.orientation,
          false,
          'pursuer',
        );
        if (!contact) throw Error('Missing contact');
        simulation.targetId = contact.id;
        s.combat.publish();
        const lock = useCombatStore.getState().readout.target;
        expect(lock?.turnBand).toBeTruthy();
        expect(lock?.closingSpeed).toBeCloseTo(s.controller.speed);
        s.advance(0.1);
        expect(contact.aiState).toBe('evade');
        const sight = new WeaponSight();
        expect(sight.solve(player, contact)).toBe(true);
        samples.push(sight.point.toArray());
        samples.push([
          ...contact.guidanceVelocity.toArray(),
          ...contact.controller.snapshot().velocity,
        ]);
        return { samples, band: lock?.turnBand, rate: lock?.closingSpeed };
      } finally {
        detach();
      }
    };
    const start = mission.controller.snapshot();
    const time = mission.exploration.world.time;
    const missionSamples = fly(mission, true);
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    const main = new FlightSession(undefined, undefined, 'solara', time, true);
    main.controller.restore(start);
    expect(fly(main, false)).toEqual(missionSamples);
  });
  it.each([30, 60, 144])('offers once during continuous free flight at %i FPS', (fps) => {
    const s = lab();
    const hail = vi.spyOn(s.missionRadio, 'enqueue');
    function flyFor(seconds: number) {
      for (let f = 0; f < seconds * fps; f++) s.advance(1 / fps);
    }
    flyFor(4);
    expect(s.activities.snapshot()).toBeNull();
    flyFor(2);
    expect(s.activities.snapshot()?.open).toBe(true);
    expect(s.activities.distanceFor(job.beat)).toBeLessThan(30000);
    flyFor(16);
    expect(s.activities.snapshot()?.open).toBe(false);
    expect(s.activities.distanceFor(job.beat)).toBeUndefined();
    const offer = need(s.activities.snapshot()).mission;
    s.activities.setOpen(offer, true);
    s.activities.setOpen(offer, false);
    s.activities.clear();
    flyFor(1);
    expect(s.activities.snapshot()?.open).toBe(false);
    expect(hail).toHaveBeenCalledTimes(1);
    expect(s.fleet.story?.attempts).toBe(0);
    expect(s.fleet.story?.receipts).toHaveLength(0);
  });
  it('withdraws during jumps, combat, approach and maps, rejecting stale acceptance', () => {
    const s = lab();
    const tick = () => {
      for (let i = 0; i < 720; i++) s.activities.step();
    };
    tick();
    const offer = need(s.activities.snapshot()).mission;
    const request = {
      beat: job.beat,
      revision: need(s.fleet.getSnapshot().profile).revision,
      attempt: 0,
      step: null,
      action: take,
    };
    s.exploration.jump.phase = 'ALIGNMENT';
    expect(s.storyAction(request)).toBe(false);
    tick();
    expect(s.activities.snapshot()).toBeNull();
    s.exploration.jump.phase = 'IDLE';
    s.combat.encounter.mode = 'practice';
    tick();
    expect(s.activities.snapshot()).toBeNull();
    s.combat.encounter.mode = 'dormant';
    const leases = need(s.combat.simulation.stations).leases;
    leases.set('player', {
      stationId: job.site.station,
      portId: job.site.port,
      approach: 'final',
      elapsed: 0,
      offset: null,
    });
    tick();
    expect(s.activities.snapshot()).toBeNull();
    leases.delete('player');
    useExplorationStore.setState({ overlay: 'local' });
    tick();
    expect(s.activities.snapshot()).toBeNull();
    useExplorationStore.setState({ overlay: null });
    tick();
    expect(s.activities.snapshot()?.open).toBe(false);
    s.activities.setOpen(offer, true);
    useFlightStore.setState({ pauseMenuOpen: true });
    expect(s.storyAction(request)).toBe(false);
    tick();
    expect(s.activities.snapshot()).toBeNull();
    expect(s.fleet.story?.attempts).toBe(0);
  });
});
