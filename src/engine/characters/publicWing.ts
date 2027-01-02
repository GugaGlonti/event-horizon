import { Vector3, type VectorLike } from '@/engine/math/linear';

import {
  apronY,
  type SurfaceSite,
  serviceLocations,
  serviceWalls,
} from '@/engine/stations/portServices';
import { antennaNotesStand } from '@/engine/stations/rimeRooms';
import { surveyDeckY } from './deck';
import { roamingResidentsEnabled } from './residentConfig';
import type { WingTerminal } from './walkingTargets';

export { apronY };

function fixture(x: number, z: number, w: number, h: number, d: number) {
  return { center: new Vector3(x, surveyDeckY + h / 2, z), half: new Vector3(w / 2, h / 2, d / 2) };
}

interface AttendantPose {
  offset: number;
  yaw: number;
  travel: number;
  speed: number;
  yielding: boolean;
}

// One lateral lane per service entrance. Each visitor contributes their
// distance in doorway coordinates before the worker takes a single step.
const laneZ = -2.8;
const leftBay = -3.2;
const rightBay = 3;
const post = 0.35;
const clearance = 1.24; // half body width + pilot muzzle and turning margin
class Attendant {
  readonly body;
  readonly center;
  readonly aisle: number;
  constructor(x: number, z: number) {
    this.aisle = x;
    this.body = fixture(x + leftBay, z + laneZ, 1.04, 0.74, 0.66);
    this.center = this.body.center;
  }

  yaw = -Math.PI / 2;
  travel = 0;
  speed = 0;
  yielding = false;
  private clearFor = 0;
  private crossing = false;
  private left = Infinity;
  private right = Infinity;
  get offset() {
    return this.center.x - this.aisle;
  }
  apply(pose: AttendantPose) {
    this.center.x = this.aisle + pose.offset;
    this.yaw = pose.yaw;
    this.speed = pose.speed;
    this.travel = pose.travel;
    this.yielding = pose.yielding;
  }

  observe(x: number, z: number) {
    const distance = Math.abs(z - laneZ);
    if (distance < 6.5 && Math.abs(x) < 2.7) this.crossing = true;
    if (distance >= 1.02 || x < leftBay - clearance || x > rightBay + clearance) return;
    const dx = x - this.offset;
    if (dx <= 0) this.left = Math.min(this.left, -dx);
    if (dx >= 0) this.right = Math.min(this.right, dx);
  }

  step(time: number, dt: number, reserved: boolean) {
    const { left, right, crossing } = this;
    this.left = this.right = Infinity;
    this.crossing = false;
    this.speed = 0;
    this.clearFor = crossing ? 1.2 : Math.max(0, this.clearFor - dt);
    this.yielding = this.clearFor > 0;
    if (reserved) return;
    // If both escape routes are occupied, wait until one clears. Picking
    // whichever pilot was closest each tick would send us back and forth.
    if (Number.isFinite(left) && Number.isFinite(right)) {
      this.yielding = true;
      return;
    }
    const target = this.yielding
      ? left < right || (left === right && this.center.x > this.aisle + post)
        ? rightBay
        : leftBay
      : time % 18 < 9
        ? post
        : leftBay;
    const dx = Math.max(-dt * 1.35, Math.min(dt * 1.35, target - this.offset));
    if (Math.abs(dx) < 1e-6) return;
    if ((dx > 0 ? right : left) < clearance + Math.abs(dx)) {
      this.yielding = true;
      return;
    }
    const turn = (dx > 0 ? -Math.PI / 2 : Math.PI / 2) - this.yaw;
    const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += Math.max(-dt * 7, Math.min(dt * 7, angle));
    if (Math.abs(angle) > 0.12) return;
    this.center.x += dx;
    this.travel += Math.abs(dx);
    this.speed = Math.abs(dx) / dt;
  }
}

