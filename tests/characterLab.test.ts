import { readFileSync } from 'node:fs';
import {
  AnimationMixer,
  Box3,
  type BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Raycaster,
  SkinnedMesh,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { routes } from '@/engine/characters/boardingRoutes';
import {
  CharacterController,
  compactPilot,
  dogs,
  neutralWalk,
  runSpeed,
  runStride,
  walkSpeed,
  walkStride,
} from '@/engine/characters/CharacterController';
import { supportAt, treadHeight } from '@/engine/characters/deck';
import { AccessPose, PeregrineBoarding, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { SHIP_MODELS } from '@/engine/fleet/definitions';
import { CHARACTER_LAB_ID } from '@/engine/realms/realmDirectory';
import { resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { walkingCourse } from '@/engine/realms/walkingCourse';
import {
  bearIds,
  characterIds,
  dogLineupIds,
  productionAsset,
} from '@/features/assets/assetCatalogue';
import { characterPlayback } from '@/features/assets/characterPlayback';
import { prepareCanopy } from '@/features/characters/boardingCanopy';
import {
  families,
  groupClips,
  lineups,
  wholeLineupLayout,
} from '@/features/characters/characterLineups';
import { SpeechCue } from '@/features/characters/DialogueAudio';
import { headroom, inspectFit } from '@/features/characters/fitReview';
import { cockpitMask, dressPilot, standard } from '@/features/characters/pilotAppearance';
import { pilotControls } from '@/features/characters/pilotControls';
import { portraitFrame } from '@/features/characters/portraitFrame';
import { crewRig } from '@/features/characters/StationCrew';
import { clipFor } from '@/features/characters/studyClip';
import { surfaceSuit } from '@/features/characters/surfaceSuit';
import { walkingRig } from '@/features/characters/walkingRig';
import { stickLimits } from '@/features/flight/cockpit/deck';
import { FlightSession } from '@/features/flight/FlightSession';
import { serviceDeck } from './boardingFixture';

async function load(id: string) {
  const entry = productionAsset(id);
  const bytes = readFileSync(`public/assets/${entry.file}`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Node has no GPU for KTX2. Preserve the actual geometry and material names.
  if (entry.category === 'spacecraft')
    loader.register((parser) => ({
      name: 'geometryOnly',
      loadMaterial: async (i) => new MeshStandardMaterial({ name: parser.json.materials[i].name }),
    }));
  const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  return { entry, gltf, networkMs: 0, decodeMs: 0, transferBytes: bytes.length };
}

// Compare the grip silhouette with the data column in the pilot's viewing plane.
function checkReadoutClearance(stick: Object3D, panel: Object3D, eye: Vector3) {
  const point = new Vector3();
  function bearing() {
    point.sub(eye);
    return point.x / -point.z;
  }
  stick.updateWorldMatrix(true, true);
  panel.updateWorldMatrix(true, false);
  const edge = Math.max(
    ...[-0.5, 0.5].map((y) => {
      point.set(0.5, y, 0).applyMatrix4(panel.matrixWorld);
      return bearing();
    }),
  );
  let nearest = Infinity;
  stick.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const positions = part.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(part.matrixWorld);
      nearest = Math.min(nearest, bearing());
    }
  });
  expect(Number.isFinite(nearest)).toBe(true);
  expect(nearest, panel.name).toBeGreaterThan(edge);
}

const cats = characterIds('felines');

describe('character stage', () => {
  const otherPilots = [...bearIds, ...characterIds('birds'), ...characterIds('reptiles')];
  it.each(otherPilots)('plants %s and wraps both moving controls', async (id) => {
    const [actor, hull] = await Promise.all([load(id), load('meridian-peregrine')]);
    const { scene } = actor.gltf;
    const skin = scene.getObjectByName('Crew');
    if (!(skin instanceof SkinnedMesh)) throw new Error('Missing crew skin');
    const bear = bearIds.includes(id);
    const snake = !!skin.skeleton.getBoneByName('Coil0');
    const clip = clipFor(actor, bear ? 'Run' : snake ? 'Slither' : 'Walk');
    if (!clip) throw new Error('Missing locomotion clip');
    const moving = clip.tracks.filter(
      (track) =>
        /^(ForePaw[LR]Toe|Talon|ForeFlipper[LR](Tip|Mid)|Coil)/.test(track.name) &&
        track.values.some(
          (a, i) => Math.abs(a - (track.values[i % track.getValueSize()] ?? 0)) > 0.01,
        ),
    );
    expect(moving.length).toBeGreaterThanOrEqual(4);
    const point = new Vector3();
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(clip).play();
    mixer.setTime((bear ? 0.56 : 0.24) * clip.duration);
    scene.updateMatrixWorld(true);
    const joints = skin.geometry.getAttribute('skinIndex');
    let floor = Infinity;
    for (let i = 0; i < joints.count; i++) {
      const bone = skin.skeleton.bones[joints.getX(i)];
      if (!bone || !/^(ForePaw|Talon|Foot|ForeFlipper|Coil)/.test(bone.name)) continue;
      skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
      floor = Math.min(floor, point.y);
    }
    expect(Math.abs(floor)).toBeLessThan(0.002);
    mixer.stopAllAction();
    mixer.uncacheRoot(scene);

    const interior = hull.gltf.scene.getObjectByName('Interior');
    const throttle = interior?.getObjectByName('Control_throttle');
    const stick = interior?.getObjectByName('Control_stick');
    if (!interior || !throttle || !stick) throw new Error('Missing cabin controls');
    const rig = pilotControls(actor, interior, standard);
    try {
      const { mesh } = rig;
      const side = mesh.geometry.getAttribute('skinIndex');
      const limits = stickLimits(0.3, 'meridian-peregrine');
      for (const sign of [-1, 1]) {
        stick.rotation.set(sign * limits.pitch, 0, sign * limits.roll, 'YXZ');
        throttle.rotation.x = -sign * limits.pitch;
        rig.follow(throttle, stick);
        mesh.updateMatrixWorld(true);
        for (const [i, control] of [throttle, stick].entries()) {
          const local = control.matrix.clone().invert().multiply(interior.matrix.clone().invert());
          const contact = new Box3();
          for (let k = 0; k < side.count; k++) {
            if (side.getX(k) !== i) continue;
            mesh.getVertexPosition(k, point).applyMatrix4(local);
            if (Math.abs(Math.hypot(point.x, point.z) - 0.045) < 0.00015)
              contact.expandByPoint(point);
          }
          // A single touching claw cannot support the grip. Require contact
          // both across the cylinder and along a substantial part of its height.
          const span = contact.getSize(point);
          expect(span.x).toBeGreaterThan(0.045);
          expect(span.y).toBeGreaterThan(0.045);
        }
      }
    } finally {
      rig.dispose();
    }
  });

  it.each(characterIds('primates'))('plants and opposes both thumbs on %s', async (id) => {
    const [actor, hull] = await Promise.all([load(id), load('meridian-peregrine')]);
    const { scene, animations } = actor.gltf;
    const skin = scene.getObjectByName('Crew');
    const idle = animations.find((clip) => clip.name === 'Idle');
    const grasp = animations.find((clip) => clip.name === 'Grasp');
    if (!(skin instanceof SkinnedMesh) || !idle || !grasp) throw new Error('Missing primate rig');
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(idle).play();
    mixer.update(0);
    scene.updateMatrixWorld(true);
    const joints = skin.geometry.getAttribute('skinIndex');
    const point = new Vector3();
    for (const suffix of ['L', 'R']) {
      let floor = Infinity;
      const digits = skin.skeleton.bones.map(
        (bone) => /^(Index|Middle|Ring|Little|Thumb)/.test(bone.name) && bone.name.endsWith(suffix),
      );
      for (let i = 0; i < joints.count; i++) {
        if (!digits[joints.getX(i)]) continue;
        skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
        floor = Math.min(floor, point.y);
      }
      expect(Math.abs(floor)).toBeLessThan(0.002);
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(scene);
    for (const name of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
      for (const joint of ['', 'Bend', 'Tip']) {
        const track = grasp.tracks.find((t) => t.name === `${name}${joint}R.quaternion`);
        expect(track?.values.some((v, i) => Math.abs(v - (track.values[i % 4] ?? 0)) > 0.05)).toBe(
          true,
        );
      }
    }
    const interior = hull.gltf.scene.getObjectByName('Interior');
    const throttle = interior?.getObjectByName('Control_throttle');
    const stick = interior?.getObjectByName('Control_stick');
    if (!interior || !throttle || !stick) throw new Error('Missing controls');
    const rig = pilotControls(actor, interior, standard);
    try {
      const { mesh } = rig;
      const limits = stickLimits(0.3, 'meridian-peregrine');
      stick.rotation.set(limits.pitch, 0, limits.roll, 'YXZ');
      throttle.rotation.x = -limits.pitch;
      rig.follow(throttle, stick);
      mesh.updateMatrixWorld(true);
      const side = mesh.geometry.getAttribute('skinIndex');
      for (const [i, control] of [throttle, stick].entries()) {
        const local = control.matrix.clone().invert().multiply(interior.matrix.clone().invert());
        // The thumb bears on the near side and the fingers reach around the shaft.
        const contact = new Box3();
        for (let k = 0; k < side.count; k++) {
          if (side.getX(k) !== i) continue;
          mesh.getVertexPosition(k, point).applyMatrix4(local);
          if (Math.abs(Math.hypot(point.x, point.z) - 0.045) < 0.0001) contact.expandByPoint(point);
        }
        expect(contact.max.z).toBeGreaterThan(0.04);
        expect(contact.min.z).toBeLessThan(-0.015);
      }
    } finally {
      rig.dispose();
    }
  });

  const gripActors = ['crew-pilot', 'crew-kulula', ...cats];
  it.each(gripActors)('seats all five pads of %s on each grip', async (id) => {
    const [actor, hull] = await Promise.all([load(id), load('meridian-peregrine')]);
    const interior = hull.gltf.scene.getObjectByName('Interior');
    if (!interior) throw new Error('Missing cabin');
    const rig = pilotControls(actor, interior, standard);
    try {
      const { mesh } = rig;
      const { index } = mesh.geometry;
      if (!index) throw new Error('Missing paw triangles');
      const joints = mesh.geometry.getAttribute('skinIndex');
      const point = new Vector3();
      const throttle = interior.getObjectByName('Control_throttle');
      const stick = interior.getObjectByName('Control_stick');
      if (!throttle || !stick) throw new Error('Missing controls');
      const limits = stickLimits(0.3, 'meridian-peregrine');
      throttle.rotation.x = -limits.pitch;
      stick.rotation.set(limits.pitch, 0, limits.roll, 'YXZ');
      rig.follow(throttle, stick);
      mesh.updateMatrixWorld(true);
      for (const [side, name] of ['PawRestL', 'PawRestR'].entries()) {
        const rest = interior.getObjectByName(name);
        if (!rest?.parent) throw new Error('Missing paw rest');
        const local = rest.parent.matrix
          .clone()
          .invert()
          .multiply(interior.matrix.clone().invert());
        // Count separate patches of touching triangles. A lone heel or a
        // single toe can satisfy the nearest-point check during a turn.
        const patches = new Map<number, Set<number>>();
        for (let i = 0; i < joints.count; i++) {
          if (joints.getX(i) !== side) continue;
          mesh.getVertexPosition(i, point).applyMatrix4(local);
          const gap = Math.hypot(point.x, point.z) - rest.position.z;
          if (Math.abs(gap) < 0.0001) patches.set(i, new Set([i]));
        }
        for (let i = 0; i < index.count; i += 3) {
          for (let k = 0; k < 3; k++) {
            const a = patches.get(index.getX(i + k));
            const b = patches.get(index.getX(i + ((k + 1) % 3)));
            if (!a || !b || a === b) continue;
            for (const vertex of b) {
              a.add(vertex);
              patches.set(vertex, a);
            }
          }
        }
        expect(new Set(patches.values()).size).toBe(5);
      }
    } finally {
      rig.dispose();
    }
  });

  it.each(Object.values(SHIP_MODELS))(
    'plants both paws on the moving controls in $name',
    async ({ asset, camera }) => {
      const [pilot, hull] = await Promise.all([load('crew-pilot'), load(asset)]);
      const interior = hull.gltf.scene.getObjectByName('Interior');
      if (!interior) throw new Error('Missing cabin');
      const controls = interior.clone();
      const throttle = controls.getObjectByName('Control_throttle');
      const stick = controls.getObjectByName('Control_stick');
      if (!throttle || !stick) throw new Error('Missing controls');
      const lever = stick.getObjectByName('PawRestR')?.position.y ?? 0;
      const throttleLever = throttle.getObjectByName('PawRestL')?.position.y ?? 0;
      expect(lever).toBeCloseTo(0.3, 5);
      expect(throttleLever).toBeCloseTo(lever, 5);
      const limits = stickLimits(lever, asset);
      const readout =
        controls.getObjectByName('Display_freight') ?? controls.getObjectByName('Display_science');
      const rig = pilotControls(pilot, interior, standard);
      const { mesh } = rig;
      const weights = mesh.geometry.getAttribute('skinWeight');
      const joints = mesh.geometry.getAttribute('skinIndex');
      try {
        mesh.updateMatrixWorld(true);
        // Nomad's offset cab must translate the controls and the skin exactly once.
        expect(mesh.matrix.equals(interior.matrix)).toBe(true);
        const mid = stick.position.clone().lerp(throttle.position, 0.5).applyMatrix4(mesh.matrix);
        expect(mid.x).toBeCloseTo(camera[0], 5);
        expect(camera[1] - mid.y - lever).toBeCloseTo(0.3, 1);
        expect(camera[2] - mid.z).toBeCloseTo(0.66, 1);
        const neutral = Array.from({ length: weights.count }, (_, i) =>
          mesh.getVertexPosition(i, new Vector3()),
        );
        const homes = [throttle.matrix.clone(), stick.matrix.clone()] as const;
        const point = new Vector3();
        for (const [pitch, roll] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ] as const) {
          throttle.rotation.set(-pitch * limits.pitch, throttle.rotation.y, 0, 'YXZ');
          stick.rotation.set(pitch * limits.pitch, stick.rotation.y, roll * limits.roll, 'YXZ');
          rig.follow(throttle, stick);
          mesh.updateMatrixWorld(true);
          if (readout) checkReadoutClearance(stick, readout, new Vector3().fromArray(camera));
          // The socket stays put and the paw sweeps a short arc above it.
          const center = new Vector3(0, lever, 0)
            .applyMatrix4(stick.matrix)
            .applyMatrix4(homes[1].clone().invert());
          expect(center.x).toBeCloseTo(-roll * limits.roll * lever, 3);
          expect(center.z).toBeCloseTo(pitch * 0.0455, 3);
          expect(center.y).toBeLessThan(lever);
          expect(throttle.position.z).toBe(homes[0].elements[14]);
          center
            .set(0, throttleLever, 0)
            .applyMatrix4(throttle.matrix)
            .applyMatrix4(homes[0].clone().invert());
          expect(center.x).toBeCloseTo(0, 5);
          expect(center.z).toBeCloseTo(-pitch * 0.046, 3);
          expect(center.y).toBeLessThan(throttleLever);
          for (const [side, control] of [throttle, stick].entries()) {
            const toGrip = control.matrix.clone().invert();
            const paw = new Box3();
            let closest = Infinity,
              elbow = 0;
            const home = side === 0 ? homes[0] : homes[1];
            for (let i = 0; i < weights.count; i++) {
              if (joints.getX(i) !== side) continue;
              const start = neutral[i];
              if (!start) throw new Error('Missing seated vertex');
              mesh.getVertexPosition(i, point);
              if (weights.getX(i) === 1) {
                point.applyMatrix4(toGrip);
                paw.expandByPoint(point);
                closest = Math.min(closest, Math.hypot(point.x, point.z));
                expect(point.applyMatrix4(home).distanceTo(start)).toBeLessThan(1e-6);
              } else if (weights.getY(i) === 1) {
                expect(point.distanceTo(start)).toBeLessThan(1e-6);
                elbow++;
              }
            }
            expect(closest).toBeCloseTo(0.045, 5);
            // A reversed grip still touches the shaft. Check that the paw sits
            // outboard and wraps from the back of the stick around to its front.
            const outward = side === 0 ? -1 : 1;
            expect(outward * paw.getCenter(point).x).toBeGreaterThan(0.03);
            expect(paw.min.z).toBeLessThan(-0.01);
            expect(paw.max.z).toBeGreaterThan(0.045);
            expect(paw.getCenter(point).y).toBeCloseTo(lever, 1);
            expect(elbow).toBeGreaterThan(0);
          }
        }
      } finally {
        rig.dispose();
      }
    },
  );

  it('fits a sealed suit to the private pilot and restores the fitted coat on return', async () => {
    const actor = await load('crew-pilot');
    const rig = walkingRig(actor, walkingCourse, 1, false, standard);
    const skin = (scene: Object3D) => {
      const mesh = scene.getObjectByProperty('isSkinnedMesh', true);
      if (!(mesh instanceof SkinnedMesh)) throw new Error('Missing pilot skin');
      const geometry: BufferGeometry = mesh.geometry;
      return geometry.getAttribute('color').array;
    };
    const source = skin(actor.gltf.scene).slice();
    const fitted = skin(rig.scene).slice();
    const kit = surfaceSuit(rig.scene);
    const helmet = rig.scene.getObjectByName('Pressure helmet');
    const pack = rig.scene.getObjectByName('Suit pack');
    try {
      expect(helmet?.parent?.name).toBe('Head');
      expect(pack?.parent?.name).toBe('Chest');
      expect(helmet?.visible).toBe(false);
      kit.update('expedition');
      expect(helmet?.visible).toBe(true);
      expect(pack?.visible).toBe(true);
      expect(skin(rig.scene).some((v, i) => v !== fitted[i])).toBe(true);
      expect(skin(actor.gltf.scene).every((v, i) => v === source[i])).toBe(true);
      const insulated = skin(rig.scene).slice();
      kit.update('pressure');
      expect(helmet?.visible).toBe(true);
      expect(skin(rig.scene).some((v, i) => v !== insulated[i])).toBe(true);
      kit.update('thermal');
      expect(helmet?.visible).toBe(false);
      expect(pack?.visible).toBe(false);
      expect(skin(rig.scene).every((v, i) => v === insulated[i])).toBe(true);
      kit.update();
      expect(pack?.visible).toBe(false);
      expect(skin(rig.scene).every((v, i) => v === fitted[i])).toBe(true);
    } finally {
      kit.dispose();
      rig.dispose();
    }
    expect(helmet?.parent).toBeNull();
    expect(pack?.parent).toBeNull();
  });

  it.each(['crew-pilot', 'crew-pip', 'crew-socket'])(
    'decodes and poses %s independently at production scale',
    async (id) => {
      const actor = await load(id);
      const { scene, animations } = actor.gltf;
      for (const anchor of [
        'Seat',
        'ForePawL',
        'ForePawR',
        'HindPawL',
        'HindPawR',
        'Head',
        'Gaze',
        'Tail0',
        'Tail2',
      ])
        expect(scene.getObjectByName(anchor)).toBeDefined();
      expect(animations.map((clip) => clip.name)).toEqual(
        expect.arrayContaining([
          'Idle',
          'Walk',
          'Run',
          'Jump',
          'Turn',
          'Stop',
          'Sit',
          'Stand',
          'Controls',
          'Climb',
          'Listen',
          'Blink',
          'Talk',
          'Angry',
          'Happy',
          'Serious',
          'Stressed',
          'Laugh',
        ]),
      );
      const instance = clone(scene);
      const body = instance.getObjectByName('Crew');
      const original = scene.getObjectByName('Crew');
      if (!(body instanceof SkinnedMesh) || !(original instanceof SkinnedMesh))
        throw new Error('Missing skin');
      expect(body.skeleton).not.toBe(original.skeleton);
      // The tail must follow the pelvis, independent of the last hind paw.
      expect(body.skeleton.getBoneByName('Tail0')?.parent?.name).toBe('Seat');
      expect(body.skeleton.getBoneByName('Chest')?.parent?.name).toBe('Spine');
      expect(body.geometry).toBe(original.geometry);
      const weights = body.geometry.getAttribute('skinWeight');
      const joints = body.geometry.getAttribute('skinIndex');
      const blended = new Set<string>();
      for (let i = 0; i < weights.count; i++) {
        let total = 0;
        for (let k = 0; k < weights.itemSize; k++) {
          const weight = weights.getComponent(i, k);
          const joint = body.skeleton.bones[joints.getComponent(i, k)];
          if (weight < 0 || !joint) throw new Error('Invalid skin binding');
          if (weight > 0 && weight < 1) blended.add(joint.name);
          total += weight;
        }
        if (Math.abs(total - 1) > 0.0001) throw new Error('Non-unit skin weights');
      }
      expect([...blended]).toEqual(
        expect.arrayContaining([
          'Seat',
          'Spine',
          'Tail0',
          'Tail1',
          'Tail2',
          'ShoulderL',
          'ElbowR',
          'StifleR',
        ]),
      );
      const bounds = new Box3().setFromObject(scene, true);
      expect(bounds.min.y).toBeCloseTo(0, 4);
      expect(bounds.max.y).toBeCloseTo(actor.entry.dimensions[1], 4);
      const mixer = new AnimationMixer(instance);
      const paw = instance.getObjectByName('ForePawL');
      if (!paw) throw new Error('Missing left paw');
      const rest = paw.getWorldPosition(new Vector3());
      const joint = (name: string) => {
        const bone = body.skeleton.getBoneByName(name);
        if (!bone) throw new Error(`Missing canine joint ${name}.`);
        return bone.getWorldPosition(new Vector3());
      };
      // A dog stands on four paws with its shoulders forward of the hips.
      expect(joint('HindPawL').z - rest.z).toBeGreaterThan(0.25);
      expect(Math.abs(joint('ShoulderL').y - joint('HipL').y)).toBeLessThan(0.02);
      for (const name of ['ForePawR', 'HindPawL', 'HindPawR'])
        expect(joint(name).y).toBeCloseTo(rest.y, 4);
      for (const clip of animations) {
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
        for (const progress of [0, 0.25, 0.5, 0.75]) {
          mixer.setTime(progress * clip.duration);
          instance.updateMatrixWorld(true);
          const box = new Box3().setFromObject(instance, true);
          expect(box.getSize(new Vector3()).length()).toBeLessThan(3);
          expect(box.max.y).toBeGreaterThan(0.38);
          if (clip.name === 'Run' && (progress === 0.25 || progress === 0.75)) {
            const loaded = progress === 0.25 ? 'Hind' : 'Fore';
            const swing = progress === 0.25 ? 'Fore' : 'Hind';
            expect(joint(`${loaded}PawR`).y).toBeCloseTo(rest.y, 3);
            expect(joint(`${swing}PawR`).y).toBeGreaterThan(rest.y + 0.045);
            expect(box.min.y).toBeCloseTo(0, 2);
          }
          if (clip.name === 'Jump' && progress === 0.5) {
            expect(box.min.y).toBeGreaterThan(0.28);
          }
        }
        if (clip.name === 'Blink') {
          // Measure the rendered opening, including the reflection. The eyelid
          // has its own motion and should remain visible when the eye closes.
          for (const side of ['L', 'R']) {
            const eye = body.skeleton.bones.findIndex((bone) => bone.name === `Eye${side}`);
            const rim = body.skeleton.bones.findIndex((bone) => bone.name === `EyeRim${side}`);
            const point = new Vector3();
            const opening = (phase: number) => {
              mixer.setTime(phase * clip.duration);
              instance.updateMatrixWorld(true);
              const iris = new Box3();
              const lid = new Box3();
              for (let i = 0; i < joints.count; i++) {
                const index = joints.getX(i);
                if (index !== eye && index !== rim) continue;
                body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld);
                (index === eye ? iris : lid).expandByPoint(point);
              }
              return { height: iris.getSize(point).y, span: lid.getSize(point).x };
            };
            const open = opening(0);
            const closed = opening(4 / 9);
            expect(open.height).toBeGreaterThan(0);
            expect(closed.height).toBeLessThan(0.1 * open.height);
            expect(closed.span).toBeGreaterThan(open.height);
            expect(opening(0.99).height).toBeGreaterThan(0.95 * open.height);
          }
        }
        if (clip.name === 'Sit' || clip.name === 'Controls') {
          const action = mixer.clipAction(clip);
          action.paused = true;
          action.time = clip.duration;
          mixer.update(0);
          const base = joint('Tail0');
          const tip = joint('Tail2');
          expect(base.y).toBeLessThan(joint('Seat').y + 0.04);
          expect(tip.y).toBeGreaterThan(0.03);
          expect(tip.y).toBeLessThan(joint('ShoulderL').y);
          expect(tip.x).toBeGreaterThan(0.11);
        }
        if (clip.name === 'Controls')
          expect(paw.getWorldPosition(new Vector3()).z).toBeLessThan(rest.z - 0.05);
      }
      expect(original.skeleton.getBoneByName('ForePawL')?.getWorldPosition(new Vector3())).toEqual(
        rest,
      );
      const ship = await load('meridian-peregrine');
      const fit = inspectFit(ship, actor);
      if (id === 'crew-pilot') {
        const seat = new PeregrineBoarding('p8').sample(new AccessPose(), 1);
        for (const axis of ['x', 'y', 'z'] as const)
          expect(seat.position[axis]).toBeCloseTo(fit.offset[axis], 3);
        for (const shoe of fit.feet) expect(shoe).toBeCloseTo(surveyDeckY, 2);
      }
      expect(fit.deck).toBe(-48);
      expect(fit.feet.every((y) => Math.abs(y + 1.4) < 0.005)).toBe(true);
      expect(fit.gap).toBeCloseTo(4.603, 2);
      expect(fit.clearance).toBeGreaterThan(0.02);
      expect(fit.paws[0]?.x).toBeCloseTo(-(fit.paws[1]?.x ?? 0), 4);
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

it.each(['Short', 'Folded'] as const)(
  'fits %s ears and cap under the actual P-8 roof with a reversible cockpit mask',
  async (ears) => {
    const [pilot, hull] = await Promise.all([load('crew-pilot'), load('meridian-peregrine')]);
    const stock = pilot.gltf.scene.getObjectByName('Crew');
    if (!(stock instanceof SkinnedMesh)) throw new Error('No pilot skin');
    const paint = stock.geometry.getAttribute('color').array.slice();
    const scene = clone(pilot.gltf.scene);
    if (!(scene instanceof Group)) throw new Error('No rig');
    const dispose = dressPilot(scene, {
      ...standard,
      ears,
      coat: 'Cinnamon',
      helmet: 'Flight cap',
    });
    const skin = scene.getObjectByName('Crew'),
      cap = scene.getObjectByName('Flight cap');
    if (!(skin instanceof SkinnedMesh) || !(cap instanceof Mesh))
      throw new Error('Missing fitted pilot');
    const fit = inspectFit(hull, { ...pilot, gltf: { ...pilot.gltf, scene } });
    expect(fit.clearance).toBeGreaterThan(0.02);
    const controls = pilot.gltf.animations.find((item) => item.name === 'Controls');
    if (!controls) throw new Error('Missing controls');
    const mixer = new AnimationMixer(scene);
    const action = mixer.clipAction(controls).play();
    action.paused = true;
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const point = new Vector3();
    const vertices = cap.geometry.getAttribute('position');
    let gap = Infinity;
    const paws = [scene.getObjectByName('ForePawL'), scene.getObjectByName('ForePawR')];
    const contacts: Vector3[] = [];
    // Sample both extremes of the head turn and the intermediate poses.
    for (let k = 0; k < 8; k++) {
      action.time = (controls.duration * k) / 8;
      mixer.update(0);
      scene.updateMatrixWorld(true);
      gap = Math.min(gap, headroom(scene, fit.offset, fit.canopy));
      for (const [index, paw] of paws.entries()) {
        if (!paw) throw new Error('Missing paw');
        paw.getWorldPosition(point);
        for (const scale of [compactPilot.scale, 1]) {
          expect(Math.abs(Math.abs(point.x) - 0.1) * scale).toBeLessThan(0.085 * scale);
          expect(Math.abs(point.z + 0.46) * scale).toBeLessThan(0.095 * scale);
          expect(Math.abs(point.y - 0.04 - 0.15) * scale).toBeLessThan(0.01);
        }
        const start = contacts[index];
        if (!start) contacts.push(point.clone());
        else expect(point.distanceTo(start)).toBeLessThan(0.0001);
      }
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(cap.matrixWorld).add(fit.offset);
        ray.ray.origin.set(point.x, 3, point.z);
        const roof = ray.intersectObject(fit.canopy, false)[0];
        if (!roof) throw new Error('Cap outside roof');
        gap = Math.min(gap, roof.point.y - point.y);
      }
    }
    expect(gap).toBeGreaterThan(0.02);
    const mask = cockpitMask(scene);
    const original = skin.geometry;
    mask.set(true);
    expect(cap.visible).toBe(false);
    expect(skin.geometry.index?.count).toBeGreaterThan(0);
    expect(skin.geometry.index?.count).toBeLessThan(original.index?.count ?? 0);
    mask.set(false);
    expect(skin.geometry).toBe(original);
    expect(cap.visible).toBe(true);
    expect(stock.geometry.getAttribute('color').array).toEqual(paint);
    mask.dispose();
    dispose();
    skin.skeleton.dispose();
  },
);

describe('character flight fixtures', () => {
  it('uses the starter fit, a fresh local profile and the exact hangar lease only when parked', () => {
    const storage = { getItem: vi.fn(), setItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    const lab = resolveRealm(CHARACTER_LAB_ID, true);
    if (!lab) throw new Error('No lab');
    expect(lab.metadata.multiplayer).toBe(false);
    expect(lab.systems.map((s) => s.id)).toEqual(['solara', 'vesper', 'nivalis', 'kharon']);
    const ids = new Set();
    for (const scenario of lab.scenarios) {
      const session = new FlightSession(lab, scenario, scenario.systemId, scenario.time, true);
      const { stations, player } = session.combat.simulation;
      if (scenario.id === 'flight-baseline') expect(session.visit).toBeUndefined();
      if (scenario.id === 'empty-hangar' || scenario.id === 'workshop-pair') {
        const site = session.visit?.station;
        if (!site) throw new Error('Missing measurement deck');
        expect(site.residents).toHaveLength(0);
        const populated = scenario.id === 'workshop-pair';
        for (const target of [site.pip, site.movingSocket]) {
          expect(!!target).toBe(populated);
          if (!target) continue;
          expect(site.contacts.includes(target)).toBe(populated);
          expect(site.obstacles.includes(target.body)).toBe(populated);
        }
        expect(site.contacts).toHaveLength(populated ? 2 : 0);
      }
      ids.add(session.fleet.getSnapshot().profile?.activeId);
      expect(player.config.fit?.model).toBe('peregrine');
      expect(session.controller.surface.phase).toBe(
        scenario.parked || scenario.id === 'pelagos-field' ? 'landed' : 'flying',
      );
      expect(stations?.occupancy.size).toBe(scenario.parked ? 1 : 0);
      if (scenario.parked && scenario.location.kind === 'berth')
        expect(
          stations?.occupancy.get(`${scenario.location.station}/${scenario.location.port}`),
        ).toBe(player.id);
      else expect(stations?.restorePadLanding(player.id, 'solara-orbital', 'missing')).toBe(false);
      expect(session.fleet.getSnapshot().profile?.ships[0]?.hull).toBe(
        scenario.fleetCondition === 'worn' ? 0.48 : 1,
      );
    }
    expect(ids.size).toBe(lab.scenarios.length);
    expect(storage.setItem).not.toHaveBeenCalled();
    const other = resolveRealm('fleet-lab', true);
    if (!other) throw new Error('Missing Shipyard & Fleet');
    expect(() => validateRealm({ ...other, scenarios: lab.scenarios })).toThrow(/parked/);
  });
});

describe('walking poses with the production skin', () => {
  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'uses the jump height only once and returns the paws of %s to the floor',
    async (id) => {
      const actor = await load(id);
      const c = new CharacterController(walkingCourse, dogs[id], 0, 4.7);
      const rig = walkingRig(actor, walkingCourse, c.body.scale);
      const tilt = new Quaternion();
      const p = new Vector3();
      const hip = rig.scene.getObjectByName('Seat');
      const paw = rig.scene.getObjectByName('ForePawL');
      if (!hip || !paw) throw new Error('Missing joints');
      const rest = hip.getWorldPosition(p).y;
      let tucked = 0;
      try {
        for (let i = 0; i < 130; i++) {
          c.step({ ...neutralWalk, jump: i === 0 }, 1 / 120);
          rig.update(c.pose, tilt, false);
          if (!c.grounded) {
            expect(hip.getWorldPosition(p).y).toBeCloseTo(rest, 5);
            tucked = Math.max(tucked, paw.getWorldPosition(p).y / c.body.scale);
          }
        }
        expect(tucked).toBeGreaterThan(0.16);
        expect(paw.getWorldPosition(p).y / c.body.scale).toBeCloseTo(0.04, 3);
      } finally {
        rig.dispose();
      }
    },
  );

  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'plants the support pads of %s and keeps the original bind pose',
    async (id) => {
      const actor = await load(id);
      const scale = dogs[id].scale;
      const c = new CharacterController(walkingCourse, dogs[id], 0, 7.7);
      const rig = walkingRig(actor, walkingCourse, scale);
      const tilt = new Quaternion();
      const p = new Vector3();
      const anchor = (root: typeof rig.scene, name: string) => {
        const part = root.getObjectByName(name);
        if (!part) throw new Error('Missing paw');
        return part.getWorldPosition(p);
      };
      const original = anchor(actor.gltf.scene, 'ForePawL').clone();
      let swing = 0;
      for (let i = 0; i < 180; i++) {
        c.step({ ...neutralWalk, forward: 1, run: i >= 80 }, 1 / 120);
        rig.update(c.pose, tilt, false);
        let lowest = Infinity;
        for (const name of ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR']) {
          const height = anchor(rig.scene, name).y;
          swing = Math.max(swing, height);
          lowest = Math.min(lowest, height);
        }
        // All four paws leave the floor during gallop suspension.
        expect(lowest / scale).toBeGreaterThanOrEqual(0.039);
        if (i < 80) expect(lowest / scale).toBeCloseTo(0.04, 2);
      }
      expect(swing).toBeGreaterThan(0.1 * scale);
      for (let i = 0; i < 120; i++) {
        c.step(neutralWalk, 1 / 120);
        rig.update(c.pose, tilt, false);
      }
      expect(anchor(rig.scene, 'ForePawL').distanceTo(original)).toBeLessThan(0.001);
      rig.dispose();
      expect(anchor(actor.gltf.scene, 'ForePawL')).toEqual(original);
    },
  );
});

describe('contact phase in the production gaits', () => {
  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'keeps the loaded paws of %s planted in the station frame',
    async (id) => {
      const actor = await load(id);
      const scale = dogs[id].scale;
      const rig = walkingRig(actor, walkingCourse, scale);
      const tilt = new Quaternion();
      try {
        for (const run of [false, true]) {
          const c = new CharacterController(walkingCourse, dogs[id], 0, 7.7);
          const paws = ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR'].map((name, i) => {
            const joint = rig.scene.getObjectByName(name);
            if (!joint) throw new Error('Missing paw');
            return {
              joint,
              offset: run
                ? 1 - (i < 2 ? 0.5 : 0) - (i % 2) / 12
                : (i % 2) * 0.5 + (i < 2 ? 0 : 0.25),
              start: new Vector3(),
              planted: false,
              stance: 0,
              drift: 0,
              height: 0,
            };
          });
          for (let tick = 0; tick < 166; tick++) {
            c.step({ ...neutralWalk, forward: 1, run }, 1 / 120);
            rig.update(c.pose, tilt, false);
            if (tick < 42) continue;
            for (const paw of paws) {
              const phase = (c.pose.travel + paw.offset) % 1;
              const support = phase < (run ? 0.25 : 0.5625);
              const point = paw.joint.getWorldPosition(new Vector3()).add(c.pose.position);
              if (support && !paw.planted) {
                paw.start.copy(point);
                paw.stance++;
              }
              if (support) {
                paw.drift = Math.max(paw.drift, point.distanceTo(paw.start));
                paw.height = Math.max(
                  paw.height,
                  Math.abs(point.y - c.pose.position.y - 0.04 * scale),
                );
              }
              paw.planted = support;
            }
          }
          for (const paw of paws) {
            expect(paw.stance).toBeGreaterThanOrEqual(2);
            expect(paw.height).toBeLessThan(0.0005 * scale);
            expect(paw.drift).toBeLessThan(0.0005 * scale);
          }
        }
      } finally {
        rig.dispose();
      }
    },
  );
});

