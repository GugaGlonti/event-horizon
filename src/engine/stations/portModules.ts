import { box } from '@/engine/characters/boardingLayout';
import { contacts, furniture, surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { apronY, type SurfaceSite, serviceLocations, serviceWalls } from './portServices';
import { kitPlan, type Point, tread } from './structureKit';

// The origin of a furnishing is its floor contact. Openings face +Z.
// These are production variants, also inspectable as kit parts in the lab.
export const portModels = {
  'Flight deck': '08',
  'Pressure frame': '03',
  'Pressure leaf': '03',
  'Observation bay': '02',
  'Service suite': '02',
  Directory: '06',
  'Waiting bank': '06',
  'Diagnostic bed': '14',
  'Intake desk': '14',
  Receiver: '17',
  Dispatch: '12',
  'Grid console': '15',
  'Parts case': '13',
  'Tool bench': '07',
  'Repair station': '07',
  'Heated ramp': '04',
  'Street shelter': '19',
  Arcade: '19',
} as const;
export type PortModel = keyof typeof portModels;
export type Installation = { model: PortModel; key: string; at: Point; turn?: number };
export function installation(
  model: PortModel,
  key: string,
  x: number,
  z: number,
  turn = 0,
  y = 0,
): Installation {
  return { model, key, at: [x, y, z], turn };
}
// Permanent assembly placements use the same local datum as the pad they
// serve. Only the public fit-out belongs to the entire terminal.
export function boardingFit(site: SurfaceSite, x: number) {
  const key = String(x);
  const items = [
    installation('Flight deck', key, x, 0, 0, 8 + surveyDeckY),
    installation('Heated ramp', key, x + 18, 10, 0, 8 + apronY),
  ];
  if (site !== 'rime')
    for (const z of [33.5, 43.5])
      items.push(installation('Street shelter', `${key}-${z}`, x + 30, z, 0, 8 + apronY));
  return items;
}
export function receptionFit(
  key: string,
  c: { x: number; z: number },
  gate: { x: number; z: number },
) {
  return [
    installation('Directory', key, c.x, c.z, 0, surveyDeckY),
    installation('Pressure frame', key, gate.x, gate.z, Math.PI / 2, surveyDeckY),
    installation('Observation bay', key, 22, -4.6, 0, surveyDeckY),
  ];
}
export function workshopFit() {
  const fixtures = [
    ['Tool bench', furniture.bench],
    ['Parts case', furniture.crate],
    ['Repair station', contacts[2].body],
  ] as const;
  return fixtures.map(([model, { center: c }]) =>
    installation(model, 'survey', c.x, c.z, -Math.PI / 2),
  );
}
export function serviceFit(site: SurfaceSite) {
  const { x, z, sideX, frontZ, sideZ } = serviceLocations(site);
  const items: Installation[] = [];
  if (site === 'rime') {
    items.push(installation('Receiver', 'survey', x, frontZ));
  } else {
    items.push(
      installation('Service suite', 'medical', x, z),
      installation('Service suite', 'utilities', sideX, z),
      installation('Intake desk', 'reception', x, frontZ),
      installation(site === 'haven' ? 'Dispatch' : 'Grid console', 'east', sideX, sideZ),
    );
    for (const s of [-1, 1]) {
      items.push(
        installation('Diagnostic bed', String(s), x + 4.5 * s, z - 7),
        installation('Parts case', String(s), sideX + 4.5 * s, z - 7),
      );
    }
    if (site === 'haven')
      for (const s of [-1, 1]) items.push(installation('Arcade', String(s), s * 105, -94));
  }
  return items;
}

export const sampleRails = [-1, 1].flatMap((s) => [
  box(s * 8.4, 0.53, 0, 0.18, 1.06, 17),
  ...[-1, 1].map((t) => box(s * 5.25, 0.53, t * 8.4, 6.5, 1.06, 0.18)),
]);
export const rampRise = surveyDeckY - apronY;
export const portVariant = 'Port installation';
export function portSample(id: string) {
  const ramp = id === '04';
  const berth = id === '08';
  const w = berth ? 17 : ramp ? 4 : 14;
  const length = berth ? 17 : ramp ? 20 : id === '19' ? 54 : 12;
  const p = kitPlan(id, portVariant, w, ramp ? 8 : 4.2, length, ramp ? rampRise : 0);
  const mid = 2 - length / 2;
  p.floor.push(tread(0, p.rise / 2, mid, w, length, p.rise / length));
  const add = (model: PortModel, x: number, z: number, turn = 0) => {
    p.pieces.push({ model, at: [x, 0, z], turn, explode: [x * 0.66, 1, 0] });
  };
  if (berth) {
    add('Flight deck', 0, mid);
    for (const { center: c, half: h } of sampleRails)
      p.obstacles.push(box(c.x, c.y, c.z + mid, h.x * 2, h.y * 2, h.z * 2));
  } else if (ramp) {
    p.spawn[1] = ((2 - p.spawn[2]) * p.rise) / p.length;
    add('Heated ramp', 0, mid);
    for (const s of [-1, 1])
      for (let i = 0; i < 10; i++)
        p.obstacles.push(box(s * 1.9, 0.35 + ((i + 0.5) * p.rise) / 10, 1 - 2 * i, 0.14, 1.22, 2));
  } else {
    p.pieces.push({ model: 'Walk surface', at: [0, 0, mid], layer: 'deck', explode: [0, -1.5, 0] });
    if (id !== '19' && id !== '02')
      p.pieces.push({
        model: 'Display canopy',
        at: [0, 0, mid],
        layer: 'roof',
        explode: [0, 4.6, 0],
      });
    for (const s of [-1, 1]) p.obstacles.push(box(s * 7, 1.8, mid, 0.18, 3.6, length));
    if (id === '03') {
      add('Pressure frame', 0, mid);
      p.drives.push({
        id: 'gate',
        label: 'Pressure door',
        kind: 'auto',
        range: 2.4,
        seconds: 0.74,
        at: [0, 0, mid],
      });
      p.pieces.push({
        model: 'Pressure leaf',
        at: [0, 0, mid],
        drive: 'gate',
        travel: [0, 2.54, 0],
        solid: [2, 2.4, 0.18],
        solidOffset: [0, 1.2, 0],
        explode: [0, 1, 1],
      });
      for (const s of [-1, 1]) p.obstacles.push(box(s * 4, 1.5, mid, 6, 3, 0.18));
    } else if (id === '02') {
      add('Service suite', 0, 1.5);
      p.obstacles.push(
        ...serviceWalls(0, 1.5).map(({ center: c, half: h }) =>
          box(c.x, h.y, c.z, h.x * 2, h.y * 2, h.z * 2),
        ),
      );
      // Leave the rear portal open for the next section.
      p.obstacles.splice(2, 1);
      add('Observation bay', 5.8, mid);
    } else if (id === '19') {
      add('Street shelter', 0, -3);
      add('Arcade', 0, -30, Math.PI / 2);
      for (const s of [-1, 1])
        for (const t of [-1, 1])
          p.obstacles.push(box(s * 2, 1.82, -3 + t * 4.86, 0.19, 3.64, 0.21));
    } else {
      const names = Object.keys(portModels).filter(
        (k) => portModels[k as PortModel] === id,
      ) as PortModel[];
      for (const [i, name] of names.entries()) {
        const side = i ? 1 : -1;
        add(name, side * 5, mid, (-side * Math.PI) / 2);
        const bed = name === 'Diagnostic bed';
        p.signs.push({
          text: name.toUpperCase(),
          at: [side * 5, 2.58, mid],
          turn: (-side * Math.PI) / 2,
          width: 3,
        });
        if (name === 'Waiting bank')
          p.anchors.push({
            id: name,
            label: 'Take a seat',
            kind: 'sit',
            at: [3.66, 0, mid + 0.48],
            pose: [4.87, 0.57, mid + 0.48],
            yaw: Math.PI / 2,
            range: 1.24,
          });
        else
          p.anchors.push({
            id: name,
            label: `Inspect ${name}`,
            kind: 'use',
            at: [side * (bed ? 2.54 : 3.58), 0, mid],
            range: 1.32,
            result: `${name} · ${id} / Port installation`,
          });

        p.obstacles.push(
          box(
            side * 5,
            1,
            mid,
            bed ? 3.26 : 1.55,
            2,
            name === 'Waiting bank' ? 5.8 : bed ? 1.74 : 4,
          ),
        );
      }
    }
  }
  return p;
}
