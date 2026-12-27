import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, type Point, tread } from '@/engine/stations/structureKit';

export const hangar = {
  id: '08',
  name: 'Hangars & Landing Pads',
  width: 22,
  height: 8.5,
  length: 24,
  aperture: 9,
  lintel: 5.6,
  pierX: 9.55,
  beaconX: 7.6,
  beaconZ: 5.2,
  piers: [-10.8, -8, -2, 2, 8, 10.8],
} as const;

// A covered berth feeds the launch gallery. The second layout swaps the
// pressure wall to the near side and splits the open apron into two pads.
export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown hangar layout');
  const { id, name, width, height, length, aperture, lintel, pierX, piers } = hangar;
  const p = kitPlan(id, name, width, height, length);
  const twin = variant === 1;
  const center = 2 - length / 2;
  const threshold = center + (twin ? 4 : -4);
  const berth = center + (twin ? -4 : 4);
  const crane = center + (twin ? 8 : 1);
  const { beaconX, beaconZ } = hangar;
  const traverse = twin ? {} : { drive: 'crane', travel: [0, 0, 6] satisfies Point };
  p.floor.push(tread(0, 0, center, width, length));
  p.pieces.push(
    { model: 'Apron', at: [0, 0, center], layer: 'deck', explode: [0, 0, 1] },
    { model: 'Berth', at: [0, 0, berth], explode: [0, 1.4, 1] },
    { model: 'Bulkhead', at: [0, 0, threshold], explode: [0, 0, -4] },
    {
      model: 'Gantry',
      at: [0, 0, crane],
      solidOffset: [0, 7.05, 0],
      solid: [2 * pierX + 0.53, 1.15, 1.18],
      explode: [0, 3, 4],
      ...traverse,
    },
    {
      model: 'Hoist',
      at: [0, 0, crane],
      solidOffset: [3.35, 5.63, 0],
      solid: [1.7, 1.7, 1.24],
      explode: [0, 3, 4],
      ...traverse,
    },
    { model: 'Beacons', at: [0, 0, berth], explode: [0, 1.4, 1] },
    { model: 'Canopy', at: [0, 0, twin ? center + 8 : center], layer: 'roof', explode: [0, 7, -4] },
  );
  p.drives.push({
    id: 'shutter',
    partition: true,
    label: 'Hangar doors',
    kind: twin ? 'switch' : 'auto',
    at: [0, 0, threshold],
    range: twin ? 3.5 : 5.6,
    seconds: 1.55,
  });
  if (!twin) {
    p.drives.push({
      id: 'crane',
      label: 'Traverse gantry',
      kind: 'switch',
      at: [-beaconX, 0, berth],
      range: 2.4,
      seconds: 4,
    });
    p.pieces.push({
      model: 'Console',
      at: [-beaconX, 0, berth],
      solid: [0.86, 1.46, 1.28],
      solidOffset: [0, 0.73, 0],
      explode: [-1.6, 1.4, 1],
    });
  }
  const leaf = aperture / 2;
  for (const s of [-1, 1]) {
    p.pieces.push(
      {
        model: 'Gallery',
        at: [s * 10.8, 0, center],
        turn: s > 0 ? Math.PI : 0,
        explode: [s * 5, 0, 0],
      },
      {
        model: 'Shutter',
        at: [(s * leaf) / 2, lintel / 2, threshold],
        turn: s > 0 ? Math.PI : 0,
        solid: [leaf, lintel, 0.42],
        drive: 'shutter',
        travel: [s * (leaf + 0.08), 0, 0],
        explode: [s * 1.6, 0, 3.8],
      },
    );
    // The full-height pockets keep the retracted leaves clear of pedestrians.
    p.obstacles.push(
      box(
        (s * (width + aperture)) / 4,
        height / 2,
        threshold,
        (width - aperture) / 2,
        height,
        1.14,
      ),
      box(s * 10.78, twin ? 0.48 : height / 2, center, 0.44, twin ? 0.96 : height, length),
      box(s * 9.83, 3.44, center, 1.65, 0.48, length),
      box(s * 9.08, 4.21, center, 0.15, 1.1, length),
      box(s * pierX, 7.79, center, 0.54, 0.48, length),
    );
    for (const q of [-1, 1])
      p.obstacles.push(box(s * beaconX, 0.58, berth + q * beaconZ, 0.55, 1.16, 0.55));
    for (const z of piers) p.obstacles.push(box(s * 10.22, 1.63, center + z, 0.92, 3.26, 0.78));
  }
  p.obstacles.push(
    box(0, (height + lintel) / 2, threshold, aperture, height - lintel, 1.14),
    box(0, 8.29, twin ? center + 8 : center, width, 0.42, twin ? 8 : length),
  );
  return p;
}
