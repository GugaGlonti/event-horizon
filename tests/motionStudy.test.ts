import { readFileSync } from 'node:fs';
import { type AnimationClip, AnimationMixer, Box3, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { addCrewUsage } from '@/features/assets/crewUsage';
import { actorKey, clipKey, type UsageIndex } from '@/features/assets/usage';
import {
  coreMotions,
  dogMotions,
  extendedActors,
  footfall,
  isBear,
  motionActors,
  originalMotion,
  strideActors,
  studyGait,
  studyMotions,
  transition,
} from '@/features/characters/motionStudy';
import { clipFor, studyClip } from '@/features/characters/studyClip';
import { bone } from '@/features/characters/studyLeg';

describe('Character motion review', () => {
  it('only adds lab references for the selected actors and their source clips', () => {
    const index: UsageIndex = new Map();
    addCrewUsage(index);
    const actors = [...index.values()].filter(
      (item) =>
        item.kind === 'Characters' &&
        item.examples?.some(
          (e) => e.target.type === 'stage' && e.target.course === 'motion-review',
        ),
    );
    expect(actors.map((a) => a.key).sort()).toEqual(motionActors.map(actorKey).sort());
    for (const id of motionActors)
      for (const clip of studyMotions(id).map(originalMotion)) {
        const examples = index.get(clipKey(id, clip))?.examples;
        expect(examples).toContainEqual(
          expect.objectContaining({
            target: expect.objectContaining({ actor: id, clip, course: 'motion-review' }),
          }),
        );
      }
  });

  it.each(motionActors)('plays every source clip through the shared rig for %s', async (id) => {
    const entry = productionAsset(id);
    const bytes = readFileSync(`public/assets/${entry.file}`);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    const { animations, scene } = gltf;
    const library = { entry, gltf };
    const seat = bone(scene, 'Seat');
    const mixer = new AnimationMixer(seat);
    const rest = seat.position.clone();
    const names = animations.map((a) => a.name).sort();
    expect([...new Set(studyMotions(id).map(originalMotion))].sort()).toEqual(names);
    const sample = (clip: AnimationClip) => {
      const action = mixer.clipAction(clip).play();
      action.paused = true;
      const pose: number[] = [];
      for (const phase of [0.17, 0.36, 0.53, 0.73]) {
        action.time = phase * clip.duration;
        mixer.update(0);
        seat.traverse((joint) => {
          if (joint.type === 'Bone')
            pose.push(
              ...joint.position.toArray(),
              ...joint.quaternion.toArray(),
              ...joint.scale.toArray(),
            );
        });
      }
      mixer.stopAllAction();
      mixer.uncacheClip(clip);
      return pose;
    };
    for (const source of animations) {
      const clip = clipFor(library, source.name);
      if (!clip || clip === source) throw Error(`Missing production take ${id} / ${source.name}`);
      expect(clipFor(library, source.name) === clip).toBe(true);
      expect(clip.validate(), source.name).toBe(true);
      expect(clip.duration).toBeGreaterThan(0);
      expect(seat.position.distanceTo(rest)).toBeLessThan(1e-6);
      const old = sample(source),
        updated = sample(clip);
      expect(updated.every(Number.isFinite), source.name).toBe(true);
      expect(
        old.some((v, i) => Math.abs((updated[i] ?? v) - v) > 0.005),
        source.name,
      ).toBe(true);
    }
    for (const name of studyMotions(id)) {
      if (name === originalMotion(name)) continue;
      const clip = clipFor(library, name);
      expect(clip?.name).toBe(name);
      expect(clip?.validate()).toBe(true);
      expect(clip).not.toBe(clipFor(library, originalMotion(name)));
    }
  });

  it.each(strideActors)(
    'bakes independent takes, keeps the stance paws stationary and clears the floor for %s',
    async (id) => {
      const bytes = readFileSync(`public/assets/${productionAsset(id).file}`);
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const { scene, animations } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
      const original = JSON.stringify(animations.map((a) => a.toJSON()));
      const mixer = new AnimationMixer(scene);
      const position = (name: string) => bone(scene, name).getWorldPosition(new Vector3());
      const rest = position('Seat');
      const pad = position('HindPawL').y;
      const bear = isBear(id);
      for (const motion of bear ? coreMotions : dogMotions) {
        const source = animations.find((a) => a.name === originalMotion(motion));
        if (!source) throw Error(motion);
        const gait = studyGait(id, motion);
        const clip = studyClip(id, motion, scene, source);
        expect(clip.validate()).toBe(true);
        expect(clip.duration).toBe(gait.seconds);
        const action = mixer.clipAction(clip).play();
        action.paused = true;
        const sample = (phase: number) => {
          action.time = phase * clip.duration;
          mixer.update(0);
          scene.updateMatrixWorld(true);
        };
        let low = Infinity,
          high = -Infinity,
          flex = 0;
        for (let i = 0; i < 24; i++) {
          sample(i / 24);
          const y = position('Seat').y;
          low = Math.min(low, y);
          high = Math.max(high, y);
          if (!bear) flex = Math.max(flex, Math.abs(bone(scene, 'Spine').rotation.x));
          if (motion === 'Run' || motion === 'Jump') {
            expect(new Box3().setFromObject(scene, true).min.y).toBeGreaterThan(-0.002);
          }
        }
        if (motion === 'Jump') {
          expect(low).toBeLessThan(rest.y - 0.01);
          expect(high).toBeGreaterThan(rest.y + 0.12);
        }
        if (motion === 'Run') {
          expect(high - low).toBeGreaterThan(rest.y * 0.1);
          if (!bear) expect(flex).toBeGreaterThan(0.07);
        }
        if (gait.stride > 0) {
          for (const fore of [true, false]) {
            if (bear && motion === 'Walk' && fore) continue;
            for (const left of [true, false]) {
              const joint = (fore ? 'ForePaw' : 'HindPaw') + (left ? 'L' : 'R');
              const { contact, stance } = footfall(gait, fore, left);
              let start: Vector3 | undefined;
              for (let i = 1; i < 20; i++) {
                const elapsed = (stance * i) / 20;
                sample((contact + elapsed) % 1);
                const point = position(joint);
                if (bear && motion === 'Walk' && i === 10) {
                  expect(Math.abs(point.z - position('Seat').z)).toBeLessThan(0.06);
                }
                point.z -= elapsed * gait.stride;
                start ??= point;
                expect(Math.abs(point.y - pad), motion + joint).toBeLessThan(0.001);
                expect(point.distanceTo(start), motion + joint).toBeLessThan(0.001);
              }
            }
          }
        }
        mixer.stopAllAction();
        mixer.uncacheClip(clip);
        expect(position('Seat').distanceTo(rest)).toBeLessThan(1e-6);
      }
      expect(JSON.stringify(animations.map((a) => a.toJSON()))).toBe(original);
    },
  );
  it.each(extendedActors)(
    'covers every embedded action on %s and preserves its source',
    async (id) => {
      const bytes = readFileSync(`public/assets/${productionAsset(id).file}`);
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const { scene, animations } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
      const before = JSON.stringify(animations.map((a) => a.toJSON()));
      expect([...studyMotions(id)].sort()).toEqual(animations.map((a) => a.name).sort());
      const seat = bone(scene, 'Seat');
      const rest = seat.position.clone();
      const mixer = new AnimationMixer(seat);
      for (const motion of studyMotions(id)) {
        const source = animations.find((a) => a.name === motion);
        if (!source) throw Error(motion);
        const revised = studyClip(id, motion, scene, source);
        expect(revised.validate(), motion).toBe(true);
        expect(seat.position.equals(rest)).toBe(true);
        // A timing edit alone must not count as a new performance.
        function poses(clip: AnimationClip) {
          const action = mixer.clipAction(clip).play();
          action.paused = true;
          const output: number[] = [];
          for (const phase of [0.17, 0.39, 0.61, 0.8]) {
            action.time = phase * clip.duration;
            mixer.update(0);
            seat.traverse((joint) => {
              if (joint.type === 'Bone')
                output.push(
                  ...joint.position.toArray(),
                  ...joint.quaternion.toArray(),
                  ...joint.scale.toArray(),
                );
            });
            if (motion === 'Pounce' && clip === revised) {
              if (phase === 0.17) expect(seat.position.y).toBeLessThan(rest.y - 0.04);
              if (phase === 0.39) expect(seat.position.y).toBeGreaterThan(rest.y + 0.08);
            }
            if (motion === 'Slither' && clip === revised) {
              const tip = bone(seat, 'Coil16').getWorldPosition(new Vector3());
              const base = bone(seat, 'Coil0').getWorldPosition(new Vector3());
              expect(tip.z - base.z).toBeGreaterThan(1.8);
              expect(tip.y).toBeCloseTo(0.009, 2);
            }
            if (motion === 'Fly' && clip === revised) {
              const hip = bone(seat, 'HipL').getWorldPosition(new Vector3());
              const foot = bone(seat, 'FootL').getWorldPosition(new Vector3());
              expect(hip.y - foot.y).toBeLessThan(0.08);
            }
            if (motion === 'Grasp' && clip === revised && phase === 0.39) {
              const left = bone(seat, 'HandL').getWorldPosition(new Vector3());
              const right = bone(seat, 'HandR').getWorldPosition(new Vector3());
              expect(left.y).toBeCloseTo(0.094, 2);
              expect(right.y - left.y).toBeGreaterThan(0.45);
            }
          }
          mixer.stopAllAction();
          mixer.uncacheClip(clip);
          return output;
        }
        const a = poses(source),
          b = poses(revised);
        expect(b.every(Number.isFinite), motion).toBe(true);
        expect(
          a.some((value, i) => Math.abs(value - (b[i] ?? value)) > 0.025),
          motion,
        ).toBe(true);
        const closed = revised.tracks.every((track) => {
          const width = track.getValueSize();
          return track.values
            .slice(0, width)
            .every((v, i) => v === track.values[track.values.length - width + i]);
        });
        expect(closed, motion).toBe(!transition(motion));
      }
      expect(JSON.stringify(animations.map((a) => a.toJSON()))).toBe(before);
    },
  );
});
