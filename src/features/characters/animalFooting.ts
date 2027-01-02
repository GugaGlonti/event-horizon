import { Euler, type Object3D, Quaternion, Vector3 } from 'three';
import { type AnimalRig, stances } from '@/engine/characters/animalTraversal';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import { type Deck, supportAt, treadHeight } from '@/engine/characters/deck';
import { limbIK } from './limbIK';

// The animation supplies swing, timing and toe roll. Only the difference
// between its support plane and the actual tread goes into the leg solve.
export function animalFooting(scene: Object3D, rig: AnimalRig) {
  const fit = stances[rig];
  const saved = new Map<Object3D, { p: Vector3; q: Quaternion }>();
  function joint(name: string) {
    const bone = scene.getObjectByName(name);
    if (!bone) throw Error(`Missing ${rig} joint ${name}`);
    saved.set(bone, { p: bone.position.clone(), q: bone.quaternion.clone() });
    return bone;
  }
  const seat = joint('Seat');
  const trunk = joint(rig === 'silt' ? 'Neck' : 'Chest');
  const local = new Vector3(),
    point = new Vector3(),
    up = new Vector3(),
    pole = new Vector3();
  const deckRotation = new Quaternion(),
    bodyRotation = new Quaternion(),
    rot = new Quaternion(),
    parent = new Quaternion();
  const origin = new Vector3(),
    tilt = new Euler(0, 0, 0, 'YXZ');
  const legs: {
    end: Object3D;
    pad: Object3D;
    bend: Vector3;
    baseline: number;
    solve: ReturnType<typeof limbIK>;
  }[] = [];
  for (const side of ['L', 'R']) {
    if (rig === 'cowl') break;
    const quad = rig === 'latch' || rig === 'inkwell';
    const reptile = rig === 'silt';
    const bird = rig === 'crowbar';
    const bear = rig === 'gravel';
    for (const front of quad || reptile ? [true, false] : [false]) {
      const root = joint(
        (reptile ? (front ? 'ForeUpper' : 'HindUpper') : front ? 'Shoulder' : 'Hip') + side,
      );
      const mid = joint(
        (reptile
          ? front
            ? 'ForeLower'
            : 'HindLower'
          : front
            ? 'Elbow'
            : quad || bear
              ? 'Stifle'
              : 'Knee') + side,
      );
      const pad = joint(
        (quad || bear || reptile ? (front ? 'ForePaw' : 'HindPaw') : 'Foot') + side,
      );
      const end = quad
        ? joint((front ? 'Carpus' : 'Hock') + side)
        : bird
          ? joint(`Ankle${side}`)
          : pad;
      const solve = limbIK(root, mid, end);
      const bend = new Vector3(reptile ? (side === 'L' ? -1 : 1) * 0.84 : 0, 0, front ? 1 : -1);
      const baseline = bird
        ? 0.019
        : bear
          ? 0.113
          : rig === 'bramble'
            ? 0.063
            : rig === 'inkwell'
              ? 0.049
              : 0.042;
      legs.push({ end, pad, bend, baseline, solve });
    }
  }
  const tail =
    rig === 'cowl'
      ? Array.from({ length: 17 }, (_, i) => joint(`Coil${i}`))
      : rig === 'silt'
        ? Array.from({ length: 7 }, (_, i) => joint(`Tail${i}`))
        : [];
  const joints = Array.from(saved, ([bone, { p, q }]) => ({ bone, p, q }));
  let dirty = false;
  function groundDelta(pose: WalkingPose, deck: Deck, bone: Object3D, offset: number) {
    // Strip any parent spacecraft, origin or inspection transforms.
    bone.getWorldPosition(local).sub(origin).applyQuaternion(deckRotation);
    const x = pose.position.x + local.x,
      z = pose.position.z + local.z;
    const patch = supportAt(deck, x, z, pose.position.y);
    const diff = patch ? treadHeight(patch, z, x) - pose.position.y - local.y : 0;
    local.applyQuaternion(bodyRotation);
    return diff + local.y - offset;
  }
  return {
    restore() {
      if (!dirty) return;
      for (const { bone, p, q } of joints) {
        bone.position.copy(p);
        bone.quaternion.copy(q);
      }
      dirty = false;
    },
    update(pose: WalkingPose, deck: Deck, offset = 0, incline = pose.incline, bank = pose.bank) {
      if (pose.airborneHeight) return;
      dirty = true;
      for (const { bone, p, q } of joints) {
        p.copy(bone.position);
        q.copy(bone.quaternion);
      }
      scene.getWorldPosition(origin);
      bodyRotation.copy(scene.getWorldQuaternion(rot)).invert();
      // World -> deck, then deck -> unpitched model coordinates.
      rot.setFromEuler(tilt.set(incline, pose.yaw, bank, 'YXZ'));
      deckRotation.copy(rot).multiply(bodyRotation);
      bodyRotation.copy(rot).invert();
      up.set(0, 1, 0).applyQuaternion(rot.copy(deckRotation).invert());
      const drop = fit.drop * pose.crouch;
      seat.position.y -= drop;
      trunk.rotateX(-fit.bend * pose.crouch);
      // A biped shifts its weight over the hips instead of pitching its
      // whole upper body down the slope.
      if (rig === 'gravel' || rig === 'bramble') {
        trunk.rotateX(-incline * 0.65);
        trunk.rotateY(-bank * 0.6);
      }
      for (const { pad, end, solve, bend, baseline } of legs) {
        const diff = groundDelta(pose, deck, pad, offset);
        const swing = Math.max(0, local.y + drop - baseline);
        const correction =
          drop + Math.max(-0.13, Math.min(0.13, diff)) * (1 - Math.min(1, swing / 0.115));
        if (Math.abs(correction) < 0.0001) continue;
        end.getWorldPosition(point).addScaledVector(up, correction);
        end.getWorldQuaternion(rot);
        pole.copy(bend).applyQuaternion(scene.getWorldQuaternion(parent));
        solve(point, pole, 1);
        end.parent?.getWorldQuaternion(parent);
        end.quaternion.copy(parent.invert()).multiply(rot);
      }
      let inherited = 0;
      for (const bone of tail) {
        const diff = groundDelta(pose, deck, bone, offset);
        // Cobra coils are siblings. Crocodile links inherit every upstream
        // correction, so apply only the remaining height at each link.
        const rise = Math.max(
          -0.09,
          Math.min(0.09, diff + (rig === 'silt' ? drop * 0.8 : 0) - inherited),
        );
        if (rig === 'silt') inherited += rise;
        bone.parent?.getWorldQuaternion(parent);
        bone.position.addScaledVector(point.copy(up).applyQuaternion(parent.invert()), rise);
      }
    },
  };
}
