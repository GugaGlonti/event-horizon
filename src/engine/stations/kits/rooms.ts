import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const concourse = {
  width: 16,
  height: 5.6,
  length: 18,
  crossing: 3.4,
  suiteWidth: 4.5,
  suiteDepth: 5.6,
  opening: 2.4,
} as const;

export const roomLayouts = ['Arrivals hall', 'Quiet lounges', 'Open rotunda'] as const;

export function plan(variant = 0): KitPlan {
  if (!Number.isInteger(variant) || variant < 0 || variant >= roomLayouts.length)
    throw new RangeError('Unknown concourse layout');
  const { width, height, length, crossing, suiteWidth, suiteDepth, opening } = concourse;
  const hall = kitPlan('02', 'Rooms & Concourses', width, height, length);
  const mid = 2 - length / 2;
  const centre = width / 2 - suiteWidth / 2;
  const wing = length / 2 - suiteDepth / 2;
  hall.floor.push(tread(0, 0, mid, width, length));
  hall.pieces.push(
    { model: 'Promenade', at: [0, 0, mid], layer: 'deck', explode: [0, -0.7, 0] },
    { model: 'Junction', at: [0, 0, mid] },
    { model: 'Skylight', at: [0, 0, mid], layer: 'roof', explode: [0, 3, -2] },
  );
  hall.obstacles.push(
    box(0, height - 0.16, mid, width, 0.32, length),
    box(0, 4.58, mid, 5.7, 1.26, 5.7),
  );
  for (const s of [-1, 1]) {
    hall.pieces.push({
      model: 'Panorama',
      at: [s * 7.85, 0, mid],
      turn: (-s * Math.PI) / 2,
      solid: [0.3, height, length],
      solidOffset: [0, height / 2, 0],
      explode: [s * 3, 0, 0],
    });
    hall.obstacles.push(box(0, 4.87, mid + s * crossing, 15.72, 0.9, 0.46));
    for (const t of [-1, 1]) {
      hall.obstacles.push(box(s * 3.36, 2.2, mid + t * crossing, 0.65, 4.4, 0.61));
    }
    // A matched pair of L-shaped room shells can be moved to the opposite diagonal.
    const facing = variant === 1 ? -s : s;
    const z = mid - facing * wing;
    if (variant !== 2) {
      hall.pieces.push({
        model: variant === 1 ? 'Mirrored suite' : 'Suite',
        at: [s * centre, 0, z],
        turn: facing > 0 ? 0 : Math.PI,
        explode: [s * 1.6, 1, -facing * 2],
      });
      const jamb = (suiteWidth - opening) / 2;
      const front = mid - facing * crossing;
      hall.obstacles.push(
        box(s * (centre - suiteWidth / 2), height / 2, z, 0.2, height, suiteDepth),
        box(s * centre, 4.2, front, suiteWidth, 2.8, 0.26),
      );
      for (const side of [-1, 1]) {
        hall.obstacles.push(
          box(s * centre + (side * (opening + jamb)) / 2, 1.4, front, jamb, 2.8, 0.26),
        );
      }
    }
    const addSeats = (direction: number) => {
      hall.pieces.push({
        model: 'Lounge',
        at: [s * centre, 0, mid - direction * 7.72],
        turn: direction > 0 ? 0 : Math.PI,
        solid: [3.4, 1.14, 0.91],
        solidOffset: [0, 0.57, 0],
        explode: [s * 0.6, 0, -direction * 3.4],
      });
      hall.obstacles.push(
        box(s * centre + direction * 1.22, 1.75, mid - direction * 7.72, 0.8, 1.23, 0.84),
      );
    };
    addSeats(facing);
    if (variant === 1) addSeats(-facing);
    else if (s < 0)
      hall.pieces.push({
        model: 'Lounge',
        at: [-3.52, 0, mid - 1.72],
        solid: [3.4, 1.14, 0.91],
        solidOffset: [0, 0.57, 0],
        explode: [-1, 1, -0.8],
      });
  }
  if (variant !== 1) hall.obstacles.push(box(-2.3, 1.75, mid - 1.72, 0.8, 1.23, 0.84));
  const x = variant === 1 ? -3.36 : variant === 2 ? 5.34 : 3.36;
  const z = mid + (variant === 2 ? 1.82 : -1.82);
  hall.pieces.push({
    model: 'Reception',
    at: [x, 0, z],
    solid: [2.84, 1.44, 0.94],
    solidOffset: [0, 0.72, 0],
    explode: [0, 1.3, 1.8],
  });
  hall.obstacles.push(box(x, 2.02, z - 0.25, 0.93, 1.17, 0.16));
  return hall;
}
