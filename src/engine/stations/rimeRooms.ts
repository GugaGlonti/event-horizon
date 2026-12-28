import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, tread } from './structureKit';

// The rear wall stops just inside the returned vault ribs. Keep the centre
// of every portal clear for both the crew pilot and the resident path sweep.
export const roomFront = -78.65;
export const roomBack = -86.73;
export const rimeRooms = [
  { id: 'infirmary', title: 'SURVEY CLINIC', x: -23, width: 16, opening: 3.2 },
  { id: 'quarters', title: 'CREW QUARTERS', x: -7, width: 16, opening: 2.4 },
  { id: 'terrace', title: 'OBSERVATION TERRACE', x: 13, width: 24, opening: 10 },
  { id: 'refuge', title: 'STORM SHELTER', x: 33, width: 16, opening: 3.2 },
  { id: 'science', title: 'CORE RESEARCH', x: 51, width: 20, opening: 4.2 },
  { id: 'repair', title: 'FIELD WORKSHOP', x: 71, width: 20, opening: 5.2 },
] as const;
export type RimeRoom = (typeof rimeRooms)[number];

const sizes = {
  exam: [2.56, 1.58, 1.06],
  desk: [3.15, 1.56, 1.04],
  cabinet: [2.64, 2.38, 0.8],
  bunk: [2.83, 2.42, 1.22],
  settee: [3.22, 1.03, 1.04],
  plant: [0.97, 1.92, 0.97],
  scope: [0.96, 1.7, 0.98],
  table: [2.8, 1.46, 1.32],
  bench: [3.41, 2.22, 1.02],
  rack: [4.22, 3.54, 1.96],
  cargo: [2.84, 1.94, 1.65],
  turbine: [2.5, 2.2, 1.78],
} as const;
export type RoomItem = keyof typeof sizes;

function fixture(item: RoomItem, x: number, z: number, rearFacing = false) {
  const [width, height, depth] = sizes[item];
  return { item, x, z, width, height, depth, rearFacing };
}
// The service installation owns this receiver and its single interaction volume.
export const workshopReceiver = fixture('bench', 71, -85.68);
export const antennaNotesStand = { x: 74, z: -82.6, width: 0.91, height: 0.71, depth: 0.66 };
export const roomFixtures = [
  fixture('exam', -27.45, -82.41),
  fixture('exam', -18.55, -82.41),
  fixture('cabinet', -27.45, -85.91),
  fixture('desk', -23, -85.7),
  fixture('cabinet', -18.55, -85.91),
  fixture('bunk', -12.14, -85.73),
  fixture('bunk', -8.76, -85.73),
  fixture('cabinet', -5.22, -85.91),
  fixture('bunk', -1.94, -85.73),
  fixture('settee', -11.34, -81.67),
  fixture('settee', -2.66, -81.67),
  fixture('plant', 3, -80.26),
  fixture('plant', 23, -80.26),
  fixture('scope', 6.73, -85.83),
  fixture('scope', 19.27, -85.83),
  fixture('settee', 5.17, -81.84, true),
  fixture('settee', 9.24, -81.84, true),
  fixture('settee', 16.76, -81.84, true),
  fixture('settee', 20.83, -81.84, true),
  fixture('plant', 2.5, -85.91),
  fixture('cabinet', 27.83, -85.92),
  fixture('cabinet', 38.17, -85.92),
  fixture('settee', 33, -85.68),
  fixture('settee', 28.39, -82.49),
  fixture('settee', 37.61, -82.49),
  fixture('desk', 44.68, -85.67),
  fixture('desk', 51, -85.67),
  fixture('desk', 57.32, -85.67),
  fixture('table', 46.23, -82.03),
  fixture('table', 55.77, -82.03),
  fixture('bench', 64.3, -85.68),
  fixture('cabinet', 77.39, -85.94),
  fixture('turbine', 65.85, -81.87),
  fixture('cargo', 76.53, -81.87),
  // Service counters on the north wall, pallets and racking on the south.
  fixture('bench', 94.85, -91.7),
  fixture('bench', 99.2, -91.7),
  fixture('bench', 103.55, -91.7),
  fixture('turbine', 94.89, -85.18),
  fixture('turbine', 101.57, -85.18),
  fixture('cabinet', 107.15, -91.78),
  fixture('rack', 95.2, -68.37),
  fixture('rack', 101.1, -68.37),
  fixture('rack', 107, -68.37),
  fixture('cargo', 95.2, -63.72),
  fixture('cargo', 101.1, -63.72),
  fixture('cargo', 107, -63.72),
];

export function furnishRooms(plan: KitPlan) {
  const depth = roomFront - roomBack,
    mid = (roomFront + roomBack) / 2;
  plan.site ??= { masses: [] };
  plan.site.marks ??= [];
  const marks = plan.site.marks;
  plan.floor.push(tread(100, 0, -76, 20, 36));
  plan.obstacles.push(
    box(25, 2.22, roomBack, 112, 4.44, 0.2),
    box(81, 2.22, mid, 0.2, 4.44, depth),
  );
  for (const { id, x, width, opening } of rimeRooms) {
    const side = (width - opening) / 2;
    plan.obstacles.push(
      box(x - width / 2, 2.22, mid, 0.2, 4.44, depth),
      box(x, 4.34, mid, width, 0.2, depth),
      box(x, 3.62, roomFront, opening, 1.64, 0.42),
    );
    for (const s of [-1, 1])
      plan.obstacles.push(box(x + (s * (opening + side)) / 2, 2.22, roomFront, side, 4.44, 0.42));
    marks.push({
      id: `east-${id}`,
      kind: id === 'terrace' ? 'camera' : 'route',
      at: [x, id === 'terrace' ? 1.55 : 0, -82.5],
      turn: 0,
    });
  }
  for (const { x, z, width, height, depth } of roomFixtures)
    plan.obstacles.push(box(x, height / 2, z, width, height, depth));
  marks.push(
    { id: 'east-dispatch', kind: 'conversation', at: [99.2, 0, -90.1] },
    { id: 'east-cargo', kind: 'route', at: [101.1, 0, -70.3] },
    { id: 'east-garage', kind: 'entrance', at: [91.3, 0, -74] },
  );
}
