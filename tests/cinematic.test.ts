import { Bone, Group } from 'three';
import { describe, expect, it } from 'vitest';
import { checkCast, crossingCamera, Director, readScene } from '@/engine/fleet/story/cinematic';
import { discoverySchedule } from '@/engine/fleet/story/labSchedule';
import { relayScene } from '@/engine/fleet/story/relayScene';
import { compileSchedule } from '@/engine/fleet/story/schedule';
import { SYSTEMS } from '@/engine/world/systems';
import { bindRig, SceneView } from '@/features/story/sceneView';

function need<T>(v: T | undefined | null) {
  if (v == null) throw Error('Missing fixture');
  return v;
}
const mission = need(
  compileSchedule(discoverySchedule, SYSTEMS).find((m) => m.beat === relayScene.beat),
);
const scene = readScene(JSON.parse(JSON.stringify(relayScene)), mission);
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
