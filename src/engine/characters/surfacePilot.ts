import type { Air, SurfaceConditions } from '@/engine/planetary/surfaceConditions';

export const suitIds = ['flight', 'thermal', 'pressure', 'expedition'] as const;
export type SuitId = (typeof suitIds)[number];

export const suits = {
  flight: { name: 'Flight gear', sealed: false, insulated: false, runFactor: 1 },
  thermal: { name: 'Thermal suit', sealed: false, insulated: true, runFactor: 0.95 },
  pressure: { name: 'Pressure suit', sealed: true, insulated: false, runFactor: 0.9 },
  expedition: { name: 'Expedition suit', sealed: true, insulated: true, runFactor: 0.85 },
} as const;

export function recommendedSuit(local: SurfaceConditions): SuitId {
  if (local.air === 'clear') return local.thermal === 'mild' ? 'flight' : 'thermal';
  return local.thermal === 'mild' ? 'pressure' : 'expedition';
}

const airDamage: Record<Air, number> = { clear: 0, vacuum: 10, toxic: 6, thin: 4, dust: 2 };
export const fullHealth = 100;

// Damage is in pilot health points per active second. Each missing layer
// contributes independently, even when both hazards occur at once.
export function exposureRate(local: SurfaceConditions, suit: SuitId) {
  const gear = suits[suit];
  const air = gear.sealed ? 0 : airDamage[local.air];
  const thermal = gear.insulated || local.thermal === 'mild' ? 0 : local.thermal === 'cold' ? 2 : 3;
  return air + thermal;
}

export class SurfacePilot {
  suit: SuitId = 'flight';
  health = fullHealth;

  expose(local: SurfaceConditions, dt: number) {
    const damage = exposureRate(local, this.suit) * dt;
    this.health = this.health <= damage + 1e-8 ? 0 : this.health - damage;
  }
}
