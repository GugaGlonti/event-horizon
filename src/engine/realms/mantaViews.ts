import { orbitalGates } from '@/engine/stations/orbitalTraffic';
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
const gates = orbitalGates(SOLARA_STATION.id);
function service(index: number, elapsed: number, view: ReturnType<typeof camera>) {
  const gate = gates[index];
  if (!gate) throw Error('Missing Manta service');
  return { ...view, eventTime: gate.offset + gate.period + elapsed };
}

function tracking(index: number, elapsed: number, view: ReturnType<typeof camera>) {
  const gate = gates[index];
  if (!gate) throw Error('Missing tracked service');
  const contact = gate.offset + gate.period;
  const [, , , stay, disconnect, reverse, pivot] = gate.timing;
  // Hold on the platform after touchdown, or on the turn as the ship exits.
  const until = elapsed < 0 ? contact : contact + stay + disconnect + reverse + pivot;
  return { ...service(index, elapsed, view), followGate: { index, until } };
}

export const lowerHangarViews: readonly Viewpoint[] = [
  camera('Paired aprons', [14, -8, 0], [49, -43, 0], 52),
  camera('Wall walkway', [67, -39, 82], [60, -45, 28], 62),
];

export const mantaViews: readonly Viewpoint[] = [
  camera('Three-quarter', [670, 460, 1160], [48, 0, 0], 18.6),
  camera('Front elevation', [0, 0, 1470], [0, 0, 0], 20.8),
  camera('Above', [0, 1450, 1], [0, 0, 0], 21),
  camera('Hangar entrance', [0, 72, 507], [0, -6, 0], 38),
  camera('Flight deck', [0, 40, 104], [0, -45, 17], 76),
  camera('Twelve pads', [0, 77, 1], [0, -48, 0], 75),
  camera('Rear entrance', [0, 62, -523], [0, 0, 0], 39),
  camera('Pad 01', [-17, -23, -38], [-45, -43, -69], 50),
  walk('Ship platform', -35, -76.1, -Math.PI / 2),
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
  service(2, 42, camera('Upper platforms', [0, 12, 134], [0, -8, 0], 65)),
  ...gates.map(({ position: [x, , z], id }, i) =>
    service(
      i,
      11,
      camera(
        `Gate ${id} · boarding`,
        i === 2
          ? [30, -9, -3]
          : i === 3
            ? [-30, 18, -15]
            : [Math.sign(x) * 15, 4, z - Math.sign(z) * 30],
        [x, i === 2 ? -10 : -5, z],
        i === 2 ? 59 : 43,
      ),
    ),
  ),
  service(0, -9, camera('Gate 01 · bridge', [72, 3, -10], [74, 1, -30], 53)),
  service(0, 40, camera('Gate 01 · pushback', [27, 13, -4], [62, 0, -46], 57)),
  service(0, -10, camera('Gallery · arriving liner', [85.2, 0, -19.2], [62, 2, -35], 76)),
  ...lowerHangarViews,
  tracking(0, -14, camera('Gate 01 · follow arrival', [25, 10, -3], [62, 0, -30], 35)),
  tracking(0, 47, camera('Gate 01 · follow departure', [24, 6, -14], [62, 0, -30], 39)),
  tracking(1, -13, camera('Gate 02 · follow arrival', [-28, -2, -17], [-62, 0, -30], 37)),
  service(0, 68, camera('Gate 01 · outbound', [173, 54, -310], [98, 23, -242], 28)),
  camera('Front threshold', [-58, 14, 215], [-4, -59, 110], 34),
  camera('Rear threshold', [58, 14, -215], [4, -59, -110], 34),
];
