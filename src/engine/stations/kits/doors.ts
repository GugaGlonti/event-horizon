import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const airlock = {
  width: 6,
  height: 4,
  length: 17,
  centre: -6.5,
  stations: [-4, -9],
  leafWidth: 1.1,
  head: 2.5,
  depth: 0.22,
  pocket: 0.68,
  lining: 0.37,
} as const;

export const doorLayouts = ['Pressure lock', 'Security checkpoint', 'Passenger transfer'] as const;

export function plan(variant = 0): KitPlan {
  if (!doorLayouts[variant]) throw new RangeError('Unknown door arrangement');
  const { width, height, length, centre, stations, leafWidth, head, depth, pocket, lining } =
    airlock;
  const p = kitPlan('03', 'Doors & Airlocks', width, height, length);
  p.floor.push(tread(0, 0, centre, width, length));
  p.pieces.push(
    { model: 'Thresholds', at: [0, 0, centre], layer: 'deck' },
    {
      model: 'Air curtain',
      at: [0, 0, centre],
      layer: 'roof',
      explode: [0, 2.4, 0],
      solid: [width, 0.39, length],
      solidOffset: [0, height - 0.195, 0],
    },
  );
  for (const s of [-1, 1]) {
    p.pieces.push({
      model: 'Pressure wall',
      at: [(s * width) / 2, 0, centre],
      turn: s === 1 ? Math.PI : 0,
      solid: [lining, height, length],
      solidOffset: [(-s * lining) / 2, height / 2, 0],
      explode: [s * 2.35, 0.3, 0],
    });
  }
  const cheek = width / 2 - leafWidth;
  for (const [i, z] of stations.entries()) {
    const id = i === 0 ? 'inboard' : 'outboard';
    const face = i === 0 ? 1 : -1;
    const automatic = variant === 2 || (variant === 1 && i === 1);
    p.drives.push({
      id,
      partition: true,
      kind: automatic ? 'auto' : 'switch',
      label: variant === 1 && i === 0 ? 'Check access' : i === 0 ? 'Lock A' : 'Lock B',
      at: [0, 0, z],
      range: automatic ? 2.8 : 2.45,
      seconds: automatic ? 0.52 : 0.7,
      ...(variant === 0 ? { interlock: '03-pressure', pressureKPa: i === 0 ? 101 : 97 } : {}),
    });
    p.pieces.push({ model: 'Bulkhead', at: [0, 0, z], explode: [0, 0.24, face * 0.65] });
    p.obstacles.push(box(0, (height + head) / 2, z, leafWidth * 2, height - head, pocket));
    for (const s of [-1, 1]) {
      p.obstacles.push(box(s * (leafWidth + cheek / 2), height / 2, z, cheek, height, pocket));
      p.pieces.push({
        model: variant === 1 && i === 0 ? 'Security gate' : 'Sliding leaf',
        at: [(s * leafWidth) / 2, 0, z],
        turn: s === 1 ? Math.PI : 0,
        drive: id,
        travel: [s * (leafWidth + 0.04), 0, 0],
        solid: [leafWidth, head, depth],
        solidOffset: [0, head / 2, 0],
        explode: [s * 0.31, 0.18, face * 2.27],
      });
      // One reader per face. The indicator bar follows actual leaf travel, including safety holds.
      const x = s * 1.93;
      p.pieces.push(
        {
          model: automatic ? 'Sensor' : i === 0 ? 'Access reader' : 'Reader B',
          at: [x, 1.3, z + s * 0.34],
          turn: s === 1 ? 0 : Math.PI,
          solid: [0.36, 0.63, 0.1],
          explode: [s * 0.46, 0.3, face * 0.65 + s * 0.91],
        },
        {
          model: 'Travel gauge',
          at: [x, 1.13, z + s * 0.396],
          drive: id,
          travel: [0, 0.34, 0],
          explode: [s * 0.46, 0.3, face * 0.65 + s * 0.91],
        },
      );
    }
  }
  return p;
}
