import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, type Point, tread } from '@/engine/stations/structureKit';

export const interiorName = 'Furniture & Interiors';
export const interiorLayouts = ['Sky lounge', 'Transfer office'] as const;

export function plan(variant = 0): KitPlan {
  if (!interiorLayouts[variant]) throw new RangeError('Unknown interior layout');
  const office = variant === 1;
  const p = kitPlan('06', interiorName, 9, 4, 12);
  p.floor.push(tread(0, 0, -4, p.width, p.length));
  p.pieces.push(
    { model: 'Deck', at: [0, 0, -4], layer: 'deck', explode: [0, -0.045, 0] },
    { model: 'Canopy', at: [0, 0, -4], layer: 'roof', explode: [4, 2.65, -2.5] },
    { model: 'Panorama', at: [-4.5, 0, -4], explode: [-2.4, 0, 0] },
    { model: 'Wainscot', at: [4.5, 0, -4], explode: [2.4, 0, 0] },
  );
  p.obstacles.push(
    box(0, 3.89, -4, 9, 0.22, 12),
    box(-4.37, 2, -4, 0.26, 4, 12),
    box(4.37, 2, -4, 0.26, 4, 12),
  );
  for (const z of [-8, -4, 0]) {
    p.obstacles.push(box(0, 3.52, z, 2.18, 0.52, 2.18));
  }

  // Every free-standing item faces down its local +Z, then turns inward to face the aisle.
  function fixture(model: string, x: number, z: number, [width, height, depth]: Point) {
    const side = Math.sign(x);
    p.pieces.push({
      model,
      at: [x, 0, z],
      turn: (-side * Math.PI) / 2,
      solid: [depth, height, width],
      solidOffset: [0, height / 2, 0],
      explode: [side * (Math.abs(x) > 3.4 ? 1.35 : 0.35), 0.25, -0.2 * (z + 4)],
    });
  }
  function booth(z: number) {
    p.anchors.push({
      id: `seat${z}`,
      kind: 'sit',
      label: 'Sit at table',
      at: [-2.53, 0, z + 0.98],
      pose: [-3.54, 0.48, z + 0.72],
      yaw: -Math.PI / 2,
      range: 0.85,
    });
    fixture('Banquette', -3.66, z, [2.84, 1.14, 1.02]);
    fixture('Tea table', -2.37, z, [1.34, 0.57, 0.7]);
    p.obstacles.push(box(-2.37, 0.67, z, 0.38, 0.2, 0.77));
  }
  function counter(x: number, z: number) {
    fixture('Counter', x, z, [3.6, 1.05, 1]);
    // Raised register and brass orrery sit above the worktop.
    p.obstacles.push(
      box(x, 1.3, z - Math.sign(x) * 0.94, 0.5, 0.5, 0.8),
      box(x, 1.34, z + Math.sign(x) * 1.15, 0.42, 0.58, 0.57),
    );
  }

  if (office) {
    counter(-2.73, -1.34);
    booth(-7.04);
    fixture('Terminal', -2.65, -4.43, [0.88, 1.62, 0.68]);
    fixture('Planter', -3.67, -4.43, [0.92, 1.85, 0.92]);
    fixture('Terminal', 2.52, -8.51, [0.88, 1.62, 0.68]);
    fixture('Planter', 3.65, -8.51, [0.92, 1.85, 0.92]);
  } else {
    booth(-2.16);
    booth(-6.96);
    fixture('Planter', -3.6, -4.56, [0.92, 1.85, 0.92]);
    fixture('Terminal', -2.44, 0.38, [0.88, 1.62, 0.68]);
    fixture('Terminal', 2.44, -0.38, [0.88, 1.62, 0.68]);
    fixture('Planter', 3.64, -0.38, [0.92, 1.85, 0.92]);
  }
  counter(2.78, -4.32);

  const lockerZ = office ? -0.34 : -8.05;
  p.pieces.push({
    model: 'Lockers',
    at: [3.84, 0, lockerZ],
    turn: -Math.PI / 2,
    explode: [1.35, 0.25, -0.2 * (lockerZ + 4)],
  });
  // Leave the central slot open for the sliding tray.
  p.obstacles.push(
    box(3.84, 1.61, lockerZ, 0.8, 1.54, 2.85),
    box(3.84, 0.14, lockerZ, 0.8, 0.28, 2.85),
    box(4.16, 0.56, lockerZ, 0.16, 0.56, 1.1),
  );
  for (const side of [-1, 1])
    p.obstacles.push(box(3.84, 0.56, lockerZ + side * 0.9875, 0.8, 0.56, 0.875));
  p.drives.push({
    id: 'baggage',
    kind: 'switch',
    label: 'Luggage tray',
    at: [3.25, 0, lockerZ],
    range: 1.75,
    seconds: 0.65,
  });
  p.pieces.push({
    model: 'Tray',
    at: [3.74, 0.56, lockerZ],
    turn: -Math.PI / 2,
    drive: 'baggage',
    travel: [-0.57, 0, 0],
    solid: [0.67, 0.51, 1.04],
    explode: [0.35, 0.25, -0.2 * (lockerZ + 4)],
  });
  // The ticket stays within the terminal footprint throughout its short feed cycle.
  for (const terminal of p.pieces.filter((piece) => piece.model === 'Terminal')) {
    const [x, , z] = terminal.at;
    const side = Math.sign(x);
    const id = side < 0 ? 'port' : 'starboard';
    p.drives.push({
      id,
      kind: 'switch',
      label: side < 0 ? 'Left ticket printer' : 'Right ticket printer',
      at: [x - side * 0.34, 0, z],
      range: 1.04,
      seconds: 0.42,
    });
    p.pieces.push({
      model: 'Ticket',
      at: [x - side * 0.09, 0.8, z],
      turn: (-side * Math.PI) / 2,
      drive: id,
      travel: [-side * 0.165, 0, 0],
      explode: [0, 0.25, -0.2 * (z + 4)],
    });
  }
  return p;
}