describe('paw placement on uneven footing', () => {
  it.each([
    { x: 0, body: dogs['crew-pilot'] },
    { x: 3, body: dogs['crew-pilot'] },
    { x: 0, body: compactPilot },
  ])('follows individual treads at x=$x and scale $body.scale', async ({ x, body }) => {
    const pilot = await load('crew-pilot');
    const rig = walkingRig(pilot, walkingCourse, 1, false, null, null, body.scale);
    const c = new CharacterController(walkingCourse, body, x, 2.4);
    const tilt = new Quaternion();
    const paw = new Vector3();
    const axis = new Vector3(1, 0, 0);
    const joints = ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR'].map((name) => {
      const joint = rig.scene.getObjectByName(name);
      if (!joint) throw new Error('Missing paw');
      return joint;
    });
    let worst = 0;
    let buried = 0;
    let contacts = 0;
    try {
      for (let tick = 0; tick < 484 / body.scale; tick++) {
        c.step({ ...neutralWalk, forward: 1 }, 1 / 120);
        const pose = c.pose;
        tilt.setFromAxisAngle(axis, pose.incline);
        rig.update(pose, tilt, false);
        for (const [i, joint] of joints.entries()) {
          joint
            .getWorldPosition(paw)
            .multiplyScalar(body.scale)
            .applyQuaternion(tilt)
            .add(pose.position);
          const tread = supportAt(walkingCourse, paw.x, paw.z);
          if (!tread) throw new Error('No support');
          const gap = paw.y - treadHeight(tread, paw.z) - 0.04 * body.scale;
          buried = Math.max(buried, -gap);
          if ((pose.travel + (i % 2) * 0.5 + (i < 2 ? 0 : 0.25)) % 1 < 0.5625) {
            contacts++;
            worst = Math.max(worst, Math.abs(gap));
          }
        }
      }
      expect(contacts).toBeGreaterThan(900);
      expect(c.pose.position.y).toBeCloseTo(0.45);
      expect(worst).toBeLessThan(0.0005);
      expect(buried).toBeLessThan(0.0005);
    } finally {
      rig.dispose();
    }
  });
});

