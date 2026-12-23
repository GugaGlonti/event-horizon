import type { Vector3 } from '@/engine/math/linear';
import { surfaceArc, surfaceCoordinates } from '@/engine/planetary/coordinates';

/** Navigation over the reference sphere from body-local offsets in metres. */
export function surfaceNavigation(radius: number, from: Readonly<Vector3>, to: Readonly<Vector3>) {
  const a = surfaceCoordinates(from);
  const b = surfaceCoordinates(to);
  const longitude = b.longitude - a.longitude;
  const east = Math.sin(longitude) * Math.cos(b.latitude);
  const north =
    Math.cos(a.latitude) * Math.sin(b.latitude) -
    Math.sin(a.latitude) * Math.cos(b.latitude) * Math.cos(longitude);
  return {
    range: surfaceArc(from.clone().normalize(), to.clone().normalize()) * radius,
    bearing:
      Math.hypot(east, north) < 1e-10
        ? null
        : ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360,
    elevation: to.length() - radius,
  };
}
