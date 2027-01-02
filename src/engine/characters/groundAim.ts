import { Vector3, type VectorLike } from '@/engine/math/linear';
import { DeckTrace } from './deck';

const reach = 250;

// All points use the current walking frame. Both shoulders converge on the
// same sight line. The final camera and equipment paths can hit nearer cover.
export class GroundAim extends DeckTrace {
  readonly point = new Vector3();
  readonly obstruction = new Vector3();
  readonly origin = new Vector3();
  readonly eye = new Vector3();
  readonly facing = new Vector3();
  private readonly ray = new Vector3();
  blocked = false;
  hasTarget = false;
  distance = 0;

  focus(pivot: VectorLike, direction: VectorLike, distance = reach) {
    this.ray.copy(direction).multiplyScalar(distance);
    const t = this.clearance(pivot, this.ray, 0);
    // Avoid converging across the pilot's face against a nearby corner.
    // The shoulder ray below still stops at the wall on the obstructed side.
    this.hasTarget = t < 1 && distance * t > 2;
    if (!this.hasTarget) return this.point.copy(pivot).add(this.ray);
    return this.point.copy(pivot).addScaledVector(this.ray, t);
  }

  resolve(eye: VectorLike, origin: VectorLike, barrel = 0, chest?: VectorLike) {
    this.eye.copy(eye);
    this.origin.copy(origin);
    this.ray.subVectors(this.point, eye);
    const visible = this.clearance(eye, this.ray, 0);
    this.hasTarget ||= visible < 1;
    this.point.copy(eye).addScaledVector(this.ray, visible);
    if (barrel > 0) {
      this.ray.subVectors(this.point, origin).normalize().multiplyScalar(barrel);
      this.origin.add(this.ray);
      const obstruction = this.clearance(origin, this.ray, 0.012);
      if (obstruction < 1 || this.point.distanceTo(origin) <= barrel) {
        this.blocked = true;
        this.obstruction.copy(origin).addScaledVector(this.ray, obstruction);
        this.distance = this.origin.distanceTo(this.point);
        return;
      }
      if (chest) {
        this.ray.subVectors(origin, chest);
        const t = this.clearance(chest, this.ray, 0.012);
        if (t < 1) {
          this.blocked = true;
          this.obstruction.copy(chest).addScaledVector(this.ray, t);
          this.distance = this.origin.distanceTo(this.point);
          return;
        }
      }
    }
    this.ray.subVectors(this.point, this.origin);
    this.distance = this.ray.length();
    const t = this.clearance(this.origin, this.ray, 0);
    this.obstruction.copy(this.origin).addScaledVector(this.ray, t);
    // The target face itself is also solid. Tolerate a millimetre at that endpoint.
    this.blocked = (1 - t) * this.distance > 0.001;
  }
}
