import { Vector3, type VectorLike } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import type { Round } from './residentRoutine';

export interface Occupant {
  position: Vector3;
  reserved: Vector3;
}

// The five tracks stay inside the surveyed passing strip. Search only the
// next 5.2 metres, even on a long avenue. Every link needs swept clearance.
const width = 5,
  columns = 9,
  capacity = width * columns;
export class ResidentPath {
  private readonly nodes = Array.from({ length: capacity }, () => new Vector3());
  private readonly parent = new Int16Array(capacity);
  private readonly queue = new Int16Array(capacity);
  private readonly origin = new Vector3();
  private readonly delta = new Vector3();
  private readonly hit = new Contact();
  obstacles: readonly Box[] = [];
  others: readonly Occupant[] = [];
  player: VectorLike | undefined;

  private passes(point: VectorLike, radius: number) {
    const { x, z } = this.delta;
    const dx = point.x - this.origin.x,
      dz = point.z - this.origin.z;
    if (Math.abs(point.y - this.origin.y) > 1.65) return true;
    const dot = dx * x + dz * z;
    // Permit separation if a player steps into an already occupied space.
    if (dot <= 0 && (x || z)) return true;
    const t = Math.min(1, dot / (x * x + z * z || 1));
    return (dx - x * t) ** 2 + (dz - z * t) ** 2 >= radius * radius;
  }

  clear(from: Vector3, to: Vector3, self?: Occupant) {
    this.origin.copy(from);
    this.origin.y += 0.48;
    this.delta.subVectors(to, from);
    this.hit.reset();
    for (const box of this.obstacles) {
      if (
        Math.abs(box.center.x - from.x) > Math.abs(this.delta.x) + box.half.x + box.half.z + 0.5 ||
        Math.abs(box.center.z - from.z) > Math.abs(this.delta.z) + box.half.x + box.half.z + 0.5
      )
        continue;
      sweepCapsule(this.origin, this.delta, 0.4, 0.06, box, this.hit);
      if (this.hit.time < 1) return false;
    }
    if (this.player && !this.passes(this.player, 1.04)) return false;
    for (const other of this.others) {
      if (other === self) continue;
      if (!this.passes(other.position, 0.97) || !this.passes(other.reserved, 0.9)) return false;
    }
    return true;
  }

  // Breadth-first search, then skip redundant corners on the recovered path.
  detour(self: Occupant, route: Round, goal: Vector3, out: Vector3) {
    const start = self.position;
    const dx = route.end.x - route.start.x,
      dz = route.end.z - route.start.z;
    const length = Math.hypot(dx, dz);
    const ax = dx / length,
      az = dz / length;
    const at = (start.x - route.start.x) * ax + (start.z - route.start.z) * az;
    const finish = (goal.x - route.start.x) * ax + (goal.z - route.start.z) * az;
    const span = Math.max(-5.2, Math.min(5.2, finish - at));
    // Already alongside an occupied post. Another lateral move cannot
    // advance the route and must not reset the blocked timer.
    if (Math.abs(span) < 0.05) return false;
    const steps = Math.ceil(Math.abs(span) / 0.65);
    const side = (start.z - route.start.z) * ax - (start.x - route.start.x) * az;
    const root = 2 + Math.round(Math.max(-2, Math.min(2, side / 0.68)));
    for (let i = 0; i <= steps; i++) {
      const along = at + (span * i) / steps;
      for (let j = 0; j < width; j++) {
        const point = this.nodes[i * width + j];
        if (!point) continue;
        point.lerpVectors(route.start, route.end, along / length);
        point.x -= az * (j - 2) * 0.68;
        point.z += ax * (j - 2) * 0.68;
      }
    }
    this.nodes[root]?.copy(start);
    this.parent.fill(-1);
    this.parent[root] = root;
    this.queue[0] = root;
    let size = 1;
    let best = -1;
    for (let k = 0; k < size; k++) {
      const index = this.queue[k] ?? 0;
      const a = this.nodes[index];
      if (!a) continue;
      const row = Math.floor(index / width),
        col = index % width;
      if (row === steps) {
        if (best < 0 || Math.abs(col - 2) < Math.abs((best % width) - 2)) best = index;
        if (col === 2) break;
      }
      for (let i = Math.min(steps, row + 1); i >= Math.max(0, row - 1); i--) {
        for (let j = Math.max(0, col - 1); j <= Math.min(width - 1, col + 1); j++) {
          const next = i * width + j,
            b = this.nodes[next];
          if (!b || this.parent[next] !== -1 || !this.clear(a, b, self)) continue;
          this.parent[next] = index;
          this.queue[size++] = next;
        }
      }
    }
    while (best >= 0 && best !== root) {
      const node = this.nodes[best];
      if (node && this.clear(start, node, self)) {
        out.copy(node);
        return true;
      }
      best = this.parent[best] ?? -1;
    }
    return false;
  }
}
