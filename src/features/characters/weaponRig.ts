import { Euler, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import type { Grip } from '@/engine/characters/groundGrip';
import { limbIK } from './limbIK';

// Positions relative to the animated Chest. Dimensions are measured in the
// unscaled GLBs. Bone +Y points forward and +Z points up after Blender export.
export const fittings = {
  pilot: { bite: 0.268, lip: 0.026, hip: [0.203, 0.096, -0.034], back: [-0.221, 0.118, 0.454] },
  latch: { bite: 0.3, lip: 0.015, hip: [0.242, 0.102, -0.03], back: [-0.264, 0.134, 0.495] },
  inkwell: { bite: 0.306, lip: 0.027, hip: [0.256, 0.11, -0.03], back: [-0.285, 0.136, 0.532] },
  crowbar: { bite: 0.303, lip: 0.02, hip: [0.211, -0.016, -0.086], back: [-0.218, -0.034, 0.256] },
  silt: { bite: 0.592, lip: 0.001, hip: [0.397, 0.126, -0.08], back: [-0.365, 0.164, 0.622] },
  cowl: { bite: 0.265, lip: -0.006, hip: [0.196, 0.037, -0.054], back: [-0.237, 0.099, 0.461] },
  gravel: { bite: 0, lip: 0, hip: [0.474, 0.008, 0.003], back: [-0.351, 0.11, 0.318] },
  bramble: { bite: 0, lip: 0, hip: [0.33, 0.034, -0.131], back: [-0.269, -0.065, 0.088] },
} as const;
const basis = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const inverseBasis = basis.clone().invert();
const outboard = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);

// A stowed pistol points backwards. Interpolating directly to the sight line
// can reverse the half-turn when a stride tips the chest across 180 degrees.
// Use an outward-facing control rotation on both the draw and its reverse.
export function turnSidearm(pose: Quaternion, aim: Quaternion, t: number, guide: Quaternion) {
  if (t <= 0) return pose;
  if (t >= 1) return pose.copy(aim);
  guide.copy(outboard).slerp(aim, t);
  return pose.slerp(outboard, t).slerp(guide, t);
}

function joint(scene: Object3D, name: string) {
  const b = scene.getObjectByName(name);
  if (!b) throw new Error(`Missing handling joint ${name} in ${scene.name}`);
  return b;
}

// Solve two rigid links to the wrist. The outward elbow pole picks the
// anatomical bend and prevents a flip on steep shots. Never stretch a bone.
function arm(scene: Object3D, id: Grip, offhand: boolean) {
  const suffix = offhand ? 'L' : 'R';
  const shoulder = joint(scene, `Shoulder${suffix}`);
  const elbow = joint(scene, `Elbow${suffix}`);
  const wrist = joint(scene, (id === 'gravel' ? 'ForePaw' : 'Hand') + suffix);
  const fingers = scene.getObjectByName(`Fingers${suffix}`);
  const solve = limbIK(shoulder, elbow, wrist);
  const target = new Vector3(),
    pole = new Vector3();
  const spin = new Quaternion(),
    parent = new Quaternion(),
    goal = new Quaternion();
  return {
    bones: fingers ? [shoulder, elbow, wrist, fingers] : [shoulder, elbow, wrist],
    aim(weapon: Object3D, weight: number, long: boolean, rotation: Quaternion) {
      const bear = id === 'gravel';
      const brace = offhand && long;
      target.set(
        offhand ? (bear ? -0.113 : -0.072) : 0.049,
        bear ? -0.143 : -0.084,
        (bear ? 0.135 : 0.076) - (brace ? (bear ? 0.15 : 0.23) : 0),
      );
      weapon.localToWorld(target);
      pole.set(offhand ? -0.52 : 0.52, -1, 0.16).applyQuaternion(rotation);
      solve(target, pole, weight);
      weapon.getWorldQuaternion(spin);
      elbow.getWorldQuaternion(parent);
      goal.copy(parent).invert().multiply(spin).multiply(basis);
      wrist.quaternion.slerp(goal, weight);
      fingers?.rotateX(0.48 * weight);
    },
  };
}

