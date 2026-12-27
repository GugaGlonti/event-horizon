import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const retailLayouts = ['Dining arcade', 'Market day', 'Supper club'] as const;
export const retailName = 'Retail & Hospitality';

const shops = {
  Café: ['Sunrise coffee', 'Brew coffee', 'Coffee ready'],
  Restaurant: ['Meridian grill', 'Order lunch', 'Lunch served'],
  Bar: ['Halo bar', 'Pour citrus soda', 'Soda served'],
  Shop: ['Flight goods', 'Browse travel gear', 'Cabin luggage and flight kits'],
  Market: ['Fresh market', 'Choose fruit', 'Fruit basket filled'],
} as const;
type Tenant = keyof typeof shops;

export function plan(variant = 0): KitPlan {
  if (!retailLayouts[variant]) throw new RangeError('Unknown retail layout');
  const p = kitPlan('12', retailName, 12, 4.6, 18);
  p.floor.push(tread(0, 0, -7, p.width, p.length));
  p.pieces.push(
    { model: 'Arcade', at: [0, 0, -7], layer: 'deck' },
    { model: 'Clerestory', at: [0, 0, -7], layer: 'roof', explode: [3.2, 2.1, -3] },
    { model: 'Windows', at: [-6, 0, -7], explode: [-2.5, 0, 0] },
    { model: 'Windows', at: [6, 0, -7], turn: Math.PI, explode: [2.5, 0, 0] },
  );
  p.obstacles.push(box(0, 4.41, -7, 12, 0.38, 18));
  for (const s of [-1, 1]) p.obstacles.push(box(5.85 * s, 2.3, -7, 0.3, 4.6, 18));
  const outbound = ['Supper & supplies', 'Market & coffee', 'Dining booths'] as const;
  for (const z of [-5, -10.65]) {
    p.obstacles.push(box(0, 3.8, z, 3.76, 0.96, 0.16));
    p.pieces.push({ model: 'Marquee', at: [0, 0, z], explode: [0, 1.22, 0] });
    p.signs.push(
      {
        text:
          z === -5 ? (retailLayouts[variant] ?? 'Dining arcade') : (outbound[variant] ?? 'Dining'),
        at: [0, 3.72, z + 0.086],
        width: 3.58,
      },
      {
        text: z === -5 ? (variant === 1 ? 'Market & seating' : 'Coffee & seating') : 'Food hall',
        at: [0, 3.72, z - 0.086],
        turn: Math.PI,
        width: 3.58,
      },
    );
  }
  // Each storefront has a counter, an open staff aisle and a rear display.
  function tenant(model: Tenant, s: number, z: number) {
    const market = model === 'Market';
    const turn = (-s * Math.PI) / 2;
    const [sign, label, result] = shops[model];
    const id = model.toLowerCase() + z;
    p.pieces.push({ model, at: [s * 4, 0, z], turn, explode: [s * 1.1, 0.4, -0.17 * (z + 7)] });
    p.obstacles.push(
      box(s * 2.88, 0.715, z, 0.96, 1.43, 3.72),
      box(s * 5.27, 1.47, z, 0.78, 2.94, 3.8),
      box(s * 4, 2.975, z, 3.55, 0.65, 3.97),
    );
    for (const f of [-1, 1]) p.obstacles.push(box(s * 2.93, 1.4, z + f * 1.8, 0.12, 2.8, 0.12));
    p.signs.push({ text: sign, at: [s * 2.15, 2.94, z], width: 2.52, turn });
    p.anchors.push(
      {
        id,
        kind: 'use',
        label,
        result,
        at: [s * 1.55, 0, z],
        range: 1.04,
        needs: market ? [] : model === 'Shop' ? ['power'] : ['power', 'water'],
      },
      {
        id: `${id}-staff`,
        kind: 'staff',
        label: sign,
        at: [s * 4.08, 0, z],
        range: 0.85,
        yaw: (s * Math.PI) / 2,
      },
    );
  }
  function booth(s: number, z: number) {
    p.pieces.push({ model: 'Booth', at: [s * 3.67, 0, z], explode: [s * 0.77, 0.24, 0.8] });
    for (const f of [-1, 1]) {
      const seatZ = z + f * 1.23;
      // Separate seat and backrest so the camera can clear the seated pilot's shoulders.
      p.obstacles.push(
        box(s * 3.67, 0.24, seatZ, 2.55, 0.48, 0.98),
        box(s * 3.67, 0.71, seatZ + f * 0.304, 2.55, 0.5, 0.338),
      );
      p.anchors.push({
        id: `booth${z}/${f}`,
        kind: 'sit',
        label: 'Sit at table',
        at: [s * 1.56, 0, seatZ],
        pose: [s * 3.1, 0.48, seatZ - f * 0.065],
        yaw: f === 1 ? 0 : Math.PI,
        range: 1.64,
      });
    }
    p.obstacles.push(box(s * 3.67, 0.5, z, 2.23, 1, 0.96));
  }
  function vending(s: number, z: number) {
    const turn = (-s * Math.PI) / 2;
    p.pieces.push(
      {
        model: 'Vending',
        at: [s * 3.35, 0, z],
        turn,
        solid: [1.02, 2.54, 1.57],
        solidOffset: [0, 1.27, 0],
        explode: [s * 1.3, 0.5, 0],
      },
      {
        model: 'Serving tray',
        at: [s * 2.86, 0.52, z],
        turn,
        drive: 'drinks',
        travel: [-s * 0.4, 0, 0],
        solid: [0.38, 0.29, 0.93],
        solidOffset: [0, 0.11, 0],
        explode: [-s * 0.68, 0.5, 0],
      },
    );
    p.signs.push({ text: 'Cold drinks', at: [s * 2.819, 2.28, z], width: 1.31, turn });
    p.drives.push({
      id: 'drinks',
      kind: 'switch',
      label: 'Dispense drink',
      at: [s * 1.7, 0, z],
      range: 1.28,
      seconds: 0.56,
      needs: ['power'],
    });
  }
  booth(-1, -2.23);
  vending(-1, -5.22);
  tenant(variant === 1 ? 'Market' : 'Café', 1, -1.47);
  tenant(variant === 2 ? 'Bar' : 'Shop', 1, -7.12);
  tenant(variant === 1 ? 'Café' : 'Restaurant', 1, -12.97);
  tenant(variant === 1 ? 'Shop' : 'Bar', -1, -8.92);
  if (variant === 2) booth(-1, -13.72);
  else tenant('Market', -1, -13.68);
  return p;
}