it.each([-1, 1])(
  'plants the support diagonal while pivoting in direction %s',
  async (direction) => {
    const pilot = await load('crew-pilot');
    const rig = walkingRig(pilot, walkingCourse, 1);
    const c = new CharacterController(walkingCourse, dogs['crew-pilot'], 0, 4.7);
    const joint = rig.scene.getObjectByName('ForePawL');
    if (!joint) throw new Error('Missing paw');
    const tilt = new Quaternion();
    const axis = new Vector3(0, 1, 0);
    const print = new Vector3();
    const paw = new Vector3();
    let hold = false;
    let contacts = 0;
    let drift = 0;
    try {
      for (let i = 0; i < 120; i++) {
        const yaw = (direction * (i + 1) * 5) / 120;
        c.face(-Math.sin(yaw), 4.7 - Math.cos(yaw), 1 / 120);
        tilt.setFromAxisAngle(axis, c.pose.yaw);
        rig.update(c.pose, tilt, false);
        joint.getWorldPosition(paw).applyQuaternion(tilt);
        if (i < 48 || paw.y > 0.0401) {
          hold = false;
          continue;
        }
        if (!hold) {
          print.copy(paw);
          contacts++;
        }
        hold = true;
        drift = Math.max(drift, paw.distanceTo(print));
      }
      expect(contacts).toBeGreaterThan(3);
      expect(drift).toBeLessThan(0.002);
    } finally {
      rig.dispose();
    }
  },
);

