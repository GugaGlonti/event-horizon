import { InstancedBufferAttribute, type Matrix4 } from 'three';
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
import { floorDial } from './elevatorInlay';
import { component, PortBatch } from './terminalGeometry';

export function liftShadow() {
  const m = new PortBatch();
  for (const z of [-2.38, 2.38]) m.box('#fff', 0, 1.8, z, 5.3, 3.6, 0.15);
  for (const y of [-0.35, 3.85]) m.box('#fff', 0, y, 0, 5.3, 0.64, 4.7);
  const g = m.build();
  g.deleteAttribute('color');
  return g;
}

export function movingParts(instanced = false) {
  const car = new PortBatch(),
    carLight = new PortBatch(),
    door = new PortBatch(),
    indicator = new PortBatch();
  component('mantaElevators/Panoramic cabin', car, carLight);
  const gold = '#b98049',
    dark = '#312a2c',
    steel = '#d8caba',
    light = '#fff1bc';
  // Ivory drums and brass bands follow the curved nose at both thresholds.
  for (const [y, h, r, paint] of [
    [-0.58, 0.12, 2.39, dark],
    [-0.46, 0.38, 2.48, steel],
    [-0.08, 0.08, 2.49, gold],
    [0, 0.03, 2.44, '#69554a'],
    [3.56, 0.12, 2.44, steel],
    [3.68, 0.4, 2.48, steel],
    [4.08, 0.13, 2.44, gold],
    [4.21, 0.08, 2.4, dark],
  ] as const) {
    car.box(paint, 0, y + h / 2, 0, 5.75, h, 2 * r);
    for (const dir of [-1, 1]) car.drum(paint, dir * 0.5, 0, y, y + h, r, r, 32);
  }
  for (const s of [-1, 1]) {
    car.box('#5d4441', 0, 1.8, s * 2.46, 5.7, 3.54, 0.12);
    car.box(steel, 0, 2.05, s * 2.37, 4.35, 2.9, 0.12);
    car.box(dark, 0, 0.92, s * 2.29, 4.84, 0.24, 0.08);
    car.box(gold, 0, 0.92, s * 2.19, 5.6, 0.09, 0.09);
    car.box('#ffe2a3', 0, 0.967, s * 2.19, 5.51, 0.008, 0.052);
    for (const x of [-2.1, -0.7, 0.7, 2.1]) car.box(gold, x, 0.9, s * 2.25, 0.064, 0.12, 0.18);
    car.box(dark, 0, 0.22, s * 2.32, 5.4, 0.38, 0.12);
    car.box(gold, 0, 0.42, s * 2.295, 5.4, 0.038, 0.1);
    car.box(gold, 0, 3.47, s * 2.18, 5.5, 0.18, 0.44);
    // Recessed lacquer panels and shaded brass sconces.
    for (const x of [-1.4, 0, 1.4]) {
      car.box(gold, x, 2.16, s * 2.29, 0.54, 1.93, 0.052);
      car.box('#563537', x, 2.16, s * 2.25, 0.49, 1.85, 0.045);
      carLight.box(light, x, 2.16, s * 2.2, 0.114, 1.12, 0.064);
      for (const d of [-1, 1]) {
        car.box(gold, x, 2.16 + d * 0.596, s * 2.2, 0.228, 0.084, 0.144);
        car.box(gold, x + d * 0.115, 2.16, s * 2.219, 0.02, 1.47, 0.044);
      }
    }
    // A banded return on each outside wall sits inside the shaft guides.
    for (const y of [0.26, 3.34]) car.box(gold, 0, y, s * 2.53, 5.66, 0.095, 0.044);
    for (let i = -3; i <= 3; i++) {
      car.box('#ab855e', i * 0.75, 1.8, s * 2.53, 0.046, 3, 0.044);
      car.box('#723f32', i * 0.75, 1.8, s * 2.556, 0.022, 2.75, 0.016);
    }
    carLight.box(light, 0, 3.41, s * 2.13, 5.5, 0.1, 0.32);
    for (const d of [-1, 1]) {
      car.box(gold, s * 2.75, 1.8, d * 2.06, 0.2, 3.6, 0.71);
      carLight.box(light, s * 2.87, 1.8, d * 1.76, 0.05, 3.6, 0.085);
    }
  }
  car.box(dark, 0, 3.525, 0, 4.72, 0.09, 3.48);
  for (let i = -2; i <= 2; i++) {
    car.box(gold, i * 0.888, 3.46, 0, 0.82, 0.052, 3.24);
    carLight.box(light, i * 0.888, 3.424, 0, 0.74, 0.024, 3.14);
  }
  floorDial(car, 0, 0.07, 0, 1.32, gold, '#472f30', '#f7d497', 16);
  floorDial(car, 0, 4.294, 0, 1.62, gold, dark, '#d6aa70', 16);
  for (let j = -4; j <= 4; j++) car.box('#674732', 0, 0.061, j * 0.45, 5.42, 0.009, 0.018);
  car.box('#362d2b', 0, 0.036, 0, 5.6, 0.01, 4.21);
  car.box('#b58c5b', 0, 0.044, 0, 5.52, 0.012, 4.18);
  car.box('#8a674c', 0, 0.052, 0, 5.44, 0.012, 4.12);
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      car.box('#936644', -2.1 + j * 0.7, 1.98, dir * 2.288, 0.018, 2.77, 0.05);
    }
    carLight.box(light, 0, 0.26, dir * 2.25, 5.3, 0.047, 0.04);
    car.box(gold, dir * 2.83, 3.35, 0, 0.12, 0.43, 4.38);
    carLight.box(light, dir * 2.71, 3.24, 0, 0.13, 0.06, 3.91);
  }
  component('mantaElevators/Sliding leaf', door);
  door.box('#76523b', 0, 1.98, 0, 0.14, 3.96, 1.66);
  door.box('#c09568', 0, 2, 0, 0.16, 3.88, 1.54);
  for (let i = 0; i < 9; i++)
    door.box(i % 2 ? '#b78957' : '#d6b17c', 0, 2, (i - 4) * 0.162, 0.18, 3.78, 0.158);
  for (const s of [-1, 1]) door.box('#673f2c', 0, 2, s * 0.794, 0.192, 3.98, 0.034);
  for (const s of [-1, 1]) {
    for (const y of [0.33, 3.66]) {
      door.box(dark, s * 0.095, y, 0, 0.022, 0.13, 1.52);
      door.box('#f5dc97', s * 0.111, y, 0, 0.012, 0.028, 1.48);
    }
    for (const d of [-1, 1]) {
      const centre = 1.98;
      door.beam(dark, [s * 0.102, centre - 0.48, 0], [s * 0.102, centre, d * 0.33], 0.054);
      door.beam(dark, [s * 0.102, centre + 0.48, 0], [s * 0.102, centre, d * 0.33], 0.054);
      door.box('#ffe7ad', s * 0.121, centre, d * 0.052, 0.02, 0.45, 0.031);
    }
  }
  component('mantaElevators/Floor indicator', indicator);
  indicator.box('#ffbb50', 0, 0, 0, 0.08, 0.28, 0.24);
  // Keep the curved end caps behind both sliding leaves and the outer
  // bands inside the guide rails. The timber finish is the walking datum.
  const cabin = (batch: PortBatch, normals = false) =>
    batch.build(normals).scale(0.93, 1, 0.97).translate(0, -0.063, 0);
  const leaf = door.build(true);
  if (instanced)
    leaf.setAttribute(
      'shaftZ',
      new InstancedBufferAttribute(
        Float32Array.from(mantaLifts.flatMap(({ z }) => [z, z, z, z])),
        1,
      ),
    );
  return {
    car: cabin(car, true),
    carLight: cabin(carLight),
    door: leaf,
    indicator: indicator.build(),
  };
}

export type MovingPart = keyof ReturnType<typeof movingParts>;
export const counts = {
  car: mantaLifts.length,
  carLight: mantaLifts.length,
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
    put('carLight', i, matrix);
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
