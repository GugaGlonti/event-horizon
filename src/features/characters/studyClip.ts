import {
  AnimationClip,
  AnimationMixer,
  LoopOnce,
  type Object3D,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
} from 'three';
import {
  familyOf,
  isActor,
  isBear,
  isCompact,
  isMotion,
  originalMotion,
  type StudyActor,
  type StudyMotion,
  studyGait,
  studyTiming,
  transition,
  usesStride,
} from './motionStudy';
import { speciesTake } from './speciesTake';
import { bone, studyLeg } from './studyLeg';

// A cycle starts on trailing hind contact. Values are fractions of standing leg length.
// Keep the impact short, then allow time for compression and the longer recovery.
const hip = [-0.09, -0.23, -0.18, -0.02, 0.07, 0.09, 0.05, 0.01, -0.03, -0.04, -0.015, -0.025];
const shoulder = [-0.01, 0.03, 0.055, 0.07, 0.05, -0.035, -0.17, -0.24, -0.14, -0.045, 0.02, 0.035];
const gather = [0.85, 0.35, -0.18, -0.54, -0.72, -0.66, -0.43, -0.05, 0.38, 0.91, 1, 1];
const bearHip = [
  -0.02, -0.09, -0.125, -0.09, -0.018, 0.028, 0.036, 0.028, 0.012, 0.008, 0.012, 0.018,
];
const bearShoulder = [
  0.02, 0.036, 0.04, 0.018, -0.02, -0.08, -0.16, -0.178, -0.12, -0.058, -0.015, 0.01,
];
const tau = Math.PI * 2;

function curve(keys: number[], time: number) {
  const x = (time - Math.floor(time)) * keys.length;
  const i = Math.floor(x);
  const t = x - i;
  const at = (offset: number) => keys[(i + offset + keys.length) % keys.length] ?? 0;
  const a = at(0),
    b = at(1);
  const enter = (b - at(-1)) / 2,
    leave = (at(2) - a) / 2;
  return (
    a + t * (enter + t * (3 * (b - a) - 2 * enter - leave + t * (2 * (a - b) + enter + leave)))
  );
}

function pulse(t: number, start: number, end: number) {
  return t <= start || t >= end ? 0 : Math.sin((Math.PI * (t - start)) / (end - start)) ** 2;
}

// Generated on first use, shared by clones and released with the GLB.
// The original tracks stay available for the left side of Motion Review.
const motions = new WeakMap<AnimationClip, Map<string, AnimationClip>>();
export function characterMotion(
  id: string,
  rig: Object3D,
  source: AnimationClip,
  name = source.name,
) {
  if (!isActor(id) || !isMotion(name)) return source;
  const takes = motions.get(source) ?? new Map<string, AnimationClip>();
  const cached = takes.get(name);
  if (cached) return cached;
  const clip = studyClip(id, name, rig, source);
  takes.set(name, clip);
  motions.set(source, takes);
  return clip;
}

export function clipFor(
  asset: { entry: { id: string }; gltf: { scene: Object3D; animations: AnimationClip[] } },
  name: string | undefined,
) {
  if (!name) return;
  const id = asset.entry.id;
  const original = isActor(id) && familyOf(id) === 'dogs' ? originalMotion(name) : name;
  const source = asset.gltf.animations.find((item) => item.name === original);
  return source && characterMotion(id, asset.gltf.scene, source, name);
}

