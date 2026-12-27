import type { Position3 } from '@/engine/world/worldTypes';
import type { TransitLine } from './urbanTransit';
import type { SeaDatum } from './urbanWater';

export interface UrbanBox {
  id: string;
  center: Position3;
  size: Position3;
  yaw: number;
}
export interface UrbanPlan {
  version: 1;
  profile: TransitLine['site'];
  id: string;
  name: string;
  ocean?: SeaDatum;
  pad: number;
  street: Position3;
  yaw: number;
  seed: number;
  venues: (UrbanBox & { name: string; entry: Position3 })[];
  solids: UrbanBox[];
  flight: UrbanBox[];
  decks: {
    id: string;
    center: Position3;
    width: number;
    depth: number;
    yaw: number;
    grade: number;
  }[];
  walks: { id: string; from: Position3; to: Position3 }[];
  line: TransitLine;
}

// Author at street level in metres. Only the resulting city-frame records travel to workers.
export class StreetPlan {
  readonly plan: UrbanPlan;
  constructor(plan: UrbanPlan) {
    this.plan = plan;
  }
  point(x: number, y: number, z: number): Position3 {
    const { street, yaw } = this.plan,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    return [street[0] + x * c + z * s, street[1] + y, street[2] + z * c - x * s];
  }
  solid(id: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    this.plan.solids.push({
      id,
      center: this.point(x, y, z),
      size: [w, h, d],
      yaw: this.plan.yaw + yaw,
    });
  }
  deck(
    id: string,
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    yaw = 0,
    grade = 0,
  ) {
    this.plan.decks.push({
      id,
      center: this.point(x, y, z),
      width,
      depth,
      yaw: this.plan.yaw + yaw,
      grade,
    });
  }
  walk(id: string, from: Position3, to: Position3) {
    this.plan.walks.push({ id, from: this.point(...from), to: this.point(...to) });
  }
  venue(id: string, name: string, center: Position3, size: Position3, entry: Position3, yaw = 0) {
    this.plan.venues.push({
      id,
      name,
      center: this.point(...center),
      size,
      entry: this.point(...entry),
      yaw: this.plan.yaw + yaw,
    });
  }
}
