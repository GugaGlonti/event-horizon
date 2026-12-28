import { type MantaLift, mantaLifts } from './mantaLiftLayout';

// Keep lease IDs in their original order. Each lift number also names its disc.
export const padSlots = [
  ['hangar-1', 1],
  ['port-east', 8],
  ['port-west', 3],
  ['hangar-4', 9],
  ['hangar-5', 6],
  ['hangar-6', 11],
  ['hangar-7', 2],
  ['hangar-8', 4],
  ['hangar-9', 5],
  ['hangar-10', 7],
  ['hangar-11', 10],
  ['hangar-12', 12],
] as const;
export const discSegments = 48;
export const padOffset = 11.5;
export const padX = 41;
export const aisleX = 69;
type Edge = readonly [number, number, number, number];

function platformPlan(lift: MantaLift) {
  const radius = 10;
  const point = (i: number): [number, number] => {
    const angle = (2 * Math.PI * i) / discSegments;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  };
  const edges: Edge[] = [];
  const [chord, half] = point(2);
  // Open the guardrail only at the stairs to the assigned lift.
  for (let i = 0; i < discSegments; i++) {
    if (lift.side < 0 ? i >= 22 && i < 26 : i < 2 || i >= 46) continue;
    edges.push([...point(i), ...point(i + 1)]);
  }
  // Ship-local sections shared by the rendered fan, collision and directions.
  // Horizontal tangents at each end ease into the round disc and wall walk.
  const run = 23 - chord;
  const turn = lift.z - (lift.bank + lift.direction * padOffset);
  const stair = (t: number) => ({
    x: lift.side * (chord + run * t),
    z: turn * t * t * (3 - 2 * t),
    half: half + (3.15 - half) * t - 0.69 * Math.sin(Math.PI * t),
  });
  return { radius, stair, run, edges: edges as readonly Edge[] };
}

const platforms = new Map<string, ReturnType<typeof platformPlan>>();
for (const [id, number] of padSlots) {
  const lift = mantaLifts[number - 1];
  if (!lift) throw Error('Missing Manta lift');
  platforms.set(id, platformPlan(lift));
}
export function mantaPlatform(id: string) {
  const platform = platforms.get(id);
  if (!platform) throw Error('Missing Manta platform');
  return platform;
}
