import { box } from '@/engine/characters/boardingLayout';
import { kitPlan, tread } from './structureKit';
import { gallery } from './terminalApron';

// Nominal manufacturing envelope. The lifting gear and foundations below
// the finished floor never contribute a second walking surface.
export const spanCatalogue = [
  {
    id: '01',
    model: 'Pelagos gallery',
    name: 'Pelagos boarding gallery',
    width: 7,
    height: 6.4,
    length: gallery.mouth - gallery.front,
    aisle: 5.45,
  },
  {
    id: '18',
    model: 'HeliosSpan',
    name: 'Helios terminal span',
    width: 20,
    height: 20,
    length: 44,
    aisle: 18,
  },
  {
    id: '20',
    model: 'Solara span',
    name: 'Survey boarding bridge',
    width: 6.3,
    height: 4.13,
    length: 44.75,
    aisle: 5.38,
  },
  {
    id: '21',
    model: 'Rime pressure span',
    name: 'Rime pressure span',
    width: 6.65,
    height: 5.18,
    length: 14.6875,
    aisle: 5.1,
  },
  {
    id: '22',
    model: 'Haven tideglass',
    name: 'Haven tideglass',
    width: 16,
    height: 16,
    length: 8,
    aisle: 12,
  },
] as const;
export type PortSpan = (typeof spanCatalogue)[number];

export function spanPlan(span: PortSpan, includeArray = true) {
  const { id, model, name, width, height, length, aisle } = span;
  const p = kitPlan(id, name, width, height, length);
  const mid = 2 - length / 2;
  p.floor.push(tread(0, 0, mid, width, length));
  p.pieces.push({ model, at: [0, 0, mid] });
  for (const s of [-1, 1]) {
    p.obstacles.push(box(s * (aisle / 2 + 0.1), 2, mid, 0.2, 4, length));
    if (id === '18')
      for (const z of [2, 2 - length]) p.obstacles.push(box(s * 6.5, 3.8, z, 7, 7.6, 0.24));
    if (id === '01') p.obstacles.push(box(s * 2.35, 1.5, 2, 1.7, 3, 0.24));
    if (id === '20') p.obstacles.push(box(s * 2.2, 1.62, 2, 1.6, 3.24, 0.31));
  }
  if (id === '20') {
    p.obstacles.push(box(0, 2.87, 2, 3, 0.82, 0.32));
    if (includeArray)
      p.pieces.push({ model: 'Solara array', at: [-37, 0, mid], explode: [-8, 3, 0] });
  }
  return p;
}
