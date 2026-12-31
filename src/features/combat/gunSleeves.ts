import {
  Color,
  type Group,
  type InstancedMesh,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { capitalTypes, isCapital } from '@/engine/combat/capital';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { gunSignature } from './weaponVisuals';

// Revolve a recessed bore, chamfered lip and two stepped collars around local Y.
export const sleeveProfile = [
  new Vector2(0.146, -0.38),
  new Vector2(0.146, -0.2),
  new Vector2(0.128, -0.18),
  new Vector2(0.128, -0.1),
  new Vector2(0.155, -0.09),
  new Vector2(0.155, 0.1),
  new Vector2(0.138, 0.13),
  new Vector2(0.098, 0.13),
  new Vector2(0.09, 0.11),
  new Vector2(0.09, -0.17),
  new Vector2(0, -0.17),
];
const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const metal = new Color('#798692');

/** Animate only the fitted muzzle collars. The original gun, receiver and
 * capital mantlet stay on the authored hull. Both capital bores share one shot. */
export class GunSleeves {
  private heat = new WeakMap<CombatShip, [number, number]>();
  private readonly point = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly size = new Vector3();
  private readonly transform = new Matrix4();
  private readonly tint = new Color();

  clear() {
    this.heat = new WeakMap();
  }

  fire(ship: CombatShip, side: number, time: number) {
    let pair = this.heat.get(ship);
    if (!pair) {
      pair = [-Infinity, -Infinity];
      this.heat.set(ship, pair);
    }
    const index = side < 0 ? 0 : 1;
    pair[index] = Math.max(pair[index], time);
  }

  update(
    mesh: InstancedMesh,
    hulls: Map<string, Group>,
    ships: Map<string, CombatShip>,
    eye: Vector3,
    time: number,
    reduced: boolean,
  ) {
    mesh.count = 0;
    for (const [id, root] of hulls) {
      const ship = ships.get(id);
      if (!root.visible || !ship || ship.health.destroyed) continue;
      const capital = isCapital(id) ? capitalTypes[id] : null;
      if (!capital && !ship.config.fit) continue;
      if (root.position.distanceToSquared(eye) > (capital ? 1800 : 280) ** 2) continue;
      this.rotation.copy(root.quaternion).multiply(turn);
      this.size.setScalar(capital ? 7.2 : 1);
      const pair = this.heat.get(ship);
      const style = gunSignature(id, ship.team, ship.config.fit);
      for (let j = 0; j < (capital ? 4 : 2); j++) {
        const mount = ship.config.laser.hardpoints[j];
        if (capital) {
          this.point.set((j < 2 ? -1 : 1) * capital.span + (j % 2 ? 2 : -2), capital.height, -18);
        } else if (mount) this.point.fromArray(mount);
        else continue;
        const age = time - (pair?.[this.point.x < 0 ? 0 : 1] ?? -Infinity);
        const hot = age >= 0 ? Math.exp(-age * (capital ? 9 : 22)) : 0;
        if (!reduced) this.point.z += hot * (capital ? 0.74 : 0.095);
        this.point.applyQuaternion(root.quaternion).add(root.position);
        mesh.setMatrixAt(mesh.count, this.transform.compose(this.point, this.rotation, this.size));
        mesh.setColorAt(
          mesh.count++,
          this.tint.copy(metal).lerp(style.color, hot * (reduced ? 0.2 : 0.94)),
        );
      }
    }
    if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
