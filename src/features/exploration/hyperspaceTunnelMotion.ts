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

export const TUNNEL_VOLUME = Object.freeze({ steps: 16, nearDepth: 2.4, stepGrowth: 1.28 });
export const TUNNEL_STORM = Object.freeze({
  cloudSpeed: 42,
  wispSpeed: 75,
  streamSpeed: 192,
  streakSpeed: 430,
  spinRate: -0.68,
});
const depths = Array.from(
  { length: TUNNEL_VOLUME.steps },
  (_, index) => TUNNEL_VOLUME.nearDepth * TUNNEL_VOLUME.stepGrowth ** index,
);
const farDepth = TUNNEL_VOLUME.nearDepth * TUNNEL_VOLUME.stepGrowth ** (TUNNEL_VOLUME.steps - 1);
const streamSlice = 10;
export const TUNNEL_STREAMS = Object.freeze({
  depth: TUNNEL_VOLUME.nearDepth * TUNNEL_VOLUME.stepGrowth ** streamSlice,
  slice: streamSlice,
});
const chartUnitsPerDepth = 0.95;
const lateralScale = 0.42 / chartUnitsPerDepth;
const steeringLookAhead = farDepth * chartUnitsPerDepth * 0.8;

export function createTunnelCourseSample() {
  const point: ChartCourseSample = { x: 0, y: 0, heading: 0, segmentIndex: 0, parameter: 0 };
  return { offsets: new Float32Array(TUNNEL_VOLUME.steps), throat: 0, point };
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

/** Project the plotted course ahead of the ship into its local tunnel slices. */
export function sampleTunnelCourse(
  route: ChartRoute | null,
  progress: number,
  reduced: boolean,
  out: ReturnType<typeof createTunnelCourseSample>,
) {
  if (!route || reduced || progress >= 1) {
    out.offsets.fill(0);
    out.throat = 0;
    return;
  }
  const distance = progress * route.distance;
  const { point, offsets } = out;
  sampleChartCourse(route, distance, point);
  const { x, y, heading } = point;
  const rightX = -Math.sin(heading);
  const rightY = Math.cos(heading);
  let lateral = 0;
  for (let index = 0; index < depths.length; index += 1) {
    const depth = depths[index];
    if (depth === undefined) break;
    sampleChartCourse(route, distance + depth * chartUnitsPerDepth, point);
    lateral = ((point.x - x) * rightX + (point.y - y) * rightY) * lateralScale;
    offsets[index] = lateral;
  }
  out.throat = lateral / farDepth;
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
