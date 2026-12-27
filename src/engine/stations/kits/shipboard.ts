import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const shipTypes = ['Survey cutter', 'Freight tender'] as const;
export const shipboardName = 'Spacecraft Interiors & EVA';
export const bridgeZ = 0.26,
  boardingZ = -4.17,
  lockZ = -10.37,
  holdZ = -14.01;
export const frames = [-2.37, -5.97, -8.64, -12.12] as const;
const quarter = Math.PI / 2;

export function plan(variant = 0): KitPlan {
  if (!shipTypes[variant]) throw new RangeError('Unknown spacecraft interior');
  const cargo = variant === 1;
  const p = kitPlan('24', shipboardName, 6.4, 3, 18);
  p.spawn = [0, 0, bridgeZ];
  p.site = {
    clearance: { width: 2.2, height: 2.3 },
    masses: [
      { id: 'bridge-shell', at: [0, 1.42, -0.19], size: [6.4, 3.16, 4.38], landmark: true },
      { id: 'pressure-hull', at: [0, 1.42, -5.51], size: [6.4, 3.16, 6.26] },
      { id: 'engineering-shell', at: [0, 1.42, -12.32], size: [6.4, 3.16, 7.36] },
    ],
    marks: [
      { id: 'flight-camera', kind: 'camera', at: [0, 1.62, 1.41] },
      { id: 'bridge-door', kind: 'entrance', at: [0, 0, -2.37] },
      { id: 'dock', kind: 'boarding', at: [1.84, 0, boardingZ], turn: -quarter },
      { id: 'deck-return', kind: 'return', at: [0.72, 0, boardingZ] },
      { id: 'handrail', kind: 'route', at: [0, 0, -7.3] },
      { id: 'suit-lock', kind: 'eva', at: [2.13, 0, lockZ], turn: -quarter },
      { id: 'hold', kind: 'route', at: [0, 0, holdZ] },
    ],
  };
  p.floor.push(tread(0, 0, -7, p.width, p.length));
  p.pieces.push(
    { model: 'Deck', at: [0, 0, -7], layer: 'deck', explode: [0, -0.8, 0] },
    { model: 'Roof', at: [0, 0, -7], layer: 'roof', explode: [3.8, 2, -1] },
    { model: 'Hull', at: [0, 0, -7], explode: [0, 0.35, 0] },
    { model: 'Passage', at: [0, 0, -7], explode: [0, 1.28, -0.45] },
  );
  p.obstacles.push(box(0, 2.83, -7, 6.4, 0.34, 18));
  for (const side of [-1, 1]) {
    p.obstacles.push(box(side * 3.06, 1.35, -7, 0.28, 2.7, 18));
    p.obstacles.push(box(side * 2.08, 1.33, -7.3, 1.88, 2.66, 2.64));
  }
  for (const z of frames) {
    for (const side of [-1, 1]) p.obstacles.push(box(side * 2.06, 1.33, z, 1.88, 2.66, 0.196));
    p.obstacles.push(box(0, 2.5, z, 2.24, 0.34, 0.196));
  }
  function consoleSeat(side: number) {
    const x = side * 1.89;
    p.pieces.push({
      model: 'Flight deck',
      at: [x, 0, bridgeZ],
      explode: [side * 1.54, 0.32, 2.17],
    });
    p.obstacles.push(
      box(x, 0.735, bridgeZ - 1.42, 1.465, 1.47, 0.694),
      box(x, 0.28, bridgeZ, 0.826, 0.56, 0.866),
      box(x, 0.732, bridgeZ + 0.333, 0.822, 0.52, 0.196),
    );
    for (const s of [-1, 1])
      p.obstacles.push(box(x + s * 0.405, 0.614, bridgeZ, 0.094, 0.291, 0.702));
    p.anchors.push({
      id: side > 0 ? 'helm' : 'navigator',
      kind: 'sit',
      label: side > 0 ? 'Take the helm' : 'Sit at navigation',
      at: [side * 0.83, 0, bridgeZ],
      pose: [x, 0.547, bridgeZ - 0.065],
      yaw: 0,
      range: side > 0 ? 1.01 : 0.74,
    });
  }
  consoleSeat(1);
  if (!cargo) consoleSeat(-1);
  p.signs.push({
    text: cargo ? 'FREIGHT / 24' : 'SURVEY / 24',
    at: [0, 2.504, -2.248],
    width: 1.524,
  });
  p.pieces.push({ model: 'Crew berth', at: [-2.143, 0, boardingZ], explode: [-2.58, 0.42, 1.25] });
  p.obstacles.push(
    box(-2.143, 0.232, boardingZ, 1.493, 0.464, 2.914),
    box(-2.143, 1.87, boardingZ, 1.493, 0.222, 2.914),
    box(-2.795, 1.114, boardingZ, 0.162, 1.299, 2.914),
  );
  for (const s of [-1, 1])
    p.obstacles.push(box(-2.143, 1.114, boardingZ + s * 1.341, 1.493, 1.299, 0.204));
  p.anchors.push({
    id: 'bunk',
    kind: 'sleep',
    label: 'Rest in crew berth',
    at: [-0.623, 0, boardingZ],
    range: 0.852,
    pose: [-2.069, 0.464, boardingZ + 0.062],
    yaw: 0,
    needs: ['air'],
  });
  // Both exterior interfaces are permanently sealed. Only the inner EVA leaves move.
  p.pieces.push(
    {
      model: 'Boarding lock',
      at: [2.716, 0, boardingZ],
      turn: -quarter,
      explode: [2.69, 0.374, 1.37],
      solid: [0.403, 2.623, 3.201],
      solidOffset: [0, 1.311, 0],
    },
    { model: 'EVA lock', at: [2.716, 0, lockZ], turn: -quarter, explode: [2.69, 0.374, -1.27] },
  );
  p.anchors.push({
    id: 'seal',
    kind: 'use',
    label: 'Check boarding seal',
    at: [1.84, 0, boardingZ],
    range: 1.04,
    needs: ['power'],
    result: 'Boarding collar sealed',
  });
  p.signs.push(
    { text: 'BOARDING', at: [2.579, 2.371, boardingZ], turn: -quarter, width: 1.52 },
    { text: 'EVA / SEALED', at: [1.064, 2.461, lockZ], turn: -quarter, width: 1.747 },
  );
  p.obstacles.push(
    box(2.716, 1.311, lockZ, 0.403, 2.623, 3.201),
    box(1.197, 2.414, lockZ, 0.207, 0.43, 3.192),
  );
  for (const s of [-1, 1]) {
    p.obstacles.push(box(1.197, 1.091, lockZ + s * 1.222, 0.207, 2.18, 0.76));
    p.pieces.push({
      model: 'Inner leaf',
      at: [1.198, 1.101, lockZ + s * 0.416],
      turn: -quarter,
      solid: [0.084, 2.196, 0.832],
      drive: 'inner',
      travel: [0, 0, s * 0.849],
      explode: [1.365, 0.443, -1.27 + s * 0.442],
    });
  }
  p.drives.push({
    kind: 'switch',
    id: 'inner',
    label: 'Inner EVA hatch',
    at: [1.132, 0, lockZ],
    range: 1.36,
    seconds: 0.56,
  });
  p.anchors.push({
    id: 'tether',
    kind: 'use',
    label: 'Inspect tether',
    at: [2.027, 0, lockZ],
    range: 0.51,
    result: 'Tether secured · outer hatch locked',
  });
  p.pieces.push(
    {
      model: 'Drive core',
      at: [-2.089, 0, lockZ],
      turn: quarter,
      explode: [-2.89, 0.486, -1.27],
      solid: [1.563, 2.478, 3.111],
      solidOffset: [0, 1.239, 0],
    },
    {
      model: 'Access panel',
      at: [-1.244, 1.09, lockZ],
      turn: quarter,
      drive: 'service',
      travel: [0, 0.87, 0],
      solid: [0.076, 0.74, 1.073],
      explode: [-1.4, 0.94, -1.27],
    },
  );
  p.drives.push({
    kind: 'switch',
    id: 'service',
    label: 'Drive access panel',
    at: [-0.771, 0, lockZ],
    range: 0.88,
    seconds: 0.63,
    needs: ['power'],
  });
  function cradle(side: number, z: number) {
    p.pieces.push({
      model: 'Cargo cradle',
      at: [side * 2.095, 0, z],
      turn: -side * quarter,
      explode: [side * 2, 0.24, z > 0 ? 2.36 : -2.06],
      solid: [1.56, 1.76, 2.89],
      solidOffset: [0, 0.88, 0],
    });
  }
  cradle(-1, holdZ);
  if (cargo) {
    cradle(1, holdZ);
    cradle(-1, 0.03);
  } else {
    p.pieces.push({
      model: 'Restraints',
      at: [2.661, 0, holdZ],
      turn: -quarter,
      explode: [2.174, 0.31, -2.06],
      solid: [0.537, 2.496, 2.86],
      solidOffset: [0, 1.248, 0],
    });
  }
  p.anchors.push({
    id: 'lashings',
    kind: 'use',
    label: 'Check cargo restraints',
    at: [-0.68, 0, holdZ],
    range: 1.076,
    result: 'Load secured for zero gravity',
  });
  p.signs.push({ text: 'ZERO G / HOLD', at: [0, 2.504, -12], width: 1.524 });
  return p;
}
