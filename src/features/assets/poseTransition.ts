import { Bone, type Object3D } from 'three';

function snapshot(bone: Bone) {
  const { position, quaternion, scale } = bone;
  return { position: position.clone(), quaternion: quaternion.clone(), scale: scale.clone() };
}

/** Short handoffs between independent animation clocks, including interrupted fades. */
export function poseTransition(root: Object3D) {
  type Pose = ReturnType<typeof snapshot>;
  const joints: { bone: Bone; from: Pose; sampled: Pose }[] = [];
  root.traverse((bone) => {
    if (bone instanceof Bone) joints.push({ bone, from: snapshot(bone), sampled: snapshot(bone) });
  });
  let elapsed = 0;
  let duration = 0;
  let mixed = false;

  function copy(to: Pose, from: Pose) {
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    to.scale.copy(from.scale);
  }

  return {
    // Capture the visible pose before undoing the previous frame's corrections.
    start(seconds: number) {
      for (const { bone, from } of joints) copy(from, bone);
      duration = seconds;
      elapsed = 0;
    },
    restore() {
      // Three can skip writes for unchanged tracks. Always restore the clean
      // mixer result before sampling again, even when the clock is paused.
      if (!mixed) return;
      for (const { bone, sampled } of joints) copy(bone, sampled);
      mixed = false;
    },
    apply(dt: number) {
      if (elapsed >= duration) return;
      elapsed += dt;
      if (elapsed >= duration) return;
      const t = elapsed / duration;
      const old = 1 - t * t * (3 - 2 * t);
      for (const { bone, from, sampled } of joints) {
        copy(sampled, bone);
        bone.position.lerp(from.position, old);
        bone.quaternion.slerp(from.quaternion, old);
        bone.scale.lerp(from.scale, old);
      }
      mixed = true;
    },
  };
}
