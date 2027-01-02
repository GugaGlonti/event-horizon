import { sections, switchPoint } from './combatSections';
import { type LandingSpot, type StationDefinition, stationWalkways } from './stationTypes';

// All dimensions in metres from the centre of pad 01, measured above the walking surface.
export const trainingPadY = 8;
export const firingLine = -48;
export const scorePanel = { offset: 1.92, depth: 2.1, height: 0.94 };
export const trainingLanes = [5, 10, 25, 50, 100, 200].map((distance, index) => ({
  x: (index - 2.5) * 6,
  number: String(index + 1).padStart(2, '0'),
  distance,
  target: firingLine - distance,
}));

export const rifleLanes = [300, 500, 1000].map((distance, i) => ({
  x: -24 - 6 * i,
  number: String(7 + i).padStart(2, '0'),
  distance,
  target: firingLine - distance,
}));
export const firingLanes = [...trainingLanes, ...rifleLanes];
type Part =
  | 'wall'
  | 'beam'
  | 'counter'
  | 'locker'
  | 'rack'
  | 'container'
  | 'target'
  | 'rock'
  | 'log'
  | 'lamp';
function layout() {
  const solids: { kind: Part; x: number; y: number; z: number; w: number; h: number; d: number }[] =
    [];
  function add(kind: Part, x: number, z: number, w: number, h: number, d: number, bottom = 0) {
    solids.push({ kind, x, y: bottom + h / 2, z, w, h, d });
  }
  // Three adjoining slabs support the pad and yard, course, and range respectively.
  const surfaces: {
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    grade: number;
    overhead?: boolean;
  }[] = [
    { x: 0, z: -17, width: 42, depth: 62, height: 0, grade: 0 },
    { x: 36, z: -33, width: 30, depth: 30, height: 0, grade: 0 },
    { x: 0, z: -150, width: 42, depth: 204, height: 0, grade: 0 },
  ];
  for (const s of [-1, 1]) {
    // Two open armory doors on the direct path between the yard and pad.
    add('wall', s * 8, -24, 0.36, 4, 14);
    for (const z of [-17, -31]) {
      add('wall', s * 5.2, z, 5.6, 4, 0.36);
      add('beam', s * 2.35, z, 0.22, 3.2, 0.6);
    }
    add('rack', s * 7, -26, 1, 2.4, 6);
    add('locker', s * 7, -20.3, 1, 2.3, 3.6);
    add('counter', s * 4, -24, 1.4, 0.95, 6);
    add('lamp', s * 19, -15, 0.44, 6, 0.44);
    add('lamp', s * 19, -45, 0.44, 6, 0.44);
  }
  for (const z of [-17, -31]) add('beam', 0, z, 5, 1.2, 0.55, 2.8);
  add('beam', 0, -24, 17, 0.38, 15, 4);
  add('counter', -10, -39, 6, 1.05, 1.2);
  // Keep the entire firing line open for lateral travel.
  for (let i = 0; i <= 6; i++) {
    const x = -18 + i * 6;
    add('wall', x, -150, 0.32, 2.4, 202);
    add('beam', x, -49, 0.4, 4, 0.4);
  }
  add('beam', 0, -49, 36.5, 1.42, 0.45, 3);
  // The west apron connects the original stripe to three longer lanes.
  surfaces.push(
    { x: -31, z: -42, width: 20, depth: 12, height: 0, grade: 0 },
    { x: -31, z: -550, width: 20, depth: 1004, height: 0, grade: 0 },
  );
  for (const lane of rifleLanes) {
    add('wall', lane.x - 3, lane.target + (lane.distance - 2) / 2, 0.32, 2.4, lane.distance - 2);
    add('beam', lane.x, -49, 5.9, 1.42, 0.45, 3);
  }
  for (const lane of firingLanes) {
    const screenX = lane.x + scorePanel.offset;
    const screenZ = firingLine - scorePanel.depth - 0.09;
    add('beam', screenX, screenZ, 1.36, 0.68, 0.16, scorePanel.height - 0.34);
    add('beam', screenX, screenZ, 0.15, scorePanel.height - 0.34, 0.15);
    add('wall', lane.x, lane.target - 1.6, 5.7, 3.3, 1);
    add('target', lane.x, lane.target - 0.09, 1.5, 1.9, 0.18, 0.12);
  }
  // Approach the stair run from the south and descend the ramp into the north yard.
  for (let i = 0; i < 10; i++)
    surfaces.push({
      x: 28,
      z: -31.2 - i * 0.4,
      width: 4,
      depth: 0.4,
      height: (i + 1) * 0.1,
      grade: 0,
    });
  surfaces.push(
    { x: 28, z: -37, width: 4, depth: 4, height: 1, grade: 0 },
    { x: 28, z: -41.5, width: 4, depth: 5, height: 0.5, grade: -0.2 },
  );
  for (const x of [25.9, 30.1]) add('wall', x, -37.5, 0.2, 1.45, 13);
  add('wall', 25, -24, 5, 0.42, 0.45);
  add('container', 33, -26, 3, 2.5, 7);
  add('container', 42, -41, 8, 2.5, 3);
  // Recessed passage between two raised banks and a standing bypass at the east end.
  for (const z of [-33, -36]) add('wall', 41, z, 11, 1.2, 0.55);
  for (const x of [37, 39]) add('beam', x, -26, 0.22, 2.8, 0.55);
  add('beam', 38, -26, 2.22, 0.7, 0.55, 2.1);
  for (const x of [43, 46]) add('wall', x, -26, 0.28, 1.2, 5);
  add('beam', 44.5, -26, 3, 0.55, 5, 0.65);
  // East observation lane. The same slabs and solids feed the renderer,
  // the walking deck and the station's collision catalogue.
  surfaces.push({ x: 56, z: -33, width: 10, depth: 30, height: 0, grade: 0 });
  for (const side of [-1, 1]) {
    add('beam', 55 + side * 1.03, -24, 0.24, 2.52, 0.46);
    for (const z of [-26.2, -29.8]) add('beam', 55 + side * 1.47, z, 0.17, 1.8, 0.18);
  }
  add('beam', 55, -24, 2.3, 0.32, 0.46, 2.2);
  add('beam', 55, -28, 3.1, 0.22, 3.8, 1.75);
  surfaces.push(
    { x: 55, z: -32.5, width: 3.2, depth: 4, height: 0.48, grade: 0.24 },
    { x: 55, z: -35.5, width: 3.2, depth: 2, height: 0.96, grade: 0 },
    { x: 55, z: -38.5, width: 3.2, depth: 4, height: 0.48, grade: -0.24 },
  );
  for (const [i, height] of [0.045, 0.104, 0.056, 0.12, 0.065, 0.028].entries())
    surfaces.push({ x: 55, z: -41.3 - i * 0.55, width: 3.2, depth: 0.55, height, grade: 0 });
  add('lamp', 51.45, -27, 0.44, 6, 0.44);
  add('lamp', 59, -39, 0.44, 6, 0.44);
  // A fixed plate faces the ramp. Moving contacts are owned by the deck.
  add('target', 28, -47.09, 1.5, 1.9, 0.18, 0.12);
  add('rock', 33, -43, 2, 1.24, 2.6);
  add('log', 30, -21, 5, 0.42, 0.48);
  add('lamp', 49, -45, 0.44, 6, 0.44);
  add('lamp', 49, -20, 0.44, 6, 0.44);
  surfaces.push(
    { x: -111, z: -29, width: 180, depth: 14, height: 0, grade: 0 },
    { x: 38, z: -16.5, width: 34, depth: 3, height: 0, grade: 0 },
  );
  for (const s of sections) {
    const { x, z } = s;
    surfaces.push({ x, z, width: 34, depth: 34, height: 0, grade: 0 });
    add('wall', x, z + 16.8, 34, 5, 0.4);
    for (const side of [-1, 1]) {
      if (s.id === 'extraction' && side < 0) {
        for (const j of [-1, 1]) add('wall', x - 16.8, z + j * 10, 0.4, 5, 14);
      } else add('wall', x + side * 16.8, z, 0.4, 5, 34);
      add('wall', x + side * 11, z - 16.8, 12, 5, 0.4);
      if (s.id === 'compound' || s.id === 'firefight') {
        const cx = x + side * 7;
        const height = 2.5;
        surfaces.push(
          { x: cx, z, width: 6, depth: 8, height, grade: 0, overhead: s.id === 'compound' },
          { x: cx, z: z - 7, width: 2.6, depth: 6, height: 1.25, grade: -2.5 / 6 },
        );
        if (s.id === 'compound') {
          add('wall', cx + side * 2.9, z, 0.2, height, 8);
          for (const j of [-1, 1]) {
            add('wall', cx, z + j * 3.9, 6, height, 0.2);
            add('wall', cx - side * 2.9, z + j * 2.65, 0.2, height, 2.7);
          }
          add('beam', cx, z, 6, 0.18, 8, height - 0.18);
          add('beam', cx + side * 2.9, z, 0.2, 0.85, 8, height);
        } else add('container', cx, z, 6, height, 8);
      } else if (s.id === 'ambush') {
        for (let i = 0; i < 5; i++) {
          const tx = x + side * (i % 2 ? 7 : 4);
          add('wall', tx, z - 7 + i * 5, 0.7, 5, 0.7);
          add('rock', tx + side * 1.1, z - 6 + i * 5, 1.8, 1.4, 1.6);
        }
      } else {
        add('container', x + side * 6, z - 4, 3.8, 1.5, 2);
        add('container', x + side * 6, z + 5, 3.8, 1.5, 2);
      }
      const b = switchPoint(s, side < 0);
      add('wall', b.x, b.z + 0.21, 1.7, 2.1, 0.24);
    }
    add('wall', x + 6.6, z - 10.79, 4.6, 2.6, 0.24);
  }
  return { solids, surfaces };
}

