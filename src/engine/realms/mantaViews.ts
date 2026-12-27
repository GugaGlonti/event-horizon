import { SOLARA_STATION } from '@/engine/stations/stations';
import type { Position3 } from '@/engine/world/worldTypes';
import type { Viewpoint } from './structureSites';

// The inspector orbits the first ship. Author these views in hull metres.
function camera(name: string, eye: Position3, target: Position3, fov: number) {
  const first = SOLARA_STATION.ports[0];
  if (!first) throw Error('Missing Manta berth');
  const [x, y, z] = first.position;
  const local = ([a, b, c]: Position3): Position3 => [a - x, b - y, c - z];
  return { name, eye: local(eye), target: local(target), fov };
}
function walk(name: string, x: number, z: number, yaw: number, level = 0, pitch = 0.12) {
  const first = SOLARA_STATION.ports[0];
  if (!first) throw Error('Missing Manta berth');
  return {
    name,
    anchor: { x: x - first.position[0], z: z - first.position[2], orbit: yaw, yaw, pitch },
    level,
  };
}
export const mantaViews: readonly Viewpoint[] = [
  camera('Three-quarter', [670, 460, 1160], [48, 0, 0], 18.6),
  camera('Front elevation', [0, 0, 1470], [0, 0, 0], 20.8),
  camera('Above', [0, 1450, 1], [0, 0, 0], 21),
  camera('Hangar entrance', [0, 72, 507], [0, -6, 0], 38),
  camera('Flight deck', [0, 40, 104], [0, -45, 17], 76),
  camera('Six pads', [0, 82, 1], [0, -48, 0], 72),
  camera('Rear entrance', [0, 62, -523], [0, 0, 0], 39),
  camera('Pad 01', [-14, -29, -26], [-43, -42, -58], 53),
  walk('Ship platform', -35, -64.6, -Math.PI / 2),
  walk('West lifts', -66, -63.75, Math.PI / 2, 0, -0.12),
  walk('East lifts', 66, -56.25, -Math.PI / 2, 0, -0.12),
  walk('West landing', -88, -56.25, -Math.PI / 2, 1, -0.12),
  walk('East landing', 88, -63.75, Math.PI / 2, 1, -0.12),
  walk('West windows', -146, 66, 1.95, 1, 0.04),
  walk('East windows', 146, -66, -1.88, 1, -0.02),
  walk('Hangar overlook', 88, 34, 1.3, 1, 0.29),
  camera('Pelagos gallery', [131, -0.44, -73], [146, -0.34, -64], 68),
  camera('Elevator arcade', [6, -20, 92], [76, -20, 18], 52),
  camera('Panoramic lifts', [24, -20, 17], [76, -22, 0], 62),
  camera('Wing glazing', [162, 2.4, 114], [139, 1.55, 74], 19),
  camera('Gallery arrivals', [96, 0.3, 6], [84, 0.56, 0], 63),
];
