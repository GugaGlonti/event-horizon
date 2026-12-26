import { MathUtils, Vector3, type VectorLike } from '@/engine/math/linear';

export interface Box {
  readonly center: VectorLike;
  readonly half: VectorLike;
  // Unit local X axis projected into the walking plane.
  readonly axis?: { readonly x: number; readonly z: number };
}

export class Contact {
  time = 1;
  depth = 0;
  readonly normal = new Vector3();

  reset() {
    this.time = 1;
    this.depth = 0;
    this.normal.set(0, 0, 0);
  }
}

/**
 * Sweep an upright capsule in the box frame. Extrude the box by the axial
 * segment, then cast a sphere at its rounded faces, edges and corners.
 * Each supporting plane gives a lower bound on time of impact. Keep the
 * conservative bound if a grazing approach exhausts the iteration budget.
 */
export function sweepCapsule(
  point: VectorLike,
  delta: VectorLike,
  radius: number,
  halfSegment: number,
  box: Box,
  hit: Contact,
) {
  const cX = box.axis?.x ?? 1,
    cZ = box.axis?.z ?? 0;
  const px0 = point.x - box.center.x,
    pz0 = point.z - box.center.z;
  const x = px0 * cX + pz0 * cZ;
  const dx = delta.x * cX + delta.z * cZ;
  const dz = delta.z * cX - delta.x * cZ;
  const y = point.y - box.center.y;
  const z = pz0 * cX - px0 * cZ;
  const a = box.half.x;
  const b = box.half.y + halfSegment;
  const c = box.half.z;
  if (
    Math.abs(x) > a + radius + Math.abs(dx) ||
    Math.abs(y) > b + radius + Math.abs(delta.y) ||
    Math.abs(z) > c + radius + Math.abs(dz)
  )
    return;
  let time = 0;
  for (let i = 0; i < 12; i++) {
    const px = x + dx * time;
    const py = y + delta.y * time;
    const pz = z + dz * time;
    let nx = px - MathUtils.clamp(px, -a, a);
    let ny = py - MathUtils.clamp(py, -b, b);
    let nz = pz - MathUtils.clamp(pz, -c, c);
    let distance = Math.hypot(nx, ny, nz);
    if (distance < 1e-10) {
      // Inside the extrusion. Use the shortest escape axis even at its centre.
      distance = Math.max(Math.abs(px) - a, Math.abs(py) - b, Math.abs(pz) - c);
      nx = ny = nz = 0;
      if (distance === Math.abs(px) - a) nx = px < 0 ? -1 : 1;
      else if (distance === Math.abs(py) - b) ny = py < 0 ? -1 : 1;
      else nz = pz < 0 ? -1 : 1;
    } else {
      nx /= distance;
      ny /= distance;
      nz /= distance;
    }
    const closing = -(nx * dx + ny * delta.y + nz * dz);
    const gap = distance - radius;
    if (gap >= -1e-8 && closing <= 1e-10) return;
    if (gap < 1e-7 || i === 11) {
      const depth = Math.max(0, -gap);
      if (time < hit.time || (time === hit.time && depth > hit.depth)) {
        hit.time = time;
        hit.depth = depth;
        hit.normal.set(nx * cX - nz * cZ, ny, nx * cZ + nz * cX);
      }
      return;
    }
    time += gap / closing;
    if (time >= hit.time) return;
  }
}
