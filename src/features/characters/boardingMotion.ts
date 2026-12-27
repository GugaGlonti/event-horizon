import type { Object3D } from 'three';
import type { AccessPose } from '@/engine/characters/peregrineBoarding';

// Add follow-through to the pilot's own rig. Restore the exact input from
// the mixer even on a paused frame, when Three skips unchanged tracks.
export function boardingMotion(scene: Object3D) {
  function joint(name: string) {
    const bone = scene.getObjectByName(name);
    if (!bone) throw new Error(`Missing boarding joint ${name}`);
    const rest = bone.quaternion.clone();
    return {
      restore() {
        bone.quaternion.copy(rest);
      },
      tilt(pitch: number, yaw = 0, roll = 0) {
        rest.copy(bone.quaternion);
        bone.rotateX(pitch);
        bone.rotateZ(yaw);
        bone.rotateY(roll);
      },
    };
  }
  const head = joint('Head');
  const ears = [joint('EarL'), joint('EarR')] as const;
  const tail = [joint('Tail0'), joint('Tail1'), joint('Tail2')] as const;
  const chest = joint('Chest');
  let active = false;
  return {
    restore() {
      if (!active) return;
      head.restore();
      chest.restore();
      for (const ear of ears) ear.restore();
      for (const segment of tail) segment.restore();
      active = false;
    },
    apply(pose: AccessPose) {
      if (pose.controls === 1) return;
      active = true;
      const { time, gaze, coil, incline } = pose;
      const flight = Math.min(1, pose.flight);
      const suspended = Math.sin(Math.PI * flight);
      const impact = Math.sin(Math.PI * Math.max(0, pose.flight - 1));
      const lead = Math.tanh(pose.turn / 5) * (1 - pose.controls);
      // Look ahead of a pivot, keep sight of the landing while the body
      // pitches, then nod on impact. The ears and tail lag the chest.
      head.tilt(gaze - 0.62 * incline + 0.13 * coil - 0.14 * impact, 0.32 * lead, 0.08 * lead);
      chest.tilt(-0.09 * coil - 0.07 * impact, 0.1 * lead);
      const flick = Math.sin(time * 21) * gaze;
      ears[0].tilt(0.21 * coil + 0.24 * impact + 0.46 * flick, -0.13 * suspended);
      ears[1].tilt(0.18 * coil + 0.19 * impact - 0.27 * flick, 0.13 * suspended);
      for (let i = 0; i < tail.length; i++) {
        const wave = Math.sin(11 * time - i * 0.84);
        tail[i]?.tilt(
          (0.32 * coil - 0.28 * impact + 0.13 * wave * suspended) / (i + 1),
          -0.21 * lead + 0.12 * wave * (1 - pose.controls),
        );
      }
    },
  };
}
