import {
  type ChartCourseSample,
  type ChartRoute,
  sampleChartCourse,
} from '@/features/exploration/hyperspaceLane';

export interface TunnelMotionSample {
  flowTime: number;
  spinCos: number;
  spinSin: number;
}

export const TUNNEL_STORM = Object.freeze({
  cloudSpeed: 42,
  wispSpeed: 75,
  streamSpeed: 192,
  streakSpeed: 430,
  bankTurnsPerSecond: 0.2,
  spinRate: -1.76,
});
// Two projected chart samples describe the curve from the near wall to the eye.
const wallDepth = 28;
const farDepth = 97;
const chartUnitsPerDepth = 0.95;
const lateralScale = 0.42 / chartUnitsPerDepth;
const steeringLookAhead = farDepth * chartUnitsPerDepth * 0.8;

export function createTunnelCourseSample() {
  const point: ChartCourseSample = { x: 0, y: 0, heading: 0, segmentIndex: 0, parameter: 0 };
  return { wall: 0, throat: 0, point };
}

/** Anticipate the upcoming bend in the same tangent frame as the tunnel centerline. */
export function tunnelSteering(route: ChartRoute, progress: number, point: ChartCourseSample) {
  const distance = progress * route.distance;
  sampleChartCourse(route, distance, point);
  const { x, y, heading } = point;
  sampleChartCourse(route, distance + steeringLookAhead, point);
  const side = -(point.x - x) * Math.sin(heading) + (point.y - y) * Math.cos(heading);
  return side / Math.hypot(side, steeringLookAhead * 0.45);
}

/** Project the plotted course along the viewing direction into local tunnel slices. */
export function sampleTunnelCourse(
  route: ChartRoute | null,
  progress: number,
  reduced: boolean,
  out: ReturnType<typeof createTunnelCourseSample>,
  aft = false,
) {
  if (!route || reduced || (aft ? progress <= 0 : progress >= 1)) {
    out.wall = 0;
    out.throat = 0;
    return;
  }
  const distance = progress * route.distance;
  const { point } = out;
  sampleChartCourse(route, distance, point);
  const { x, y, heading } = point;
  const direction = aft ? -1 : 1;
  const rightX = -Math.sin(heading) * direction;
  const rightY = Math.cos(heading) * direction;
  sampleChartCourse(route, distance + direction * wallDepth * chartUnitsPerDepth, point);
  out.wall = (((point.x - x) * rightX + (point.y - y) * rightY) * lateralScale) / wallDepth;
  sampleChartCourse(route, distance + direction * farDepth * chartUnitsPerDepth, point);
  out.throat = (((point.x - x) * rightX + (point.y - y) * rightY) * lateralScale) / farDepth;
}

/** Negative texture travel brings fixed cloud features toward the camera; spin stays in the walls. */
export function sampleTunnelMotion(time: number, reduced: boolean, out: TunnelMotionSample) {
  const t = reduced ? 0 : time;
  // The shader rotates sample coordinates opposite the visible spiral.
  const angle = t === 0 ? 0 : t * TUNNEL_STORM.spinRate;
  out.flowTime = -t;
  out.spinCos = Math.cos(angle);
  out.spinSin = Math.sin(angle);
}