describe('canine animation transitions', () => {
  const dt = 1 / 120;
  const tilt = new Quaternion();

  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'keeps %s continuous through abrupt gait changes, stops, reversals and running jumps',
    async (id) => {
      const c = new CharacterController(walkingCourse, dogs[id], 0, 7.7);
      const scale = c.body.scale;
      const rig = walkingRig(await load(id), walkingCourse, scale);
      const joint = (name: string) => {
        const node = rig.scene.getObjectByName(name);
        if (!node) throw new Error(`Missing joint ${name}`);
        return node;
      };
      const head = joint('Head');
      const tail = joint('Tail0');
      const paws = ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR'].map((name) => {
        const bone = joint(name);
        return { bone, previous: bone.getWorldPosition(new Vector3()) };
      });
      const point = new Vector3();
      const lastHead = head.quaternion.clone();
      const lastTail = tail.quaternion.clone();
      const axis = new Vector3(1, 0, 0);
      const tilt = new Quaternion();
      let pitch = 0;
      let bodyY = 0;
      const check = () => {
        const smooth = 1 - Math.exp(-19 * dt);
        pitch += (c.pose.incline - pitch) * smooth;
        bodyY += (c.pose.position.y - bodyY) * smooth;
        if (c.pose.airborneHeight || c.pose.landing) bodyY = c.pose.position.y;
        tilt.setFromAxisAngle(axis, pitch);
        rig.update(c.pose, tilt, false, bodyY);
        expect(lastHead.angleTo(head.quaternion)).toBeLessThan(0.13);
        expect(lastTail.angleTo(tail.quaternion)).toBeLessThan(0.13);
        lastHead.copy(head.quaternion);
        lastTail.copy(tail.quaternion);
        for (const { bone, previous } of paws) {
          expect(previous.distanceTo(bone.getWorldPosition(point)) / scale).toBeLessThan(0.055);
          previous.copy(point);
        }
      };
      // Force instantaneous changes, even when normal acceleration would hide a cut.
      const hold = (ticks: number, speed: number, turn = 0) => {
        for (let i = 0; i < ticks; i++) {
          c.pose.time += dt;
          c.pose.speed = speed * scale;
          c.pose.turn = turn;
          c.pose.travel += (speed * dt) / (speed === runSpeed ? runStride : walkStride);
          check();
        }
      };
      try {
        hold(90, 0);
        hold(65, walkSpeed);
        hold(79, runSpeed);
        hold(65, 0);
        hold(83, 0, 5);
        hold(48, 0, -5);
        hold(80, 0);
        hold(72, walkSpeed);
        hold(45, 0);
        let jumped = false;
        for (let i = 0; i < 200; i++) {
          c.step({ ...neutralWalk, forward: 1, run: true, jump: i === 75 }, dt);
          jumped ||= !c.grounded;
          check();
        }
        expect(jumped && c.grounded).toBe(true);
      } finally {
        rig.dispose();
      }
    },
  );

  it('loads the hind legs, reaches, lands and freezes the Peregrine jump without pose drift', async () => {
    const rig = walkingRig(await load('crew-pilot'), serviceDeck, 1, false, standard);
    const path = new PeregrineBoarding('p8').approach;
    if (!path) throw new Error('Missing exit arc');
    const pose = new AccessPose();
    const part = (name: string) => {
      const joint = rig.scene.getObjectByName(name);
      if (!joint) throw new Error(name);
      return joint.getWorldPosition(new Vector3());
    };
    const sample = (t: number) => rig.ride(path.sample(pose, t), 1, path);
    try {
      const launch = path.duration - 0.32 - 0.83;
      sample(path.duration);
      const hip = part('HipL').y;
      sample(launch - 0.08);
      expect(part('HipL').y).toBeLessThan(hip - 0.04);
      sample(launch + 0.51);
      expect(part('ForePawL').z).toBeLessThan(-0.33);
      const names = ['Tail2', 'EarL', 'Head', 'ForePawL', 'HindPawR'];
      const held = names.map(part);
      for (let i = 0; i < 10; i++) sample(launch + 0.51);
      for (const [i, position] of held.entries()) {
        expect(part(names[i] ?? '').distanceTo(position)).toBeLessThan(1e-6);
      }
      sample(path.duration - 0.21);
      expect(part('HipL').y).toBeLessThan(hip - 0.04);
      sample(path.duration);
      expect(part('ForePawL').y).toBeCloseTo(0.04, 2);
    } finally {
      rig.dispose();
    }
  });

  it('starts boarding from the last stride and freezes when the transfer clock stops', async () => {
    const rig = walkingRig(await load('crew-pilot'), walkingCourse, 1);
    const c = new CharacterController(walkingCourse, dogs['crew-pilot'], 0, 7.7);
    const paw = rig.scene.getObjectByName('ForePawL');
    if (!paw) throw new Error('Missing paw');
    const anchor = { x: 2, z: 0, yaw: 0, orbit: 0, pitch: 0 };
    const access = new AccessPose();
    try {
      for (let i = 0; i < 78; i++) {
        c.step({ ...neutralWalk, forward: 1, run: true }, dt);
        rig.update(c.pose, tilt, false);
      }
      const position = () => paw.getWorldPosition(new Vector3());
      const running = position();
      rig.ride(access.sample(7.8, anchor, true), 1);
      expect(position().distanceTo(running)).toBeLessThan(1e-6);
      rig.ride(access.sample(7.74, anchor, true), 1);
      const midway = position();
      rig.ride(access, 1);
      expect(position().distanceTo(midway)).toBeLessThan(1e-6);
      rig.ride(access.sample(7.6, anchor, true), 1);
      expect(position().distanceTo(running)).toBeGreaterThan(0.01);
    } finally {
      rig.dispose();
    }
  });

  it.each(['pip', 'socket', 'juniper'] as const)(
    'animates %s speech independently from planted feet',
    async (id) => {
      const rig = crewRig(await load(`crew-${id}`), id === 'pip', id);
      const jaw = rig?.scene.getObjectByName('Jaw');
      const foot = rig?.scene.getObjectByName(id === 'juniper' ? 'FootL' : 'ForePawL');
      if (!rig || !jaw || !foot) throw Error('Missing facial or support bone');
      try {
        const cue = new SpeechCue(
          { id: 'line', text: 'I get a clean signal in here.', mood: 'neutral' },
          1,
          'lounge',
        );
        cue.finish(true);
        const elapsed = vi.spyOn(cue, 'elapsed', 'get');
        const angles: number[] = [];
        const contact = new Vector3();
        for (let i = 0; i < 30; i++) {
          elapsed.mockReturnValue(i / 30);
          rig.update(i / 30, 1 / 30, true, false, false, 0, 0, cue, 0.1);
          angles.push(jaw.rotation.x);
          const point = foot.getWorldPosition(new Vector3());
          if (!i) contact.copy(point);
          expect(point.distanceTo(contact)).toBeLessThan(0.01);
        }
        expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(0.03);
        if (id === 'juniper') {
          expect(Math.abs(contact.x)).toBeLessThan(0.32);
          expect(Math.abs(contact.z)).toBeLessThan(0.12);
          expect(Math.abs(contact.y)).toBeLessThan(0.04);
        }
      } finally {
        rig.dispose();
      }
    },
  );

  it('keeps an interrupted reply continuous when dialogue closes', async () => {
    const rig = crewRig(await load('crew-pip'), true);
    const head = rig?.scene.getObjectByName('Head');
    if (!rig || !head) throw new Error('Missing speaker');
    try {
      for (let i = 0; i < 50; i++) rig.update(i * dt, dt, true, false, false, 0, 0);
      const speaking = head.quaternion.clone();
      rig.update(49 * dt, 0, true, true, false, 0, 0);
      expect(head.quaternion.angleTo(speaking)).toBeLessThan(0.001);
      rig.update(55 * dt, 6 * dt, true, true, false, 0, 0);
      const partial = head.quaternion.clone();
      rig.update(55 * dt, 0, false, false, false, 0, 0);
      expect(head.quaternion.angleTo(partial)).toBeLessThan(0.001);
      rig.update(90 * dt, 35 * dt, false, false, false, 0, 0);
      expect(head.quaternion.angleTo(partial)).toBeGreaterThan(0.05);
    } finally {
      rig.dispose();
    }
  });

  it('holds a sit, reverses in place, blends from interruptions and scrubs exactly', async () => {
    const { gltf } = await load('crew-pilot');
    const scene = clone(gltf.scene);
    const player = characterPlayback(scene);
    const clip = (name: string) => {
      const source = gltf.animations.find((item) => item.name === name);
      if (!source) throw new Error(`Missing clip ${name}`);
      return source;
    };
    const hip = scene.getObjectByName('Seat');
    if (!hip) throw new Error('Missing pelvis');
    try {
      const standing = hip.position.y;
      player.sample(clip('Sit'), 2, true);
      const seated = hip.position.y;
      expect(seated).toBeLessThan(standing - 0.05);
      player.sample(clip('Stand'), 0, true);
      expect(hip.position.y).toBeCloseTo(seated, 6);
      player.sample(clip('Stand'), 0.12, true);
      const interrupted = hip.position.y;
      expect(interrupted).toBeGreaterThan(seated);
      player.sample(clip('Run'), 0, true);
      player.sample(clip('Run'), 0.05, false);
      expect(hip.position.y).toBeCloseTo(interrupted, 6);
      player.sample(clip('Jump'), 0, false, undefined, () => 10 / 26);
      expect(hip.position.y - standing).toBeCloseTo(0.545, 2);
      player.sample(clip('Walk'), 0.25, true, 1);
      let phase = 0;
      player.sample(clip('Run'), 0, true, 1, (t) => {
        phase = t;
        return t;
      });
      expect(phase).toBeCloseTo(0.25);
    } finally {
      player.dispose();
    }
  });
});

