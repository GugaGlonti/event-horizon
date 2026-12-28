import { rimeSchedule, rimeStroke } from '@/engine/characters/rimeLift';
import { eclipseSchedule, liftHalf } from '../eclipse';
import {
  apronGate,
  cabinHalf,
  doorHalf,
  galleryRoof,
  mantaSchedule,
  promenadeY,
  wingGate,
} from '../mantaPromenade';
import type { KitPlan } from '../structureKit';

// The lab faces each lower entrance toward +Z and places its sill at Y = 0.
export const stationElevators = [
  {
    name: 'Solara Orbital',
    schedule: mantaSchedule,
    width: 2 * cabinHalf,
    depth: wingGate - apronGate,
    exit: 'Opposite',
    roof: 3.14,
    sideInset: 0.54,
    jamb: 0.48,
    headroom: galleryRoof - promenadeY,
    opening: 2 * doorHalf,
    height: 4,
    stroke: 0,
  },
  {
    name: 'Nivalis Observatory',
    schedule: eclipseSchedule,
    width: 2 * liftHalf,
    depth: 2 * liftHalf,
    exit: 'Same side',
    roof: 4,
    sideInset: 0.41,
    jamb: 0.4,
    headroom: 4.2,
    opening: 3.2,
    height: 4,
    stroke: 4.1,
  },
  {
    name: 'Rime Survey',
    schedule: rimeSchedule,
    width: 4,
    depth: 4,
    exit: 'Opposite',
    roof: 2.99,
    sideInset: 0.3,
    jamb: 0.19,
    headroom: 4.16,
    opening: 3.7,
    height: rimeStroke,
    stroke: rimeStroke,
  },
] as const;

export function stationElevator(name: string) {
  return stationElevators.find((site) => site.name === name);
}

export function stationGate(
  p: KitPlan,
  site: (typeof stationElevators)[number],
  landing: number,
  y: number,
  z: number,
) {
  const side = landing && site.exit === 'Opposite' ? -1 : 1;
  if (site.name === 'Solara Orbital') {
    for (const dir of [-1, 1]) {
      p.pieces.push({
        model: 'Sliding leaf',
        at: [dir * 0.83, y, z],
        drive: 'cab',
        landing,
        travel: [dir * 1.68, 0, 0],
        explode: [dir * 1.8, 0, side * 4],
        solid: [1.66, 3.96, 0.27],
        solidOffset: [0, 1.98, 0],
      });
    }
    p.pieces.push({
      model: 'Indicator',
      at: [-side * 1.8, y + 4.43, z + side * 0.51],
      drive: 'cab',
      travel: [0, 1.08, 0],
      explode: [0, 0, side * 4],
    });
    p.signs.push({
      text: '01',
      width: 2.56,
      at: [0, y + 4.96, z + side * 0.52],
      turn: landing * Math.PI,
    });
    return;
  }
  p.pieces.push({
    model: site.name === 'Rime Survey' ? 'Gate' : landing ? 'Upper door' : 'Lower door',
    at: [0, y, z],
    drive: 'cab',
    landing,
    travel: [0, site.stroke, 0],
    explode: [0, 0, side * 4],
    solid: [site.opening, site.height, site.name === 'Nivalis Observatory' ? 0.34 : 0.16],
    solidOffset: [0, site.height / 2, 0],
  });
}
