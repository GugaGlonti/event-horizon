import type { StationBox } from './stationTypes';

// Both Pelagos ports use the same gate module. Coordinates are in metres
// relative to the centre of the apron in the settlement's tangent frame.
export const padSpacing = 100;
export const gallery = { gate: 19.8, mouth: -9.25, front: -82, back: -126 } as const;

export function apronSolids(apronZ: number, padX: readonly number[]) {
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
    solid(x + 17.5, 6, -4.6, 9.2, 9.7, 9.4);
    solid(x + 10.75, 6, -4.6, 4.5, 9.7, 3.4);
    solid(x + 18, 2, 37, 12.4, 6.2, 11.4);
    solid(x + 18, 2, 10, 4, 6, 20);
  }
  return { parts, solid };
}
