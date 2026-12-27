import type { Box } from '@/engine/physics/capsule';
import { junctionZ, passageHalf } from '@/engine/stations/berthLinks';
import { mantaBlockers, mantaOrigin } from '@/engine/stations/mantaLounge';
import { surveyBerth, surveyHall } from '@/engine/stations/solara';
import { box } from './boardingLayout';
import type { Tread } from './deck';
import { surveyDeckY } from './surveyWorkshop';
import type { OrbitalSite } from './walkingPorts';
import { walkingPorts } from './walkingPorts';

const { gate, mouth, front, padX } = surveyHall;
const link = { gate, mouth, front, padX };
// Berth coordinates. Only the pressure gallery is interchangeable. Each
// destination has its own bounds and furnishings beyond its forward sill.
export const orbitalHalls = {
  orbital: {
    ...link,
    site: 'orbital',
    name: 'Gate 01 Lounge',
    roomZ: mantaOrigin[2] - surveyBerth[2],
    left: -13,
    right: 13,
    back: -102,
  },
  eclipse: {
    ...link,
    site: 'eclipse',
    name: 'Eclipse Observatory',
    roomZ: -66,
    left: -20,
    right: 20,
    back: -78,
  },
  foundry: {
    ...link,
    site: 'foundry',
    name: 'Shift Canteen',
    roomZ: -66,
    left: -5.8,
    right: 4.8,
    back: -114,
  },
} as const;
export type OrbitalHall = (typeof orbitalHalls)[OrbitalSite];

export function orbitalDeck({ site, roomZ, left, right, back }: OrbitalHall, branch?: number) {
  const floorPlan: Tread[] = [];
  const walls: Box[] = [];
  function floor(x: number, z: number, width: number, depth: number, y = 0, grade = 0) {
    floorPlan.push({
      x: gate + x,
      z: roomZ + z,
      width,
      depth,
      height: surveyDeckY + y,
      grade,
      ...(y === 4.5 ? { overhead: true } : {}),
    });
  }
  function wall(x: number, z: number, width: number, depth: number, h = 10, bottom = 0, yaw = 0) {
    const body = box(gate + x, surveyDeckY + bottom + h / 2, roomZ + z, width, h, depth);
    walls.push(yaw ? { ...body, axis: { x: Math.cos(yaw), z: -Math.sin(yaw) } } : body);
  }
  const sill = front - roomZ;
  const galleryZ = (mouth + front) / 2 - roomZ;
  const center = (left + right) / 2;
  const middle = (back + front) / 2 - roomZ;
  floor(0, galleryZ, 6, mouth - front);
  floor(center, middle, right - left, front - back);
  if (site === 'orbital') {
    for (const [x, z, width, depth, h, yaw] of mantaBlockers) wall(x, z, width, depth, h, 0, yaw);
  } else wall(center, back - roomZ, right - left, 0.3);
  for (const end of [left, right]) {
    const sign = Math.sign(end);
    const edge = sign * 2.85;
    if (site !== 'orbital') {
      wall(end, middle, 0.24, front - back);
      wall((edge + end) / 2, sill, Math.abs(edge - end), 0.3);
    }
    if (sign === branch) {
      const cross = junctionZ(walkingPorts[site].station);
      for (const [a, b] of [
        [front, cross - passageHalf],
        [cross + passageHalf, mouth],
      ] as const)
        wall(edge, (a + b) / 2 - roomZ, 0.25, b - a);
    } else wall(edge, galleryZ, 0.25, mouth - front);
    wall(sign * 2.25, mouth - roomZ, 1.5, 0.18);
  }
  if (site === 'eclipse') {
    wall(-11.5, 0, 17, 24);
    wall(18.4, 0, 3.2, 11.8, 0.4);
    wall(-1.5, -8.9, 3, 6.2);
    wall(10, -9, 20, 6);
    wall(11.5, 9, 17, 6);
    wall(10, 0.92, 4.7, 3.25, 1.05);
    wall(10, -4.86, 12, 1.35, 1.45);
    wall(11, 5, 16, 1.7, 4.5);
  }
  if (site === 'foundry') {
    wall(-4.3, 1, 3, 7, 1.15);
    wall(-2.26, 1, 1.1, 5.6, 0.85);
    wall(-4.55, -4.2, 2.5, 2, 2.6);
    wall(-4.65, -7.95, 2.3, 4, 1.25);
    for (const z of [-3.3, -25]) wall(4, z, 1.5, 2, 2.2);
    // Stairs use a continuous grade. The bridge and gallery retain their
    // lower passage. Keep the stair stringers solid down to the deck.
    floor(-4.2, -16.5, 2.4, 9, 2.25, 0.5);
    floor(-0.4, -22.5, 10, 3, 4.5);
    floor(-4.2, -35.5, 2.4, 23, 4.5);
    for (let i = 0; i < 9; i++) {
      for (const x of [-5.4, -3]) wall(x, -12.5 - i, 0.12, 1, 1.4 + i * 0.5);
    }
    wall(-4.2, -21, 2.4, 0.12, 4.2);
    wall(0.8, -21, 7.6, 0.12, 1.15, 4.5);
    wall(0.8, -24, 7.6, 0.12, 1.15, 4.5);
    wall(-3, -35.5, 0.12, 23, 1.15, 4.5);
    wall(-5.4, -34, 0.12, 26, 1.15, 4.5);
    wall(-4.2, -47, 2.4, 0.12, 1.15, 4.5);
  }
  return { floorPlan, walls };
}
