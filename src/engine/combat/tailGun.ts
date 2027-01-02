import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import type { CombatSimulation } from './CombatSimulation';
import type { CombatShip } from './combatTypes';

// Socket and aim slopes in the hull frame. The gun looks along +Z, so screen
// right points toward the port wing. The barrel clears the aft edge of the roof.
export const tailMount = {
  height: 2.17,
  z: 1.49,
  length: 1.49,
  horizontal: 0.74,
  vertical: 0.38,
  damage: 12,
};

export class TailGun {
  x = 0;
  y = 0;
  private readonly offset = new Vector3();
  private readonly inverse = new Quaternion();
  bearing(sim: CombatSimulation, target: CombatShip) {
    const ship = sim.player;
    const v = this.offset
      .subVectors(target.position, ship.position)
      .applyQuaternion(this.inverse.copy(ship.orientation).invert());
    v.y -= tailMount.height;
    v.z -= tailMount.z;
    return v;
  }
  step(
    sim: CombatSimulation,
    dt: number,
    right: number,
    up: number,
    assist: boolean,
    fire: boolean,
  ) {
    this.x = MathUtils.clamp(
      this.x + right * dt * 0.69,
      -tailMount.horizontal,
      tailMount.horizontal,
    );
    this.y = MathUtils.clamp(this.y + up * dt * 0.65, -tailMount.vertical, tailMount.vertical);
    if (assist) {
      let best = Infinity,
        x = this.x,
        y = this.y;
      for (const other of sim.ships.values()) {
        if (other.team !== 'hostile' || other.health.destroyed) continue;
        const v = this.bearing(sim, other);
        if (v.z <= 0 || v.lengthSq() > 1700 ** 2) continue;
        const u = -v.x / v.z,
          w = v.y / v.z;
        if (Math.abs(u) > tailMount.horizontal || Math.abs(w) > tailMount.vertical) continue;
        const d = Math.hypot(u - this.x, w - this.y);
        if (d < best) {
          best = d;
          x = u;
          y = w;
        }
      }
      this.x = x;
      this.y = y;
    }
    return fire && sim.fireTail(this.x, this.y);
  }
}
