import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { CombatShip, ShipConfig } from './combatTypes';
import { ENEMY_SHIP } from './config';

export const carrier = 'cv-daybreak';
export const destroyer = 'dd-halberd';
export const capitalIds = [carrier, destroyer] as const;
export type CapitalId = (typeof capitalIds)[number];
export function isCapital(id: string): id is CapitalId {
  return id === carrier || id === destroyer;
}
export function escort(id: string) {
  return id.startsWith('wing-') || id.startsWith('guard-') || id === carrier;
}
export function raid(id: string) {
  return id.startsWith('raid-') || id === destroyer;
}
export const capitalTypes = {
  [carrier]: {
    asset: 'meridian-daybreak',
    name: 'Daybreak',
    class: 'Capital',
    role: 'Carrier',
    crew: 184,
    span: 11,
    height: 21,
    engine: 99,
  },
  [destroyer]: {
    asset: 'cinder-halberd',
    name: 'Halberd',
    class: 'Capital',
    role: 'Destroyer',
    crew: 82,
    span: 19,
    height: 16,
    engine: 70,
  },
} as const;
export function capitalConfig(id: CapitalId): ShipConfig {
  const ally = id === carrier;
  return {
    ...ENEMY_SHIP,
    name: capitalTypes[id].name,
    mass: ally ? 8500 : 4100,
    radius: ally ? 66 : 48,
    defense: {
      hull: ally ? 2050 : 2300,
      shields: ally ? 620 : 450,
      regeneration: 16,
      regenerationDelay: 4,
    },
    flight: {
      ...ENEMY_SHIP.flight,
      acceleration: ally ? 1 : 2,
      maxSpeed: ally ? 5 : 9,
      brakeDeceleration: 4,
      maxAngularSpeed: ally ? [0.04, 0.04, 0.05] : [0.08, 0.08, 0.09],
    },
  };
}

export type Sections = { battery: number; drive: number; generator: number };
export function sections(): Sections {
  return { battery: 100, drive: 100, generator: 100 };
}
/** Local hit sectors on the swept shield volume. Stern drives, dorsal battery, ventral core. */
export function breach(ship: CombatShip, point: Readonly<Vector3>, hullDamage: number) {
  if (!ship.sections || hullDamage <= 0) return;
  const local = new Vector3()
    .subVectors(point, ship.position)
    .applyQuaternion(new Quaternion().copy(ship.orientation).invert());
  const zone =
    local.z > ship.radius * 0.4 ? 'drive' : local.y > ship.radius * 0.15 ? 'battery' : 'generator';
  ship.sections[zone] = Math.max(0, ship.sections[zone] - hullDamage * 0.35);
}
