import { MathUtils, Quaternion, Vector3 } from 'three';
import { GAME_CONFIG } from '@/features/flight/config';

const up = new Vector3(0, 1, 0);
const right = new Vector3(1, 0, 0);
const config = GAME_CONFIG.camera.orbit;

/** Orbit in the ship's local frame, including when it banks or rolls. */
export class ChaseOrbit {
  private readonly rotation = new Quaternion();
  private yaw = 0;
  private pitch = 0;
  private released = 0;
  private weight = 1;
  private held = false;

  get active() {
    return this.yaw !== 0 || this.pitch !== 0;
  }

  begin() {
    // Re-grabbing during the return starts at the currently displayed angle.
    this.yaw *= this.weight;
    this.pitch *= this.weight;
    this.weight = 1;
    this.held = true;
    this.released = 0;
  }

  drag(dx: number, dy: number, offset: readonly [number, number, number]) {
    if (!this.held) return;
    const elevation = Math.atan2(offset[1], offset[2]);
    const turn = this.yaw - dx * config.radiansPerPixel;
    this.yaw = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.pitch = MathUtils.clamp(
      this.pitch - dy * config.radiansPerPixel,
      elevation - config.maxElevation,
      elevation + config.maxElevation,
    );
  }

  release() {
    this.held = false;
  }

  reset() {
    this.held = false;
    this.yaw = this.pitch = this.released = 0;
    this.weight = 1;
  }

  apply(offset: Vector3, orientation: Quaternion, dt: number, reducedMotion: boolean) {
    if (!this.held) {
      this.released += dt;
      const elapsed = this.released - config.holdSeconds;
      if (elapsed >= 0 && (reducedMotion || elapsed >= config.returnSeconds)) {
        this.reset();
        return;
      }
      this.weight = 1 - MathUtils.smoothstep(elapsed, 0, config.returnSeconds);
    }
    const yaw = this.yaw * this.weight;
    const pitch = this.pitch * this.weight;
    // Tilt the lens toward the hull as it turns broadside. Counter-rotate the local
    // offset so this reframing leaves the orbit radius and elevation unchanged.
    const tilt =
      Math.atan2(offset.y, offset.z) * MathUtils.smoothstep(Math.hypot(yaw, pitch), 0, 0.7);
    offset.applyAxisAngle(right, tilt);
    orientation.multiply(this.rotation.setFromAxisAngle(up, yaw));
    orientation.multiply(this.rotation.setFromAxisAngle(right, pitch - tilt));
  }
}