it.each([1.08, 3])(
  'unfolds before landing and can jump out of a crouch under a %s m ceiling box',
  async (height) => {
    const deck = {
      ...walkingCourse,
      obstacles: [{ center: new Vector3(0, height, 6), half: new Vector3(2, 0.08, 2) }],
    };
    const rig = walkingRig(await load('crew-pilot'), deck, 1);
    const c = new CharacterController(deck, dogs['crew-pilot'], 0, 6);
    const tilt = new Quaternion();
    const hip = rig.scene.getObjectByName('Seat');
    const paw = rig.scene.getObjectByName('ForePawL');
    if (!hip || !paw) throw new Error('Missing joints');
    const point = new Vector3();
    const prev = paw.getWorldPosition(new Vector3());
    let launches = 0;
    try {
      let gap = 0;
      for (let i = 0; i < 240; i++) {
        const y = hip.position.y;
        const jump = launches < 2 && (i === 0 || gap === 10);
        if (jump) launches++;
        c.step({ ...neutralWalk, jump }, 1 / 120);
        gap = c.grounded ? gap + 1 : 0;
        rig.update(c.pose, tilt, false);
        paw.getWorldPosition(point);
        if (jump) expect(c.grounded).toBe(false);
        expect(prev.distanceTo(point)).toBeLessThan(0.03);
        expect(Math.abs(hip.position.y - y)).toBeLessThan(0.015);
        prev.copy(point);
      }
      expect(launches).toBe(2);
      expect(c.grounded).toBe(true);
    } finally {
      rig.dispose();
    }
  },
);

