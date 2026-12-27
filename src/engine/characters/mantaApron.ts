import { mantaPads } from '@/engine/stations/mantaHangar';
import { discRadius, platformEdge } from '@/engine/stations/mantaPlatform';
import { box } from './boardingLayout';
import type { NativeApron } from './nativeApron';
import { mantaDirectory, mantaMaintenance, surveyDeckY } from './surveyWorkshop';

// The adjoining hangar, ramps and galleries are supplied by mantaWalk.
// All six pads share this footprint in their own ship-local coordinates.
export function mantaApron(pad: string): NativeApron {
  if (!mantaPads.some((p) => p.id === pad)) throw Error('Missing Manta apron');
  // The railing closes the small chords between the strips and the bevel.
  const floor = Array.from({ length: 24 }, (_, i) => {
    const start = ((i - 12) * discRadius) / 12;
    const depth = discRadius / 12;
    const z = start + depth / 2;
    const near = Math.abs(z) - depth / 2;
    return {
      x: 0,
      z,
      width: 2 * Math.sqrt(discRadius ** 2 - near ** 2),
      depth: depth + 0.001,
      height: surveyDeckY,
      grade: 0,
    };
  });
  floor.push({ x: 13.5, z: -5, width: 17, depth: 10, height: surveyDeckY, grade: 0 });
  return {
    floor,
    walls: platformEdge.map(([a, b, c, d]) => {
      const length = Math.hypot(c - a, d - b);
      return {
        ...box((a + c) / 2, surveyDeckY + 0.5, (b + d) / 2, length + 0.03, 1, 0.12),
        axis: { x: (c - a) / length, z: (d - b) / length },
      };
    }),
    ...(pad === 'hangar-1'
      ? {
          directory: [...mantaDirectory],
          maintenance: [...mantaMaintenance],
          porter: [20.85, -5.7, -1.7],
          courier: [-6.55, 5.98, 4.75, 5.98],
        }
      : {}),
  };
}
