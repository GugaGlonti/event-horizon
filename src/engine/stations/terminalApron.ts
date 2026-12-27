import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { StationBox } from './stationTypes';

// Both Pelagos ports use the same gate module. Coordinates are in metres
// relative to the centre of the apron in the settlement's tangent frame.
export const padSpacing = 100;
export const gallery = { gate: 19.8, mouth: -9.25, front: -82, back: -126 } as const;

export function apronDirectory(haven = false): [number, number] {
  return [haven ? 14.8 : 15.7, -8.49];
}

// A low console at the edge of the pad is the only upright fixture here.
export function consoleSolid(
  x: number,
  y: number,
  z: number,
  [dx, dz]: readonly [number, number],
): StationBox {
  return {
    access: true,
    role: 'arm',
    center: [x + dx, y + surveyDeckY + 0.72, z + dz],
    size: [1.48, 1.44, 0.86],
  };
}

export function apronSolids(apronZ: number, padX: readonly number[], site: 'haven' | 'helios') {
  const parts: StationBox[] = [];
  function solid(x: number, bottom: number, z: number, width: number, top: number, depth: number) {
    parts.push({
      role: 'hull',
      center: [x, (bottom + top) / 2, apronZ + z],
      size: [width, top - bottom, depth],
    });
  }
  const { gate, mouth, front } = gallery;
  for (const x of padX) {
    solid(x + gate, 5.6, (front + mouth) / 2, 7, 13, mouth - front);
    parts.push(consoleSolid(x, 8, apronZ, apronDirectory(site === 'haven')));
    solid(x + 18, 2, 10, 4, 6, 20);
  }
  return { parts, solid };
}
