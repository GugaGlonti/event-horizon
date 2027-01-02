import { runWeight, type WalkingPose } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import type { GroundAim } from '@/engine/characters/groundAim';
import { jawSocket, sway } from '@/engine/characters/groundArsenal';
import { Vector3 } from '@/engine/math/linear';

const walkDistance = 3.4;
const runDistance = 3.8;

export class WalkingCamera extends DeckCamera {
  readonly target = new Vector3();
  readonly eye = new Vector3();
  private exitWeight = 0;
  private radius = walkDistance;
  private readonly forward = new Vector3();
  private readonly pivot = new Vector3();
  private readonly origin = new Vector3();
  private aim = 0;
  private side = 0;

  get fov() {
    return 51 - this.aim * 9;
  }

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
    sight?: GroundAim,
    shoulder = 1,
    drawn = false,
    barrel = 0.33,
    range = 250,
    oscillation = 0,
  ) {
    const step = Math.min(dt, 0.1);
    const ease = reduced ? 1 : 1 - Math.exp(-9 * step);
    const run = reduced ? 0 : runWeight(pose.speed / scale);
    const aimed = !!sight && pose.aiming;
    const blend = reduced ? 1 : 1 - Math.exp(-19 * step);
    this.aim += (Number(aimed) - this.aim) * blend;
    this.side += ((aimed ? shoulder : 0) - this.side) * blend;
    const desired = aimed
      ? 1.8
      : enclosed
        ? 2.45
        : walkDistance + (runDistance - walkDistance) * run;
    this.exitWeight *= 1 - ease;
    this.radius += (desired - this.radius) * ease;

    const pitch = pose.pitch + sway(oscillation) + 0.105 * (1 - this.exitWeight);
    const lift = 0.29 * (1 - this.exitWeight) * scale;
    this.target.copy(pose.position);
    this.target.y = bodyY + 0.43 * scale - Math.min(0.38, pose.airborneHeight * 0.55);
    if (sight && this.aim > 0.001) {
      const sin = Math.sin(pose.orbit),
        cos = Math.cos(pose.orbit);
      this.forward.set(-sin * Math.cos(pitch), -Math.sin(pitch), -cos * Math.cos(pitch));
      const height = lift + 0.4 * scale * this.aim;
      this.pivot.copy(this.target);
      this.pivot.y += height;
      sight.focus(this.pivot, this.forward, range);
      const side = this.side * scale * 0.51;
      this.eye.set(cos * side, height, -sin * side).addScaledVector(this.forward, -this.radius);
      // Shorten the boom without deflecting the aim direction around a wall.
      this.follow(this.target, this.eye, step, true);
      if (drawn) {
        jawSocket(this.origin, pose, scale);
      } else {
        this.origin.copy(pose.position);
        this.origin.y += 0.61 * scale;
      }
      sight.facing.set(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw));
      sight.resolve(this.eye, this.origin, drawn ? barrel * scale : 0, this.target);
      this.target.copy(sight.point);
      if (this.target.distanceToSquared(this.eye) < 1e-8)
        this.target.copy(this.eye).add(this.forward);
      return;
    }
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
