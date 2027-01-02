import { Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { navigationContacts } from './contacts';
import { surfaceNavigation } from './surfaceNavigation';

export interface NavigationSnapshot {
  readonly targetId: string | null;
  readonly distance: number;
  readonly surfaceDistance: number;
  readonly groundTrack:
    | (ReturnType<typeof surfaceNavigation> & { bodyId: string; name: string })
    | null;
  readonly bearingX: number;
  readonly bearingY: number;
  readonly behind: boolean;
  readonly aligned: boolean;
  readonly nearestId: string | null;
  readonly nearestDistance: number;
}

export class NavigationComputer {
  targetId: string | null = null;
  private readonly direction = new Vector3();
  private readonly inverse = new Quaternion();

  select(id: string | null, system: SystemRuntime) {
    if (id !== null && !system.positions.has(id)) return false;
    this.targetId = id;
    return true;
  }

  sample(
    system: SystemRuntime,
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
  ): NavigationSnapshot {
    let nearestId: string | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const body of navigationContacts(system.definition)) {
      const location = system.positions.get(body.id);
      if (!location) continue;
      const distance = Math.max(0, position.distanceTo(location) - body.radius);
      if (distance < nearestDistance) {
        nearestId = body.id;
        nearestDistance = distance;
      }
    }
    const target = system.positions.get(this.targetId ?? '');
    const body = navigationContacts(system.definition).find(
      (candidate) => candidate.id === this.targetId,
    );
    const distance = target ? position.distanceTo(target) : 0;
    const surface = body?.surface && system.definition.bodies.find((b) => b.id === body.parentId);
    const center = surface && system.positions.get(surface.id);
    let groundTrack: NavigationSnapshot['groundTrack'] = null;
    if (body && surface && center && target && !center.equals(position)) {
      const local = bodyRotation(surface, system.time, this.inverse).invert();
      groundTrack = {
        bodyId: surface.id,
        name: body.name,
        ...surfaceNavigation(
          surface.radius,
          new Vector3().subVectors(position, center).applyQuaternion(local),
          new Vector3().subVectors(target, center).applyQuaternion(local),
        ),
      };
    }
    this.direction
      .copy(target ?? position)
      .sub(position)
      .normalize();
    this.inverse.copy(orientation).invert();
    this.direction.applyQuaternion(this.inverse);
    const denominator = Math.max(0.12, -this.direction.z);
    let x = this.direction.x / denominator;
    let y = -this.direction.y / denominator;
    const edge = Math.max(1, Math.abs(x), Math.abs(y));
    x /= edge;
    y /= edge;
    if (this.direction.z > 0 && Math.abs(x) + Math.abs(y) < 0.001) x = 1;
    return {
      targetId: this.targetId,
      distance,
      surfaceDistance: Math.max(0, distance - (body?.radius ?? 0)),
      groundTrack,
      bearingX: x,
      bearingY: y,
      behind: this.direction.z > 0,
      aligned: Boolean(target) && this.direction.z < -0.995,
      nearestId,
      nearestDistance,
    };
  }
}
