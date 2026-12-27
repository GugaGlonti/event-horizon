import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const securityName = 'Security & Defense';
export const securityLayouts = ['Watch station', 'Custody wing', 'Operations bunker'] as const;
export const checkpoint = {
  width: 12,
  length: 20,
  centre: -8,
  gate: -5,
  leaf: 1.55,
  clear: 2.9,
} as const;

export function plan(variant = 0): KitPlan {
  const title = securityLayouts[variant];
  if (!title) throw new RangeError('Unknown security layout');
  const { width, length, centre, gate, leaf, clear } = checkpoint;
  const p = kitPlan('25', securityName, width, 6.9, length);
  p.endProfile = { width, height: 5 };
  p.floor.push(tread(0, 0, centre, width, length));
  p.site = {
    masses: [
      { id: 'citadel', at: [0, 2.4, centre], size: [width, 5.2, length] },
      { id: 'lookout', at: [0, 5.95, -14.5], size: [6.5, 1.9, 4.2], landmark: true },
    ],
    marks: [
      { id: 'checkpoint', kind: 'entrance', at: [0, 0, 0.7] },
      { id: 'briefing', kind: 'mission', at: [1.56, 0, -1.8] },
      { id: 'interview', kind: 'conversation', at: [1.69, 0, -0.8] },
      { id: 'overwatch', kind: 'camera', at: [0, 3.98, gate + 1.02], turn: Math.PI },
      { id: 'queue', kind: 'route', at: [0, 0, gate + 1.6] },
      { id: 'clearance', kind: 'route', at: [0, 0, gate - 1.6] },
      { id: 'patrol', kind: 'route', at: [0, 0, -12.5] },
      { id: 'relief', kind: 'route', at: [0, 0, -16.5] },
    ],
  };
  p.pieces.push(
    { model: 'Deck', at: [0, 0, centre], layer: 'deck' },
    { model: 'Bunker', at: [0, 0, centre], layer: 'roof', explode: [3.4, 2.4, -3.3] },
    { model: 'Checkpoint', at: [0, 0, gate], explode: [0, 1.1, -0.28] },
    {
      model: 'Surveillance',
      at: [0, 4.01, gate + 0.45],
      explode: [0, 1.73, 1.42],
    },
    {
      model: 'Camera indicator',
      at: [0, 4.01, gate + 0.45],
      poweredBy: 'power',
      explode: [0, 1.73, 1.42],
    },
  );
  p.obstacles.push(
    box(0, 4.75, centre, width, 0.5, length),
    box(0, (5 + clear) / 2, gate, 2 * leaf, 5 - clear, 0.82),
    box(0, 4, gate + 0.59, 0.68, 0.46, 0.74),
  );
  p.signs.push(
    { text: title, at: [0, 3.43, gate + 0.437], width: 3.72 },
    { text: 'Security exit', at: [0, 3.43, gate - 0.437], width: 3.72, turn: Math.PI },
  );
  // Emergency equipment has independent power. The opening is also a live NPC route.
  p.drives.push({
    id: 'seal',
    label: 'Emergency bulkhead',
    at: [0, 0, gate],
    kind: 'switch',
    seconds: 0.91,
    range: 4.22,
    partition: true,
  });
  for (const s of [-1, 1]) {
    p.obstacles.push(box((s * (width / 2 + leaf)) / 2, 2.5, gate, width / 2 - leaf, 5, 0.82));
    p.pieces.push(
      {
        model: 'Blast shield',
        at: [(s * leaf) / 2, 0, gate],
        turn: s === 1 ? Math.PI : 0,
        solid: [leaf, clear, 0.24],
        solidOffset: [0, clear / 2, 0],
        drive: 'seal',
        travel: [s * (leaf + 0.08), 0, 0],
        explode: [s * 0.54, 0.4, 1.78],
      },
      {
        model: 'Rampart',
        at: [s * 6, 0, centre],
        turn: s === 1 ? Math.PI : 0,
        solid: [0.4, 5, length],
        solidOffset: [-s * 0.2, 2.5, 0],
        explode: [s * 2.7, 0.1, 0],
      },
    );
    const coverZ = variant === 2 ? -11.38 + s * 0.31 : -11.38;
    p.pieces.push({
      model: 'Barricade',
      at: [s * 2.92, 0, coverZ],
      solid: [2.24, 1.15, 0.66],
      solidOffset: [0, 0.575, 0],
      explode: [s * 0.67, 0.26, 0.39],
    });
    p.site.marks?.push({
      id: s === 1 ? 'starboard' : 'port',
      kind: 'cover',
      at: [s * 2.92, 0, coverZ - 0.95],
    });
  }
  // Fixtures face their local +Z, then turn toward the central patrol lane.
  function alcove(
    model: 'Watch office' | 'Detention' | 'Barracks' | 'Armory',
    s: number,
    z: number,
  ) {
    const turn = (-s * Math.PI) / 2;
    const id = (s === 1 ? 'east-' : 'west-') + Math.round(-z);
    p.pieces.push({ model, at: [s * 4.06, 0, z], turn, explode: [s * 1.41, 0.4, -0.17 * (z + 8)] });
    p.signs.push({ text: model, at: [s * 2.45, 2.84, z], turn, width: 2.74 });
    p.obstacles.push(box(s * 4.06, 2.94, z, 3.25, 0.84, 3.8));
    for (const f of [-1, 1]) p.obstacles.push(box(s * 2.57, 1.32, z + f * 1.76, 0.18, 2.64, 0.18));
    if (model === 'Watch office') {
      p.obstacles.push(
        box(s * 2.82, 0.52, z, 0.72, 1.04, 3.67),
        box(s * 5.15, 1.42, z, 0.94, 2.84, 3.73),
      );
      for (const f of [-1, 1])
        p.obstacles.push(box(2.84 * s, 1.259, z + 1.14 * f, 0.37, 0.45, 0.72));
      p.anchors.push(
        {
          id,
          kind: 'staff',
          label: 'Duty officer',
          at: [s * 3.94, 0, z],
          range: 0.82,
          yaw: (s * Math.PI) / 2,
        },
        {
          id: `${id}-monitor`,
          kind: 'use',
          label: 'Check cameras',
          at: [s * 1.58, 0, z],
          range: 1.15,
          needs: ['power'],
          result: 'Checkpoint feed online',
        },
      );
    } else if (model === 'Detention') {
      // An enclosed, unoccupied holding bay. There is no detention interaction.
      p.obstacles.push(
        box(s * 5.53, 1.35, z, 0.16, 2.7, 3.71),
        box(s * 4.91, 0.25, z, 0.87, 0.5, 3.07),
        box(s * 2.57, 0.21, z, 0.17, 0.42, 3.53),
        box(s * 2.58, 1.02, z, 0.15, 0.17, 3.39),
        box(s * 2.51, 1.1, z, 0.1, 0.47, 0.27),
      );
      for (const f of [-1, 1])
        p.obstacles.push(box(s * 4.06, 1.33, z + f * 1.77, 3.08, 2.66, 0.11));
      // Narrow sightlines between bars stay open to the visibility probe.
      for (let i = 0; i < 18; i++)
        p.obstacles.push(box(s * 2.592, 1.37, z + (i - 8.5) * 0.179, 0.062, 2.31, 0.062));
    } else if (model === 'Armory') {
      p.obstacles.push(box(s * 4.01, 1.28, z, 3.06, 2.56, 3.66));
      p.anchors.push({
        id,
        kind: 'use',
        label: 'Read seal',
        at: [s * 1.6, 0, z],
        range: 1.17,
        needs: ['power'],
        result: 'Armory sealed',
      });
    } else {
      p.obstacles.push(box(s * 5.53, 1.35, z, 0.16, 2.7, 3.71));
      for (const h of [0, 1.36]) p.obstacles.push(box(s * 4.93, h + 0.245, z, 1.37, 0.49, 3.3));
      for (const f of [-1, 1])
        p.obstacles.push(box(s * 4.93, 1.33, z + f * 1.69, 1.22, 2.66, 0.22));
      p.anchors.push({
        id,
        kind: 'sleep',
        label: 'Rest in bunk',
        at: [3.36 * s, 0, z],
        range: 0.91,
        pose: [s * 4.85, 0.49, z],
        yaw: s > 0 ? Math.PI : 0,
      });
    }
  }
  alcove('Watch office', 1, -1.65);
  alcove(variant === 2 ? 'Armory' : 'Detention', -1, -1.65);
  alcove(variant === 1 ? 'Detention' : 'Barracks', -1, -8.13);
  alcove('Armory', 1, -8.13);
  alcove(variant === 2 ? 'Watch office' : 'Barracks', 1, -15.08);
  alcove(variant === 1 ? 'Detention' : variant === 2 ? 'Barracks' : 'Watch office', -1, -15.08);
  return p;
}
