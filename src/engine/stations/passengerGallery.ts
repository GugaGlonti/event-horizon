import { box } from '@/engine/characters/boardingLayout';
import type { Deck } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { kitPlan } from './structureKit';

export const passengerBay = { width: 6, height: 4, depth: 4, opening: 2, clearance: 2.5 } as const;
export type Wall = 'Airlock' | 'Seating' | 'Glazing';
export const galleryWalls: readonly Wall[] = [
  'Glazing',
  'Airlock',
  'Seating',
  'Seating',
  'Seating',
];
export const maxBays = 6;
const { depth, width, height, opening, clearance } = passengerBay;
export const bayCenters = Array.from({ length: maxBays }, (_, i) => -i * depth);

// Each seam owns one shared rib. The terminal gate leads to one enclosed observation bay.
export function passengerGallery(walls: readonly Wall[], gated = true) {
  if (!walls.length || walls.length > maxBays) throw new RangeError('Invalid gallery length');
  const end = depth / 2 - depth * walls.length;
  const ribs = Array.from({ length: walls.length + 2 }, (_, i) => depth / 2 - depth * i);
  const bays = [...walls, 'Glazing' as const].map((wall, i) => ({ wall, z: -i * depth }));
  const seats = bays.filter((bay) => bay.wall === 'Seating').map(({ z }) => ({ x: 2.46, z }));
  for (const side of [-1, 1]) seats.push({ x: side * 2.46, z: end - depth / 2 });
  const panel = (side: number) => ({
    center: new Vector3((side * opening) / 4, clearance / 2, end),
    half: new Vector3(opening / 4, clearance / 2, 0.07),
  });
  const leaves = [panel(-1), panel(1)] as const;
  const obstacles = [
    box(0, 2, depth / 2, width, height, 0.16),
    box(0, 2, end - depth, width, height, 0.16),
  ];
  if (gated)
    obstacles.push(
      ...leaves,
      box(0, (height + clearance) / 2, end, width, height - clearance, 0.32),
    );
  for (const s of [-1, 1]) {
    if (gated)
      obstacles.push(
        box(
          (s * (width + opening)) / 4,
          clearance / 2,
          end,
          (width - opening) / 2,
          clearance,
          0.32,
        ),
      );
    for (const z of ribs) obstacles.push(box(s * 2.76, 2, z, 0.48, height, 0.36));
  }
  for (const { wall, z } of bays) {
    obstacles.push(
      box(-2.95, 2, z, 0.1, height, depth),
      box(2.94, 2, z, wall === 'Airlock' ? 0.4 : 0.16, height, depth),
    );
    obstacles.push(box(0, 4, z, width, 0.22, depth));
  }
  for (const { x, z } of seats) {
    obstacles.push(
      box(x, 0.57, z, 0.8, 1.14, 3.2),
      box(x, 1.6, z + Math.sign(x) * 0.99, 0.65, 1.1, 0.68),
    );
  }
  const deck: Deck = {
    id: 'passenger-gallery',
    obstacles,
    floor: bays.map(({ z }) => ({ x: 0, z, width, depth, grade: 0, height: 0 })),
  };
  return { deck, bays, ribs, end, leaves, gated, seats };
}

export type Gallery = ReturnType<typeof passengerGallery>;

export function stepGate(gallery: Gallery, z: number, dt: number) {
  if (!gallery.gated) return;
  const half = opening / 4;
  const progress = gallery.leaves[1].center.x - half;
  const target = Math.abs(z - gallery.end) < 2.6 ? opening / 2 : 0;
  const next = progress + Math.max(-2 * dt, Math.min(3 * dt, target - progress));
  gallery.leaves[0].center.x = -(half + next);
  gallery.leaves[1].center.x = half + next;
}

/** Preserve the editable passenger bay recipe in the lab's serializable assembly format. */
export function galleryPlan(walls: readonly Wall[] = galleryWalls, gated = false) {
  const { deck, bays, ribs, end, seats, leaves } = passengerGallery(walls, gated);
  const p = kitPlan('01', 'Passenger Gallery', width, height, bays.length * depth);
  p.spawn = [-0.83, 0, -0.97];
  p.floor = [...deck.floor];
  // Seam caps and moving leaves are installed by the assembly runtime.
  p.obstacles = deck.obstacles.slice(2).filter((b) => b !== leaves[0] && b !== leaves[1]);
  for (const z of ribs) p.pieces.push({ model: 'Frame', at: [0, 0, z] });
  for (const { wall, z } of bays) {
    p.pieces.push(
      { model: 'Deck', at: [0, 0, z], layer: 'deck' },
      { model: 'Ceiling', at: [0, 0, z], layer: 'roof' },
      { model: 'Glazing', at: [-2.95, 0, z], turn: Math.PI / 2 },
      { model: wall === 'Seating' ? 'Lining' : wall, at: [2.95, 0, z], turn: -Math.PI / 2 },
    );
    if (wall === 'Airlock') p.pieces.push({ model: 'Arrows', at: [0, 0, z] });
  }
  if (gated) {
    p.drives.push({
      id: 'gate',
      partition: true,
      label: 'Observation',
      kind: 'auto',
      at: [0, 0, end],
      range: 2.6,
      seconds: 1 / 3,
    });
    p.pieces.push({ model: 'End', at: [0, 0, end] });
    for (const s of [-1, 1])
      p.pieces.push({
        model: 'Leaf',
        at: [s * 0.5, 0, end],
        solid: [1, 2.5, 0.14],
        drive: 'gate',
        travel: [s, 0, 0],
        solidOffset: [0, 1.25, 0],
      });
  }
  p.pieces.push({ model: 'Halo', at: [0, 0, end - 2], layer: 'roof' });
  for (const { x, z } of seats)
    p.pieces.push({ model: 'Seating', at: [x, 0, z], turn: (-Math.sign(x) * Math.PI) / 2 });
  return p;
}
