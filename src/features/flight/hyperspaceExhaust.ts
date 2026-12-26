import {
  entrySurge,
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import { jumpImpactAge, jumpKick } from '@/features/exploration/hyperspaceVisuals';
import type { JumpExhaustAppearance } from '@/features/spacecraft/shipEffects';

const transit = { power: 3.85, drive: 0.76, wake: 0.74, wakeLength: 12, sparks: 0.89 };

export function createJumpExhaustAppearance(): JumpExhaustAppearance {
  return {
    time: null,
    power: 0,
    speed: 0,
    tint: 0,
    white: 0,
    drive: 0,
    wake: 0,
    wakeLength: 0,
    wakeTailTint: 0,
    wakeTailWhite: 0,
    sparks: 1,
    burstAge: -1,
    burstSpread: 0,
  };
}

function departureTint(progress: number) {
  return 2 * smoothRamp(0.06, 0.75, progress);
}

/** Samples only the existing cinematic clock and cues, including arrival readiness holds. */
export function sampleJumpExhaust(
  jump: HyperspaceController,
  out: JumpExhaustAppearance,
  reducedMotion: boolean,
) {
  out.time = jump.busy ? jump.journeyElapsed : null;
  out.power = 0;
  out.speed = 0;
  out.tint = out.white = out.drive = out.wake = out.wakeLength = 0;
  out.wakeTailTint = out.wakeTailWhite = 0;
  out.sparks = 1;
  out.burstAge = -1;
  out.burstSpread = 0;
  if (!jump.busy) return;

  const progress = jump.progress;
  if (jump.phase === 'ALIGNMENT') {
    out.power = 0.12 + smoothRamp(0, 1, progress) * 0.08;
    out.sparks = 0.18;
  } else if (jump.phase === 'ACCELERATING') {
    const buildup = Math.min(1, progress / HYPERSPACE_ENTRY.tunnelStart);
    const cover = jump.coverage;
    const thrust = entrySurge(progress);
    const surge = (0.52 * buildup + 0.48 * thrust) * (1 - cover);
    out.drive = surge + cover * transit.drive;
    out.power = 0.2 + surge * 4.5 + cover * (transit.power - 0.2);
    out.speed = HYPERSPACE_MOTION.resumeSpeedMps * (surge + cover);
    out.tint = departureTint(progress);
    out.white = thrust;
    out.wake = surge * 0.94 + cover * transit.wake;
    out.wakeLength = 3.5 + surge * 16 + cover * (transit.wakeLength - 3.5);
    // Sample an earlier part of the ramp at the far end of the wake.
    const tailProgress = progress - surge * 0.16;
    out.wakeTailTint = departureTint(tailProgress);
    out.wakeTailWhite = entrySurge(tailProgress);
    out.sparks = 0.18 + surge * 1.4 + cover * (transit.sparks - 0.18);
    out.burstSpread = 0.48;
  } else {
    out.power = transit.power;
    out.speed = HYPERSPACE_MOTION.resumeSpeedMps;
    out.white = 1;
    out.drive = transit.drive;
    out.wake = transit.wake;
    out.wakeLength = transit.wakeLength;
    out.wakeTailWhite = 1;
    out.sparks = transit.sparks;
    if (jump.phase === 'EXITING' && jump.arrivalReady) {
      const reveal = smoothRamp(HYPERSPACE_EXIT.revealStart, HYPERSPACE_EXIT.revealEnd, progress);
      const braking = jumpImpactAge(jump);
      const flare = reducedMotion ? 0 : jumpKick(jump);
      const settle = smoothRamp(HYPERSPACE_EXIT.brakingStart, 1, progress);
      const wake = 0.65 * (1 - jump.brakeResponse) + 0.35 * (1 - settle);
      // The wake collapses first. Heat leaves the nozzle after the flare and travels aft.
      const peak = HYPERSPACE_EXIT.brakePeakSeconds;
      const heat =
        (1 - smoothRamp(peak, 0.72, braking) * 0.68) *
        (1 -
          smoothRamp(HYPERSPACE_EXIT.brakingStart + peak / HYPERSPACE_TIMING.EXITING, 1, progress));
      out.power = 1 + (transit.power - 1) * heat + flare * 0.83;
      out.drive = transit.drive * wake;
      out.white = heat;
      out.wake = (transit.wake + reveal * 0.13) * wake;
      out.wakeLength = 3.5 + (transit.wakeLength - 3.5 + reveal * 2.7) * wake;
      out.wakeTailWhite = heat + (1 - heat) * wake;
      out.sparks = 1 + (transit.sparks - 1) * heat + flare * 0.31;
      out.burstSpread = 1.55;
    }
  }
  if (reducedMotion) {
    out.wake = out.sparks = 0;
  } else if (out.burstSpread > 0) {
    // Let arrival embers outlast the bright exit beams while the first sparks land on braking.
    const age = jumpImpactAge(jump) / (jump.phase === 'EXITING' ? 1.2 : 0.34);
    if (age >= 0 && age < 1) out.burstAge = age;
  }
}
