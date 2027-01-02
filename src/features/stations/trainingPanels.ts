import { surveyDeckY } from '@/engine/characters/deck';
import { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { sections } from '@/engine/stations/combatSections';
import {
  firingLanes,
  firingLine,
  trainingPadY,
  trainingSite,
} from '@/engine/stations/trainingFacility';
import { createPanels } from '@/features/characters/HangarPanels';
import type { SignPanel } from '@/features/characters/StationSigns';

const coal = '#192630',
  steel = '#455967',
  chalk = '#dad9c4',
  rust = '#ba5127',
  yellow = '#ffc443',
  mint = '#68efd6';
const level = trainingPadY + surveyDeckY;
const paint = {
  wall: '#78858a',
  beam: coal,
  counter: steel,
  locker: steel,
  rack: coal,
  container: rust,
  target: coal,
  rock: '#76645b',
  log: '#654330',
  lamp: coal,
};

export function trainingLights() {
  const bank = new FixtureBank('training');
  for (const { kind, x, z } of trainingSite.solids) {
    if (kind === 'lamp')
      bank.add({
        id: `flood/${x}/${z}`,
        at: [x, level + 5.9, z],
        aim: [0, -1, 0],
        range: 25,
        output: 2.5,
        paint: '#e3efff',
      });
  }
  for (const x of [-4, 4])
    bank.add({
      id: `bench/${x}`,
      at: [x, level + 3.85, -24],
      strip: 5,
      aim: [0, -1, 0],
      range: 8,
      output: 1.55,
      paint: '#ffdfb5',
      // Put the light cutoff inside the floor and ceiling. A boundary on a
      // visible face toggles individual pixels as the camera moves.
      bounds: [
        [-8, level - 0.05, -31],
        [8, level + 4.05, -17],
      ],
    });
  for (const lane of firingLanes)
    bank.add({
      id: `lane/${lane.number}`,
      at: [lane.x, level + 2.9, firingLine - 1],
      range: 10,
      output: 1.2,
      paint: '#ffdc95',
      aim: [0, -1, 0],
    });
  return bank;
}

export function trainingPanels() {
  const { panel, pieces } = createPanels();
  const signs: SignPanel[] = [];
  const p = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    lit = false,
    yaw = 0,
    pitch = 0,
  ) => panel(x, y + level, z, w, h, d, color, lit, yaw, pitch);
  const label = (
    x: number,
    y: number,
    z: number,
    width: number,
    title: string,
    small: string,
    yaw = 0,
    color = yellow,
  ) => {
    signs.push({ at: [x, y + level, z], title, small, width, color, yaw });
  };
  const strip = (
    x: number,
    z: number,
    w: number,
    d: number,
    color: string,
    lit = false,
    angle = 0,
  ) => {
    // Keep scoring, hazard hatching, lane paint and luminous guides on distinct
    // planes at crossings, with 4 mm between successive layers.
    const layer =
      color === steel
        ? 0
        : color === coal
          ? 1
          : color === chalk
            ? 2
            : lit
              ? color === yellow
                ? 5
                : 4
              : 3;
    p(x, 0.003 + layer * 0.004, z, w, 0.004, d, color, lit, angle);
  };
  const sides = [-1, 1];
  for (const slab of trainingSite.surfaces) {
    const { x, z, width, depth, grade, height } = slab;
    // A climbable container or roof already draws the walkable top.
    if (
      height &&
      !grade &&
      trainingSite.solids.some(
        (part) =>
          part.x === x &&
          part.z === z &&
          part.w === width &&
          part.d === depth &&
          Math.abs(part.y + part.h / 2 - height) < 1e-6,
      )
    )
      continue;
    const h = grade || slab.overhead ? 0.13 : height || 7;
    p(
      x,
      height - h / 2,
      z,
      width,
      h,
      depth * Math.hypot(1, grade),
      height ? steel : '#59636a',
      false,
      0,
      Math.atan(grade),
    );
    if (height && !grade) p(x, height + 0.006, z + depth / 2 - 0.04, width, 0.01, 0.07, yellow);
  }
  // The two painted routes split at the armory. The bright centre line
  // leads through the open gates and remains legible during night exercises.
  strip(-106, -32.6, 187, 0.1, mint, true);
  strip(25, -16.3, 30, 0.1, yellow, true);
  for (const side of sides) {
    strip(55 + side * 1.75, -33, 28, 0.064, mint, true, Math.PI / 2);
    for (let i = 0; i < 14; i++) strip(55 + side * 1.92, -20 - i * 2, 0.24, 0.055, yellow);
  }
  label(55, 2.36, -23.74, 2.08, 'TRAVERSAL', '04  /  EAST');
  label(-13, 1.58, -38.3, 5, 'A–E   /   COMBAT', 'WEST  ·  FOLLOW TEAL');
  for (const s of sections) {
    const { x, z } = s;
    const accent = s.id === 'extraction' ? yellow : mint;
    for (const sign of [-1, 1]) {
      strip(x + sign * 1.82, z - 15, 0.08, 9, accent, true);
      strip(x + sign * 14, z, 0.065, 29, chalk);
      p(x + sign * 4.98, 2.1, z - 16.8, 0.18, 4.2, 0.65, steel);
      p(x + sign * 4.83, 1.6, z - 16.8, 0.08, 3.2, 0.42, accent, true);
      for (let i = 0; i < 8; i++) {
        strip(x + sign * (2.5 + i * 0.4), z - 14, 0.17, 1.3, yellow, false, -0.36);
        p(x + sign * (1.1 + i * 2), 1.2, z + 16.55, 0.09, 2.4, 0.1, steel);
      }
      p(x + sign * 8.15, 2.48, z + 16.48, 16, 0.18, 0.2, accent, true);
      p(x + sign * 8.15, 0.42, z + 16.49, 16, 0.6, 0.18, steel);
      p(x + sign * 16.5, 0.9, z, 0.22, 0.11, 33, accent, true);
      for (let i = 0; i < 9; i++) strip(x + sign * (1.2 + i * 1.55), z - 8.4, 0.84, 0.09, chalk);
    }
    for (let i = -1; i <= 1; i++) strip(x + i * 0.78, z + 9.9, 0.13, 2.2, rust);
    label(
      x,
      3.58,
      z + 16.49,
      7,
      `${s.letter}   /   ${s.name.toUpperCase()}`,
      'OPPOSITION   •   ENTRY',
      Math.PI,
      accent,
    );
    p(x, 4, z - 16.8, 10.2, 1.98, 0.22, coal);
    // Keep switch markers above the entrance guides and the Survival ring.
    for (const side of [-1, 1])
      p(x + side * 2.9, 0.027, z - 11.13, 2.18, 0.004, 0.18, side < 0 ? '#ff785f' : mint, true);
    if (s.id === 'survival')
      for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI) / 24;
        strip(x + 12 * Math.sin(a), z + 12 * Math.cos(a), 1.48, 0.13, yellow, true, a);
      }
  }
  // Score the concrete in bays and pick out the pedestrian route to the pad.
  for (let i = -16; i <= 16; i += 4) strip(i, -17, 0.023, 62, steel);
  for (let z = 12; z > -48; z -= 4) strip(0, z, 42, 0.023, steel);
  for (const side of sides) {
    strip(side * 1.72, -27, 0.1, 34, mint, true);
    for (let i = 0; i < 16; i++) strip(side * 1.95, -11 - i * 2, 0.12, 0.55, chalk);
    strip(side * 10, -1, 0.24, 21, yellow);
    for (const z of [-17, -31]) {
      p(side * 5.2, 0.48, z, 5.56, 0.92, 0.42, coal);
      p(side * 5.2, 2.52, z, 5.56, 0.24, 0.42, rust);
      p(side * 2.35, 1.42, z, 0.1, 2.8, 0.63, mint, true);
      for (let j = 0; j < 5; j++) p(side * (3 + j), 1.68, z, 0.08, 1.32, 0.4, steel);
    }
    for (let i = 0; i < 10; i++) p(side * 8.15, 1.93, -30 + i * 1.4, 0.26, 3.78, 0.15, steel);
    for (let i = 0; i < 6; i++) p(side * 4, 3.98, -29 + i * 2, 3, 0.07, 0.24, '#fff0c1', true);
  }
  for (const z of [-17, -31]) {
    for (const s of sides)
      label(
        0,
        3.43,
        z + s * 0.29,
        3.12,
        (z === -17) === (s === 1) ? 'ARMORY' : z === -17 ? 'PAD  01' : 'RANGE',
        'SOLARA   /   TRAINING',
        s === 1 ? 0 : Math.PI,
      );
  }
  // The medical unit mounts on the south end of the west counter.
  p(-3.39, 1.31, -22, 0.34, 0.74, 0.63, coal);
  p(-3.21, 1.3, -22, 0.045, 0.41, 0.12, mint, true);
  p(-3.21, 1.3, -22, 0.045, 0.12, 0.41, mint, true);
  label(-3.38, 1.95, -22, 1.46, 'FIRST AID', 'E   /   REFILL', Math.PI / 2, mint);
  for (const part of trainingSite.solids) {
    const { x, y, z, w, h, d, kind } = part;
    if (kind === 'wall' && w === 0.7 && d === 0.7) continue; // Forest trunks use the shared garden mesh.
    // Seat the cap on the wall instead of embedding it in a full-height box.
    if (kind === 'wall') {
      p(x, y - 0.079, z, w, h - 0.162, d, paint.wall);
      p(x, y + h / 2 - 0.08, z, w + 0.029, 0.16, d + 0.029, steel);
    } else if (kind === 'beam' && y > h / 2) {
      // Recess lintels into their uprights without changing head clearance.
      p(x, y - 0.01, z, w - 0.02, h - 0.02, d - 0.04, paint.beam);
    } else {
      p(x, y, z, w, h, d, paint[kind]);
    }
    switch (kind) {
      case 'lamp':
        p(x, 5.9, z, 2.6, 0.8, 0.55, steel);
        for (const s of sides)
          for (let j = -1; j <= 1; j++)
            p(x + j * 0.8, 5.9, z + s * 0.29, 0.68, 0.48, 0.05, '#fff7d7', true);
        p(x, 1, z, 0.46, 0.5, 0.46, yellow);
        break;
      case 'wall':
        if (d > 100) {
          for (let i = 0; i < 20; i++) p(x, 1.22, -50 - i * 10, 0.4, 2.46, 0.18, coal);
          p(x, 0.4, z, 0.36, 0.09, d - 0.08, mint, true);
        }
        break;
      case 'rack':
      case 'locker': {
        const s = Math.sign(x);
        const face = x - s * 0.51;
        for (let i = 0; i < 6; i++) {
          const a = z + d * ((i + 0.5) / 6 - 0.5);
          p(face, h / 2, a, 0.05, h - 0.2, d / 6 - 0.04, kind === 'rack' ? steel : '#8e9da0');
          p(face - s * 0.04, h * 0.7, a, 0.04, 0.09, 0.3, i % 3 ? mint : yellow, true);
          if (kind === 'locker') p(face - s * 0.04, 1, a + 0.17, 0.046, 0.29, 0.036, coal);
          else {
            for (let j = 0; j < 4; j++)
              p(face - s * 0.12, 0.32 + j * 0.35, a, 0.28, 0.054, 0.92, coal);
          }
        }
        label(
          face,
          2.82,
          z,
          2.55,
          kind === 'rack' ? (s > 0 ? 'LONGARMS' : 'SIDEARMS') : 'LOCKERS',
          s > 0 ? 'EAST   /   02' : 'WEST   /   01',
          (-s * Math.PI) / 2,
        );
        break;
      }
      case 'counter':
        p(x, h, z, w + 0.08, 0.095, d + 0.08, chalk);
        p(x, 0.66, z, w + 0.05, 0.08, d + 0.05, rust);
        if (d > 3) {
          for (let j = 0; j < 4; j++) p(x, 0.44, z - 2.25 + j * 1.5, w + 0.04, 0.48, 1.4, coal);
          label(
            x - Math.sign(x) * 0.14,
            1.22,
            z - 1.6,
            0.79,
            'CELLS',
            'E   /   REFILL',
            (-Math.sign(x) * Math.PI) / 2,
          );
          p(x, 1.21, z - 1.6, 0.18, 0.45, 0.9, coal);
          p(x - Math.sign(x) * 0.1, 1.23, z - 1.6, 0.03, 0.3, 0.8, mint, true);
          if (x < 0)
            for (let i = 0; i < 3; i++) p(x, 1.14, z + 1 + i * 0.52, 0.75, 0.23, 0.46, steel);
        } else label(x, 0.54, z + 0.61, 2.25, 'ISSUE', 'RANGE EQUIPMENT');
        break;
      case 'container':
        for (const s of sides) {
          for (let i = 0; i < 14; i++) {
            p(
              x + s * (w / 2 + 0.02),
              y,
              z + d * ((i + 0.5) / 14 - 0.5),
              0.065,
              h - 0.38,
              0.08,
              '#813519',
            );
            p(
              x + w * ((i + 0.5) / 14 - 0.5),
              y,
              z + s * (d / 2 + 0.02),
              0.08,
              h - 0.38,
              0.065,
              '#813519',
            );
          }
          p(x, y + s * (h / 2 - 0.1), z, w + 0.12, 0.18, d + 0.12, coal);
        }
        break;
      case 'log':
        for (let i = 0; i < 9; i++) p(x - 2 + i * 0.5, 0.21, z, 0.12, 0.44, 0.5, '#4e3025');
        break;
      case 'rock':
        for (const s of sides)
          p(x + s * 0.45, 0.85, z, 0.95, 0.83, 2.14, '#89786a', false, s * 0.14, s * 0.13);
        break;
    }
  }
  // Each target's painted contact face is exactly the measured distance from the stripe.
  strip(-10.5, firingLine, 57, 0.18, yellow, true);
  for (let i = 0; i < 7; i++) {
    const x = -18 + i * 6;
    p(x, 1.5, -48.78, 0.36, 3, 0.05, coal);
    for (let j = 0; j < 9; j++) p(x, 0.18 + j * 0.32, -48.74, 0.35, 0.15, 0.03, yellow, true);
  }
  for (const { x, number, distance, target } of firingLanes) {
    label(x, 3.72, -48.76, 3.68, `LANE  ${number}`, `${distance} M   /   LIVE`);
    p(x, 2.91, -49, 5.58, 0.12, 0.36, yellow, true);
    for (const s of sides) {
      strip(x + s * 2.53, firingLine - distance / 2, 0.1, distance, chalk);
      for (let i = 5; i < distance; i += distance > 200 ? 50 : 5)
        strip(x + s * 2.22, firingLine - i, i % 25 === 0 ? 1 : 0.45, 0.1, yellow);
      for (let i = 0; i < 6; i++)
        strip(x + s * (1.17 + i * 0.28), firingLine + 0.53, 0.14, 0.6, yellow, false, -0.4);
    }
    p(x, 2.45, target - 1.075, 5.64, 0.26, 0.06, rust);
    label(x, 2.65, target - 1.02, 2.65, `${distance} M`, `LANE   ${number}`);
    for (const s of sides) {
      p(x + s * 1.04, 1.07, target - 0.8, 0.14, 2.14, 0.17, coal);
      p(x + s * 1.04, 1.48, target - 0.7, 0.075, 1.22, 0.04, yellow, true);
    }
  }
  label(-12, 2.18, -29.4, 4.6, 'MELEE', 'BITE   /   CHARGE   /   LEAP');
  label(-26, 2.88, -48.7, 3.8, 'PRECISION', '300  /  500  /  1000 M');
  // Mark the edges of the practice space and the stair run for night sessions.
  for (const s of sides) {
    strip(s * 20.55, -31, 0.12, 26, yellow, true);
    for (let j = 0; j < 20; j++) strip(s * 20.55, -45 + 1.4 * j, 0.45, 0.75, coal, false, 0.55);
    strip(36, -33 + s * 14.5, 29, 0.12, yellow, true);
    strip(28 + s * 1.52, -27, 0.12, 7, mint, true);
    for (let i = 0; i < 4; i++)
      strip(28 + s * 0.32, -29.85 + i * 1.35, 0.85, 0.14, mint, true, s * 0.67);
  }
  for (let i = 0; i < 6; i++) strip(48.5, -22 - i * 4, 2, 0.12, chalk);
  for (const x of [25.9, 30.1]) {
    p(x, 1.465, -37.5, 0.19, 0.03, 12.96, yellow, true);
    p(x, 0.71, -30.97, 0.18, 1.4, 0.06, yellow, true);
  }
  // Observation bay and route to the east course.
  for (let i = 0; i < 7; i++) strip(-13 + i, -37, 0.55, 0.1, mint, true);
  for (const z of [-29, -41]) {
    strip(15, z, 12, 0.12, yellow);
    for (let i = 0; i < 4; i++)
      for (const s of sides) strip(10 + 3 * i, z + s * 0.35, 0.89, 0.1, yellow, true, s * 0.7);
  }
  label(25.78, 0.78, -37.5, 3, 'COURSE', '01   /   ASCENT', -Math.PI / 2);
  label(31.44, 1.35, -26, 4, 'COURSE', 'SOLARA  /  TRAINING', -Math.PI / 2);
  label(38, 2.45, -25.71, 1.74, '02', 'PASSAGE');
  label(44.5, 0.92, -23.48, 1.28, 'LOW', '03  /  BYPASS');
  return { pieces, signs };
}
