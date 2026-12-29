import { Bone, Group } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkCast, crossingCamera, Director, readScene } from '@/engine/fleet/story/cinematic';
import { discoverySchedule } from '@/engine/fleet/story/labSchedule';
import { productions } from '@/engine/fleet/story/productions';
import { relayScene } from '@/engine/fleet/story/relayScene';
import { compileSchedule } from '@/engine/fleet/story/schedule';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { SYSTEMS } from '@/engine/world/systems';
import { storyLabKey } from '@/features/fleet/PilotFleet';
import { FlightSession } from '@/features/flight/FlightSession';
import { bindRig, SceneView } from '@/features/story/sceneView';
import { StudioTransport } from '@/features/story/studioTransport';
import { useFlightStore } from '@/stores/flightStore';

function need<T>(v: T | undefined | null) {
  if (v == null) throw Error('Missing fixture');
  return v;
}
const mission = need(
  compileSchedule(discoverySchedule, SYSTEMS).find((m) => m.beat === relayScene.beat),
);
const scene = readScene(JSON.parse(JSON.stringify(relayScene)), mission);
const lab = need(resolveRealm('story-lab', true));
const rig = () => {
  const root = new Group();
  for (const name of ['Head', 'EyeL', 'EyeR', 'ForePawL', 'Jaw']) {
    const joint = new Bone();
    joint.name = name;
    root.add(joint);
  }
  return bindRig(
    root,
    ['Idle', 'Talk', 'Happy', 'Stressed', 'Listen'].map((name) => ({ name })),
  );
};
afterEach(() => {
  vi.unstubAllGlobals();
  useFlightStore.setState(useFlightStore.getInitialState(), true);
});
describe('directed relay', () => {
  it('only assigns the crossing camera to an active attempt on its declared route', () => {
    const active = { beat: mission.beat, attempt: 7 };
    expect(crossingCamera(mission, active, 'solara', 'vesper')).toEqual({
      ...active,
      camera: 'cinematic',
    });
    expect(crossingCamera(mission, null, 'solara', 'vesper')).toBeUndefined();
    expect(
      crossingCamera(mission, { ...active, beat: 'other' }, 'solara', 'vesper'),
    ).toBeUndefined();
    expect(crossingCamera(mission, active, 'vesper', 'solara')).toBeUndefined();
    expect(crossingCamera(mission, active, 'solara', null)).toBeUndefined();
    expect(() =>
      compileSchedule(
        discoverySchedule,
        SYSTEMS.filter((s) => s.id !== 'vesper'),
      ),
    ).toThrow(/destination/);
  });
  it('rejects unknown assets, conflicting owners, missing actions and unbounded waits', () => {
    for (const bad of [
      { ...scene, station: 'other' },
      { ...scene, version: 2 },
      { ...scene, exit: { ...scene.exit, control: 'jump' } },
      { ...scene, shots: [...scene.shots, scene.shots.at(-1)] },
      { ...scene, cues: [{ ...scene.cues[0], id: 'duplicate' }, ...scene.cues] },
      { ...scene, prompt: { ...scene.prompt, window: 0 } },
      { ...scene, prompt: { ...scene.prompt, at: scene.exit.at } },
      { ...scene, cues: scene.cues.filter((c) => c.kind !== 'attach') },
      { ...scene, cues: scene.cues.map((c) => (c.kind === 'line' ? { ...c, duration: 0 } : c)) },
    ])
      expect(() => readScene(bad, mission)).toThrow();
    expect(() => checkCast(scene, { pilot: rig(), socket: { ...rig(), bones: ['Head'] } })).toThrow(
      /bone/,
    );
    expect(() => checkCast(scene, { pilot: rig(), socket: { ...rig(), clips: [] } })).toThrow(
      /clip/,
    );
  });
  it('never counts hidden frames, held keys, skip or a late answer as success', () => {
    const events: string[] = [];
    const d = new Director(scene, (c, seek) => events.push((seek ? 'seek/' : '') + c.id));
    d.input('KeyE');
    d.input('Enter');
    d.step();
    expect(d.phase).toBe('prompt');
    expect(events).toEqual(
      scene.cues.filter((c) => c.at <= scene.prompt.at).map((c) => (c.at ? 'seek/' : '') + c.id),
    );
    d.input('KeyE');
    d.input('Enter');
    for (let i = 0; i < 1000; i++) d.step();
    expect(d.remaining).toBe(scene.prompt.window);
    d.visible = true;
    d.input('KeyE', true);
    for (let i = 0; i < scene.prompt.window; i++) d.step();
    expect(d.phase).toBe('miss');
    d.input('KeyE');
    d.step();
    expect(d.phase).toBe('miss');
    d.input('KeyR');
    d.visible = true;
    for (let i = 1; i < scene.prompt.window; i++) d.step();
    d.input('KeyE');
    d.step();
    expect(d.phase).toBe('reaction');
    d.input('Enter');
    d.step();
    d.step();
    expect(d.phase).toBe('gameplay');
    expect(events).toHaveLength(scene.cues.length);
  });
  it('keeps animated bone targets local to a moving deck, freezes reduced paths and bounds free motion', () => {
    const view = new SceneView(),
      binding = rig();
    const deck = new Group(),
      actor = new Group();
    deck.add(actor);
    actor.add(binding.root);
    actor.position.set(6, 0, -10);
    const head = need(binding.root.getObjectByName('Head'));
    head.position.set(0, 0.5, 0);
    view.rigs.socket = binding;
    view.sampleAt(scene, 525, true);
    const eye = view.eye.clone();
    deck.position.set(3000000, 14, -88);
    deck.rotation.y = 1.6;
    view.sampleAt(scene, 665, true);
    expect(view.eye).toEqual(eye);
    const world = deck.localToWorld(view.eye.clone());
    expect(world.distanceTo(eye)).toBeGreaterThan(1e6);
    head.position.y += 0.1;
    view.sampleAt(scene, 665, true);
    expect(view.target.y).toBeCloseTo(0.525);
    view.sampleAt(scene, 665, false);
    expect(view.target.y).toBeCloseTo(0.625);
    view.sampleAt(scene, 625, false);
    expect(view.eye.distanceTo(eye)).toBeGreaterThan(0.1);
    const release = need(scene.cues.find((c) => c.kind === 'release'));
    view.apply(release);
    view.step();
    expect(view.prop.y).toBeGreaterThan(0.07);
    for (let i = 0; i < 500; i++) view.step();
    expect(view.prop.y).toBeCloseTo(0.052);
    expect(view.prop.length()).toBeLessThan(1);
    view.clear();
    expect(view.grip).toBeUndefined();
  });
  it('delivers every crossed cue once and in order, even after a stall', () => {
    const events: string[] = [];
    const d = new Director(scene, (c) => events.push(c.id));
    for (let k = 0; k < 200; k++) {
      for (let i = 0; i < 12; i++) d.step();
      if (d.phase === 'prompt') {
        d.visible = true;
        d.input('KeyE');
      }
    }
    expect(events).toEqual(scene.cues.map((c) => c.id));
  });
});