export function studyClip(
  actor: StudyActor,
  motion: StudyMotion,
  rig: Object3D,
  source: AnimationClip,
) {
  const { seconds } = studyTiming(actor, motion, source.duration);
  const seat = bone(rig, 'Seat').clone();
  const original = seat.clone();
  const mixer = new AnimationMixer(original);
  const action = mixer.clipAction(source).setLoop(LoopOnce, 1).play();
  action.clampWhenFinished = true;
  const take = usesStride(actor, motion)
    ? strideTake(actor, motion, seat)
    : speciesTake(actor, motion, seat);

  const samples = motion === 'Study' ? 360 : 120;
  const times = Array.from({ length: samples + 1 }, (_, i) => (i * seconds) / samples);
  const joints: Object3D[] = [];
  seat.traverse((joint) => {
    if (joint.type === 'Bone') joints.push(joint);
  });
  const channels = joints.map((joint) => ({
    joint,
    base: bone(original, joint.name),
    positions: new Float32Array((samples + 1) * 3),
    rotations: new Float32Array((samples + 1) * 4),
    scales: new Float32Array((samples + 1) * 3),
  }));

  for (let i = 0; i <= samples; i++) {
    const t = i === samples && !transition(motion) ? 0 : i / samples;
    action.time = take.phase(t) * source.duration;
    mixer.update(0);
    for (const { joint, base } of channels) {
      joint.position.copy(base.position);
      joint.quaternion.copy(base.quaternion);
      joint.scale.copy(base.scale);
    }
    take.pose(t);
    for (const { joint, positions, rotations, scales } of channels) {
      joint.position.toArray(positions, i * 3);
      joint.quaternion.toArray(rotations, i * 4);
      joint.scale.toArray(scales, i * 3);
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(original);
  return new AnimationClip(
    motion,
    seconds,
    channels.flatMap(({ joint, positions, rotations, scales }) => [
      new VectorKeyframeTrack(`${joint.name}.position`, times, positions),
      new QuaternionKeyframeTrack(`${joint.name}.quaternion`, times, rotations),
      new VectorKeyframeTrack(`${joint.name}.scale`, times, scales),
    ]),
  ).optimize();
}

function strideTake(actor: Parameters<typeof studyGait>[0], motion: StudyMotion, seat: Object3D) {
  const gait = studyGait(actor, motion);
  const bear = isBear(actor);
  const heavy = bear && seat.position.y >= 0.67;
  const compact = isCompact(actor);
  const walking = motion === 'Walk',
    trotting = motion === 'Trot';
  const chest = bone(seat, 'Chest');
  const spine = bear ? chest : bone(seat, 'Spine');
  const head = bone(seat, 'Head');
  const rest = seat.position.clone();
  const length = rest.y - bone(seat, 'HindPawL').getWorldPosition(seat.position.clone()).y;
  const scale = rest.y / 0.72;
  const legs = [true, false].flatMap((fore) =>
    [true, false].map((left) => studyLeg(seat, fore, left, bear)),
  );
  function run(t: number) {
    const wave = tau * t;
    const beat = Math.cos(2 * wave - 2.1);
    const sway = Math.sin(wave - 0.65);
    const shift = motion === 'Canter' ? 0.13 : 0;
    const size = motion === 'Canter' ? 0.68 : compact ? 0.8 : 1;
    const low = walking || trotting;
    const rear = low
      ? -0.07 - (walking ? 0.026 : 0.069) * beat
      : curve(hip, t - shift * 0.45) * size;
    const front = low
      ? -0.072 + (walking ? 0.029 : -0.072) * beat
      : curve(shoulder, t + shift) * size;
    // The dog's Seat and Spine meet halfway along the back. Split the arch across
    // both pivots so the shoulders descend independently of the pelvis.
    const span = spine.position.y + bone(seat, 'ShoulderL').position.y;
    const lean = Math.atan2((front - rear) * length, span);
    const bend = low ? 0.026 * Math.cos(wave * 2) : gait.arch * curve(gather, t);
    const pelvis = lean + bend;
    const neck = lean - bend;
    seat.position.copy(rest);
    seat.position.y += length * rear;
    seat.rotation.set(-Math.PI / 2 + pelvis, 0, 0);
    spine.rotation.set(neck - pelvis, 0, 0);
    chest.rotation.set(
      (compact ? 0.019 : 0.043) * beat + bend * 0.5,
      (compact ? 0.012 : 0.04) * sway,
      (compact ? 0.015 : 0.05) * Math.sin(wave),
    );
    // Shortstack's close-cut vest is rigidly attached to the chest.
    if (compact) chest.scale.x *= 1 + 0.038 * Math.abs(bend / 0.05);
    head.rotation.set(
      -neck * 0.88 - (walking ? 0.015 : 0.2) + 0.052 * Math.sin(2 * wave - 1.6),
      0.035 * sway,
      0.03 * Math.sin(wave + 0.2),
    );
    bone(seat, 'Jaw').rotation.x = (walking ? -0.045 : -0.17) - 0.033 * beat;
    const rise = length * (walking ? 0.16 : trotting ? 0.24 : compact ? 0.4 : 0.46);
    for (const leg of legs) leg.step(t, gait, leg.fore ? neck : pelvis, rise);
    for (let i = 0; i < 3; i++) {
      const lag = wave - 0.55 * i;
      bone(seat, `Tail${i}`).rotation.set(
        (i === 0 ? -(compact ? 0.08 : 0.26) - pelvis * 0.72 : 0) + 0.115 * Math.sin(lag - 0.8),
        0,
        (walking ? 0.22 : 0.105) * Math.sin(lag),
      );
    }
  }

  function gallop(t: number) {
    const f = tau * t;
    const travel = heavy ? 0.92 : 1.15;
    const rear = curve(bearHip, t) * travel;
    const front = curve(bearShoulder, t - (heavy ? 0 : 0.045)) * travel;
    const lean = Math.atan2((front - rear) * length, 0.634 * scale);
    seat.position.set(0, 0.673 * scale + rear * length, 0.336 * scale);
    chest.rotation.set(-Math.PI / 2 + lean, 0, 0);
    // Let the shoulders take the catch before the neck settles.
    head.rotation.set(
      Math.PI / 2 - lean * 0.7 - 0.07 + 0.082 * Math.cos(f - 1.85),
      0.065 * Math.sin(f),
      -0.045 * Math.cos(f),
    );
    bone(seat, 'Jaw').rotation.x = -0.12 - 0.055 * Math.cos(f - 0.4);
    for (const leg of legs) {
      const rise = (heavy ? 0.26 : 0.39) * length * (leg.fore ? 1 : 0.85);
      leg.step(t, gait, leg.fore ? chest.rotation.x : 0, rise);
    }
  }

  function jump(t: number) {
    const load = pulse(t, 0.01, 0.25);
    const land = pulse(t, 0.66, 0.92);
    const air = Math.max(0, Math.min(1, (t - 0.22) / 0.46));
    const arc = 4 * air * (1 - air);
    const push = Math.sin(tau * air);
    const height =
      length * (arc * (bear ? 0.67 : 1.36) - (load * 0.24 + land * 0.23) * (compact ? 0.68 : 1));
    seat.position.copy(rest);
    seat.position.y += height;
    const pitch = 0.23 * push - 0.08 * land;
    if (bear) {
      chest.rotation.set(pitch - 0.11 - 0.3 * (load + land), 0, 0);
      head.rotation.x = -chest.rotation.x * 0.75;
    } else {
      seat.rotation.set(-Math.PI / 2 + pitch, 0, 0);
      spine.rotation.set(0.07 * load - 0.075 * arc, 0, 0);
      head.rotation.x = -pitch * 0.85 - 0.14 * arc;
    }
    for (const leg of legs) {
      if (bear && leg.fore) continue;
      const tuck = arc * (leg.fore ? 0.36 + 0.16 * push : 0.28 - 0.16 * push);
      const reach = arc * (leg.fore ? 0.32 - 0.38 * push : -0.21 - 0.42 * push);
      leg.brace(
        leg.fore ? pitch + spine.rotation.x : bear ? 0 : pitch,
        Math.max(0, height) + tuck * length,
        reach * length,
        0.82 * tuck,
      );
    }
  }

  function pose(t: number) {
    const wave = tau * t;
    if (motion === 'Idle') {
      const settle = pulse(t, 0.12, 0.53) - 0.65 * pulse(t, 0.55, 0.96);
      const breath = Math.sin(2 * wave + 0.38 * Math.sin(wave));
      if (bear) {
        chest.rotation.x += 0.065 * breath;
        chest.rotation.y += 0.13 * settle;
        head.rotation.y -= 0.072 * settle;
      } else {
        seat.position.z += 0.088 * length * settle;
        seat.position.y -= length * (gait.deck ? 0.052 * Math.abs(settle) : 0.032 + 0.03 * settle);
        spine.rotation.x = 0.025 * breath - 0.035 * settle;
        chest.rotation.y += 0.075 * settle;
        head.rotation.x -= spine.rotation.x;
        for (const leg of legs) leg.brace(leg.fore ? spine.rotation.x : 0, 0, 0, 0);
      }
    } else if (motion === 'Jump') jump(t);
    else if (bear && walking) {
      chest.rotation.y += (heavy ? 0.14 : 0.095) * Math.sin(wave - 0.7);
      chest.rotation.z += 0.14 * Math.sin(wave);
      head.rotation.z -= 0.09 * Math.sin(wave);
      const dip = length * (0.04 + 0.042 * Math.cos(2 * wave - 0.9));
      seat.position.y -= dip;
      for (const leg of legs) if (!leg.fore) leg.step(t, gait, 0, length * 0.19, true);
    } else if (bear) gallop(t);
    else run(t);
    if (motion !== 'Idle' && motion !== 'Jump') {
      for (const side of ['L', 'R']) {
        const drag = Math.sin(2 * wave - 1.4 + (side === 'L' ? 0.24 : -0.24));
        bone(seat, `Ear${side}`).rotation.x += (bear ? 0.095 : 0.14) * drag;
      }
    }

    if (familyOf(actor) === 'felines') {
      head.rotation.x += walking ? -0.08 : 0.055;
      bone(seat, 'Jaw').rotation.x *= 0.28;
      // Upright domestic tails unfold backwards. Long trailing tails already
      // start below the hips and need lift instead.
      const upright = bone(seat, 'Tail1').position.z > 0;
      bone(seat, 'Tail0').rotation.x += upright ? (walking ? 0.34 : 1.04) : -0.11;
      bone(seat, 'Tail2').rotation.y += 0.22 * Math.sin(wave - 1.6);
    }
  }
  return {
    pose,
    phase: (t: number) => (motion === 'Jump' ? Math.min(1, Math.max(0, (t - 0.18) / 0.66)) : t),
  };
}
