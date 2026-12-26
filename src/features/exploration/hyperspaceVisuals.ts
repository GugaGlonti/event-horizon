import {
  entrySurge,
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';

const EXPOSURE_EXPONENT = 4;

/** Complementary opacities for the lane map and the returning flight instruments. */
export function arrivalInstrumentBlend(progress: number) {
  return smoothRamp(HYPERSPACE_EXIT.instrumentReturn, 1, progress);
}

function crossingGrowth(jump: HyperspaceController) {
  return smoothRamp(
    HYPERSPACE_ENTRY.stretchStart,
    HYPERSPACE_ENTRY.flashPeak,
    jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING,
  );
}

/** Keep thin, short trails through charge. Reserve the fastest growth for the lunge. */
export function jumpStretch(jump: HyperspaceController) {
  // Keep the reveal identical, then collapse most of the trail on braking.
  if (jump.phase === 'EXITING') return 0.4 * crossingGrowth(jump) + 0.6 * (1 - jump.brakeResponse);
  const progress = jump.crossingTime / HYPERSPACE_TIMING.ACCELERATING;
  const extension = smoothRamp(0.8 / HYPERSPACE_TIMING.ACCELERATING, 0.9, progress);
  return 0.4 * crossingGrowth(jump) + 0.32 * extension + 0.28 * entrySurge(progress);
}

export function jumpKick(jump: HyperspaceController) {
  const age = jumpImpactAge(jump);
  if (age < 0) return 0;
  if (jump.phase === 'EXITING') {
    const peak = HYPERSPACE_EXIT.brakePeakSeconds;
    return 0.75 * smoothRamp(0, peak, age) * (1 - smoothRamp(peak, 0.62, age));
  }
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

/** Brightness surges later than stretch, with a soft white peak and exactly reversed exit. */
export function jumpExposure(jump: HyperspaceController, reduced = false) {
  if (reduced) return 0;
  const time = jump.crossingTime;
  const peak = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.flashPeak;
  return (
    crossingGrowth(jump) ** EXPOSURE_EXPONENT *
    (1 - smoothRamp(peak, HYPERSPACE_TIMING.EXITING, time))
  );
}

/** Additive trails overlap heavily at full extension. Keep their cores distinct through thrust. */
export function jumpBeamBloom(jump: HyperspaceController, reduced = false) {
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
  if (jump.phase === 'EXITING') return -0.46 * jumpKick(jump);
  const pullback =
    jump.phase === 'ACCELERATING'
      ? 0.3 *
        smoothRamp(HYPERSPACE_ENTRY.ignitionStart, HYPERSPACE_ENTRY.impactStart, jump.progress) *
        (1 - smoothRamp(0.24, 0.9, age))
      : 0;
  if (age < 0) return pullback;
  return pullback + Math.sin(age * 23) * Math.exp(-age * 9) * (1 - smoothRamp(0.3, 0.65, age));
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

/** Short groups of velocity impulses excite the ship's restoring and airframe motion. */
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
  const age = jump.elapsed - cell * interval - start;
  if (age <= 0 || age >= 1) return;

  const spacing = 0.16 + (noiseCell(cell, seed + 389) + 1) * 0.02;
  const envelope =
    smoothRamp(0.35, 0.75, jump.elapsed) *
    (1 - smoothRamp(0.87, 1, age)) *
    (1 - smoothRamp(0.88, 1, jump.progress));
  const strength = envelope * (0.98 + (noiseCell(cell, seed + 451) + 1) * 0.1);
  let displacement = 0;
  for (let hit = 0; hit < 3; hit++) {
    const time = age - hit * spacing;
    if (time <= 0) break;
    const impulse = strength * (1 - hit * 0.16);
    // Underdamped displacement after a velocity impulse: (Δv / ωd) e^(-γt) sin(ωd t).
    displacement += impulse * 0.9 * Math.exp(-5.4 * time) * Math.sin(18 * time);
    out.rattle += impulse * 0.65 * Math.exp(-22 * time) * Math.sin(66 * time);
    const rumbleAge = time / 0.035;
    out.impact += impulse * 0.62 * rumbleAge * Math.exp(1 - rumbleAge);
  }
  const direction = noiseCell(cell, seed + 719) < 0 ? -1 : 1;
  out.sway = displacement * direction;
  out.heave = displacement * noiseCell(cell, seed + 997) * 0.8;
  out.bank = out.sway * 0.85 + out.rattle * 0.15;
}
