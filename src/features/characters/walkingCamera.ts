import { runWeight, type WalkingPose } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';

const walkDistance = 3.4;
const runDistance = 3.8;

export class WalkingCamera extends DeckCamera {
  readonly target = new Vector3();
  readonly eye = new Vector3();
  private exitWeight = 0;
  private radius = walkDistance;

  // Match the end of the ship exit shot, then ease into the normal walking view.
  startFromShip() {
    this.exitWeight = 1;
    this.radius = 2.5;
  }

  track(
    pose: WalkingPose,
    reduced: boolean,
    dt: number,
    bodyY = pose.position.y,
    scale = 1,
    enclosed = false,
  ) {
    const step = Math.min(dt, 0.1);
    const ease = reduced ? 1 : 1 - Math.exp(-9 * step);
    const run = reduced ? 0 : runWeight(pose.speed / scale);
    const desired = enclosed ? 2.45 : walkDistance + (runDistance - walkDistance) * run;
    this.exitWeight *= 1 - ease;
    this.radius += (desired - this.radius) * ease;

    const pitch = pose.pitch + 0.105 * (1 - this.exitWeight);
    const lift = 0.29 * (1 - this.exitWeight) * scale;
    this.target.copy(pose.position);
    this.target.y = bodyY + 0.43 * scale - Math.min(0.38, pose.airborneHeight * 0.55);
    this.eye
      .set(
        Math.sin(pose.orbit) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(pose.orbit) * Math.cos(pitch),
      )
      .multiplyScalar(this.radius);
    // Sweep from the chest so a crate can't hide the pilot below the raised aim point.
    this.eye.y += lift;
    this.follow(this.target, this.eye, step, enclosed);
    this.target.y += lift;
  }
}