// A clone owns its pose corrections. Undo them before AnimationMixer samples
// the next frame, including when a paused or constant track writes nothing.
export function bindWeaponRig(scene: Object3D, id: Grip) {
  const chest = joint(scene, 'Chest'),
    head = joint(scene, 'Head'),
    jaw = joint(scene, 'Jaw');
  const fit = fittings[id];
  const hands = id === 'gravel' || id === 'bramble';
  const arms = hands ? [arm(scene, id, false), arm(scene, id, true)] : [];
  const bones = id === 'pilot' ? [] : [head, jaw, ...arms.flatMap((a) => a.bones)];
  const saved = bones.map((b) => b.quaternion.clone());
  const inverse = new Matrix4(),
    mat = new Matrix4(),
    rot = new Quaternion(),
    aim = new Quaternion();
  const size = new Vector3(),
    angle = new Euler(),
    harnessRotation = new Quaternion(),
    identity = new Quaternion();
  const mouth = new Vector3();
  let corrected = false;
  function restore() {
    if (!corrected) return;
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i],
        q = saved[i];
      if (b && q) b.quaternion.copy(q);
    }
    corrected = false;
  }
  function update(
    root: Object3D,
    harness: Object3D,
    gun: GroundArsenal,
    pitch: number,
    yaw: number,
    weight: number,
    reduced: boolean,
  ) {
    for (let i = 0; i < bones.length; i++) {
      const bone = bones[i];
      if (bone) saved[i]?.copy(bone.quaternion);
    }
    corrected = true;
    root.updateWorldMatrix(true, false);
    inverse.copy(root.matrixWorld).invert();
    chest.updateWorldMatrix(true, false);
    mat.multiplyMatrices(inverse, chest.matrixWorld);
    mat.decompose(harness.position, harness.quaternion, size);
    harness.quaternion.multiply(inverseBasis);
    root.getWorldQuaternion(rot);
    if (id !== 'pilot') {
      const elapsed = gun.time - gun.lastAttack;
      const strike =
        gun.active === 'melee' && elapsed >= 0 && elapsed < 0.29
          ? Math.sin((Math.PI * elapsed) / 0.29)
          : 0;
      const bite = hands ? 0 : weight;
      const toss =
        !reduced && gun.throws.since < 0.34 ? Math.sin((Math.PI * gun.throws.since) / 0.34) : 0;
      const look = hands ? weight * 0.42 : weight * 0.94;
      head.parent?.getWorldQuaternion(aim);
      aim
        .invert()
        .multiply(rot)
        .multiply(harnessRotation.setFromEuler(angle.set(pitch, yaw, 0, 'YXZ')))
        .multiply(basis);
      head.quaternion.slerp(aim, look);
      head.rotateX(toss * 0.28 + strike * 0.24);
      const gape = 0.029 / Math.max(0.08, fit.bite - jaw.position.y);
      jaw.quaternion.slerp(identity, bite);
      jaw.rotateX(
        -(hands ? 0 : Math.min(0.22, Math.max(0.04, gape)) * bite) - strike * 0.38 - toss * 0.25,
      );
    }
    head.updateWorldMatrix(true, false);
    mouth.set(0, fit.bite, fit.lip).applyMatrix4(head.matrixWorld).applyMatrix4(inverse);
    return mouth;
  }
  return {
    restore,
    update,
    grasp(weapon: Object3D, weight: number, long: boolean) {
      if (!hands || weight <= 0) return;
      arms[0]?.aim(
        weapon,
        long ? Math.max(0, Math.min(1, (weight - 0.48) * 2.5)) : Math.min(1, weight * 3),
        long,
        rot,
      );
      arms[1]?.aim(
        weapon,
        long ? Math.min(1, weight * 3) : Math.max(0, (weight - 0.48) / 0.52),
        long,
        rot,
      );
    },
  };
}