function setup() {
  const data = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  const create = (id: string) => {
    const s = new FlightSession(
      lab,
      need(lab.scenarios.find((c) => c.id === id)),
      undefined,
      undefined,
      true,
    );
    const visit = need(s.visit);
    visit.rig = 'ready';
    visit.crew.socket = 'ready';
    s.direction?.bind('socket', rig());
    s.direction?.bind('pilot', rig());
    useFlightStore.setState({ rendererReady: true, phase: 'flying', pauseMenuOpen: false });
    return s;
  };
  return { create, data };
}
describe('live mission checkpoint', () => {
  it.each([30, 60, 144])(
    'keeps the same result at %i FPS',
    async (fps) => {
      const { create, data } = setup();
      let baseline: unknown;
      for (const mode of ['watch', 'skip', 'pause', 'mute', 'reduced', 'reload', 'miss']) {
        let s = create('direction');
        useFlightStore.setState({ speechEnabled: mode !== 'mute' });
        let d = need(s.direction);
        const start = async () => {
          s.advance(1 / fps);
          expect(d.status.phase).toBe('ready');
          d.key('Enter', false);
          s.advance(1 / fps);
          await new Promise((resolve) => setTimeout(resolve, 0));
          for (let i = 0; i < 12; i++) {
            d.presented();
            s.advance(1 / fps);
          }
          expect(d.status.phase).toBe('playing');
        };
        await start();
        if (mode === 'reload') {
          d.reset();
          s = create('resume');
          d = need(s.direction);
          await start();
        }
        const foot = need(s.visit?.access.walker).pose.position.clone();
        const before = s.exploration.world.time;
        if (mode === 'skip') d.key('Enter', false);
        if (mode === 'pause') {
          const now = d.time;
          useFlightStore.setState({ pauseMenuOpen: true });
          for (let i = 0; i < 10; i++) s.advance(0.1);
          expect(d.time).toBe(now);
          useFlightStore.setState({ pauseMenuOpen: false });
        }
        for (let i = 0; i < fps * 11 && d.status.phase !== 'prompt'; i++)
          s.advance(1 / fps, mode === 'reduced');
        expect(d.status.phase).toBe('prompt');
        expect(s.fleet.story?.pending).toBeUndefined();
        expect(s.exploration.world.time).toBe(before);
        if (mode === 'miss') {
          d.shown(d.time);
          for (let i = 0; i < fps * 4; i++) s.advance(1 / fps);
          expect(d.status.phase).toBe('miss');
          d.key('KeyR', false);
        }
        d.shown(d.time);
        d.key('KeyE', false);
        for (let i = 0; i < fps * 10 && d.owns; i++) {
          if (mode === 'skip') d.key('Enter', false);
          s.advance(1 / fps, mode === 'reduced');
        }
        expect(d.status.phase).toBe('gameplay');
        expect(s.visit?.access.walker?.pose.position).toEqual(foot);
        expect(s.visit?.station?.cast?.reserved).toBeUndefined();
        expect(s.speech.current).toBeNull();
        const saved = JSON.parse(need(data.get(storyLabKey)));
        expect(saved.story.pending.node).toBe('socket.test');
        expect(saved.story.active).toBeNull();
        expect(saved.story.receipts).toHaveLength(0);
        baseline ??= saved.story;
        expect(saved.story).toEqual(baseline);
        expect(create('resume').direction).toBeUndefined();
      }
    },
    30000,
  );
  it('releases the speaker after failure and rejects stale preparation after a reset', async () => {
    const { create } = setup();
    const s = create('direction'),
      d = need(s.direction),
      visit = need(s.visit);
    visit.crew.socket = 'failed';
    s.advance(0.1);
    expect(d.status.phase).toBe('failed');
    visit.crew.socket = 'ready';
    d.key('KeyR', false);
    s.advance(0.1);
    expect(d.status.phase).toBe('ready');
    d.key('Enter', false);
    s.advance(0.1);
    d.reset();
    await Promise.resolve();
    for (let i = 0; i < 20; i++) d.presented();
    expect(d.status.phase).toBe('loading');
    expect(visit.station?.cast?.reserved).toBeUndefined();
    expect(s.fleet.story?.pending).toBeUndefined();
  });
});

