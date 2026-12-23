import { Quaternion, quaternionFromBasis, Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export function bodyRotation(body: CelestialDefinition, time: number, out = new Quaternion()) {
  // Assign scalar components: Three's multiply reads private quaternion fields and cannot
  // multiply an engine quaternion, even though both expose the same public components.
  const tilt = body.rotation.tilt / 2,
    spin = (time * body.rotation.speed) / 2;
  return out.set(
    -Math.sin(tilt) * Math.sin(spin),
    Math.cos(tilt) * Math.sin(spin),
    Math.sin(tilt) * Math.cos(spin),
    Math.cos(tilt) * Math.cos(spin),
  );
}
export function surfaceDirection(latitude: number, longitude: number, out = new Vector3()) {
  return out.set(
    Math.cos(latitude) * Math.cos(longitude),
    Math.sin(latitude),
    Math.cos(latitude) * Math.sin(longitude),
  );
}
export function surfaceCoordinates(direction: Readonly<Vector3>) {
  const length = direction.length() || 1;
  return {
    latitude: Math.asin(Math.max(-1, Math.min(1, direction.y / length))),
    longitude: Math.atan2(direction.z, direction.x),
  };
}
/** Great-circle angle between unit surface directions in radians. */
export function surfaceArc(a: Readonly<Vector3>, b: Readonly<Vector3>) {
  return 2 * Math.asin(Math.min(1, a.distanceTo(b) / 2));
}

/** Points on a small circle, measured clockwise from grid north. */
export function surfaceCircle(latitude: number, longitude: number, angle: number, segments = 64) {
  const center = surfaceDirection(latitude, longitude);
  const east = new Vector3(-Math.sin(longitude), 0, Math.cos(longitude));
  const north = new Vector3().crossVectors(east, center);
  return Array.from({ length: segments + 1 }, (_, index) => {
    const bearing = (index / segments) * Math.PI * 2;
    return center
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(north, Math.cos(bearing) * Math.sin(angle))
      .addScaledVector(east, Math.sin(bearing) * Math.sin(angle));
  });
}
/** Stable at both poles. Columns east/up/south form the ship's local basis. */
export function tangentFrame(up: Readonly<Vector3>, heading = 0, out = new Quaternion()) {
  const east = new Vector3().crossVectors(new Vector3(0, 1, 0), up);
  if (east.lengthSq() < 1e-8) east.crossVectors(new Vector3(0, 0, 1), up);
  east.normalize();
  const south = new Vector3().crossVectors(east, up).normalize();
  quaternionFromBasis(out, east, up, south).normalize();
  return out.copy(
    new Quaternion()
      .copy(out)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading)),
  );
}
export function toTangent(
  point: Readonly<Vector3>,
  anchor: Readonly<Vector3>,
  frame: Readonly<Quaternion>,
  out = new Vector3(),
) {
  return out.subVectors(point, anchor).applyQuaternion(new Quaternion().copy(frame).invert());
}
export function fromTangent(
  point: Readonly<Vector3>,
  anchor: Readonly<Vector3>,
  frame: Readonly<Quaternion>,
  out = new Vector3(),
) {
  return out.copy(point).applyQuaternion(frame).add(anchor);
}
