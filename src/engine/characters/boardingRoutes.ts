import type { ShipModelId } from '@/engine/fleet/definitions';

import { floorY, hingeZ, rampEnd } from './ternDeck';

type Hull = Exclude<ShipModelId, 'peregrine'>;
export type ContactPoint = { x: number; y: number; z: number };
export type Foothold = ContactPoint & { move: 'jump' | 'climb' | 'run' };
type Lane = {
  x: number;
  z: number;
  holds: [Foothold, ...Foothold[]];
};
type Routes = {
  exit: Lane;
  front?: Lane;
  flank?: Lane;
  aft?: Lane;
  port?: Lane;
};

function hop(x: number, y: number, z: number): Foothold {
  return { x, y, z, move: 'jump' };
}
function pull(x: number, y: number, z: number): Foothold {
  return { x, y, z, move: 'climb' };
}
function run(x: number, y: number, z: number): Foothold {
  return { x, y, z, move: 'run' };
}

function lane(x: number, z: number, ...holds: Lane['holds']): Lane {
  return { x, z, holds };
}

// Landing spot and paw contacts in ship metres, ordered from deck to cockpit.
// The normal exit traverses its lane backwards. Mirror around the centreline
// except on the Nomad, whose cab and running boards are asymmetric.
// Keep the nose holds beside the narrow centre rib of the windshield frame.
export const routes: Record<Hull, Routes> = {
  osprey: {
    exit: lane(3.47, -1.08, hop(1.28, 0.265, 0.52)),
    front: lane(0, -4.74, hop(0, 0.39, -2.96), pull(0, 0.58, -2.35)),
    aft: lane(3.95, -0.15, hop(1.95, 0.26, 0.89), run(1.28, 0.265, 0.52)),
  },
  swift: {
    exit: lane(4.29, -1.37, hop(2.23, 0.24, -0.29), run(1.39, 0.335, -0.63)),
    front: lane(0, -5.38, hop(0, 0.36, -3.4), run(0, 0.52, -1.86)),
    aft: lane(4.46, 1.12, hop(2.91, 0.12, 1.05), run(1.5, 0.32, -0.48)),
  },
  wayfarer: {
    // Stay on the ribbed white spar, inboard of the instruments.
    exit: lane(2.12, -2.94, hop(2, 0.39, -0.39), pull(1.5, 0.27, 0.05)),
    front: lane(0, -4.65, hop(0, 0.37, -2.91), pull(0.18, 0.52, -2.5)),
    aft: lane(1.8, 2.92, hop(1.79, 0.23, 1), run(1.5, 0.27, 0.05)),
  },
  parallax: {
    // No steps on the open truss. Approach the central gondola diagonally.
    exit: lane(0, -4.93, hop(0, 0.28, -3.15), pull(0.18, 0.42, -2.54)),
    flank: lane(1.98, -3.49, hop(0.27, 0.37, -2.79), pull(0.18, 0.45, -2.39)),
  },
  finch: {
    // The short white shoulder ahead of the duct is solid.
    exit: lane(2.71, -2.1, hop(1.45, 0.235, -0.51)),
    front: lane(0, -4.35, hop(0, 0.63, -2.52), pull(0.18, 0.74, -2.09)),
  },
  bastion: {
    exit: lane(4.51, -1.6, hop(2.63, 1.19, -1.74), pull(1.86, 1.23, -1.52)),
    front: lane(0, -4.66, hop(0, 0.46, -2.94), pull(0, 0.57, -2.27)),
    aft: lane(4.54, 0.92, hop(2.65, 1.43, 0.52), run(2.02, 1.34, -0.96), pull(1.72, 1.19, -1.37)),
  },
  harrow: {
    // Drop through the notch between the fixed cannon fairings.
    exit: lane(0, -4.3, hop(0, 0.48, -2.02), pull(0.18, 0.6, -1.64)),
    flank: lane(1.17, -4.96, hop(0.25, 0.48, -1.99), pull(0.18, 0.6, -1.64)),
  },
  rampart: {
    exit: lane(0, -5.23, hop(0, 0.44, -3.41), pull(0, 0.59, -2.85), hop(0, 0.74, -1.94)),
    flank: lane(3.1, -3.96, hop(0.97, 0.55, -3.01), pull(0.59, 0.65, -2.53), hop(0, 0.74, -1.94)),
  },
  tern: {
    exit: lane(0, rampEnd + 0.45, run(0, floorY, hingeZ), run(0, floorY, -1.05)),
  },
  mule: {
    exit: lane(0, -4.83, hop(0.18, 0.79, -3.21), pull(0, 0.85, -2.89)),
    flank: lane(2.05, -3.61, hop(0.3, 0.82, -3.08), pull(0.09, 0.85, -2.88)),
  },
  gantry: {
    // Two springs, first onto a low pontoon and then across to the bridge.
    exit: lane(4.34, -2.51, hop(2.46, 0.43, -2.1), hop(0.91, 0.85, -1.68)),
    front: lane(
      1.56,
      -4.54,
      hop(2.38, 0.36, -2.56),
      run(2.12, 0.47, -1.94),
      hop(0.91, 0.85, -1.68),
    ),
    aft: lane(4.45, 1.12, hop(2.49, 0.46, 0.82), run(2.12, 0.47, -1.94), hop(0.91, 0.85, -1.68)),
  },
  nomad: {
    exit: lane(2.24, -2.25, hop(0.1, 0.72, -2.04), pull(-0.15, 0.87, -1.99)),
    port: lane(-3.43, -2.19, hop(-1.51, 0.65, -2.13), pull(-1.31, 0.84, -2.05)),
    front: lane(-0.76, -4.78, hop(-0.76, 0.64, -3.12), pull(-0.76, 0.78, -2.8)),
  },
};

export function boardingLane(model: Hull, x: number, z: number, side: number, returning: boolean) {
  const { exit, front, flank, aft, port } = routes[model];
  const nose = z < -2.6 && Math.abs(x) < 1.94;
  const rear = z > 0.58;
  let path = exit;
  if (returning) {
    const underBridge = model === 'gantry' && Math.abs(x) < 1.72;
    if ((nose || underBridge) && front) path = front;
    else if (rear && aft) path = aft;
    else if (side < 0 && port) path = port;
    else if (!nose && flank) path = flank;
  }
  const mirror = model === 'nomad' ? 1 : side;
  const bow = path.z < -3.25;
  const route: 'rear' | 'nose' | 'wing' =
    returning && rear ? 'rear' : (returning ? nose : bow) ? 'nose' : 'wing';
  return {
    x: mirror * path.x,
    z: path.z,
    holds: path.holds.map((p) => ({ ...p, x: mirror * p.x })),
    bow,
    route,
  };
}
