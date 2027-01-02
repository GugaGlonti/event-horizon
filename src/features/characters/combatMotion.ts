import type { AnimationAction, AnimationClip, AnimationMixer } from 'three';
import type { BirdFlight } from '@/engine/characters/birdFlight';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import type { Awareness } from '@/engine/characters/groundEnemy';
import type { Grip } from '@/engine/characters/groundGrip';

// The grizzly's Idle sits down and its Run goes onto all fours. Both would
// take its forepaws away from the receiver. Its Walk is an upright gait.
export function combatClips(id: Grip) {
  switch (id) {
    case 'crowbar':
      return ['Idle', 'Walk', 'Run', 'Angry', 'Stressed', 'Takeoff', 'Fly', 'Land'];
    case 'cowl':
      return ['Coil', 'Slither', 'Hood', 'Stressed'];
    case 'gravel':
      return ['Serious', 'Walk', 'Angry', 'Stressed'];
    case 'silt':
      return ['Idle', 'Walk', 'Angry', 'Stressed'];
    case 'bramble':
      return ['Idle', 'Walk', 'Run', 'Grasp', 'Angry', 'Stressed'];
    default:
      return ['Idle', 'Walk', 'Run', 'Angry', 'Stressed'];
  }
}
// Metres swept by a planted pad across the authored cycle. Integrate
// distance continuously so changing gait never restarts the contact phase.
const cycles: Record<Grip, readonly [number, number]> = {
  pilot: [0.54, 1.44],
  latch: [0.6, 1.58],
  inkwell: [0.6, 1.85],
  gravel: [0.72, 0.72],
  bramble: [0.43, 0.81],
  crowbar: [0.28, 0.38],
  silt: [0.39, 0.39],
  cowl: [0.46, 0.46],
};
const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function combatMotion(mixer: AnimationMixer, clips: AnimationClip[], id: Grip) {
  const names = combatClips(id);
  const actions: AnimationAction[] = clips
    .filter((c) => names.includes(c.name))
    .map((clip) => {
      const action = mixer.clipAction(clip).play();
      action.paused = true;
      return action;
    });
  // Draw the hocks back during cruise, then reach forward before touchdown.
  // Restore the authored joint rotations before Three evaluates another pose.
  const root = mixer.getRoot();
  const hips =
    id === 'crowbar' && 'getObjectByName' in root
      ? ['HipL', 'HipR'].flatMap((name) => {
          const joint = root.getObjectByName(name);
          return joint ? [{ joint, base: joint.quaternion.clone() }] : [];
        })
      : [];
  const hasRun = names.includes('Run');
  const [walkLength, runLength] = cycles[id];
  let gait = 0;
  let last = -1,
    focus = 0,
    stride = 0,
    flinch = 0,
    run = 0;
  return (
    pose: WalkingPose,
    gun: GroundArsenal,
    state: Awareness,
    hurt: number,
    reduced: boolean,
    flight?: BirdFlight,
  ) => {
    const dt = last < 0 || last > gun.time ? 1 : Math.min(0.25, gun.time - last);
    last = gun.time;
    const blend = 1 - Math.exp(-dt * 17);
    const lift = flight?.active
      ? clamp(
          flight.phase === 'Takeoff'
            ? flight.clipProgress * 8
            : flight.phase === 'Land'
              ? (1 - flight.clipProgress) * 8
              : 1,
        )
      : 0;
    const wing = lift * lift * (3 - 2 * lift);
    const moving = clamp(pose.speed / 0.56);
    stride += (moving - stride) * blend;
    run += ((hasRun ? clamp((pose.speed - 1.6) / 1.2) : 0) - run) * blend;
    focus += (Number(state === 'Engage' || state === 'Cover') - focus) * blend;
    flinch +=
      ((hurt >= 0 && hurt < 0.24 && !reduced ? 0.55 * (1 - hurt / 0.24) : 0) - flinch) *
      (1 - Math.exp(-dt * 36));
    const hold = id === 'bramble' && gun.active !== 'melee' ? gun.gripWeight * 0.23 : 0;
    const rest = 1 - stride;
    const alert = rest * focus * (id === 'cowl' ? 0.95 : 0.48);
    if (!flight?.active) {
      const metres = (pose.speed * Math.min(0.1, dt)) / Math.cos(pose.incline);
      const step = walkLength + (runLength - walkLength) * run;
      gait = (gait + 1 + (metres * (pose.strideForward < -0.4 ? -1 : 1)) / step) % 1;
    }
    for (const action of actions) {
      const clip = action.getClip(),
        name = clip.name;
      if (name === 'Takeoff' || name === 'Fly' || name === 'Land') {
        action.weight = name === flight?.phase ? wing : 0;
        action.time = (flight?.clipProgress ?? 0) * clip.duration;
        continue;
      }
      const movingClip = name === 'Walk' || name === 'Slither' || name === 'Run';
      const weight = movingClip
        ? stride * (name === 'Run' ? run : 1 - run)
        : name === 'Angry' || name === 'Hood'
          ? alert
          : rest - alert;
      action.weight =
        name === 'Stressed'
          ? flinch
          : (1 - flinch) * (name === 'Grasp' ? hold : weight * (1 - hold));
      action.weight *= 1 - wing;
      action.time = movingClip
        ? (gait % 1) * clip.duration
        : name === 'Grasp'
          ? 0.48 * clip.duration
          : name === 'Hood'
            ? (0.46 + 0.045 * Math.sin(gun.time * 2)) * clip.duration
            : name === 'Coil'
              ? (gun.time * 0.45) % clip.duration
              : gun.time % clip.duration;
    }
    for (const { joint, base } of hips) joint.quaternion.copy(base);
    mixer.update(0);
    const tuck = clamp(pose.airborneHeight / 1.45);
    for (const { joint, base } of hips) {
      base.copy(joint.quaternion);
      joint.rotateX(-0.74 * tuck * tuck * (3 - 2 * tuck));
    }
  };
}
