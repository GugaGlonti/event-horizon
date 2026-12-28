import { mantaPads } from '@/engine/stations/mantaHangar';
import { mantaPlatform } from '@/engine/stations/mantaPlatform';
import { box } from './boardingLayout';
import { surveyDeckY } from './deck';
import type { NativeApron } from './nativeApron';

// The adjoining hangar, ramps and galleries are supplied by mantaWalk.
// The platform plan is authored in the ship’s local frame.
export function mantaApron(pad: string): NativeApron {
  if (!mantaPads.some((p) => p.id === pad)) throw Error('Missing Manta apron');
  const { radius, edges } = mantaPlatform(pad);

  // The railing closes the small chords between the strips and the bevel.
  const floor = Array.from({ length: 24 }, (_, i) => {
    const start = ((i - 12) * radius) / 12;
    const depth = radius / 12;
    const z = start + depth / 2;
    const near = Math.abs(z) - depth / 2;
    return {
      x: 0,
      z,
      width: 2 * Math.sqrt(radius ** 2 - near ** 2),
      depth: depth + 0.001,
      height: surveyDeckY,
      grade: 0,
    };
  });
  return {
    floor,
    walls: edges.map(([a, b, c, d]) => {
      const length = Math.hypot(c - a, d - b);
      return {
        ...box((a + c) / 2, surveyDeckY + 0.5, (b + d) / 2, length + 0.03, 1, 0.12),
        axis: { x: (c - a) / length, z: (d - b) / length },
      };
    }),
  };
}
