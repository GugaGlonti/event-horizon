import type { Matrix4 } from 'three';
import { mantaBay } from '@/engine/stations/mantaHangar';
import {
  apronGate,
  carY,
  doorOpen,
  liftPhase,
  mantaLifts,
  promenadeY,
  wingGate,
} from '@/engine/stations/mantaPromenade';
import { component, PortBatch } from './terminalGeometry';

export function movingParts() {
  const car = new PortBatch(),
    door = new PortBatch(),
    indicator = new PortBatch();
  component('mantaElevators/Panoramic cabin', car);
  const gold = '#b98049',
    dark = '#312a2c',
    steel = '#d8caba',
    light = '#fff1bc';
  // The straight sides fit the guide rails. A curved glass nose faces the bay.
  for (const [y, h, r, paint] of [
    [-0.58, 0.12, 2.39, dark],
    [-0.46, 0.38, 2.48, steel],
    [-0.08, 0.08, 2.49, gold],
    [0, 0.03, 2.44, '#69554a'],
    [3.56, 0.12, 2.44, light],
    [3.68, 0.4, 2.48, steel],
    [4.08, 0.13, 2.44, gold],
    [4.21, 0.08, 2.4, dark],
  ] as const) {
    car.box(paint, 0, y + h / 2, 0, 5.75, h, 2 * r);
    for (const dir of [-1, 1]) car.drum(paint, dir * 0.94, 0, y, y + h, r, r, 32);
  }
  for (const s of [-1, 1]) {
    car.box('#5d4441', 0, 1.8, s * 2.46, 5.7, 3.54, 0.12);
    car.box(steel, 0, 2.05, s * 2.37, 4.35, 2.9, 0.12);
    car.box(gold, 0, 0.92, s * 2.19, 5.6, 0.09, 0.09);
    car.box(light, 0, 3.41, s * 2.13, 5.5, 0.1, 0.32);
    for (const d of [-1, 1]) {
      car.box(gold, s * 2.75, 1.8, d * 2, 0.2, 3.6, 0.86);
      car.box(light, s * 2.87, 1.8, d * 1.72, 0.05, 3.6, 0.085);
    }
  }
  car.box(light, 0, 3.54, 0, 4, 0.06, 3);
  car.box('#362d2b', 0, 0.036, 0, 5.6, 0.01, 4.21);
  car.box('#b58c5b', 0, 0.044, 0, 5.52, 0.012, 4.18);
  car.box('#8a674c', 0, 0.052, 0, 5.44, 0.012, 4.12);
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      car.box('#936644', -2.1 + j * 0.7, 1.98, dir * 2.288, 0.018, 2.77, 0.05);
      car.box('#836447', 0, 0.06, j * 0.48 - 1.44, 5.42, 0.012, 0.02);
    }
    car.box(light, 0, 0.26, dir * 2.36, 5.3, 0.07, 0.07);
    car.box(gold, dir * 2.83, 3.35, 0, 0.12, 0.43, 4.38);
    car.box(light, dir * 2.71, 3.24, 0, 0.13, 0.06, 3.91);
  }
  component('mantaElevators/Sliding leaf', door);
  door.box('#76523b', 0, 1.98, 0, 0.14, 3.96, 1.66);
  door.box('#c09568', 0, 2, 0, 0.16, 3.88, 1.54);
  for (let i = 0; i < 9; i++)
    door.box(i % 2 ? '#b78957' : '#d6b17c', 0, 2, (i - 4) * 0.162, 0.18, 3.78, 0.158);
  for (const s of [-1, 1]) door.box('#673f2c', 0, 2, s * 0.794, 0.192, 3.98, 0.034);
  component('mantaElevators/Floor indicator', indicator);
  indicator.box('#ffbb50', 0, 0, 0, 0.08, 0.28, 0.24);
  return { car: car.build(), door: door.build(), indicator: indicator.build() };
}

export type MovingPart = keyof ReturnType<typeof movingParts>;
export const counts = {
  car: mantaLifts.length,
  door: mantaLifts.length * 4,
  indicator: mantaLifts.length * 2,
};
export function liftTransforms(
  time: number,
  matrix: Matrix4,
  put: (part: MovingPart, index: number, m: Matrix4) => void,
) {
  for (let i = 0; i < mantaLifts.length; i++) {
    const lift = mantaLifts[i];
    if (!lift) continue;
    const { side, z } = lift;
    const phase = liftPhase(lift, time);
    const y = carY(phase);
    put('car', i, matrix.makeTranslation((side * (apronGate + wingGate)) / 2, y, z));
    for (let n = 0; n < 2; n++) {
      const upper = n === 1,
        dir = upper ? 1 : -1;
      const x = side * (upper ? wingGate : apronGate),
        floor = upper ? promenadeY : mantaBay.deck;
      const open = doorOpen(phase, upper);
      const h = (y - mantaBay.deck) / (promenadeY - mantaBay.deck);
      put(
        'indicator',
        i * 2 + n,
        matrix.makeTranslation(
          x + side * dir * 0.51,
          floor + 4.43 + h * 1.08,
          z + side * dir * 1.8,
        ),
      );
      for (let j = 0; j < 2; j++)
        put(
          'door',
          4 * i + 2 * n + j,
          matrix.makeTranslation(x, floor, z + (j ? 1 : -1) * (0.83 + open * 1.68)),
        );
    }
  }
}
