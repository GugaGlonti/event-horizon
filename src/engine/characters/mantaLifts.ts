import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { mantaBay, mantaPads } from '@/engine/stations/mantaHangar';
import {
  apronGate,
  cabinHalf,
  carY,
  doorHalf,
  doorOpen,
  galleryX,
  liftPhase,
  mantaLifts,
  promenadeY,
  wingGate,
} from '@/engine/stations/mantaPromenade';
import { box } from './boardingLayout';
import type { CharacterController } from './CharacterController';
import type { Tread } from './deck';

const pad = mantaPads[0];
if (!pad) throw Error('Missing Manta walking berth');
export const [, originY] = pad.position;
const identity = new Quaternion();
const base = mantaBay.deck - originY,
  top = promenadeY - originY;

export class MantaLifts {
  readonly floor: Tread[] = [];
  readonly obstacles: Box[] = [];
  private readonly offset = new Vector3();
  private readonly cars;
  private buildCars(originX: number, originZ: number) {
    return mantaLifts.map((lift) => {
      const { side } = lift;
      const z = lift.z - originZ;
      const patch = (a: number, b: number, height: number) => {
        const slab = {
          x: (side * (a + b)) / 2 - originX,
          z,
          width: b - a,
          depth: 2 * cabinHalf,
          height,
          grade: 0,
        };
        this.floor.push(slab);
        return slab;
      };
      const car = patch(apronGate, wingGate, base);
      patch(wingGate, galleryX, top);
      const roof = {
        center: new Vector3(car.x, base + 3.8, z),
        half: new Vector3((wingGate - apronGate) / 2, 0.1, cabinHalf),
      };
      this.obstacles.push(roof);
      // Keep the tracking camera and paws clear of the inner handrails.
      for (const dir of [-1, 1]) {
        this.obstacles.push(
          box(
            (side * (apronGate + galleryX)) / 2 - originX,
            19,
            z + dir * 2.37,
            galleryX - apronGate,
            56,
            0.46,
          ),
        );
      }
      const gates = [false, true].map((upper) => {
        const x = side * (upper ? wingGate : apronGate) - originX;
        const y = upper ? top : base;
        for (const dir of [-1, 1])
          this.obstacles.push(
            box(x, 19, z + (dir * (cabinHalf + doorHalf)) / 2, 0.74, 56, cabinHalf - doorHalf),
          );
        // The glass closes the full height of the shaft above/below the door.
        this.obstacles.push(
          upper
            ? box(x, top - 25, z, 0.14, 50, doorHalf * 2)
            : box(x, base + 29, z, 0.14, 50, doorHalf * 2),
        );
        const blocker = { center: new Vector3(x, y + 2, z), half: new Vector3(0.06, 2, doorHalf) };
        this.obstacles.push(blocker);
        return { upper, blocker, open: 0, y };
      });
      return { lift, car, roof, gates };
    });
  }
  readonly originX: number;
  readonly originZ: number;
  constructor(originX: number, originZ: number) {
    this.originX = originX;
    this.originZ = originZ;
    this.cars = this.buildCars(originX, originZ);
    this.sync(0);
  }
  aboard(p: { x: number; z: number }) {
    const x = Math.abs(p.x + this.originX);
    return x >= apronGate && x <= wingGate;
  }
  sync(time: number) {
    for (const { lift, car, roof, gates } of this.cars) {
      const phase = liftPhase(lift, time);
      car.height = carY(phase) - originY;
      roof.center.y = car.height + 3.8;
      for (const gate of gates) {
        gate.open = doorOpen(phase, gate.upper);
        gate.blocker.center.y = gate.y + (gate.open > 0.94 ? 6 : 2);
      }
    }
  }
  carry(walker: CharacterController) {
    const p = walker.pose.position;
    const x = Math.abs(p.x + this.originX);
    if (x < apronGate - 1 || x > wingGate + 1) return;
    for (const { lift, car, gates } of this.cars) {
      if (Math.abs(p.z - car.z) > cabinHalf || lift.side * (p.x + this.originX) < 0) continue;
      const inside = this.aboard(p);
      let dx = 0;
      // Clear paws on either side of a closing threshold before moving the car.
      for (const { upper, open } of gates) {
        const d = x - (upper ? wingGate : apronGate);
        if (open <= 0.94 && Math.abs(d) < 0.8)
          dx = lift.side * ((upper === inside ? -0.8 : 0.8) - d);
      }
      const dy = inside ? car.height + walker.pose.airborneHeight - p.y : 0;
      if (dx || Math.abs(dy) > 1e-10) walker.reframe(identity, this.offset.set(dx, dy, 0));
      return;
    }
  }
}
