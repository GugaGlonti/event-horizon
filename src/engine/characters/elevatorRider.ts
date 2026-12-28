import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { CharacterController } from './CharacterController';

const identity = new Quaternion();

export class ElevatorRider {
  private readonly offset = new Vector3();

  // Keep the jump arc relative to the moving floor. Only the sill correction
  // applies to a pilot waiting outside, even if the cabin has already left.
  carry(walker: CharacterController, inside: boolean, height: number, dx: number, dz = 0) {
    const dy = inside ? height + walker.pose.airborneHeight - walker.pose.position.y : 0;
    if (dx || dz || Math.abs(dy) > 1e-10) walker.reframe(identity, this.offset.set(dx, dy, dz));
  }
}
