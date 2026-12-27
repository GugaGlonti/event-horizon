import { type AnimationClip, AnimationMixer, type Object3D } from 'three';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import type { StructureRun } from '@/engine/stations/structureWalk';

export function furniturePose(root: Object3D, clips: AnimationClip[]) {
  const mixer = new AnimationMixer(root);
  function action(name: string) {
    const clip = clips.find((c) => c.name === name);
    if (!clip) throw Error(`Missing lab pose ${name}`);
    return mixer.clipAction(clip);
  }
  const sit = action('Sit'),
    idle = action('Idle'),
    blink = action('Blink');
  let current: StructureRun['services']['active'];
  let t = 0;
  const chest = root.getObjectByName('Spine'),
    head = root.getObjectByName('Head');
  const spineBase = chest?.quaternion.clone(),
    headBase = head?.quaternion.clone();
  function resetBend() {
    if (chest && spineBase) chest.quaternion.copy(spineBase);
    if (head && headBase) head.quaternion.copy(headBase);
  }
  return {
    apply(run: StructureRun, pose: WalkingPose, dt: number, reduced: boolean) {
      const active = run.services.active;
      // A paused or reduced-motion track can skip unchanged keyframes.
      // Undo the preceding procedural bend before sampling the clip again.
      if (current?.kind === 'sleep') resetBend();
      if (active !== current) {
        mixer.stopAllAction();
        current = active;
        t = 0;
      }
      if (!active) return;
      t += Math.min(0.1, dt);
      if (active.yaw !== undefined) pose.yaw = active.yaw;
      if (!active.pose) return;
      const f = reduced ? 1 : Math.min(1, t / 0.42);
      const blend = f * f * (3 - 2 * f);
      const [x, y, z] = active.target;
      pose.position.x += (x - pose.position.x) * blend;
      pose.position.y += (y - pose.position.y) * blend + 0.24 * Math.sin(Math.PI * blend);
      pose.position.z += (z - pose.position.z) * blend;
      if (active.kind === 'sleep') {
        idle.play().paused = true;
        idle.time = reduced ? 0 : t % idle.getClip().duration;
        blink.play().paused = true;
        blink.time = blink.getClip().duration * 0.5;
        mixer.update(0);
        pose.bank = 1.44 * blend;
        pose.position.x += 0.42 * Math.cos(pose.yaw) * blend;
        pose.position.z -= 0.42 * Math.sin(pose.yaw) * blend;
        pose.position.y += 0.21 * blend;
        if (chest) spineBase?.copy(chest.quaternion);
        if (head) headBase?.copy(head.quaternion);
        chest?.rotateY(0.34 * blend);
        head?.rotateY(0.25 * blend);
      } else {
        sit.play().paused = true;
        sit.time = blend * (sit.getClip().duration - 0.0001);
        mixer.update(0);
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}
