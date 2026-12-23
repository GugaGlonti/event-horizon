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
const depths = Array.from(
  { length: TUNNEL_VOLUME.steps },
  (_, index) => TUNNEL_VOLUME.nearDepth * TUNNEL_VOLUME.stepGrowth ** index,
);
const farDepth = TUNNEL_VOLUME.nearDepth * TUNNEL_VOLUME.stepGrowth ** (TUNNEL_VOLUME.steps - 1);
const chartUnitsPerDepth = 0.95;
const lateralScale = 0.42 / chartUnitsPerDepth;

export function createTunnelCourseSample() {
  const point: ChartCourseSample = { x: 0, y: 0, heading: 0, segmentIndex: 0, parameter: 0 };
  return { offsets: new Float32Array(TUNNEL_VOLUME.steps), throat: 0, point };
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
  const angle = t * 1.1;
  out.flowTime = -t;
  out.spinCos = Math.cos(angle);
  out.spinSin = Math.sin(angle);
}
