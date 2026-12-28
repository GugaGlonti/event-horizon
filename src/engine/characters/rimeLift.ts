import { Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import {
  doorClearance,
  ElevatorSchedule,
  elevatorDoorClear,
  travelFraction,
} from '@/engine/stations/elevator';
import { box } from './boardingLayout';
import type { CharacterController } from './CharacterController';
import type { Tread } from './deck';
import { surveyDeckY as base } from './deck';
import { ElevatorRider } from './elevatorRider';

export const rimeFlights = [
  { start: -48, rise: 0 },
  { start: -65, rise: 6 },
];
export const rimeLiftX = -76;
export const rimeLiftZ = -85.5;
// The two returns include the square corners. Rail runs stop flush at the
// openings, leaving no crossing pane or double floor at either turn.
export const bridgeDecks = [
  { x: -95.25, z: -81, width: 10.5, depth: 5 },
  { x: -98, z: -62, width: 5, depth: 33 },
  { x: -98.75, z: -43, width: 6.5, depth: 5 },
];
export const bridgeWindows = [
  { x: -95.25, z: -83.5, length: 10.5, alongZ: false, side: -1 },
  { x: -92.75, z: -78.5, length: 5.5, alongZ: false, side: 1 },
  { x: -100.5, z: -64.5, length: 38, alongZ: true, side: -1 },
  { x: -95.5, z: -59.5, length: 38, alongZ: true, side: 1 },
  { x: -101.25, z: -45.5, length: 1.5, alongZ: false, side: -1 },
  { x: -98.75, z: -40.5, length: 6.5, alongZ: false, side: 1 },
];
export const rimeSchedule = new ElevatorSchedule(0, 12, 8, 6);
export const rimeStroke = 2.8;

export function rimeLiftHeight(time: number) {
  return rimeSchedule.height(time);
}

export function rimeGateHeight(time: number, upper: boolean) {
  return rimeStroke * rimeSchedule.door(time, upper);
}

function shutter(x: number) {
  return { center: new Vector3(x, 0, rimeLiftZ), half: new Vector3(0.06, 0, 2) };
}

/** One set of berth-local fixtures per Concourse. Only the clock is shared. */
export class RimeLift {
  readonly floor: Tread[] = [];
  readonly obstacles: Box[] = [];
  private readonly car: Tread;
  private readonly east;
  private readonly west;
  private readonly roof;
  private readonly rider = new ElevatorRider();
  private time = 0;
  private resumed = false;

  constructor(padX: number) {
    const patch = (x: number, height: number, z: number, width: number, depth: number) => {
      const slab = { x: x - padX, z, width, depth, height: base + height, grade: 0 };
      this.floor.push(slab);
      return slab;
    };
    const wall = (x: number, z: number, width: number, depth: number, top: number, bottom = 0) => {
      this.obstacles.push(box(x - padX, base + (bottom + top) / 2, z, width, top - bottom, depth));
    };
    // Two flights, each with fifty 120 mm risers, below the pilot step limit.
    // A tiny overlap prevents double precision cracks between berth frames.
    for (const { start, rise } of rimeFlights) {
      for (let i = 0; i < 50; i++)
        patch(start - (i + 0.5) * 0.26, rise + (i + 1) * 0.12, -81, 0.260001, 5);
      for (const z of [-83.5, -78.5])
        for (let i = 0; i < 10; i++)
          wall(start - (i + 0.5) * 1.3, z, 1.3, 0.16, rise + (i + 1) * 0.6 + 1.16);
    }
    patch(-63, 6, -81, 4, 5);
    for (const z of [-83.5, -78.5]) wall(-63, z, 4, 0.16, 7.16);

    wall(-84, -76, 12, 0.18, 13.16);
    wall(-84, -87.5, 12, 0.18, 13.16);
    wall(-78, -77.25, 0.18, 2.5, 13.16);
    wall(-78.4, -83.5, 0.8, 0.18, 13.16);
    wall(-90, -77.25, 0.2, 2.5, 16, 11.8);
    wall(-90, -85.5, 0.2, 4, 16, 11.8);
    for (const { x, z, width, depth } of bridgeDecks) {
      wall(x, z, width, depth, 16.3, 15.85);
    }
    for (const { x, z, length, alongZ } of bridgeWindows) {
      wall(x, z, alongZ ? 0.28 : length, alongZ ? length : 0.28, 16, 11.6);
    }

    this.car = patch(rimeLiftX, 0, rimeLiftZ, 4, 4);
    for (const z of [-83.5, -87.5]) wall(rimeLiftX, z, 4.2, 0.6, 16);
    this.east = shutter(this.car.x + 2);
    this.west = shutter(this.car.x - 2);
    this.roof = {
      center: new Vector3(this.car.x, 0, rimeLiftZ),
      half: new Vector3(1.97, 0.1, 1.95),
    };
    this.obstacles.push(this.east, this.west, this.roof);
    wall(-78, rimeLiftZ, 0.12, 4, 11.95);
    this.sync(0);
  }

  sync(time: number) {
    this.resumed = Math.abs(time - this.time) > 0.1;
    this.time = time;
    this.car.height = base + rimeLiftHeight(time);
    this.roof.center.y = this.car.height + 2.99;
    for (let i = 0; i < 2; i++) {
      const upper = i === 1;
      const gate = upper ? this.west : this.east;
      const opening = rimeSchedule.door(time, upper);
      const bottom = (upper ? 12 : 0) + (elevatorDoorClear(opening) ? rimeStroke * opening : 0);
      gate.half.y = (16 - bottom) / 2;
      gate.center.y = base + bottom + gate.half.y;
    }
  }

  carry(walker: CharacterController) {
    const p = walker.pose.position;
    if (Math.abs(p.z - rimeLiftZ) > 2 || Math.abs(p.x - this.car.x) > 3) return;
    const west = p.x < this.car.x;
    const gate = west ? this.west : this.east;
    const distance = p.x - gate.center.x;
    const inside = west ? distance > 0 : distance < 0;
    // Keep an animal straddling a closing door on the side containing its
    // centre. Clear muzzle and tail before the descending shutter reaches
    // head height, even during a jump. Never move a waiting pilot vertically.
    const t = rimeSchedule.phase(this.time) - (west ? rimeSchedule.leg : 0);
    const clearance =
      this.resumed ||
      (t >= rimeSchedule.dwell - rimeSchedule.doorSeconds && t <= rimeSchedule.dwell)
        ? 0.7 * travelFraction((1 - rimeSchedule.door(this.time, west)) / (1 - doorClearance))
        : 0;
    const dx =
      Math.abs(distance) < clearance
        ? (distance < 0 || (distance === 0 && west) ? -clearance : clearance) - distance
        : 0;
    this.rider.carry(walker, inside, this.car.height, dx);
  }
}
