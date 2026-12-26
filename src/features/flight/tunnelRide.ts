import { type HyperspaceController, smoothRamp } from '@/engine/navigation/HyperspaceController';
import type { ChartCourseSample, ChartRoute } from '@/features/exploration/hyperspaceLane';
import { tunnelSteering } from '@/features/exploration/hyperspaceTunnelMotion';
import {
  createJumpTurbulenceSample,
  sampleJumpTurbulence,
} from '@/features/exploration/hyperspaceVisuals';

export function createRideSample() {
  return { x: 0, y: 0, pitch: 0, yaw: 0, roll: 0, turn: 0, gust: createJumpTurbulenceSample() };
}

/** Camera and hull sample the same local path. Delaying the camera in journey time keeps
 * the lag independent of frame rate, including pauses and switching views mid-turn. */
export function sampleRide(
  jump: HyperspaceController,
  course: ChartRoute | null,
  point: ChartCourseSample,
  out: ReturnType<typeof createRideSample>,
  reduced: boolean,
  delay = 0,
) {
  sampleJumpTurbulence(jump, out.gust, reduced, delay);
  out.x = out.y = out.pitch = out.yaw = out.roll = out.turn = 0;
  if (reduced || jump.phase !== 'HYPERSPACE') return;
  const duration = jump.duration('HYPERSPACE');
  const t = jump.elapsed - delay;
  // Leave time for the trailing camera to catch up before the destination handoff.
  const weight = smoothRamp(0.18, 1.24, t) * smoothRamp(0.45, 1.75, duration - t);
  if (!weight) return;

  // Average the approaching bend over a short interval. Even a tight chart corner
  // should take time to roll into and out of.
  let bend = 0;
  if (course) {
    for (let i = -4; i <= 4; i++) {
      const p = Math.max(0, Math.min(1, (t + i * 0.13) / duration));
      bend += (5 - Math.abs(i)) * tunnelSteering(course, p, point);
    }
    bend /= 25;
  }

  // A short hop gets one broad carve. Longer routes flow through successive banks
  // at a similar speed. The nose leads the displacement and the wings lead the nose.
  const side = (jump.variation & 1) === 0 ? -1 : 1;
  const phase = t * (1.04 + 0.14 * Math.sin(jump.variation)) + 0.22 * Math.sin(t * 0.84) - 0.48;
  const rise = phase * 0.76 - 0.52;
  const { sway, heave, bank } = out.gust;
  out.turn = weight * bend;
  out.x = weight * (side * 2.45 * Math.sin(phase) + 1.2 * bend) + 0.8 * sway;
  out.y = weight * (0.92 * Math.sin(rise) - 0.45 * bend * bend) + 0.65 * heave;
  out.yaw = -weight * (0.29 * bend + side * 0.115 * Math.cos(phase)) - 0.045 * sway;
  out.pitch = weight * 0.066 * Math.cos(rise) + 0.045 * heave;
  out.roll = -weight * (0.41 * bend + side * 0.29 * Math.cos(phase + 0.2)) - 0.13 * bank;
}
