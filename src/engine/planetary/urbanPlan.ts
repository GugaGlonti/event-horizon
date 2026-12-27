import type { StationBox } from '@/engine/stations/stationTypes';
import { yawRotation } from './cityPlan';
import type { SettlementDefinition } from './environmentTypes';
import { havenStreet } from './havenStreet';
import { heliosStreet } from './heliosStreet';
import { northGardens } from './northGardens';
import { rimeStreet } from './rimeStreet';
import { skyway } from './skyway';
import { StreetPlan, type UrbanPlan } from './urbanLayout';
import { transitLine, transitSolids } from './urbanTransit';

export type { UrbanPlan } from './urbanLayout';

const profiles = {
  helios: { x: -297, z: 140, yaw: -0.19, name: 'Helios Central', build: heliosStreet },
  haven: { x: -194, z: 144, yaw: -0.48, name: 'Haven Quay', build: havenStreet },
  rime: { x: -239, z: 142, yaw: -0.61, name: 'Sheltered high street', build: rimeStreet },
};
const plans = new WeakMap<SettlementDefinition, UrbanPlan>();
export function urbanPlan(city: SettlementDefinition): UrbanPlan | undefined {
  const prior = plans.get(city);
  if (prior) return prior;
  const line = transitLine(city);
  if (!line) return;
  const pad = city.radius * 0.64,
    profile = line.site;
  const { x, z, yaw, name, build } = profiles[profile];
  const plan: UrbanPlan = {
    version: 1,
    id: city.id,
    profile,
    street: [x, 0.4, pad + z],
    yaw,
    name,
    seed: city.seed,
    pad,
    venues: [],
    solids: [],
    flight: [],
    decks: [],
    walks: [],
    line,
  };
  const path = (id: string, a: number, b: number, z: number, depth: number) =>
    plan.decks.push({
      id,
      center: [(a + b) / 2, 0.4, pad + z],
      width: b - a,
      depth,
      yaw: 0,
      grade: 0,
    });
  const east = profile === 'helios' ? 130 : 80;
  const landing = line.x + (line.ramp ? 49 : 12);
  path('port', landing - 3, east + 4, 75, 8);
  path('street', x - 4, landing + 4, 117, 6);
  path('platform', landing - 3, landing + 3, 97, 46);
  path('apron', east - 3, east + 3, 68, 8);
  path('square', x - 4, x + 4, (117 + z) / 2, z - 116);
  path('gardens', landing - 3, landing + 39, -318, 20);
  // Keep the crossing, ramp landing and door approach clear. Set all signs
  // on the verge of the continuous walk between the port and stop A.
  for (let i = 0; i < 4; i++) {
    const u = east - ((east - landing) * i) / 4;
    plan.solids.push({
      id: `public-sign-${i}`,
      center: [u - 6, 1.81, pad + 78.47],
      size: [0.28, 2.82, 3.54],
      yaw: 0,
    });
  }
  if (profile === 'haven') {
    for (const a of [-710, -427, -190, 190, 427, 710]) {
      plan.decks.push({
        id: `arch-${a}`,
        center: [a, 0.4, 0],
        width: 9,
        depth: 30,
        yaw: 0,
        grade: 0,
      });
      for (const side of [-1, 1])
        plan.solids.push({
          id: `parapet-${a}-${side}`,
          center: [a + 4.4 * side, 0.97, 0],
          size: [0.2, 1.14, 30],
          yaw: 0,
        });
    }
  }
  build(new StreetPlan(plan));
  northGardens(plan);
  skyway(plan);
  plans.set(city, plan);
  return plan;
}

export function urbanFlight(city: SettlementDefinition): StationBox[] {
  const plan = urbanPlan(city);
  if (!plan) return [];
  return [...transitSolids(city), ...plan.venues, ...plan.flight].map(
    ({ id, center, size, yaw }) => ({
      urbanId: id,
      center,
      size,
      orientation: yawRotation(yaw),
      role: 'hull',
    }),
  );
}