export const trainingSite = layout();

export function trainingFacility(
  anchor: NonNullable<StationDefinition['surfaceAnchor']>,
  deckY: number,
): StationDefinition {
  const pad: LandingSpot = {
    id: 'pad-1',
    name: 'Pad 01',
    clearance: [24, 12, 32],
    position: [0, trainingPadY, 0],
    orientation: [0, 0, 0, 1],
    approach: [0, 110, 210],
  };
  return {
    id: 'solara-training',
    name: 'Solara Ground Training Facility',
    type: 'surface',
    parentId: 'pelagos',
    surfaceAnchor: anchor,
    position: [0, 0, 0],
    orientation: [0, 0, 0, 1],
    ports: [pad],
    walkways: stationWalkways('training', [pad]),
    services: [],
    guidance: [{ portId: pad.id, marks: true, signal: true }],
    boxes: [
      ...trainingSite.solids.map(({ x, y, z, w, h, d }) => ({
        center: [x, y + deckY, z] as const,
        size: [w, h, d] as const,
        role: 'hull' as const,
        access: true,
      })),
      ...trainingSite.surfaces.slice(1).map(({ x, z, width, depth, height }) => ({
        center: [x, deckY + height - 0.5, z] as const,
        size: [width, 1, depth] as const,
        role: 'hull' as const,
        access: true,
      })),
      // Match the standard surface berth clearance beneath the flight collision sphere.
      { center: [0, 0, -17], size: [42, 4, 62], role: 'hangar', access: true },
    ],
  };
}
