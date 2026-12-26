import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { WalkActor } from '@/engine/network/walking';
import { bodyRotation } from '@/engine/planetary/coordinates';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
// Snapshots use a local tangent frame even when its owner has walked kilometres
// from the ship. Compose it with the viewer's current body pose and render origin.
export class RemoteFrame {
  readonly center = new Vector3();
  readonly rotation = new Quaternion();
  readonly worldPoint = new Vector3();
  private spin = new Quaternion();
  set(world: SystemRuntime, actor: WalkActor) {
    const body = world.definition.bodies.find((b) => b.id === actor.body);
    const parent = world.positions.get(actor.body);
    if (!parent || !body) return false;
    this.center.fromArray(actor.center);
    this.rotation.fromArray(actor.rotation);
    if (actor.rotating) {
      bodyRotation(body, world.time, this.spin);
      this.center.applyQuaternion(this.spin);
      this.rotation.copy(this.spin.multiply(this.rotation));
    }
    this.center.add(parent);
    this.worldPoint.fromArray(actor.pose.position).applyQuaternion(this.rotation).add(this.center);
    return true;
  }
}
