import { type AnimationAction, type AnimationClip, AnimationMixer, type Object3D } from 'three';
import { poseTransition } from './poseTransition';

const fadeSeconds = 0.18;
const gait = (name: string) =>
  name === 'Walk' || name === 'Run' || name === 'Trot' || name === 'Canter' || name === 'Sprint';

// One inspection mixer per mounted character. Gameplay owns its own trajectory clocks.
export function characterPlayback(root: Object3D, bear = false) {
  const mixer = new AnimationMixer(root);
  const blend = poseTransition(root);
  let action: AnimationAction | undefined;
  let previousGait: AnimationAction | undefined;
  let duration = fadeSeconds;
  let elapsed = duration;
  let phase = 0;
  return {
    sample(
      clip: AnimationClip,
      dt: number,
      playing: boolean,
      cycleSeconds?: number,
      seek?: (phase: number) => number,
    ) {
      if (!action || clip !== action.getClip()) {
        const last = action?.getClip().name;
        // A bear's upright walk and four-paw gallop have different supports.
        // Give the shoulders time to lower instead of matching opposite poses.
        const matching = !bear && playing && last && gait(last) && gait(clip.name);
        const reverse =
          (last === 'Sit' && clip.name === 'Stand') || (last === 'Stand' && clip.name === 'Sit');
        // Keep both strides moving together. If another clip interrupts a
        // fade, start from the mixed skeleton that the viewer can see.
        previousGait = matching && elapsed >= duration ? action : undefined;
        const changeStance =
          bear &&
          [last, clip.name].some((name) => name === 'Idle' || name === 'Run' || name === 'Study');
        duration = changeStance ? 0.42 : fadeSeconds;
        elapsed = playing && action ? 0 : duration;
        blend.start(previousGait || !playing || !action ? 0 : duration);
        blend.restore();
        mixer.stopAllAction();
        previousGait?.play();
        phase = !playing ? 0 : reverse ? 1 - phase : matching ? phase : 0;
        action = mixer.clipAction(clip).play();
      }
      if (playing) {
        phase += dt / (cycleSeconds ?? clip.duration);
        const once =
          clip.name === 'Sit' ||
          clip.name === 'Stand' ||
          clip.name === 'Stop' ||
          clip.name === 'Takeoff' ||
          clip.name === 'Land';
        phase = once ? Math.min(1, phase) : phase % 1;
      }
      const requested = seek?.(phase) ?? phase;
      const delta = requested !== phase ? duration : playing ? dt : 0;
      phase = requested;
      elapsed = Math.min(duration, elapsed + delta);
      blend.restore();
      action.time = phase * clip.duration;
      action.weight = 1;
      if (previousGait) {
        const t = elapsed / duration;
        action.weight = t * t * (3 - 2 * t);
        previousGait.weight = 1 - action.weight;
        previousGait.time = phase * previousGait.getClip().duration;
        if (t === 1) {
          previousGait.stop();
          previousGait = undefined;
        }
      }
      mixer.update(0);
      blend.apply(delta);
    },
    dispose() {
      blend.restore();
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}
