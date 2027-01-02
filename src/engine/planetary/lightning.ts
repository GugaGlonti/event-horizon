import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { weatherAt } from './environment';
import { seededRandom } from './seededRandom';
import { MAX_STORMS, stormCellsAt } from './stormCells';
import { surfaceHeight } from './terrain';

// Each storm gets one opportunity per rotation of the slots. Even overlapping
// cells cannot fire simultaneously. All endpoints are body-local metres.
export const STRIKE_INTERVAL = 1.65;
export const FLASH_DURATION = 0.46;
export const SOUND_SPEED = 343;
export const THUNDER_RANGE = 12000;

export function lightningStrike(body: CelestialDefinition, slot: number) {
  if (!body.atmosphere?.height || !body.climate?.weather.includes('rain')) return null;
  const seed = (body.terrain?.seed ?? body.surface.seed) ^ Math.imul(slot, 0x85ebca6b);
  const random = seededRandom(seed || 1);
  const time = slot * STRIKE_INTERVAL + 0.1 + random() * 0.8;
  const cell = stormCellsAt(body, time).find((c) => (c.path.index - slot) % MAX_STORMS === 0);
  if (!cell || cell.power < 0.5) return null;

  const axis = new Vector3().crossVectors(cell.path.start, cell.path.tangent);
  const across = new Vector3().crossVectors(axis, cell.center);
  const bearing = random() * 2 * Math.PI;
  const radial = Math.sqrt(random()) * 0.58 * cell.path.radius;
  const up = new Vector3()
    .copy(cell.center)
    .multiplyScalar(Math.cos(radial))
    .addScaledVector(axis, Math.sin(radial) * Math.sin(bearing))
    .addScaledVector(across, Math.sin(radial) * Math.cos(bearing));
  const weather = weatherAt(body, time, up);
  if (!weather.electrical || weather.stormId !== cell.path.id) return null;

  const ground = surfaceHeight(body, up);
  const top = Math.min(ground + cell.height, body.atmosphere.height);
  if (top < ground + 2000) return null;
  const kind = random() < 0.45 ? ('ground' as const) : ('cloud' as const);
  const base = kind === 'ground' ? ground : ground + (top - ground) * 0.48;
  const end = up.clone().multiplyScalar(body.radius + base);
  const span = (kind === 'ground' ? 0.16 : 0.78) * (top - ground);
  const start = up
    .multiplyScalar(body.radius + ground + (top - ground) * (0.65 + random() * 0.24))
    .addScaledVector(across, (random() - 0.5) * span)
    .addScaledVector(axis, (random() < 0.5 ? -1 : 1) * span);
  return { id: `${cell.path.id}/${slot}`, stormId: cell.path.id, kind, seed, time, start, end };
}

export type LightningStrike = NonNullable<ReturnType<typeof lightningStrike>>;
