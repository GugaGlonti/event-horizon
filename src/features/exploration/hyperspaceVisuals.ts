import {
  entrySurge,
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import { bankAngle, bankCrest, tunnelTime } from './hyperspaceLighting';

const EXPOSURE_EXPONENT = 4;

function crossingGrowth(jump: HyperspaceController) {
  return smoothRamp(
    HYPERSPACE_ENTRY.stretchStart,
    HYPERSPACE_ENTRY.flashPeak,
    jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING,
  );
}

/** Keep thin, short trails through charge. Reserve the fastest growth for the lunge. */
export function jumpStretch(jump: HyperspaceController) {
  const progress = jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING;
  const extension = smoothRamp(0.8 / HYPERSPACE_TIMING.ACCELERATING, 0.9, progress);
  return 0.4 * crossingGrowth(jump) + 0.32 * extension + 0.28 * entrySurge(progress);
}

export function jumpKick(jump: HyperspaceController) {
  const age = jumpImpactAge(jump);
  if (age < 0) return 0;
  if (jump.phase === 'EXITING')
    return 0.75 * smoothRamp(0, 0.1, age) * (1 - smoothRamp(0.12, 0.65, age));
  // Hold through the strongest part of the recorded strike, then settle before whiteout.
  return smoothRamp(0, 0.14, age) * (1 - smoothRamp(0.24, 0.9, age));
}

/** Exchange beams and clouds only beneath the white peaks; no star beams remain in the tunnel. */
export function jumpStarVisibility(jump: HyperspaceController) {
  return (
    1 -
    smoothRamp(HYPERSPACE_ENTRY.beamsFade, 1, jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING)
  );
}

/** Foreground exposure surges later than stretch, with a soft white peak and exactly reversed exit. */
export function jumpExposure(jump: HyperspaceController, reduced = false) {
  if (reduced) return 0;
  const time = jump.crossingTime;
  const peak = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.flashPeak;
  return (
    crossingGrowth(jump) ** EXPOSURE_EXPONENT *
    (1 - smoothRamp(peak, HYPERSPACE_TIMING.EXITING, time))
  );
}

/** Delay only the broadening near whiteout so bright rays remain distinct through thrust. */
export function jumpBeamWidening(jump: HyperspaceController, reduced = false) {
  return jumpExposure(jump, reduced) ** 6;
}

/** Full-scene scatter closes only the remaining gaps near the thick beams' white peak. */
export function jumpFlash(jump: HyperspaceController, reduced = false) {
  return smoothRamp(0.9, 1, jumpExposure(jump, reduced));
}

/** One impulse drives the lens, recoil, exhaust sparks and audio. */
export function jumpImpactAge(jump: HyperspaceController) {
  if (jump.phase === 'ACCELERATING')
    return jump.elapsed - HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart;
  if (jump.phase === 'HYPERSPACE')
    return jump.elapsed + HYPERSPACE_TIMING.ACCELERATING * (1 - HYPERSPACE_ENTRY.impactStart);
  if (jump.phase === 'EXITING')
    return jump.elapsed - HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;
  return -1;
}

/** Ease the camera back at ignition, then give it a short damped recoil on thrust. */
export function jumpRecoil(jump: HyperspaceController) {
  const age = jumpImpactAge(jump);
  const pullback =
    jump.phase === 'ACCELERATING'
      ? 0.3 *
        smoothRamp(HYPERSPACE_ENTRY.ignitionStart, HYPERSPACE_ENTRY.impactStart, jump.progress) *
        (1 - smoothRamp(0.24, 0.9, age))
      : 0;
  if (age < 0) return pullback;
  return (
    pullback +
    Math.sin(age * 23) *
      Math.exp(-age * 9) *
      (1 - smoothRamp(0.3, 0.65, age)) *
      (jump.phase === 'EXITING' ? -0.65 : 1)
  );
}

export function jumpRattle(jump: HyperspaceController) {
  const age = jumpImpactAge(jump);
  if (age < 0) return 0;
  const envelope = Math.exp(-age * 18) * (1 - Math.exp(-age * 60));
  return (
    (Math.sin(age * 71) + Math.sin(age * 137) * 0.45) * envelope * (1 - smoothRamp(0.3, 0.65, age))
  );
}

export function createJumpTurbulenceSample() {
  return { sway: 0, heave: 0, bank: 0, impact: 0 };
}

/** The lit wing dips first. Displacement follows the passing crest, then settles with a
 * smaller countersteer. Sampling the same field at earlier times avoids a physics integrator. */
export function sampleJumpTurbulence(
  jump: HyperspaceController,
  out: ReturnType<typeof createJumpTurbulenceSample>,
  reduced = false,
  delay = 0,
) {
  out.sway = out.heave = out.bank = out.impact = 0;
  if (reduced || jump.phase !== 'HYPERSPACE') return;
  const age = jump.elapsed - delay;
  const remaining = jump.duration('HYPERSPACE') - age;
  const envelope = smoothRamp(0.35, 1, age) * smoothRamp(0.45, 1.55, remaining);
  if (!envelope) return;

  const time = tunnelTime(jump) - delay;
  const crest = bankCrest(time);
  const direction = bankAngle(time - 0.22);
  const push = bankCrest(time - 0.22);
  const recovery = bankCrest(time - 0.68);
  const pressure = envelope * (push - 0.32 * recovery);
  out.sway = -Math.cos(direction) * pressure;
  out.heave = -Math.sin(direction) * pressure;
  out.bank = Math.cos(direction) * envelope * (crest - 0.52 * recovery);
  out.impact = 0.65 * envelope * crest;
}
