import type { AiConfig, ShipConfig } from '@/engine/combat/combatTypes';
import { FLIGHT_CONFIG, KESTREL_FLIGHT_CONFIG } from '@/engine/simulation/config';

export const PLAYER_SHIP: ShipConfig = {
  name: 'Kestrel',
  mass: 12,
  radius: 5,
  flight: KESTREL_FLIGHT_CONFIG,
  defense: {
    shields: 100,
    hull: 100,
    // Three points per P12 hit. Keep collision damage and repair costs in their original units.
    weaponDamageScale: 3 / 16,
    regeneration: 10,
    regenerationDelay: 4,
  },
  missile: {
    interval: 1.4 / 1.5,
    damage: 85,
    speed: 320,
    lifetime: 7,
    radius: 0.9,
    aimAssistAngle: 0,
    range: 2240,
    velocityInheritance: 1,
    turnRate: 1.6,
    lockRange: 2200,
    lockAngle: Math.PI / 3,
  },
  railgun: {
    chargeTime: 0.8,
    interval: 0.8,
    damage: 120,
    range: 3500,
    radius: 0.25,
    duration: 0.25,
  },
  flak: {
    interval: 0.5,
    damage: 10,
    speed: 650,
    lifetime: 0.5,
    radius: 0.25,
    aimAssistAngle: 0,
    range: 325,
    velocityInheritance: 1,
    pellets: 12,
    spreadAngle: 0.14,
  },
  laser: {
    interval: 0.07,
    damage: 16,
    speed: 1000,
    lifetime: 2,
    radius: 0.6,
    aimAssistAngle: 0.04,
    range: 2000,
    velocityInheritance: 1,
    hardpoints: [
      [2.65, 0, -6],
      [-2.65, 0, -6],
    ],
    firingMode: 'alternating',
  },
};
export const ENEMY_SHIP: ShipConfig = {
  name: 'Corsair',
  missile: PLAYER_SHIP.missile,
  railgun: PLAYER_SHIP.railgun,
  flak: PLAYER_SHIP.flak,
  mass: 10,
  radius: 5,
  flight: { ...FLIGHT_CONFIG, maxSpeed: 135, acceleration: 36, maxAngularSpeed: [0.75, 0.7, 1.2] },
  defense: {
    shields: 45,
    hull: 55,
    weaponDamageScale: 1 / 4,
    regeneration: 4,
    regenerationDelay: 6,
  },
  laser: {
    ...PLAYER_SHIP.laser,
    interval: 0.85 / 1.5,
    damage: 12,
    speed: 650,
    lifetime: 2.4,
    range: 1560,
    radius: 0.7,
    aimAssistAngle: 0,
  },
};
export const PRACTICE_TARGET: ShipConfig = {
  ...ENEMY_SHIP,
  name: 'Practice drone',
  defense: { shields: 30, hull: 50, regeneration: 0, regenerationDelay: 6 },
};
// Speeds scale with the fitted turn speed. Distances are in metres and times in seconds.
export const FIGHTER_TACTICS = {
  pursuit: 2.8,
  patrol: 0.55,
  orbit: 0.35,
  interceptSeconds: 2.5,
  spacingSeconds: 1.6,
  homeTolerance: 160,
  separation: 80,
  separationSeconds: 0.65,
  matchVelocity: 0.8,
} as const;

export const AI_CONFIG: AiConfig = {
  detectionRange: 1800,
  disengageRange: 2800,
  attackRange: 950,
  preferredDistance: 220,
  aimTolerance: 0.035,
  evadeDistance: 130,
  evadeDuration: 2.2,
  evadeOnHit: true,
  reactionTime: 0.15,
  aimError: 0.012,
  aggressiveness: 0.65,
  maneuverability: 0.85,
  retreatHull: 0.25,
};
export const ENCOUNTER_CONFIG = {
  enemies: 5,
  maximumEnemies: 10,
  asteroids: 8,
  patrolRadius: 240,
  safeStartRadius: 900,
  spawnDistance: 600,
  spawnSpacing: 100,
  spawnRadius: 170,
  arrivalDelay: 8,
  respawnDelay: 12,
  spawnProtection: 3,
  retryDelay: 2,
} as const;
// Reference radii in metres for a close pass in clear space.
// Leave a quarter of lateral thrust for changing heading and correcting drift.
export const COMBAT_TURN = { innerRadius: 75, outerRadius: 100, lateralShare: 0.75 } as const;

export const TARGETING_CONFIG = { range: 3500, aheadAngle: Math.PI / 3 } as const;

/** Simulation budgets also enforced by the snapshot schema. */
export const COMBAT_ENTITY_LIMITS = Object.freeze({
  ships: 42,
  projectiles: 192,
  effects: 96,
  events: 128,
  tracers: 32,
});

export const WEAPON_CHOICES = [
  { slot: 1, label: 'Gun' },
  { slot: 2, label: 'Missiles' },
  { slot: 3, label: 'Railgun' },
  { slot: 4, label: 'Flak scattergun' },
] as const;