describe('production workspace', () => {
  it('keeps a second performance and its hull across reload without writing from the editor', () => {
    const { create, data } = setup();
    const run = create('last-contact-mule');
    const original = need(data.get(storyLabKey));
    expect(run.direction?.scene.id).toBe('last-contact');
    const studio = create('studio');
    studio.advance(0.02);
    const d = need(studio.direction);
    const preview = new StudioTransport(d);
    d.preview = preview;
    expect(d.studio).toBe(true);
    preview.open(productions.recorder.scene, 1231);
    preview.play();
    for (let i = 0; i < 60; i++) studio.advance(1 / 120);
    const cell = d.view.prop.clone(),
      eye = d.view.eye.clone();
    const file = JSON.stringify(preview.scene);
    preview.open(relayScene);
    preview.open(JSON.parse(file), 1291);
    expect(d.view.prop).toEqual(cell);
    expect(d.view.eye).toEqual(eye);
    expect(studio.speech.current).toBeNull();
    preview.seek(100);
    expect(studio.speech.current).toBeNull();
    preview.exit();
    studio.advance(0.1);
    expect(d.directing).toBe(false);
    expect(d.owns).toBe(true);
    expect(studio.fleet.story?.pending).toBeUndefined();
    expect(data.get(storyLabKey)).toBe(original);
    const resumed = create('resume');
    expect(resumed.direction?.scene.id).toBe('last-contact');
    expect(resumed.currentModel?.name).toContain('Mule');
    expect(() => new StudioTransport(need(run.direction))).toThrow(/Preview unavailable/);
  });
  it('keeps the previous shot on a rejected edit, bounds actor marks and clamps looping to the shot', () => {
    const s = setup().create('studio');
    s.advance(0.1);
    const d = need(s.direction),
      p = new StudioTransport(d);
    d.preview = p;
    p.open(productions.recorder.scene, 1387);
    for (const bad of [
      { ...scene, blocking: { socket: 3, pilot: 0 } },
      { ...scene, beat: 'last-contact' },
      { ...scene, cues: scene.cues.filter((c) => c.kind !== 'line') },
      {
        ...scene,
        cues: scene.cues.map((c) => (c.kind === 'attach' ? { ...c, offset: [0, 0, 9] } : c)),
      },
    ])
      expect(() => p.open(bad)).toThrow();
    const blocked = structuredClone(productions.recorder.scene);
    const release = blocked.cues.find((c) => c.kind === 'release');
    if (release?.kind !== 'release') throw Error('Missing release');
    release.position = [0, 0.07, 0];
    expect(() => p.open(blocked)).toThrow(/obstacle/);
    expect(p.tick).toBe(1387);
    p.loop = true;
    p.play();
    s.advance(4 / 120);
    expect(p.tick).toBe(1232);
    expect(d.view.shot).toBe('capsule');
    expect(d.view.grip?.kind).toBe('release');
    expect(s.fleet.story?.attempts).toBe(0);
  });
});
