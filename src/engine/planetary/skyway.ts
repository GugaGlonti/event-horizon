import type { UrbanPlan } from './urbanLayout';

// The upper express is scenery. Only the local north–south line accepts
// passengers. These dimensions also bound both trains at any world time.
export const skywaySpan = 260;
export const skywayDeck = 18.6;
const curvature = 79 / (skywaySpan * skywaySpan);
export const skywayZ = (x: number) => -265 - curvature * x * x;
export const skywayYaw = (x: number) => Math.atan(2 * curvature * x);

// Leave a double span over the garden paths and ramp landing. The two
// western piers straddle the lower line, clear of its tram and stops.
export const skywayPiers = [
  -259, -235, -177, -145, -113, -81, -49, -17, 17, 49, 81, 113, 145, 177, 208, 239, 259,
] as const;
export const skywayBase = 3.08;

export function skyway(p: UrbanPlan) {
  if (p.profile !== 'helios') return;
  for (const x of skywayPiers) {
    p.solids.push({
      id: `${p.id}/transit/skyway-pier-${x}`,
      center: [x, (skywayDeck - 1.6) * 0.5, p.pad + skywayZ(x)],
      size: [skywayBase, skywayDeck - 1.6, skywayBase],
      yaw: skywayYaw(x),
    });
  }
  // Five chord envelopes. Offset each chord by half the maximum quadratic
  // deviation toward the curve. Allow overlap at the joints and end girders.
  const length = (2 * skywaySpan) / 5;
  const sag = curvature * (length / 2) ** 2;
  for (let i = 0; i < 5; i++) {
    const x = -skywaySpan + length * (i + 0.5),
      yaw = skywayYaw(x);
    p.flight.push({
      id: `${p.id}/transit/skyway-${i}`,
      center: [x, 12, p.pad + skywayZ(x) - sag / 2],
      size: [length / Math.cos(yaw) + 6.4, 24, 11.4 + sag],
      yaw,
    });
  }
}
