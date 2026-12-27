import { MathUtils, Vector3 } from '@/engine/math/linear';
import type { CharacterController } from './CharacterController';

export const tetherAnchor = new Vector3(0, 3.8, 0);
export const reelLimits = { min: 2, max: 5.5, speed: 1.1 } as const;

export class ChamberTether {
  private readonly radial = new Vector3();
  attached = false;
  length = 0;
  taut = false;

  distance(c: CharacterController) {
    const p = c.pose.position;
    return Math.hypot(p.x, p.y + c.body.height / 2 - tetherAnchor.y, p.z);
  }

  attach(c: CharacterController) {
    const distance = this.distance(c);
    if (distance > reelLimits.max) return false;
    this.length = Math.max(4.5, distance);
    this.attached = true;
    return true;
  }

  detach() {
    this.attached = this.taut = false;
    this.length = 0;
  }

  // The anchor is stationary in deck coordinates. Project the harness centre
  // onto the paid-out sphere, keeping all tangential velocity. When the sphere
  // meets the overhead stop, solve the remaining horizontal circle instead.
  constrain(c: CharacterController, ceiling: number, reel: number, returning: boolean, dt: number) {
    if (!this.attached) return false;
    const previous = this.length;
    this.length = MathUtils.clamp(
      previous + MathUtils.clamp(reel, -1, 1) * dt * reelLimits.speed,
      reelLimits.min,
      reelLimits.max,
    );
    const p = c.pose.position;
    const anchorY = tetherAnchor.y - c.body.height / 2;
    const n = this.radial.set(p.x, p.y - anchorY, p.z);
    const distance = n.length();
    // The automatic belay pays out on descent so a short reel cannot strand a pilot.
    if (returning) {
      this.length = Math.min(reelLimits.max, Math.max(this.length, distance + 0.1));
    }
    this.taut = distance >= this.length - 1e-6;
    if (distance < this.length) return false;
    n.divideScalar(distance);
    p.copy(n).multiplyScalar(this.length);
    p.y += anchorY;
    let rate = Math.min(0, (this.length - previous) / dt);
    if (p.y > ceiling) {
      const radius = Math.sqrt(this.length ** 2 - (anchorY - ceiling) ** 2);
      n.y = 0;
      n.normalize();
      p.copy(n).multiplyScalar(radius);
      p.y = ceiling;
      rate *= this.length / radius;
    }
    const outward = c.velocity.dot(n) - rate;
    if (outward > 0) c.velocity.addScaledVector(n, -outward);
    return true;
  }
}
