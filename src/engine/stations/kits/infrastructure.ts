import { box, peregrine } from '@/engine/characters/boardingLayout';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { Mass, SiteMark } from '@/engine/stations/destination';
import { helios } from '@/engine/stations/helios';
import { type KitPlan, kitPlan, type Point, tread } from '@/engine/stations/structureKit';

const padZ = -36;
const front = padZ + helios.front,
  back = padZ + helios.back;
export const terminal = {
  id: '18',
  name: 'Large-scale Architecture & Infrastructure',
  width: helios.halfWidth * 2,
  length: 2 - back,
  height: 58,
  padX: helios.padX,
  padZ,
  front,
  back,
  midZ: (front + back) / 2,
  apronZ: (2 + back) / 2,
  depth: front - back,
  benches: [-12, -4, 4, 12],
} as const;
export const terminalLayouts = ['Grand air terminal', 'Orbital freight yard'] as const;

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown terminal layout');
  const freight = variant === 1;
  const { id, name, width, height, length, apronZ, depth, midZ, padX } = terminal;
  const p = kitPlan(id, name, width, height, length);
  p.endProfile = { width: 12, height: 5 };
  p.spawn = [0, 0, front + 12];
  p.floor.push(tread(0, 0, apronZ, width, length));
  const masses: Mass[] = [],
    marks: SiteMark[] = [
      { id: 'arrival', kind: 'entrance', at: [0, 0, front + 2] },
      { id: 'dispatch', kind: 'mission', at: [-3, 0, front + 10] },
      { id: 'desk', kind: 'conversation', at: [3, 0, front + 10] },
      { id: 'airside', kind: 'camera', at: [0, 1.8, front + 26] },
      { id: 'through', kind: 'route', at: [0, 0, midZ] },
    ];
  p.site = {
    masses,
    marks,
    ports: padX.map((x, i) => ({
      id: `pad-${i + 1}`,
      kind: 'external',
      name: `Apron 0${i + 1}`,
      position: [x, -surveyDeckY, padZ],
      orientation: [0, 0, 0, 1],
      approach: [x, 10, padZ + 330],
    })),
  };
  function mass(id: string, at: Point, size: Point, role: Mass['role'] = 'hull', landmark = false) {
    masses.push({ id, at, size, role, landmark });
    p.obstacles.push(box(...at, ...size));
  }
  // The 5 m flight sphere is deeper than the P-8 undercarriage. The lease
  // owns touchdown, while the buried foundation intercepts underside impacts.
  masses.push(
    { id: 'caisson', at: [0, -6.5, apronZ], size: [width, 4, length] },
    { id: 'apron', at: [0, -2.25, apronZ], size: [width, 4.5, length], visualOnly: true },
  );
  p.pieces.push(
    { model: 'Foundation', at: [0, 0, apronZ], explode: [0, -12, 0] },
    { model: 'Apron', at: [0, 0, apronZ], layer: 'deck' },
    { model: 'Long roof', at: [0, 0, midZ], layer: 'roof', explode: [0, 31, -10] },
    { model: 'Truss', at: [0, 0, midZ], explode: [0, 14, -3] },
    { model: 'Portal', at: [0, 0, front], explode: [0, 0, 17] },
    { model: 'Transfer', at: [0, 0, front + 11], explode: [0, 1, 25] },
    { model: freight ? 'Freight' : 'Lounge', at: [0, 0, freight ? -85 : midZ], explode: [0, 2, 6] },
  );
  p.anchors.push({
    id: 'guide',
    kind: 'use',
    label: 'Read berth directory',
    at: [-1.42, 0, front + 12],
    range: 1.75,
    needs: ['power'],
    result: freight
      ? 'Freight · Pads 01–03 · Crane bays east and west'
      : 'Arrivals · Pad 02 central · 01 west / 03 east',
  });
  p.anchors.push({
    id: 'operations',
    kind: 'use',
    label: 'Read hangar board',
    at: [1.42, 0, front + 12],
    range: 1.35,
    needs: ['power'],
    result: 'Bays 01 and 03 · 72 m clear width · 22 m headroom',
  });
  p.signs.push(
    { text: freight ? 'Orbital freight' : 'Grand terminal', at: [0, 10, front + 1.58], width: 14 },
    { text: freight ? 'Cargo transfer' : 'Arrivals', at: [0, 3.8, front + 5.23], width: 4.2 },
    { text: 'Pad directory', at: [-2.66, 1.64, front + 11.25], width: 1.48 },
    { text: 'Hangars', at: [2.66, 1.64, front + 11.25], width: 1.48 },
  );
  for (const [i, x] of padX.entries()) {
    const n = i + 1;
    p.pieces.push({ model: 'Pad', at: [x, 0, padZ], explode: [0, 7, 9] });
    marks.push(
      {
        id: `boarding-${n}`,
        kind: 'boarding',
        at: [x + peregrine.entryX, 0, padZ + peregrine.entryZ],
      },
      { id: `return-${n}`, kind: 'return', at: [x + 5, 0, padZ + peregrine.entryZ] },
      { id: `route-${n}`, kind: 'route', at: [x, 0, padZ - 35] },
    );
  }
  const towerZ = freight ? -57 : -83;
  for (const side of [-1, 1]) {
    const x = side * 100,
      post = side * 49;
    const suffix = side < 0 ? 'west' : 'east';
    if (freight) {
      mass(`${suffix}-freight`, [side * 28, 3.8, -85], [12, 7.6, 12], 'arm');
    } else {
      for (const row of terminal.benches) {
        const x = side * 9;
        const z = midZ + row;
        p.obstacles.push(box(x, 0.51, z, 5.4, 1.02, 1.02));
        p.anchors.push({
          id: `${suffix}-seat-${row}`,
          kind: 'sit',
          label: 'Watch arrivals',
          at: [x, 0, z + 1.26],
          range: 1.04,
          pose: [x, 0.48, z + 0.08],
          yaw: Math.PI,
        });
      }
    }
    p.pieces.push(
      { model: 'Hangar', at: [x, 0, midZ], explode: [side * 18, 1, 0] },
      { model: 'Curtain', at: [side * 35, 0, midZ], explode: [side * 8, 0, -12] },
      { model: 'Tower', at: [post, 0, towerZ], explode: [side * 10, 8, 7] },
    );
    p.signs.push({
      text: freight ? 'Heavy freight' : `Hangar 0${side < 0 ? 1 : 3}`,
      at: [x, 25, front + 0.6],
      width: 17,
    });
    // 72 m clear width. The open mouth faces its own pad and supports
    // horizontal approaches even when the neighbouring pad is occupied.
    for (const wall of [-1, 1])
      mass(`${suffix}-jamb-${wall}`, [x + wall * 38, 14, midZ], [4, 28, depth], 'hangar');
    mass(`${suffix}-header`, [x, 25, front - 1], [72, 6, 3], 'hangar');
    mass(`${suffix}-rear`, [x, 14, back + 1], [72, 28, 2], 'hangar');
    mass(`${suffix}-glass`, [side * 35, 12, front - 0.32], [50, 24, 0.64]);
    mass(`${suffix}-screen`, [side * 33, 12, back + 0.4], [54, 24, 0.8]);
    mass(`${suffix}-post`, [side * 8, 4, front], [4, 8, 2]);
    mass(`${suffix}-mast`, [post, 17, towerZ], [9, 34, 9], 'arm');
    mass(`${suffix}-cab`, [post, 39, towerZ], [18, 10, 18], 'arm', true);
    mass(`${suffix}-beacon`, [post, 51, towerZ], [1.2, 14, 1.2], 'arm', true);
    p.obstacles.push(
      box(side * 2.66, 0.94, front + 11, 1.52, 1.88, 0.5),
      box(side * 2.81, 2.52, front + 5, 0.42, 5.04, 0.46),
      box(side * 139.8, 0.66, apronZ, 0.4, 1.32, length),
      box(side * 73, 0.66, 1.8, 134, 1.32, 0.4),
    );
  }
  mass('gate-crown', [0, 16, front], [20, 16, 3]);
  mass('exit-crown', [0, 14.5, back + 0.4], [12, 19, 0.8]);
  mass('vault', [0, 26, midZ], [120, 4, depth], 'arm');
  mass('roof', [0, 30, midZ], [width, 4, depth], 'arm');
  p.obstacles.push(box(0, 4.14, front + 5, 5.6, 1.76, 0.46));
  return p;
}
