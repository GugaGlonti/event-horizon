import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const layouts = ['Approach control', 'Orbital relay'] as const;
export const watchWidth = 14;
const centre = -6;
const bearing = Math.PI / 2;

export function plan(variant = 0): KitPlan {
  if (!layouts[variant]) throw new RangeError('Unknown watch configuration');
  const relay = variant === 1;
  const p = kitPlan('17', 'Command & Operations', 16, 14, 16);
  p.endProfile = { width: watchWidth, height: 4.6 };
  p.floor.push(tread(0, 0, centre, watchWidth, p.length));
  p.pieces.push(
    { model: 'Watch deck', at: [0, 0, centre], layer: 'deck', explode: [0, -1.95, 0] },
    { model: 'Panorama', at: [0, 0, centre] },
    {
      model: 'Crown',
      at: [0, 4.32, centre],
      layer: 'roof',
      explode: [0, 3.8, 0],
      solid: [15.9, 0.86, 16],
      solidOffset: [0, 0.16, 0],
    },
    { model: 'Array', at: [0, 4.94, centre], layer: 'roof', explode: [-2.2, 5.25, 1.3] },
  );
  for (const s of [-1, 1]) {
    p.obstacles.push(box(s * 6.79, 2.1, centre, 0.42, 4.2, 16));
    // The front flight boards are reached immediately on entering the tower.
    p.pieces.push({
      model: 'Console',
      at: [s * 3.58, 0, -2],
      solid: [3.32, 1.69, 1.22],
      solidOffset: [0, 0.845, 0],
      explode: [s * 2, 0.55, 2.38],
    });
    p.signs.push({
      text: s === -1 ? (relay ? 'UPLINK' : 'TRAFFIC') : 'RADAR MAST',
      at: [s * 3.58, 1.527, -2.266],
      width: 1.55,
    });
    const tableX = s * (relay ? 4.65 : 3.58);
    p.pieces.push({
      model: 'Plotter',
      at: [tableX, 0, centre],
      solid: [2.42, 0.99, 2.42],
      solidOffset: [0, 0.495, 0],
      explode: [s * 2, 0.52, 0],
    });
    const pod = s === 1 || relay;
    if (pod)
      p.pieces.push({
        model: 'Radar',
        at: [relay ? s * 3.9 : 0, 6.6, centre],
        turn: relay ? s * 0.55 : -0.44,
        layer: 'roof',
        drive: 'deploy',
        travel: [0, 1.56, 0],
        explode: [s * 2, 6.65, -1.3],
      });
    p.pieces.push({
      model: 'Tracks',
      at: [tableX, 0.98, centre],
      explode: [s * 2, 1.5, 0],
      ...(pod ? { drive: 'deploy', travel: [0, 1.12, 0] } : {}),
    });
    // The second watch either faces down the approach or out across the side windows.
    const deskX = s * (relay ? 5.78 : 3.58);
    const deskZ = relay ? -10.45 : -11;
    const turn = relay ? -s * bearing : 0;
    const seatX = relay ? deskX - s * 1.41 : deskX;
    const seatZ = relay ? deskZ : deskZ + 1.41;
    p.pieces.push(
      {
        model: 'Console',
        at: [deskX, 0, deskZ],
        turn,
        solid: relay ? [1.22, 1.69, 3.32] : [3.32, 1.69, 1.22],
        solidOffset: [0, 0.845, 0],
        explode: [s * 1.52, 0.55, -2.62],
      },
      {
        model: 'Chair',
        at: [seatX, 0, seatZ],
        turn,
        solid: [1, 0.99, 1],
        solidOffset: [0, 0.495, 0],
        explode: [s * 0.6, 1.14, -1],
      },
    );
    p.signs.push({
      text: s === 1 ? 'OBSERVATION' : 'DISPATCH',
      at: [deskX + (relay ? s * 0.266 : 0), 1.527, deskZ - (relay ? 0 : 0.266)],
      turn,
      width: 1.55,
    });
    p.anchors.push({
      kind: 'sit',
      id: s === 1 ? 'observer' : 'dispatch',
      label: s === 1 ? 'Take watch' : 'Sit at dispatch',
      at: [seatX - s * 1.21, 0, seatZ],
      pose: [seatX, 0.48, seatZ],
      yaw: turn,
      range: 1.06,
    });
  }
  p.signs.push({
    text: relay ? 'ORBITAL RELAY' : 'APPROACH CONTROL',
    at: [0, 3.255, -5.867],
    width: 3.86,
  });
  p.obstacles.push(box(0, 3.56, centre, 4.13, 1.44, 0.25));
  p.anchors.push(
    {
      kind: 'use',
      id: 'tower',
      label: relay ? 'Check relay' : 'Check approach',
      at: [-1.11, 0, -1],
      range: 1.33,
      needs: ['power'],
      result: relay ? 'Relay linked · telemetry received' : 'Approach linked · tower has the watch',
    },
    {
      kind: 'use',
      id: 'plot',
      label: 'Read tactical plot',
      at: [relay ? -2.65 : -1.58, 0, centre],
      range: 1.12,
      needs: ['power'],
      result: 'Track solution displayed',
    },
  );
  p.drives.push({
    id: 'deploy',
    kind: 'switch',
    label: 'Extend radar',
    at: [1.18, 0, -1],
    range: 1.28,
    seconds: 1.8,
    needs: ['power'],
  });
  return p;
}
