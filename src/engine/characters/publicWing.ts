import { Vector3, type VectorLike } from '@/engine/math/linear';

import { contacts, type WingTerminal, type WorkshopTarget } from './surveyWorkshop';
import type { PortSite } from './walkingPorts';

export const apronY = -5.76;
export const entrance = 31.5;
export const wingFloor = { x: 18, z: 37, width: 12, depth: 11, height: apronY, grade: 0 };
function fixture(x: number, z: number, w: number, h: number, d: number) {
  return { center: new Vector3(x, apronY + h / 2, z), half: new Vector3(w / 2, h / 2, d / 2) };
}
export const wingWalls = [
  fixture(14.25, entrance, 4.5, 3.8, 0.22),
  fixture(21.75, entrance, 4.5, 3.8, 0.22),
  fixture(12, 37, 0.22, 3.8, 11),
  fixture(24, 37, 0.22, 3.8, 11),
  fixture(18, 42.4, 12, 3.8, 0.22),
];

// The cross-aisle worker retreats to a side bay when the pilot approaches.
// Test the proposed step against the pilot, including during a reversal.
class Attendant {
  readonly body = fixture(14.8, 34.3, 1.04, 0.74, 0.66);
  readonly center = this.body.center;
  yaw = -Math.PI / 2;
  travel = 0;
  speed = 0;
  yielding = false;
  private clearFor = 0;
  step(time: number, dt: number, p?: VectorLike) {
    const { x, z } = this.center;
    const crossing = p && p.z > 28 && p.z < 38 && Math.abs(p.x - 18) < 2.7;
    this.clearFor = crossing ? 1.2 : Math.max(0, this.clearFor - dt);
    this.yielding = this.clearFor > 0;
    const target = this.yielding
      ? x > 18.35 || (p && p.x < x && Math.abs(z - p.z) < 1.02)
        ? 21
        : 14.8
      : time % 18 < 9
        ? 18.35
        : 14.8;
    this.speed = 0;
    const dx = Math.max(-dt * 1.35, Math.min(dt * 1.35, target - x));
    if (Math.abs(dx) < 1e-6) return;
    if (p && Math.abs(z - p.z) < 1.02 && Math.abs(x + dx - p.x) < 1.24 && (p.x - x) * dx > 0) {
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

// Only the shell and collision data persist across a visit. The inner shutter
// will not expose an empty room while the renderer mounts the detail batches.
export class PublicWing {
  readonly front: WingTerminal;
  readonly side: WorkshopTarget;
  readonly name: string;
  readonly shutter = fixture(18, entrance, 3.05, 3.7, 0.2);
  readonly attendant = new Attendant();
  readonly equipment = [
    fixture(13.45, 39.2, 1.74, 1.15, 3.26),
    fixture(22.5, 40.5, 1.65, 1.45, 2.1),
  ];
  readonly obstacles;
  fraction = 0;
  ready = false;
  private hold = 0;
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
  readonly site: Exclude<PortSite, 'orbital'>;
  private backup: boolean;
  readonly emergency = () => this.backup;
  switchLights() {
    if (this.site !== 'helios') return;
    this.backup = !this.backup;
    for (const fn of this.listeners) fn();
  }
  constructor(site: Exclude<PortSite, 'orbital'>, emergency: boolean) {
    this.site = site;
    this.backup = emergency;
    const industrial = site === 'rime';
    this.name = industrial ? 'Relay workshop' : site === 'haven' ? 'Haven Clinic' : 'Helios Clinic';
    this.front = {
      id: industrial ? 'relay' : 'clinic',
      label: industrial ? 'Survey relay' : 'Clinic reception',
      verb: 'read',
      height: 0.86,
      range: 2.22,
      body: fixture(18, 40, 4, 0.74, 1.12),
    };
    this.side = industrial
      ? { ...contacts[1], body: fixture(21.7, 36.8, 0.91, 0.71, 0.66) }
      : {
          id: site === 'haven' ? 'supply' : 'power',
          label: site === 'haven' ? 'Supply counter' : 'Emergency lighting',
          verb: 'read',
          height: 0.83,
          range: 2.1,
          body: fixture(21.7, 36.8, 1.05, 1.26, 2),
        };
    this.obstacles = [
      ...wingWalls,
      ...this.equipment,
      this.front.body,
      this.side.body,
      this.shutter,
      this.attendant.body,
    ];
  }
  step(time: number, dt: number, p?: VectorLike, reserved = false) {
    const near = !!p && p.x > 10 && p.z >= (this.wanted ? 12 : 18);
    this.request(near || this.fraction > 0);
    if (reserved) this.attendant.speed = 0;
    else this.attendant.step(time, dt, p);
    const occupied = !!p && p.x > 15.5 && p.x < 20.5 && Math.abs(p.z - entrance) < 3.8;
    this.hold = occupied ? 1.6 : Math.max(0, this.hold - dt);
    this.fraction = Math.max(
      0,
      Math.min(1, this.fraction + (this.hold && this.ready ? 1 : -1) * dt * 1.6),
    );
    this.shutter.center.y = apronY + 1.85 + (this.fraction === 1 ? 3.9 : 0);
  }
}