describe('animal reference lineups', () => {
  it('shows every character once in bounded lineups, including a separate pilot', () => {
    for (const faction of families) {
      const file = readFileSync(`public/assets/characters/${faction}/manifest.json`, 'utf8');
      const roster: { characters: { id: string }[] } = JSON.parse(file);
      const ids = roster.characters.map(({ id }) => `crew-${id}`);
      if (faction === 'dogs') ids.push('crew-pilot');
      const { pages } = lineups[faction];
      expect(
        pages
          .flat()
          .map(({ id }) => id)
          .sort(),
      ).toEqual(ids.sort());
      for (const group of pages) {
        expect(group.length).toBeGreaterThanOrEqual(3);
        expect(group.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it.each(families)('centres both rows of the whole %s lineup without overlapping slots', (key) => {
    const roster = lineups[key].pages.flat();
    const spacing = 1.55;
    const { positions } = wholeLineupLayout(roster, spacing);
    expect(positions).toHaveLength(roster.length);
    const rows = [positions.filter(([, , z]) => z > 0), positions.filter(([, , z]) => z < 0)];
    for (const row of rows) {
      expect(row.length).toBeGreaterThanOrEqual(Math.floor(roster.length / 2));
      expect(row.reduce((total, [x]) => total + x, 0)).toBeCloseTo(0);
      let previous: number | undefined;
      for (const [x] of row) {
        if (previous !== undefined) expect(previous - x).toBeCloseTo(spacing);
        previous = x;
      }
    }
  });

  it('only assigns species-specific clips to compatible members of a mixed group', () => {
    const mixed = ['crew-plummet', 'crew-sounder', 'crew-spur'].map(productionAsset);
    expect(groupClips(mixed, 'Fly')).toEqual(['Fly', 'Idle', 'Idle']);
    expect(groupClips(mixed, 'Dive')).toEqual(['Dive', 'Dive', 'Idle']);
  });

  it.each(families.flatMap((key) => lineups[key].pages.flat().map((entry) => entry.id)))(
    'decodes %s with a frameable head, animated bones and an articulated jaw',
    async (id) => {
      const { entry, gltf } = await load(id);
      expect(gltf.animations.map(({ name }) => name).sort()).toEqual(
        entry.animations.map(({ name }) => name).sort(),
      );
      const mesh = gltf.scene.getObjectByName('Crew');
      if (!(mesh instanceof SkinnedMesh)) throw new Error('Missing crew skin');
      const frame = portraitFrame(gltf.scene);
      if (!frame) throw new Error('Missing head or gaze anchor');
      expect(frame.size.toArray().every((n) => Number.isFinite(n) && n > 0)).toBe(true);
      const bones = new Set(mesh.skeleton.bones.map((bone) => bone.name));
      for (const clip of gltf.animations) {
        const moving = new Set<string>();
        for (const track of clip.tracks) {
          const bone = track.name.split('.')[0];
          if (!bone || !bones.has(bone)) continue;
          const stride = track.getValueSize();
          const values = track.values;
          if (!values.every(Number.isFinite))
            throw new Error(`Invalid ${track.name} on ${clip.name}`);
          if (values.some((v, i) => Math.abs(v - (values[i % stride] ?? v)) > 1e-4))
            moving.add(bone);
        }
        expect(moving.size, clip.name).toBeGreaterThan(0);
        if (clip.name === 'Talk' || clip.name === 'Laugh') expect(moving).toContain('Jaw');
      }
    },
  );

  it('distinguishes short coat silhouettes independent of character scale', async () => {
    async function profile(id: string) {
      const { gltf } = await load(id);
      gltf.scene.updateMatrixWorld(true);
      const skin = gltf.scene.getObjectByName('Crew');
      if (!(skin instanceof SkinnedMesh)) throw new Error('Missing canine skin');
      const joint = (name: string) => {
        const bone = skin.skeleton.getBoneByName(name);
        if (!bone) throw new Error(`Missing ${name}`);
        return bone.getWorldPosition(new Vector3());
      };
      const fore = joint('ForePawL');
      const hind = joint('HindPawL');
      const length = hind.z - fore.z;
      const front = fore.distanceTo(joint('ForePawR'));
      const rear = hind.distanceTo(joint('HindPawR'));
      // Measure the visible silhouette on the midline, clear of the legs.
      const ray = new Raycaster(new Vector3(), new Vector3(0, 1, 0));
      const underside = (fraction: number) => {
        ray.ray.origin.z = fore.z + length * fraction;
        const hit = ray.intersectObject(skin, false)[0];
        if (!hit) throw new Error(`Open torso on ${id}`);
        return hit.point.y;
      };
      return {
        tuck: (underside(0.72) - underside(0.14)) / length,
        leg: (joint('ShoulderL').y - fore.y) / length,
        width: front / length,
        stance: front / rear,
      };
    }
    const needle = await profile('crew-needle');
    const voss = await profile('crew-voss');
    const patch = await profile('crew-patch');
    const snooze = await profile('crew-snooze');
    const bulkhead = await profile('crew-bulkhead');
    const kite = await profile('crew-kite');
    const morrow = await profile('crew-morrow');
    const pip = await profile('crew-pip');

    expect(needle.tuck).toBeGreaterThan(0.28);
    expect(needle.tuck).toBeGreaterThan(voss.tuck + 0.035);
    expect(voss.tuck).toBeGreaterThan(patch.tuck + 0.07);
    expect(snooze.tuck).toBeLessThan(0.13);
    expect(snooze.leg).toBeLessThan(bulkhead.leg - 0.15);
    expect(kite.leg).toBeGreaterThan(morrow.leg + 0.07);
    expect(morrow.width).toBeGreaterThan(pip.width + 0.08);
    // Opposite tapers when viewed from above.
    expect(needle.stance).toBeLessThan(0.95);
    expect(bulkhead.stance).toBeGreaterThan(1.5);
  });

  it.each([
    ...bearIds,
    'crew-voss',
    'crew-morrow',
    'crew-vector',
    'crew-snooze',
    'crew-bulkhead',
    'crew-ballast',
  ])('opens the lip lining with the jaw on %s and returns to the resting shape', async (id) => {
    const { gltf } = await load(id);
    const skin = gltf.scene.getObjectByName('Crew');
    const clip = gltf.animations.find((item) => item.name === 'Laugh');
    if (!(skin instanceof SkinnedMesh) || !clip) throw new Error('Missing face or laugh');
    const head = skin.skeleton.getBoneByName('Head');
    const jaw = skin.skeleton.getBoneByName('Jaw');
    if (!head || !jaw) throw new Error('Missing jaw or skull');
    const weights = skin.geometry.getAttribute('skinWeight');
    const joints = skin.geometry.getAttribute('skinIndex');
    const lip: number[] = [];
    for (let i = 0; i < weights.count; i++) {
      if (weights.getY(i) < 0.4) continue;
      const a = skin.skeleton.bones[joints.getX(i)];
      const b = skin.skeleton.bones[joints.getY(i)];
      if ((a === head && b === jaw) || (a === jaw && b === head)) lip.push(i);
    }
    expect(lip.length).toBeGreaterThan(10);
    const player = characterPlayback(gltf.scene);
    const sample = (t: number) => {
      player.sample(clip, 0, false, undefined, () => t);
      gltf.scene.updateMatrixWorld(true);
      // Remove the head's own nod and turn before measuring the moving skin.
      const local = head.matrixWorld.clone().invert().multiply(skin.matrixWorld);
      return lip.map((i) => skin.getVertexPosition(i, new Vector3()).applyMatrix4(local));
    };
    try {
      const rest = sample(0);
      const travel = (t: number) =>
        Math.max(...sample(t).map((p, i) => p.distanceTo(rest[i] ?? p)));
      expect(Math.max(...[0.2, 0.4, 0.6, 0.8].map(travel))).toBeGreaterThan(0.005);
      expect(travel(0)).toBeLessThan(0.0001);
    } finally {
      player.dispose();
    }
  });

  it('keeps Kulula’s jaw and chest on one continuous skin through the neck', async () => {
    const { gltf } = await load('crew-kulula');
    const skin = gltf.scene.getObjectByName('Crew');
    if (!(skin instanceof SkinnedMesh) || !skin.geometry.index) throw new Error('Missing skin');
    const joints = skin.geometry.getAttribute('skinIndex');
    const triangles = skin.geometry.index;
    // Follow shared triangle edges. Two overlapping shells can look joined in a still.
    const neighbors = Array.from({ length: joints.count }, () => new Set<number>());
    const reached = new Set<number>();
    for (let i = 0; i < triangles.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = triangles.getX(i + k);
        const b = triangles.getX(i + ((k + 1) % 3));
        neighbors[a]?.add(b);
        neighbors[b]?.add(a);
        if (skin.skeleton.bones[joints.getX(a)]?.name === 'Jaw') reached.add(a);
      }
    }
    for (const i of reached) {
      for (const j of neighbors[i] ?? []) reached.add(j);
    }
    expect([...reached].some((i) => skin.skeleton.bones[joints.getX(i)]?.name === 'Chest')).toBe(
      true,
    );
  });

  it('lets Kulula’s ringlets trail the ears through both looping gaits', async () => {
    const asset = await load('crew-kulula');
    const { scene } = asset.gltf;
    const skin = scene.getObjectByName('Crew');
    if (!(skin instanceof SkinnedMesh)) throw new Error('Missing poodle skin');
    const player = characterPlayback(scene);
    try {
      for (const side of ['L', 'R']) {
        const ear = skin.skeleton.getBoneByName(`Ear${side}`);
        const tip = skin.skeleton.getBoneByName(`CurlTip${side}`);
        if (!ear || !tip) throw new Error('Missing curl chain');
        // Track the lowest tip vertex in ear space. An unweighted bone or
        // a rigid ear swinging with the skull should produce no excursion.
        const indices = skin.geometry.getAttribute('skinIndex');
        const joint = skin.skeleton.bones.indexOf(tip);
        const point = new Vector3();
        const vertex = (i: number) =>
          ear.worldToLocal(skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld));
        scene.updateMatrixWorld(true);
        let lowest = Infinity;
        let index = -1;
        for (let i = 0; i < indices.count; i++) {
          if (indices.getX(i) !== joint || vertex(i).z >= lowest) continue;
          lowest = point.z;
          index = i;
        }
        expect(index).toBeGreaterThanOrEqual(0);
        function excursion(name: string) {
          const clip = clipFor(asset, name);
          if (!clip) throw new Error(`Missing ${name}`);
          const bounds = new Box3();
          const start = new Vector3();
          for (let i = 0; i <= 48; i++) {
            player.sample(clip, 0, false, undefined, () => i / 48);
            scene.updateMatrixWorld(true);
            bounds.expandByPoint(vertex(index));
            if (i === 0) start.copy(point);
          }
          expect(point.distanceTo(start)).toBeLessThan(0.001);
          return bounds.getSize(point).length();
        }
        const walk = excursion('Walk');
        const run = excursion('Run');
        expect(walk).toBeGreaterThan(0.015);
        expect(run).toBeGreaterThan(walk * 1.4);
        expect(run).toBeLessThan(0.22);
      }
    } finally {
      player.dispose();
    }
  });

  const pawActors = [...dogLineupIds.flat(), ...cats];
  it.each(pawActors)('plants every pad and flexes the toes of %s', async (id) => {
    const { scene, animations } = (await load(id)).gltf;
    const skin = scene.getObjectByName('Crew');
    if (!(skin instanceof SkinnedMesh)) throw new Error('Missing crew skin');
    scene.updateMatrixWorld(true);
    const joints = skin.geometry.getAttribute('skinIndex');
    const low = skin.skeleton.bones.map(() => Infinity);
    const point = new Vector3();
    for (let i = 0; i < joints.count; i++) {
      const j = joints.getX(i);
      if (!skin.skeleton.bones[j]?.name.includes('Paw')) continue;
      skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
      low[j] = Math.min(low[j] ?? Infinity, point.y);
    }
    for (const name of ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR']) {
      const paw = skin.skeleton.getBoneByName(name);
      if (!paw) throw new Error(`Missing ${name}`);
      expect(low[skin.skeleton.bones.indexOf(paw)]).toBeCloseTo(0, 3);
      for (let i = 0; i < 4; i++) {
        const toe = skin.skeleton.getBoneByName(`${name}Toe${i}`);
        if (!toe) throw new Error(`Missing digit ${i} on ${name}`);
        expect(toe.parent).toBe(paw);
        expect(low[skin.skeleton.bones.indexOf(toe)]).toBeCloseTo(0, 3);
        for (const gait of ['Walk', 'Run']) {
          const clip = animations.find((a) => a.name === gait);
          const track = clip?.tracks.find((t) => t.name === `${toe.name}.quaternion`);
          expect(track?.values.some((v, k) => k % 4 === 0 && Math.abs(v) > 0.05)).toBe(true);
        }
      }
    }
  });

  it.each(dogLineupIds.slice(1).flat())('fits the paws and motion library to %s', async (id) => {
    const { gltf } = await load(id);
    const { scene, animations } = gltf;
    expect(animations.map((clip) => clip.name).sort()).toEqual(
      productionAsset('crew-pilot')
        .animations.map((clip) => clip.name)
        .sort(),
    );
    const skin = scene.getObjectByName('Crew');
    if (!(skin instanceof SkinnedMesh)) throw new Error('Missing canine skin');
    const names = ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR'];
    const paws = names.map((name) => {
      const bone = skin.skeleton.getBoneByName(name);
      if (!bone) throw new Error(`Missing ${name}`);
      return bone;
    });
    const ground = Math.min(...paws.map((paw) => paw.getWorldPosition(new Vector3()).y));
    // Check the actual pads, since a misplaced toe can leave its joint on the floor.
    const joints = skin.geometry.getAttribute('skinIndex');
    const points = paws.map(() => new Box3());
    const indices = skin.skeleton.bones.map((bone) =>
      paws.findIndex((paw) => bone === paw || bone.parent === paw),
    );
    const point = new Vector3();
    scene.updateMatrixWorld(true);
    for (let i = 0; i < joints.count; i++) {
      const box = points[indices[joints.getX(i)] ?? -1];
      if (box) box.expandByPoint(skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld));
    }
    for (const box of points) {
      expect(box.min.y).toBeCloseTo(0, 3);
      expect(box.getSize(point).z).toBeGreaterThan(ground * 2);
    }
    const player = characterPlayback(scene);
    try {
      for (const name of ['Walk', 'Run', 'Jump', 'Sit']) {
        const clip = animations.find((item) => item.name === name);
        if (!clip) throw new Error(`Missing ${name}`);
        const contact = paws.map(() => 0);
        for (let frame = 0; frame < 48; frame++) {
          player.sample(clip, 0, false, undefined, () => frame / 48);
          paws.forEach((paw, index) => {
            const y = paw.getWorldPosition(point).y;
            expect(y, `${name} ${frame} ${paw.name}`).toBeGreaterThan(
              ground - (name === 'Jump' ? 0.004 : 0.002),
            );
            if (Math.abs(y - ground) < 0.001) contact[index] = (contact[index] ?? 0) + 1;
            if (name === 'Jump' && frame === 24) expect(y).toBeGreaterThan(ground + 0.34);
          });
        }
        if (name !== 'Jump') {
          for (const ticks of contact) {
            expect(ticks, name).toBeGreaterThanOrEqual(
              name === 'Sit' ? 45 : name === 'Walk' ? 26 : 12,
            );
            if (name !== 'Sit') expect(ticks).toBeLessThan(35);
          }
        }
      }
      // The tail folds around the hip during the transition. Its fringe and the
      // hock cuffs can cross the deck even when all four paws stay planted.
      for (const name of ['Sit', 'Stand', 'Controls']) {
        const clip = animations.find((item) => item.name === name);
        if (!clip) throw new Error(`Missing ${name}`);
        const bounds = new Box3();
        for (let frame = 0; frame <= 8; frame++) {
          player.sample(clip, 0, false, undefined, () => frame / 8);
          scene.updateMatrixWorld(true);
          const floor = bounds.setFromObject(scene, true).min.y;
          expect(floor, `${name} at ${frame}/8`).toBeGreaterThan(-0.002);
        }
      }
    } finally {
      player.dispose();
    }
  });
});

describe('bear references', () => {
  it('distinguishes the four bear builds and Guga’s custom silhouette at any scale', async () => {
    async function profile(id: string) {
      const { gltf } = await load(id);
      gltf.scene.updateMatrixWorld(true);
      const skin = gltf.scene.getObjectByName('Crew');
      if (!(skin instanceof SkinnedMesh)) throw new Error('Missing bear skin');
      const position = (name: string) => {
        const joint = skin.skeleton.getBoneByName(name);
        if (!joint) throw new Error(`Missing ${name}`);
        return joint.getWorldPosition(new Vector3());
      };
      const hip = position('Seat').y;
      const shoulder = position('ShoulderL');
      const span = shoulder.y - hip;
      // Sample the midline below the harness. In the gallop the back of
      // this upright bind pose becomes the top of the moving silhouette.
      const depth = (fraction: number, side: number) => {
        const origin = new Vector3(0, hip + span * fraction, side * span * 2);
        const ray = new Raycaster(origin, new Vector3(0, 0, -side));
        const hit = ray.intersectObject(skin, false)[0];
        if (!hit) throw new Error(`Open torso on ${id}`);
        return (side * hit.point.z) / span;
      };
      return {
        rise: depth(0.69, 1) - depth(0.3, 1),
        belly: depth(0.3, -1),
        neck: (position('Gaze').y - shoulder.y) / span,
        shoulders: shoulder.distanceTo(position('ShoulderR')) / span,
      };
    }
    const hearth = await profile('crew-hearth');
    const gravel = await profile('crew-gravel');
    const north = await profile('crew-north');
    const guile = await profile('crew-guile');
    const guga = await profile('crew-guga');
    expect(guga.neck).toBeCloseTo(north.neck, 2);
    expect(guga.shoulders).toBeCloseTo(gravel.shoulders, 2);
    expect(guga.rise).toBeLessThanOrEqual(0);
    expect(gravel.rise).toBeGreaterThan(north.rise + 0.1);
    expect(north.neck).toBeGreaterThan(gravel.neck + 0.08);
    expect(hearth.belly).toBeGreaterThan(gravel.belly + 0.06);
    expect(guile.belly).toBeLessThan(north.belly - 0.06);
  });

  it.each(bearIds)('seats %s, stands on the hind feet and runs on all four paws', async (id) => {
    const { gltf } = await load(id);
    const scene = gltf.scene;
    const player = characterPlayback(scene, true);
    const joint = (name: string) => {
      const part = scene.getObjectByName(name);
      if (!part) throw new Error(`Missing bear joint ${name}`);
      return part;
    };
    const position = (name: string) => joint(name).getWorldPosition(new Vector3());
    const height = position('Gaze').y;
    // The parting and outer cheek locks must not change the skull scale.
    const eyeSpan = position('EyeR').x - position('EyeL').x;
    const earSpan = position('EarR').x - position('EarL').x;
    expect(eyeSpan / height).toBeGreaterThan(0.11);
    expect(eyeSpan / height).toBeLessThan(0.18);
    expect(earSpan).toBeGreaterThan(eyeSpan);
    const sample = (name: string, t: number) => {
      const clip = gltf.animations.find((item) => item.name === name);
      if (!clip) throw new Error(`Missing bear clip ${name}`);
      player.sample(clip, 0, false, undefined, () => t);
    };
    const paws = ['ForePawL', 'ForePawR', 'HindPawL', 'HindPawR'];
    const ground = position('HindPawL').y;
    try {
      sample('Idle', 0);
      const seated = position('Seat');
      const bounds = new Box3();
      expect(seated.y).toBeLessThan(0.21 * height);
      expect(position('HindPawL').z).toBeLessThan(seated.z - 0.25 * height);
      for (const name of ['Stand', 'Sit']) {
        for (let i = 0; i <= 30; i++) {
          sample(name, i / 30);
          if (i % 5 === 0) {
            scene.updateMatrixWorld(true);
            expect(bounds.setFromObject(scene, true).min.y, name).toBeGreaterThan(-0.002);
          }
          for (const paw of paws.slice(2)) expect(position(paw).y).toBeCloseTo(ground, 2);
        }
      }
      for (const name of [
        'Walk',
        'Listen',
        'Happy',
        'Angry',
        'Serious',
        'Talk',
        'Laugh',
        'Stressed',
        'Turn',
      ]) {
        for (let i = 0; i < 12; i++) {
          sample(name, i / 12);
          expect(position('Head').y).toBeGreaterThan(0.73 * height);
          expect(position('ForePawL').y).toBeGreaterThan(0.36 * height);
          expect(Math.min(position('HindPawL').y, position('HindPawR').y)).toBeCloseTo(ground, 2);
        }
      }
      const contacts = [0, 0, 0, 0];
      let suspended = false;
      for (let i = 0; i < 72; i++) {
        sample('Run', i / 72);
        // The elbow fur swings below the wrist as the front paw rolls.
        if (i % 3 === 0) {
          scene.updateMatrixWorld(true);
          expect(bounds.setFromObject(scene, true).min.y, `Run ${i}`).toBeGreaterThan(-0.002);
        }
        expect(position('Head').y).toBeLessThan(0.48 * height);
        const pads = paws.map(position);
        suspended ||= pads.every((p) => p.y > ground + 0.01);
        pads.forEach((pad, index) => {
          expect(pad.y).toBeGreaterThan(ground - 0.002);
          if (Math.abs(pad.y - ground) < 0.001) contacts[index] = (contacts[index] ?? 0) + 1;
        });
      }
      expect(suspended).toBe(true);
      for (const count of contacts) {
        expect(count).toBeGreaterThan(15);
        expect(count).toBeLessThan(30);
      }
      sample('Study', 0);
      const rest = position('Gaze');
      let last = rest;
      for (let i = 1; i <= 360; i++) {
        sample('Study', i / 360);
        const next = position('Gaze');
        expect(next.distanceTo(last)).toBeLessThan(height * 0.055);
        last = next;
      }
      expect(last.distanceTo(rest)).toBeLessThan(0.001);
      expect(position('Seat').distanceTo(seated)).toBeLessThan(0.001);
    } finally {
      player.dispose();
    }
  });
});

it.each(Object.values(boardingLayouts))(
  'matches the $name footholds, canopy and gear to the production hull',
  async (layout) => {
    const { asset } = SHIP_MODELS[layout.model];
    const [actor, hull] = await Promise.all([load('crew-pilot'), load(asset)]);
    const scene = actor.gltf.scene;
    const clip = actor.gltf.animations.find((item) => item.name === 'Controls');
    if (!clip) throw new Error('Missing controls');
    const mixer = new AnimationMixer(scene);
    const action = mixer.clipAction(clip).play();
    action.paused = true;
    const ship = hull.gltf.scene;
    const hatch = prepareCanopy(ship, layout);
    if (!hatch) throw new Error('Missing canopy');
    const canopy = hatch.panel;
    const roof = layout.model === 'tern' ? ship.getObjectByName('LOD0Steel') : canopy;
    if (!(roof instanceof Mesh)) throw new Error('Missing cabin roof');
    const initial = canopy.position.clone();
    hatch.open(1);
    expect(prepareCanopy(ship, layout)).toBe(hatch);
    expect(canopy.rotation.x).toBeGreaterThan(Math.PI / 2);
    hatch.open(0);
    expect(canopy.position.distanceTo(initial)).toBeLessThan(1e-6);
    ship.updateMatrixWorld(true);
    if (layout.model !== 'peregrine') {
      // Verify the actual painted skin independently of the walking boxes.
      const lod = ship.getObjectByName('LOD0');
      if (!lod) throw new Error('Missing production hull');
      const ray = new Raycaster();
      ray.ray.direction.set(0, -1, 0);
      for (const lane of Object.values(routes[layout.model])) {
        for (const { x, y, z } of lane.holds) {
          for (const sign of layout.model === 'nomad' ? [1] : [-1, 1]) {
            ray.ray.origin.set(
              sign * x,
              layout.model === 'tern' ? 0 : 5,
              layout.model === 'tern' ? Math.min(z, 2.48) : z,
            );
            const skin = ray.intersectObject(lod).find((hit) => hit.object !== canopy);
            if (!skin) throw new Error(`No hull under ${x}, ${z}`);
            expect(Math.abs(skin.point.y - y), `Contact at ${x}, ${z}`).toBeLessThan(0.045);
          }
        }
      }
    }
    for (const [i, name] of ['nose', 'port', 'starboard'].entries()) {
      const gear = ship.getObjectByName(`AP_gear_${name}`);
      const proxy = layout.struts[i];
      if (!gear || !proxy) throw new Error('Missing gear');
      const at = gear.getWorldPosition(new Vector3());
      expect(Math.abs(at.x - proxy.center.x)).toBeLessThan(proxy.half.x);
      expect(Math.abs(at.z - proxy.center.z)).toBeLessThan(proxy.half.z);
      expect(proxy.center.y - proxy.half.y).toBeCloseTo(surveyDeckY, 2);
    }
    let gap = Infinity;
    for (let i = 0; i < 4; i++) {
      action.time = (clip.duration * i) / 4;
      mixer.update(0);
      scene.updateMatrixWorld(true);
      gap = Math.min(
        gap,
        headroom(scene, new Vector3(layout.seatX, layout.seatY, layout.seatZ), roof),
      );
    }

    expect(gap).toBeGreaterThan(0.02);
  },
  // Enclosed cabins require testing the complete armoured roof mesh.
  25000,
);

it.each(Object.values(boardingLayouts))(
  'supports both front paws on the $name skin and finishes both transfers on the shared clock',
  async (layout) => {
    const [pilot, hull] = await Promise.all([
      load('crew-pilot'),
      load(SHIP_MODELS[layout.model].asset),
    ]);
    const rig = walkingRig(pilot, { ...serviceDeck, layout }, 1, false, standard);
    const ship = hull.gltf.scene;
    const lod = ship.getObjectByName('LOD0');
    if (!lod) throw Error('Missing production hull');
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const input = new AccessPose();
    const axis = new Vector3(0, 1, 0);
    const anchor = {
      x: layout.entryX,
      z: layout.entryZ,
      yaw: Math.atan2(layout.seatX - layout.entryX, layout.seatZ - layout.entryZ),
      orbit: Math.PI,
      pitch: 0.23,
    };
    try {
      for (const returning of [false, true]) {
        const path = input.jumpPath(anchor, returning, surveyDeckY, layout);
        const sample = (t: number) => rig.ride(path.sample(input, t), t, path, ship);
        if (layout.model === 'tern') {
          const hatch = prepareCanopy(ship, layout);
          if (!hatch) throw Error('Missing ramp');
          for (const beat of path.segments) {
            const t = (beat.start + beat.end) * 0.5;
            const pose = sample(t);
            expect(pose.leap).toBe(0);
            if (pose.position.z > 2.6 && pose.position.z < 4.6) {
              expect(pose.canopy).toBe(1);
              hatch.open(pose.canopy);
              ship.updateMatrixWorld(true);
              ray.ray.origin.copy(pose.position);
              ray.ray.origin.y += 1;
              const hit = ray.intersectObject(hatch.panel)[0];
              if (!hit) throw Error('Ramp missed');
              expect(Math.abs(hit.point.y - pose.position.y)).toBeLessThan(0.02);
            }
          }
          expect(sample(path.duration).canopy).toBe(0);
          continue;
        }
        const leaps = path.segments.filter((beat) => beat.arc);
        const vault = returning ? leaps.at(-1) : leaps[0];
        if (!vault) throw Error('Missing cockpit transfer');
        const paws = (t: number) => {
          const pose = sample(t);
          return ['ForePawL', 'ForePawR'].map((name) => {
            const joint = rig.scene.getObjectByName(name);
            if (!joint) throw Error(name);
            return joint
              .getWorldPosition(new Vector3())
              .applyAxisAngle(axis, pose.yaw)
              .add(pose.position);
          });
        };
        const before = paws(vault.start - 0.028);
        const after = paws(vault.start);
        for (const [i, point] of before.entries()) {
          const next = after[i];
          if (!next) throw Error('Missing paw');
          expect(point.distanceTo(next)).toBeLessThan(0.005);
          ray.ray.origin.set(point.x, 5, point.z);
          const hit = ray.intersectObject(lod).find((h) => !/Canopy|Glass/.test(h.object.name));
          if (!hit) throw Error('Paw missed hull');
          expect(point.y - hit.point.y).toBeCloseTo(0.04, 2);
        }
        // Keep the entire path between the first and last hull contacts
        // clear, including the low nose approaches under a long canopy.
        const first = leaps[0];
        const last = leaps.at(-1);
        if (!first || !last) throw Error('Missing hull transfer');
        for (let t = first.end; t <= last.start; t += 1 / 30) {
          expect(sample(t).canopy).toBeCloseTo(1);
        }
        const end = sample(path.duration);
        expect(end.position.distanceTo(input.position)).toBeLessThan(1e-6);
        expect(end.canopy).toBeCloseTo(0);
      }
    } finally {
      rig.dispose();
    }
  },
);
