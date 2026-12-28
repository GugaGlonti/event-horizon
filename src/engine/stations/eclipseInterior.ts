import { eclipseDeck, listeningDome } from './eclipse';

// Metres from the structural pod centre, looking down with the disc to the right.
// The same footprints drive the furnishings, paw collision and walking guide.
export type Fitting = {
  kind:
    | 'galley'
    | 'mess'
    | 'sofa'
    | 'coffee'
    | 'plant'
    | 'locker'
    | 'console'
    | 'chart'
    | 'optics'
    | 'recliner'
    | 'archive'
    | 'study'
    | 'lamp'
    | 'shelf'
    | 'receiver'
    | 'viewer'
    | 'tapes'
    | 'windowSeat'
    | 'readingTable';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  facing: number;
};
function fitting(
  kind: Fitting['kind'],
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  facing = 1,
): Fitting {
  return { kind, x, z, width, depth, height, facing };
}
export const structuralFittings = [
  fitting('galley', -36.5, -8.12, 2.7, 8.35, 2.95),
  fitting('mess', -23, -0.8, 5.58, 4.35, 1.15),
  fitting('sofa', -17.08, 0, 1.35, 5.5, 1.5),
  fitting('sofa', -12.92, 0, 1.35, 5.5, 1.5, -1),
  fitting('coffee', -15, 0, 1.35, 2.85, 0.54),
  fitting('lamp', -17.08, -3.45, 0.83, 0.83, 2.2),
  fitting('lamp', -12.92, 3.45, 0.83, 0.83, 2.2),
  fitting('plant', -19.15, 3.9, 1.22, 1.22, 1.8),
  fitting('plant', -19.8, -7, 1.3, 1.3, 1.8),
  fitting('plant', -34.7, 5.1, 1.44, 1.44, 2),
  fitting('shelf', -22, 11.83, 3.7, 0.94, 1.65, -1),
  fitting('shelf', -7.3, -11.83, 4, 0.94, 1.65),
  fitting('locker', -4.9, 1.92, 3.25, 2.15, 3.04),
  fitting('locker', 4.9, 1.92, 3.25, 2.15, 3.04),
  fitting('console', 9.8, -1.85, 4, 4.8, 1.85),
  fitting('chart', 17.69, -0.6, 4.42, 4.42, 1.15),
  fitting('console', 25.58, -1.85, 4, 4.8, 1.85, -1),
  fitting('plant', 19.85, -7, 1.4, 1.4, 2),
  fitting('optics', 35.94, -0.75, 3.55, 9.7, 2.9, -1),
];
const z = eclipseDeck.roomZ;
export const archiveFittings = [
  fitting('recliner', -35.6, z - 2.27, 1.8, 1.86, 1.56, -1),
  fitting('recliner', -35.6, z + 2.27, 1.8, 1.86, 1.56, -1),
  fitting('lamp', -34.75, z - 0.98, 0.79, 0.79, 1.9),
  fitting('plant', -32.55, z - 3.85, 1.13, 1.13, 1.5),
  fitting('archive', -22, z - 4.79, 3.24, 0.95, 2.55),
  fitting('archive', -6.75, z - 4.79, 4.46, 0.95, 2.55),
  fitting('study', -26.52, z - 3.7, 2.46, 2.65, 1.7),
  fitting('study', -13.52, z - 3.7, 2.46, 2.65, 1.7),
  fitting('plant', -16.5, z - 3.91, 1.05, 1.05, 1.45),
];

// Keep an uninterrupted annular route between the plotter and the equipment.
const { x } = listeningDome;
export const domeFittings = [
  fitting('receiver', x, -17.5, 12.25, 4.8, 2.4),
  fitting('viewer', x - 17, -3, 1.8, 1.8, 2.1),
  fitting('windowSeat', x - 11.5, 17.7, 5.5, 1.4, 1.48),
  fitting('readingTable', x - 11.5, 15.65, 2.1, 2.1, 1.04),
  fitting('lamp', x - 14.86, 17.46, 0.84, 0.84, 2.19),
  fitting('plant', x - 7.76, 18, 1.48, 1.48, 2.1),
  fitting('tapes', x + 20.4, 8.75, 1, 4.3, 2.55),
];
