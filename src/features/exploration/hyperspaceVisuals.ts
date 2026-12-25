import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';

const BEAM_BRIGHTNESS_EXPONENT = 4;

function crossingGrowth(jump: HyperspaceController) {
  return smoothRamp(
    HYPERSPACE_ENTRY.stretchStart,
    HYPERSPACE_ENTRY.flashPeak,
    jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING,
  );
}

/** Immediate extension at acceleration onset, easing to full length with a mirrored exit. */
export function jumpStretch(jump: HyperspaceController) {
  const progress = Math.max(0, Math.min(1, jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING));
  return 1 - (1 - progress) ** 4;
}

export function jumpKick(jump: HyperspaceController) {
  const age = jumpImpactAge(jump);
  if (age < 0) return 0;
  return (
    smoothRamp(0, 0.1, age) *
    (1 - smoothRamp(0.12, 0.65, age)) *
    (jump.phase === 'EXITING' ? 0.75 : 1)
  );
}

/** Exchange beams and clouds only beneath the white peaks; no star beams remain in the tunnel. */
export function jumpStarVisibility(jump: HyperspaceController) {
  return (
    1 -
    smoothRamp(HYPERSPACE_ENTRY.beamsFade, 1, jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING)
  );
}

/** Brightness surges later than stretch, with a soft white peak and exactly reversed exit. */
export function jumpExposure(jump: HyperspaceController, reduced = false) {
  if (reduced) return 0;
  const time = jump.crossingTime;
  const peak = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.flashPeak;
  return (
    crossingGrowth(jump) ** BEAM_BRIGHTNESS_EXPONENT *
    (1 - smoothRamp(peak, HYPERSPACE_TIMING.EXITING, time))
  );
}

/** Full-scene scatter closes only the remaining gaps near the thick beams' white peak. */
export function jumpFlash(jump: HyperspaceController, reduced = false) {
  return smoothRamp(0.9, 1, jumpExposure(jump, reduced));
}

/** One crossing impulse drives the lens, recoil and audio; entry decay carries into the tunnel. */
export function jumpImpactAge(jump: HyperspaceController) {
  if (jump.phase === 'ACCELERATING')
    return jump.elapsed - HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart;
  if (jump.phase === 'HYPERSPACE')
    return jump.elapsed + HYPERSPACE_TIMING.ACCELERATING * (1 - HYPERSPACE_ENTRY.impactStart);
  if (jump.phase === 'EXITING')
    return jump.elapsed - HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;
  return -1;
}

/** A short damped recoil carries continuously through ignition into the corridor. */
export function jumpRecoil(jump: HyperspaceController) {
  const age = jumpImpactAge(jump);
  if (age < 0) return 0;
  return (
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

function noiseCell(cell: number, seed: number) {
  let n = Math.imul(cell + seed, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 2147483647.5 - 1;
}

export function createJumpTurbulenceSample() {
  return { sway: 0, heave: 0, bank: 0, rattle: 0, impact: 0 };
}

/** A gust pushes the ship off course, followed by countersteer and a smaller settling recoil. */
export function sampleJumpTurbulence(
  jump: HyperspaceController,
  out: ReturnType<typeof createJumpTurbulenceSample>,
  reduced = false,
) {
  out.sway = out.heave = out.bank = out.rattle = out.impact = 0;
  if (reduced || jump.phase !== 'HYPERSPACE') return;
  const interval = 3.55;
  const cell = Math.floor(jump.elapsed / interval);
  const seed = jump.variation;
  const start = 0.6 + (noiseCell(cell, seed + 193) + 1) * 0.38;
  const duration = 0.82 + (noiseCell(cell, seed + 389) + 1) * 0.14;
  const age = jump.elapsed - cell * interval - start;
  if (age <= 0 || age >= duration) return;
  const envelope = smoothRamp(0.35, 0.75, jump.elapsed) * (1 - smoothRamp(0.88, 1, jump.progress));
  const t = age / duration;
  const gust = smoothRamp(0, 0.08, t) * (1 - smoothRamp(0.1, 0.28, t));
  const countersteer = smoothRamp(0.18, 0.38, t) * (1 - smoothRamp(0.45, 0.82, t));
  const settle = smoothRamp(0.52, 0.68, t) * (1 - smoothRamp(0.74, 1, t));
  const strength = envelope * (0.78 + (noiseCell(cell, seed + 451) + 1) * 0.11);
  const push = (gust - countersteer * 0.72 + settle * 0.18) * strength;
  const direction = noiseCell(cell, seed + 719) < 0 ? -1 : 1;
  const vibration = smoothRamp(0, 0.045, t) * (1 - smoothRamp(0.15, 0.72, t));
  out.rattle = (Math.sin(age * 76) * 0.66 + Math.sin(age * 131) * 0.34) * vibration * strength;
  out.sway = push * direction;
  out.heave = push * noiseCell(cell, seed + 997) * 0.8;
  out.bank = out.sway * 0.85 + out.rattle * 0.15;
  out.impact = (gust + countersteer * 0.42) * strength;
}
