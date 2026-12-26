import { z } from 'zod';
import type { CityLayout } from './cityLayout';

// Only changes relative to the generated layout belong in a save or a future
// snapshot. Bump this when a plot key can come to denote a different building.
const faction = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const snapshot = z.strictObject({
  version: z.literal(1),
  cityId: z.string(),
  seed: z.int(),
  owner: faction.nullable(),
  damage: z.record(z.string(), z.int().min(1).max(100)),
  capture: z.strictObject({ claimant: faction, progress: z.int().min(1).max(99) }).nullable(),
});
export type CityState = z.infer<typeof snapshot>;

// Internal authority outcomes only. Do not accept these as network intentions.
export type CityChange =
  | { type: 'damage' | 'repair'; buildingId: string; points: number }
  | { type: 'capture'; claimant: string; points: number }
  | { type: 'interrupt' };

export function initialCityState(
  { cityId, seed }: CityLayout,
  owner: string | null = null,
): CityState {
  return snapshot.parse({ version: 1, cityId, seed, owner, capture: null, damage: {} });
}

function checkLayout(layout: CityLayout, state: CityState) {
  if (layout.cityId !== state.cityId || layout.seed !== state.seed)
    throw new Error('City layout mismatch');
}
export function cityOperations(layout: CityLayout, state: CityState) {
  checkLayout(layout, state);
  let command = false,
    power = false,
    shipyard = false,
    survivors = 0;
  for (const building of layout.buildings) {
    if (destroyed(state, building.id)) continue;
    survivors++;
    if (building.use === 'command') command = true;
    if (building.use === 'power') power = true;
    if (building.use === 'shipyard') shipyard = true;
  }
  return {
    command,
    power,
    shipyard: power && shipyard,
    ruined: survivors === 0,
    capturable: survivors > 0 && !command,
  };
}

export function readCityState(layout: CityLayout, data: unknown): CityState {
  const state = snapshot.parse(data);
  const known = new Set(layout.buildings.map((b) => b.id));
  if (Object.keys(state.damage).some((id) => !known.has(id))) throw new Error('Unknown building');
  const ops = cityOperations(layout, state);
  if (state.capture && (!ops.capturable || state.capture.claimant === state.owner))
    throw new Error('Invalid capture');
  return state;
}

export function applyCityChange(
  layout: CityLayout,
  state: CityState,
  change: CityChange,
): CityState {
  checkLayout(layout, state);
  if (change.type === 'interrupt') return state.capture ? { ...state, capture: null } : state;
  if (!Number.isInteger(change.points) || change.points <= 0 || change.points > 100)
    throw new Error('Invalid city change');
  if (change.type === 'capture') {
    const claimant = faction.parse(change.claimant);
    if (
      claimant === state.owner ||
      !cityOperations(layout, state).capturable ||
      (state.capture && state.capture.claimant !== claimant)
    )
      return state;
    const progress = (state.capture?.progress ?? 0) + change.points;
    return progress >= 100
      ? { ...state, owner: claimant, capture: null }
      : { ...state, capture: { claimant, progress } };
  }
  const id = change.buildingId;
  if (!layout.buildings.some((b) => b.id === id)) throw new Error('Unknown building');
  const previous = state.damage[id] ?? 0;
  const amount = Math.max(
    0,
    Math.min(100, previous + (change.type === 'damage' ? change.points : -change.points)),
  );
  if (previous === amount) return state;
  const damage = { ...state.damage };
  if (amount) damage[id] = amount;
  else delete damage[id];
  const next = { ...state, damage };
  if (next.capture && !cityOperations(layout, next).capturable) next.capture = null;
  return next;
}

export function destroyed(state: CityState, id: string) {
  return state.damage[id] === 100;
}

/** Resolve from the intact plan each time. Repair restores the exact original
 * parts, without moving neighbours or modifying any cached station colliders. */
export function survivingStructures(layout: CityLayout, state: CityState) {
  checkLayout(layout, state);
  return {
    buildings: layout.buildings.filter((b) => !destroyed(state, b.id)),
    collisionBoxes: layout.collisionBoxes.filter(
      (b) => !b.buildingId || !destroyed(state, b.buildingId),
    ),
  };
}
