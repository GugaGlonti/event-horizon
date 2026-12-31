import { Quaternion, Vector3 } from 'three';
import type { CombatEvent } from '@/engine/combat/combatTypes';

/** Sample the short, damped motion of the pilot relative to the seat.
 * A pellet burst is bounded as one impulse. This never rotates the hull. */
export class CockpitImpact {
  private readonly inverse = new Quaternion();
  private readonly offset = new Vector3();
  private readonly centre = new Vector3();
  lateral = 0;
  vertical = 0;
  dim = 0;
  sample(events: readonly CombatEvent[], time: number, local: string, orientation: Quaternion) {
    this.lateral = this.vertical = this.dim = 0;
    for (let i = events.length - 1; i >= 0; i--) {
      const hit = events[i];
      if (!hit) continue;
      const age = time - hit.time;
      if (age > 0.72) break;
      if (age < 0 || hit.kind !== 'damage' || hit.shipId !== local) continue;
      const strike = events[i - 1];
      if (strike?.kind === 'impact' && strike.targetId === hit.shipId && strike.time === hit.time) {
        this.offset
          .fromArray(strike.position)
          .sub(this.centre.fromArray(hit.position))
          .normalize()
          .applyQuaternion(this.inverse.copy(orientation).invert());
      } else this.offset.set(0, 0, -1);
      const force = Math.min(
        1,
        (hit.hull + hit.shields * 0.41) / 42 + (hit.shieldCollapsed ? 0.35 : 0),
      );
      const spring = Math.exp(-7.3 * age) * Math.sin(34 * age) * force;
      this.lateral -= this.offset.x * spring;
      this.vertical += (0.54 - this.offset.y * 0.84) * spring;
      if (hit.shieldCollapsed) this.dim = Math.max(this.dim, 0.46 * Math.exp(-age * 6));
    }
    this.lateral = Math.tanh(this.lateral);
    this.vertical = Math.tanh(this.vertical);
  }
}
