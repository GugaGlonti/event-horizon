import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import {
  armYaw,
  eclipseCar,
  eclipseDoor,
  eclipseLevel,
  keel,
  liftHalf,
} from '@/engine/stations/eclipse';

import type { CharacterController } from './CharacterController';
import type { Tread } from './deck';
import { toBerth, toHub } from './eclipseApron';

const identity = new Quaternion();
const base = keel.deck;
const top = eclipseLevel;
const half = liftHalf;

export class EclipseLift {
  readonly obstacles: Box[] = [];
  readonly floor: Tread;
  private readonly roof;
  private readonly doors;
  private readonly offset = new Vector3();
  private readonly pad: string;

  constructor(pad: string) {
    this.pad = pad;
    const axis = { x: Math.cos(armYaw(pad)), z: Math.sin(armYaw(pad)) };
    const center = toBerth(pad, 0, 0);
    this.floor = {
      ...center,
      axis,
      width: 2 * half,
      depth: 2 * half,
      height: base,
      grade: 0,
      overhead: true,
    };
    const wall = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      const p = toBerth(pad, x, z);
      const body = {
        center: new Vector3(p.x, y, p.z),
        half: new Vector3(w / 2, h / 2, d / 2),
        axis,
      };
      this.obstacles.push(body);
      return body.center;
    };
    this.roof = wall(0, base + 4.1, 0, 6, 0.2, 6);
    const mid = (base + top) / 2 + 2;
    wall(0, mid, -half, 6, top - base + 4, 0.22);
    for (const d of [-1, 1]) {
      wall(d * 2.88, mid, 0, 0.24, top - base + 4, 6);
      wall(d * 2.3, mid, half, 1.4, top - base + 4, 0.28);
    }
    wall(0, mid, half, 3.2, top - base - 4, 0.18);
    this.doors = [base, top].map((y) => ({
      y,
      open: false,
      center: wall(0, y + 2, half, 3.2, 4, 0.16),
    }));
    this.sync(0);
  }
  sync(time: number) {
    this.floor.height = eclipseCar(time);
    this.roof.y = this.floor.height + 4.1;
    for (const door of this.doors) {
      door.open = eclipseDoor(time, door.y === top) > 0.94;
      door.center.y = door.y + (door.open ? 6 : 2);
    }
  }
  aboard(p: { x: number; z: number }) {
    const h = toHub(this.pad, p);
    return Math.abs(h.x) <= half && Math.abs(h.z) <= half;
  }
  carry(walker: CharacterController) {
    const p = walker.pose.position;
    const { x, z } = toHub(this.pad, p);
    if (Math.abs(x) > half || z < -half || z > half + 0.85) return;
    const inside = z <= half;
    const door = this.doors.find((d) => Math.abs(p.y - d.y) < 3);
    const dz = door && !door.open && z > half - 0.85 ? half + (inside ? -0.85 : 0.85) - z : 0;
    const dy = inside ? this.floor.height + walker.pose.airborneHeight - p.y : 0;
    if (dz || Math.abs(dy) > 1e-10) {
      const angle = armYaw(this.pad);
      walker.reframe(identity, this.offset.set(-Math.sin(angle) * dz, dy, Math.cos(angle) * dz));
    }
  }
}