// The room owns one shutter per station. Solo visits use the same door logic.
export class ServiceShutter {
  fraction = 0;
  private hold = 0;
  private occupied = false;
  readonly attendant;
  constructor(x = 0, z = 0) {
    this.attendant = new Attendant(x, z);
  }
  observe(wing: PublicWing, p?: VectorLike) {
    if (!p) return;
    this.occupied ||= wing.atDoor(p);
    if (roamingResidentsEnabled)
      this.attendant.observe(p.x - wing.location.x, p.z - wing.location.z);
  }
  advance(time: number, dt: number, ready: boolean, reserved = false) {
    if (roamingResidentsEnabled) this.attendant.step(time, dt, reserved);
    this.hold = this.occupied ? 1.6 : Math.max(0, this.hold - dt);
    // Mount detail before opening, but never reinstate a solid shutter
    // around a pilot on the sill if the renderer temporarily unmounts.
    const open = this.hold > 0 && (ready || this.fraction === 1);
    this.fraction = Math.max(0, Math.min(1, this.fraction + (open ? 1 : -1) * dt * 1.6));
    this.occupied = false;
  }
}
export class PublicWing {
  readonly front: WingTerminal;
  readonly side: WingTerminal;
  readonly shop: WingTerminal | undefined;
  inShop(p: VectorLike) {
    const { shopX, z } = this.location;
    return (
      !!this.shop &&
      Math.abs(p.y - surveyDeckY) < 0.3 &&
      Math.abs(p.x - shopX) < 6.9 &&
      p.z < z &&
      p.z > z - 10.9
    );
  }
  readonly name: string;
  readonly location;
  readonly shutter;
  readonly attendant;
  readonly equipment;
  readonly walls;
  readonly obstacles;
  fraction = 0;
  ready = false;
  private readonly localDoor;
  sharedDoor: ServiceShutter | undefined;
  atDoor(p?: VectorLike) {
    const { x, z } = this.location;
    return !!p && Math.abs(p.x - x) < this.shutter.half.x + 1 && Math.abs(p.z - z) < 3.8;
  }
  setFraction(value: number) {
    this.fraction = value;
    this.shutter.center.y = surveyDeckY + this.shutter.half.y + (value === 1 ? 4 : 0);
  }
  private wanted = false;
  private readonly listeners = new Set<() => void>();
  readonly requested = () => this.wanted;
  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private request(next: boolean) {
    if (this.wanted === next) return;
    this.wanted = next;
    if (!next) this.ready = false;
    for (const fn of this.listeners) fn();
  }
  readonly site: SurfaceSite;
  private backup: boolean;
  readonly emergency = () => this.backup;
  switchLights() {
    if (this.site !== 'helios') return;
    this.backup = !this.backup;
    for (const fn of this.listeners) fn();
  }
  constructor(site: SurfaceSite, emergency: boolean, padX = 0) {
    this.site = site;
    this.backup = emergency;
    const industrial = site === 'rime';
    this.location = serviceLocations(site, padX);
    const { x, z, sideX, shopX, frontZ, sideZ } = this.location;
    this.localDoor = new ServiceShutter(x, z);
    this.attendant = this.localDoor.attendant;
    this.shutter = fixture(x, z, industrial ? 5.2 : 3.2, industrial ? 2.8 : 3.7, 0.2);
    this.walls = industrial
      ? []
      : [...serviceWalls(x, z), ...serviceWalls(sideX, z), ...serviceWalls(shopX, z)];
    this.equipment = industrial
      ? []
      : [
          fixture(x - 4.5, z - 7, 1.75, 2.1, 3.26),
          fixture(x + 4.5, z - 7, 1.75, 2.1, 3.26),
          fixture(shopX - 4.5, z - 7, 1, 0.8, 1.04),
          fixture(shopX + 4.5, z - 7, 1, 0.8, 1.04),
          fixture(sideX - 4.5, z - 7, 1, 0.8, 1.04),
          fixture(sideX + 4.5, z - 7, 1, 0.8, 1.04),
        ];
    this.name = industrial ? 'Field workshop' : site === 'haven' ? 'Haven Clinic' : 'Helios Clinic';
    this.front = {
      id: industrial ? 'relay' : 'clinic',
      label: industrial ? 'Survey relay' : 'Clinic reception',
      verb: 'read',
      height: 0.86,
      range: 2.22,
      body: industrial ? fixture(x, frontZ, 3.41, 2.22, 1.02) : fixture(x, frontZ, 4, 0.74, 1.12),
    };
    this.shop = industrial
      ? undefined
      : {
          id: 'gun-shop',
          label: 'Gun shop counter',
          verb: 'read',
          height: 0.86,
          range: 2.22,
          body: fixture(shopX, frontZ, 4, 0.74, 1.12),
        };
    this.side = industrial
      ? {
          id: 'antenna',
          label: 'Antenna service notes',
          verb: 'read',
          height: antennaNotesStand.height,
          range: 1.94,
          body: fixture(
            sideX,
            sideZ,
            antennaNotesStand.width,
            antennaNotesStand.height,
            antennaNotesStand.depth,
          ),
        }
      : {
          id: site === 'haven' ? 'supply' : 'power',
          label: site === 'haven' ? 'Supply counter' : 'Emergency lighting',
          verb: 'read',
          height: 0.83,
          range: 2.1,
          body: fixture(sideX, sideZ, 4, 1.26, 1.12),
        };
    this.obstacles = [
      ...this.walls,
      ...this.equipment,
      this.front.body,
      this.side.body,
      ...(this.shop ? [this.shop.body] : []),
      this.shutter,
      ...(roamingResidentsEnabled ? [this.attendant.body] : []),
    ];
  }
  step(time: number, dt: number, p?: VectorLike, reserved = false) {
    const { x, z, sideX } = this.location;
    const reach = this.wanted ? 23 : 16;
    const near =
      !!p &&
      Math.abs(p.z - z) < reach &&
      Math.min(Math.abs(p.x - x), Math.abs(p.x - sideX)) < reach;
    this.request(near || this.fraction > 0);
    if (this.sharedDoor) {
      if (roamingResidentsEnabled) this.attendant.apply(this.sharedDoor.attendant);
      this.setFraction(this.sharedDoor.fraction);
    } else {
      this.localDoor.observe(this, p);
      this.localDoor.advance(time, dt, this.ready, reserved);
      this.setFraction(this.localDoor.fraction);
    }
  }
}
