import {
  entrySurge,
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import { MAX_SUBLIGHT_THROTTLE } from '@/engine/simulation/config';
import { jumpImpactAge } from '@/features/exploration/hyperspaceVisuals';
import {
  type EngineAppearance,
  type JumpExhaustAppearance,
  sampleContinuousExhaust,
} from '@/features/spacecraft/shipEffects';

type WakePose = Readonly<{ x: number; y: number; yaw: number; pitch: number }>;

const transit = { power: 3.85, drive: 0.76, wake: 0.74, wakeLength: 12, sparks: 0.89 };

export function createJumpExhaustAppearance(): JumpExhaustAppearance {
  return {
    time: null,
    timeOffset: 0,
    power: 0,
    speed: 0,
    tint: 0,
    white: 0,
    drive: 0,
    trailStrength: 1,
    wake: 0,
    wakeLength: 0,
    wakeBendX: 0,
    wakeBendY: 0,
    wakeTailTint: 0,
    wakeTailWhite: 0,
    sparks: 1,
    burstAge: -1,
    burstSpread: 0,
  };
}

const idle = { power: 0, speed: 0, tint: 0 };

function departureTint(progress: number, tint: number) {
  return tint + (2 - tint) * smoothRamp(0.06, 0.75, progress);
}

/** Samples only the existing cinematic clock and cues, including arrival readiness holds. */
export function sampleJumpExhaust(
  jump: HyperspaceController,
  out: JumpExhaustAppearance,
  reducedMotion: boolean,
  initial: Readonly<EngineAppearance> = idle,
  speed = initial.speed,
  startTime = 0,
  path?: { ride: WakePose; follow: WakePose },
  resumeSpeed: number = HYPERSPACE_MOTION.resumeSpeedMps,
  resumePower = 1,
) {
  out.time = jump.busy ? startTime + jump.journeyElapsed : null;
  out.power = 0;
  out.speed = 0;
  out.trailStrength = !jump.busy || jump.phase === 'ALIGNMENT' ? 1 : 0;
  out.tint = out.white = out.drive = out.wake = out.wakeLength = 0;
  out.wakeBendX = out.wakeBendY = 0;
  out.wakeTailTint = out.wakeTailWhite = 0;
  out.sparks = 1;
  out.burstAge = -1;
  out.burstSpread = 0;
  if (!jump.busy) return;

  const progress = jump.progress;
  const loaded = Math.max(1.18, initial.power + 0.24);
  if (jump.phase === 'ALIGNMENT') {
    const load = jump.alignmentLoad;
    out.power = initial.power + (loaded - initial.power) * load;
    out.speed = speed;
    out.tint = initial.tint;
  } else if (jump.phase === 'ACCELERATING') {
    const buildup = Math.min(1, progress / HYPERSPACE_ENTRY.tunnelStart);
    const cover = jump.coverage;
    const thrust = entrySurge(progress);
    const charge = 0.52 * buildup + 0.48 * thrust;
    const surge = charge * (1 - cover);
    out.drive = surge + cover * transit.drive;
    out.power = loaded + surge * (4.7 - loaded) + cover * (transit.power - loaded);
    // At low speeds even a small fraction of cruise stretches the plume sharply.
    const handoff = smoothRamp(0, HYPERSPACE_TIMING.overlapSeconds, jump.elapsed);
    const delta = resumeSpeed - speed;
    out.speed = speed + Math.max(0, delta) * surge * handoff + delta * cover;
    out.tint = departureTint(progress, initial.tint);
    out.white = thrust;
    // Crossfade while still following the turn. Once the straight run starts,
    // the ship can outpace even the boost-speed world particle sampler.
    out.trailStrength = 1 - handoff;
    const stretch = (charge + (1 - charge) * 0.82 * handoff) * (1 - cover);
    // Match the brightness of the colored contrail until the white ignition surge.
    const gain = 0.94 + 0.42 * handoff * (1 - thrust);
    out.wake = stretch * gain + cover * transit.wake;
    out.wakeLength = 3.5 + stretch * 16 + cover * (transit.wakeLength - 3.5);
    // Sample an earlier part of the ramp at the far end of the wake.
    const tailProgress = progress - surge * 0.16;
    out.wakeTailTint = departureTint(tailProgress, initial.tint);
    out.wakeTailWhite = entrySurge(tailProgress);
    out.sparks = 1 + surge * 0.58 + cover * (transit.sparks - 1);
    out.burstSpread = 0.48;
  } else {
    // Keep the fitted cruise color under the white core throughout transit and cooling.
    sampleContinuousExhaust(
      out,
      resumePower,
      resumeSpeed,
      resumeSpeed / MAX_SUBLIGHT_THROTTLE,
      resumeSpeed,
    );
    const cruisePower = out.power;
    out.wakeTailTint = out.tint;
    out.power = transit.power;
    out.white = 1;
    out.drive = transit.drive;
    out.wake = transit.wake;
    out.wakeLength = transit.wakeLength;
    out.wakeTailWhite = 1;
    out.sparks = transit.sparks;
    if (jump.phase === 'HYPERSPACE' && !reducedMotion && path) {
      // Keep the nozzle tangent intact and bend the tail toward the earlier flight path.
      const { ride, follow } = path;
      out.wakeBendX = (follow.x - ride.x) * 0.55 + (follow.yaw - ride.yaw) * 6;
      out.wakeBendY = (follow.y - ride.y) * 0.55 - (follow.pitch - ride.pitch) * 6;
    }
    if (jump.phase === 'EXITING' && jump.arrivalReady) {
      const reveal = smoothRamp(HYPERSPACE_EXIT.revealStart, HYPERSPACE_EXIT.revealEnd, progress);
      const cool = smoothRamp(HYPERSPACE_EXIT.brakingStart + 0.1, HYPERSPACE_EXIT.settle, progress);
      const braking = jumpImpactAge(jump);
      const flare = smoothRamp(0, 0.08, braking) * (1 - smoothRamp(0.13, 0.6, braking));
      out.power = (transit.power + flare * 0.62) * (1 - cool) + cruisePower * cool;
      out.drive = transit.drive * (1 - cool);
      out.white = 1 - cool;
      // Only the final second of the braking path is slow enough for world-space
      // particles. Let them take over while the ship-local wake is still long.
      const remaining = HYPERSPACE_TIMING.EXITING - jump.elapsed;
      out.trailStrength = 1 - smoothRamp(0.08, 1.1, remaining);
      out.wake = (transit.wake + reveal * 0.13) * (1 - out.trailStrength);
      out.wakeLength = transit.wakeLength + reveal * 2.7;
      out.wakeTailWhite =
        1 -
        smoothRamp(
          HYPERSPACE_EXIT.brakingStart + 0.1,
          HYPERSPACE_EXIT.settle,
          progress - 0.06 * (1 - cool),
        );
      out.sparks = (transit.sparks + flare * 0.23) * (1 - cool) + cool;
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
