import type { UrbanBox, UrbanPlan } from './urbanLayout';

// All planting and seating faces the east-west walk. Its six metre opening
// continues the whole width of the Skyrail ramp to the fountain lookout.
export function gardenDeck(plan: UrbanPlan) {
  const deck = plan.decks.find((d) => d.id === 'gardens');
  if (!deck) throw Error('Missing North Gardens walk');
  return deck;
}

export const gardenBeds = [
  [-7, -6.7],
  [-7, 6.7],
  [10, -6.7],
  [10, 6.7],
] as const;
export const gardenBanks = [
  [1, -5.24, 0],
  [1, 5.24, Math.PI],
] as const;
export const lookout = 16.4;
export const pavilion = -13;

export function northGardens(plan: UrbanPlan) {
  const [x, y, z] = gardenDeck(plan).center;
  const tall = plan.profile !== 'helios';
  const block = (
    id: string,
    u: number,
    v: number,
    w: number,
    h: number,
    d: number,
    base = 0,
  ): UrbanBox => ({
    id: `gardens/${id}`,
    center: [x + u, y + base + h / 2, z + v],
    size: [w, h, d],
    yaw: 0,
  });
  for (const [i, [u, v]] of gardenBanks.entries()) {
    plan.solids.push(block(`seats-${i}`, u, v, 5.76, 1.023, 1.28));
    plan.solids.push(block(`border-${i}`, u, v * 1.36, 8.52, 0.68, 1.68));
  }
  for (const [i, [u, v]] of gardenBeds.entries()) {
    plan.solids.push(block(`bed-${i}`, u, v, 3.54, 0.76, 3.54));
    if (tall) {
      plan.solids.push(block(`trunk-${i}`, u, v, 0.43, 4.52, 0.43, 0.76));
      plan.flight.push(block(`grove-${i}`, u, v, 3.7, 5.42, 3.7));
    }
  }
  if (tall) {
    const roof = block('roof', pavilion, 0, 4.34, 0.92, 10, 2.84);
    plan.solids.push(roof);
    plan.flight.push(block('shelter', pavilion, 0, 4.34, 3.76, 10));
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        plan.solids.push(block(`post-${a}-${b}`, pavilion + 2 * a, 4.86 * b, 0.19, 3.64, 0.21));
  }
  for (const side of [-1, 1])
    plan.solids.push(block(`windbreak-${side}`, pavilion, side * 4.86, 3.8, 1.19, 0.9));
  plan.solids.push(block('compass', lookout, 0, 4.98, 1.17, 4.98));
  // Start under the station-side shelter (between windbreaks at Helios).
  plan.walks.push({ id: 'gardens', from: [x + pavilion, y, z], to: [x + 11, y, z] });
}
