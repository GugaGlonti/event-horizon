import { gallery } from '@/engine/stations/terminalApron';
import { box } from './boardingLayout';
import type { NativeApron } from './nativeApron';
import { surveyDeckY } from './surveyWorkshop';

// The landing table, starboard service aisle and guard lines are also used by
// the Foundry mesh. The forward opening mates to each berth's own gallery.
export function foundryApron(pad: string): NativeApron {
  const height = surveyDeckY;
  // Leave the transverse pressure link clear behind the landing table.
  const back = -13.5;
  const front = 15;
  const { mouth, gate } = gallery;
  const edge = gate + (pad === 'berth-1' ? 2.85 : 1.8);
  const lip = pad === 'berth-1' ? 1.5 : 1.7;
  const wall = (x: number, z: number, width: number, depth: number) =>
    box(x, height + 1.8, z, width, 3.6, depth);
  return {
    floor: [
      { x: 0, z: (front + back) / 2, width: 26, depth: front - back, grade: 0, height },
      {
        x: (13 + edge) / 2,
        z: (mouth + 5) / 2,
        width: edge - 13,
        depth: 5 - mouth,
        grade: 0,
        height,
      },
    ],
    walls: [
      wall(-13, (front + back) / 2, 0.18, front - back),
      wall(0, back, 26, 0.18),
      wall(0, front, 26, 0.18),
      wall(13, (mouth + back) / 2, 0.18, mouth - back),
      wall(13, 10, 0.18, 10),
      wall((13 + edge) / 2, 5, edge - 13, 0.18),
      wall(edge, (mouth + 5) / 2, 0.18, 5 - mouth),
      wall((13 + gate - lip) / 2, mouth, gate - lip - 13, 0.18),
      wall((edge + gate + lip) / 2, mouth, edge - gate - lip, 0.18),
    ],
    ...(pad === 'berth-1'
      ? {
          directory: [16, 0],
          maintenance: [11, 0],
          porter: [-10, -11, 8],
          courier: [-7, 11, 10, 11],
        }
      : {}),
  };
}
