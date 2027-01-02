import { Vector3, type VectorLike } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import type { Section } from '@/engine/stations/combatSections';

export interface GroundTarget {
  id: string;
  body: Box;
  hp: number;
  hit: number;
  movable?: Vector3;
  switchHit?(shot: number): void;
  damaged?(amount: number, cause: 'shot' | 'grenade' | 'melee', shot: number): void;
}

export class RangePlate implements GroundTarget {
  movable?: Vector3;
  readonly id: string;
  readonly body: Box;
  hp = 100;
  hit = -10;
  travel = 0;
  shots = 0;
  damage = 0;
  lastDischarge = 0;
  hits = 0;
  attempts = 0;
  readonly recoil: number[] = [];
  score = 0;
  bulls = 0;
  readonly marks: { x: number; y: number }[] = [];

  readonly kind: 'plate' | 'dummy' | 'crate' | 'moving' | 'popup' | 'pattern';
  constructor(id: string, body: Box, kind: RangePlate['kind'] = 'plate') {
    this.kind = kind;
    this.id = id;
    this.body = body;
  }

  record(point: VectorLike) {
    const x = point.x - this.body.center.x;
    const y = point.y - this.body.center.y;
    const r = Math.hypot(x, y);
    this.hits++;
    if (r <= 0.1) this.bulls++;
    this.score += r <= 0.1 ? 10 : r <= 0.22 ? 8 : r <= 0.36 ? 6 : r <= 0.51 ? 4 : 2;
    if (this.marks.length === 24) this.marks.shift();
    this.marks.push({ x, y });
  }
}

export interface ShootingRange {
  sections?: readonly Section[];
  update?(time: number): void;
  armory?: { x: number; z: number; halfWidth: number; halfDepth: number; y: number };
  medical?: VectorLike;
  racks?: readonly (VectorLike & { weapon: 'pistol' | 'rifle' })[];
  line: number;
  materials?: ReadonlyMap<Box, 'concrete' | 'ground' | 'metal'>;
  plates: RangePlate[];
  dispensers: readonly VectorLike[];
}

// These are moving walking contacts. The training deck and rendering use the same boxes.
export function practiceTargets(solids: Box[], plates: RangePlate[], floor: number) {
  function add(kind: RangePlate['kind'], x: number, z: number, w: number, h: number, d: number) {
    const center = new Vector3(x, floor + h / 2, z - d / 2);
    const body = { center, half: new Vector3(w / 2, h / 2, d / 2) };
    const plate = new RangePlate(kind, body, kind);
    solids.push(body);
    plates.push(plate);
    return { center, plate };
  }
  add('pattern', 5.57, -30.62, 1.55, 1.9, 0.1);
  const moving = add('moving', 36, -46, 1.5, 1.9, 0.18);
  const popup = add('popup', 47, -39, 1.5, 1.9, 0.18);
  add('dummy', -11, -29, 0.7, 0.94, 0.5);
  for (const x of [11, 13, 15]) {
    const center = new Vector3(x, floor + 0.47, -39 + Math.abs(x - 13) * 0.45);
    const body = { center, half: new Vector3(0.35, 0.47, 0.25) };
    solids.push(body);
    plates.push(new RangePlate(`dummy-${x}`, body, 'dummy'));
  }
  const crate = add('crate', -14, -29, 0.92, 0.85, 0.85);
  crate.plate.movable = crate.center;
  return (time: number) => {
    moving.center.x = 36 + 1.55 * Math.sin(time * 1.1);
    popup.center.y = floor + 0.95 - 2.1 * Math.min(1, Math.max(0, Math.sin(time * 1.4) * 4));
    if (!crate.plate.hp) crate.center.y = floor - 1;
  };
}
