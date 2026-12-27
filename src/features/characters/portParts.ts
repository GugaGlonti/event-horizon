import { Matrix4 } from 'three';
import { perimeter } from '@/engine/characters/peregrineBoarding';
import type { PortSite } from '@/engine/characters/walkingPorts';
import {
  type Installation,
  type PortModel,
  portModels,
  rampRise,
  sampleRails,
} from '@/engine/stations/portModules';
import { serviceWalls } from '@/engine/stations/portServices';
import { createPanels } from './HangarPanels';

const dark = '#142531',
  steel = '#415461',
  ivory = '#eddfc7',
  brass = '#ac7345',
  amber = '#ffb453',
  white = '#ffe5bc',
  cyan = '#68f0ed';
const paints = {
  helios: '#b8542c',
  haven: '#197575',
  orbital: '#38738a',
  eclipse: '#497b99',
  foundry: '#b45e35',
  rime: '#d65b24',
};
const sides = [-1, 1];
type Panel = ReturnType<typeof createPanels>['panel'];

function platform(p: Panel, paint: string, sample: boolean) {
  p(0, -0.165, 0, 17, 0.29, 17, dark);
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const edge = Math.max(Math.abs(i), Math.abs(j)) === 3;
      p(i * 2.42, -0.01, j * 2.42, 2.4, 0.02, 2.4, edge ? '#405562' : '#304451');
    }
  for (const s of sides) {
    p(s * 4.68, 0.005, 0, 0.045, 0.009, 15.7, cyan, true);
    p(0, 0.005, s * 5, 9.24, 0.009, 0.05, cyan, true);
    for (let i = -5; i <= 5; i++) {
      p(s * 4.91, 0.006, i * 0.82, 0.28, 0.009, 0.08, amber, true, -0.6 * s);
      p(i * 1.4, 0.006, s * 7.75, 1.22, 0.009, 0.16, paint);
    }
    for (const z of [-5, 5]) p(s * 3.93, 0.01, z, 1.38, 0.009, 0.15, amber, true);
    {
      const z = 8.39 * s;
      p(0, -0.46, z, 16.75, 0.34, 0.19, steel);
      p(0, -0.425, z + s * 0.11, 12, 0.06, 0.025, amber, true);
    }
  }
  for (const { center: c, half: h } of sample ? sampleRails : perimeter) {
    const x = h.x > 1;
    p(c.x, 0.16, c.z, h.x * 2, 0.32, h.z * 2, dark);
    p(c.x, 0.42, c.z, h.x * 2, 0.16, h.z * 2, paint);
    p(c.x, 1, c.z, h.x * 2, 0.1, h.z * 2, ivory);
    p(c.x, 0.93, c.z, h.x * 2 + 0.01, 0.034, h.z * 2 + 0.01, cyan, true);
    const n = Math.ceil(Math.max(h.x, h.z) * 0.84);
    for (let i = 0; i <= n; i++) {
      const t = 1.94 * (i / n - 0.5);
      const u = c.x + (x ? h.x * t : 0),
        v = c.z + (x ? 0 : h.z * t);
      p(u, 0.53, v, 0.15, 1.06, 0.15, steel);
      p(u, 0.54, v, 0.17, 0.13, 0.17, brass);
    }
  }
}

function counter(p: Panel, name: PortModel, paint: string) {
  const radio = name === 'Receiver',
    medical = name === 'Intake desk',
    desk = name === 'Directory';
  const w = radio ? 3.4 : desk ? 3.8 : 4,
    h = desk ? 0.54 : 0.74;
  const accent = medical ? '#5effc3' : radio ? '#93ffac' : cyan;
  p(0, 0.1, 0, w - 0.24, 0.2, 0.86, dark);
  p(0, h / 2 + 0.055, 0, w - 0.08, h - 0.13, 0.99, medical ? '#208782' : paint);
  p(0, h, 0, w, 0.09, 1.1, ivory);
  p(0, h - 0.097, 0.51, w - 0.12, 0.04, 0.05, white, true);
  for (const s of sides) {
    p(s * (w / 2 - 0.2), h * 0.5, 0.515, 0.084, h - 0.12, 0.044, brass);
    p(s * 1.11, h + 0.21, -0.135, 0.19, 0.4, 0.18, dark);
    p(s * 1.11, h + 0.47, -0.15, 0.85, 0.58, 0.21, steel);
    p(s * 1.11, h + 0.47, -0.035, 0.74, 0.455, 0.041, '#0c282d');
    for (let j = 0; j < 10; j++) {
      const a = 0.1 + 0.224 * Math.abs(Math.sin(j * 1.7 + s));
      p(
        s * 1.11 + (j - 4.5) * 0.064,
        h + 0.29 + a / 2,
        0,
        0.039,
        a,
        0.02,
        j === 6 ? amber : accent,
        true,
      );
    }
    p(s * 1.11, h + 0.083, 0.245, 0.79, 0.07, 0.29, dark);
    for (let i = 0; i < 6; i++)
      p(
        s * 1.11 + i * 0.106 - 0.27,
        h + 0.129,
        0.245,
        0.08,
        0.024,
        0.164,
        i > 3 ? amber : steel,
        i > 3,
      );
  }
  if (medical) {
    p(0, 0.39, 0.51, 0.44, 0.12, 0.04, accent, true);
    p(0, 0.39, 0.51, 0.12, 0.44, 0.045, accent, true);
    for (let i = -1; i <= 1; i++) p(i * 0.278, h + 0.14, 0.12, 0.259, 0.19, 0.32, ivory);
  } else if (radio) {
    p(0, 1.45, -0.432, w, 1.46, 0.14, dark);
    p(0, 2.18, -0.34, w, 0.08, 0.28, white, true);
    for (let j = -4; j <= 4; j++) {
      p(j * 0.318, 1.83, -0.33, 0.266, 0.24, 0.062, brass);
      p(j * 0.318, 1.84, -0.29, 0.21, 0.17, 0.04, white, true);
      p(j * 0.318, 1.84, -0.26, 0.025, 0.146, 0.025, dark);
      p(j * 0.16, 0.92, 0.19, 0.114, 0.28, 0.22, steel);
      p(j * 0.16, 1.08, 0.19, 0.11, 0.056, 0.21, j % 2 ? amber : accent, true);
    }
  } else {
    for (let i = -3; i <= 3; i++)
      p(i * 0.258, h * 0.5, 0.51, 0.158, 0.09, 0.04, i === 0 ? amber : dark, i === 0);
    if (!desk)
      for (let i = -2; i <= 2; i++) {
        p(i * 0.255, h + 0.265, -0.19, 0.2, 0.51, 0.33, dark);
        p(i * 0.255, h + 0.29, -0.01, 0.108, 0.26, 0.04, i > 0 ? amber : accent, true);
      }
  }
}

export function portPart(name: PortModel, site: PortSite, openRear = false) {
  const { panel: p, pieces } = createPanels(),
    paint = paints[site];
  switch (name) {
    case 'Flight deck':
      platform(p, paint, openRear);
      break;
    case 'Intake desk':
    case 'Directory':
    case 'Dispatch':
    case 'Grid console':
    case 'Receiver':
      counter(p, name, paint);
      break;
    case 'Pressure frame':
      for (const s of sides) {
        if (openRear) {
          p(s * 4.3, 1.48, 0, 5.4, 2.96, 0.14, steel);
          p(s * 4.3, 0.52, 0, 5.4, 1.04, 0.2, paint);
          p(s * 4.3, 1.05, 0, 5.4, 0.04, 0.22, amber, true);
        }
        p(s * 1.42, 1.44, 0, 0.43, 2.88, 0.5, ivory);
        p(s * 1.145, 1.39, 0, 0.14, 2.78, 0.41, dark);
        p(s * 1.042, 1.19, 0, 0.064, 2.38, 0.32, cyan, true);
        p(s * 1.39, 0.31, 0, 0.47, 0.62, 0.56, paint);
        p(s * 1.39, 1.14, 0, 0.29, 0.45, 0.58, dark);
        p(s * 1.39, 1.14, 0, 0.18, 0.18, 0.6, amber, true);
      }
      p(0, 2.64, 0, 2.56, 0.41, 0.53, steel);
      p(0, 2.51, 0, 1.84, 0.05, 0.56, white, true);
      break;
    case 'Pressure leaf':
      p(0, 1.2, 0, 2, 2.4, 0.15, dark);
      for (const s of sides) {
        p(s * 0.49, 1.21, 0, 0.944, 2.31, 0.17, ivory);
        p(s * 0.49, 1.48, 0, 0.87, 0.82, 0.18, steel);
        p(s * 0.49, 1.01, 0, 0.9, 0.085, 0.19, paint);
        p(s * 0.92, 1.2, 0, 0.048, 2.23, 0.2, amber, true);
        for (let i = 0; i < 4; i++) p(s * 0.5, 0.21 + i * 0.118, 0, 0.63, 0.039, 0.19, dark);
      }
      break;
    case 'Service suite':
      for (const [i, { center: c, half: h }] of serviceWalls(0, 0).entries()) {
        if (i === 0 && openRear) continue;
        p(c.x, h.y, c.z, h.x * 2, 4, h.z * 2, ivory);
        p(c.x, 0.6, c.z, h.x * 2 + 0.038, 1.2, h.z * 2 + 0.038, paint);
        p(c.x, 1.21, c.z, h.x * 2 + 0.05, 0.05, h.z * 2 + 0.05, brass);
      }
      p(0, 4, -5.5, 14, 0.18, 11, dark);
      // Raised panels sit on the interior lining, outside the foot lane.
      if (!openRear) {
        for (let i = -3; i <= 3; i++) {
          const x = i * 1.92;
          p(x, 2.4, -10.851, 1.87, 2.18, 0.075, steel);
          p(x, 2.43, -10.79, 1.72, 1.95, 0.064, Math.abs(i) === 1 ? paint : dark);
          p(x, 3.35, -10.74, 1.59, 0.042, 0.044, white, true);
          for (let j = 0; j < 4; j++) p(x, 1.69 + j * 0.119, -10.74, 1.26, 0.051, 0.041, steel);
        }
      }
      for (const s of sides) {
        p(s * 2.46, 0.016, -5.45, 0.09, 0.014, 10.6, dark);
        p(s * 5, 3.26, -0.16, 3.28, 0.074, 0.21, amber, true);
        for (let j = 0; j < 4; j++) {
          const z = -2.1 - j * 2.21;
          p(s * 6.86, 2.35, z, 0.12, 1.71, 1.96, steel);
          p(s * 6.78, 2.38, z, 0.088, 1.51, 1.76, dark);
          p(s * 6.71, 1.71, z, 0.056, 0.031, 1.43, cyan, true);
          for (let k = 0; k < 4; k++)
            p(s * 6.72, 2.26 + k * 0.14, z, 0.06, 0.044, 1.16, k === 2 ? brass : steel);
        }
      }
      p(0, 3.54, 0, 3.38, 0.96, 0.32, steel);
      for (const s of sides) {
        p(s * 1.75, 1.68, 0, 0.29, 3.36, 0.41, steel);
        p(s * 1.58, 1.48, 0, 0.049, 2.96, 0.42, cyan, true);
        p(s * 1.32, 0.031, -4, 0.048, 0.009, 8, amber, true);
        for (let j = 0; j < 5; j++) {
          const z = -1 - j * 2.21;
          p(s * 6.79, 1.9, z, 0.24, 3.8, 0.29, steel);
          p(s * 6.65, 2.15, z, 0.042, 2, 0.15, white, true);
          p(s * 3.36, 3.78, z, 6.76, 0.25, 0.35, ivory);
          p(s * 3.29, 3.627, z, 4.52, 0.055, 0.18, white, true);
        }
      }
      break;
    case 'Diagnostic bed':
      throw Error('Scanner beds use the Kit 14 geometry in PortInserts');
    case 'Parts case':
      p(0, 0.38, 0, 0.96, 0.76, 0.98, paint);
      for (const s of sides) {
        p(s * 0.35, 0.39, 0, 0.066, 0.78, 1.04, dark);
        p(s * 0.35, 0.49, 0.53, 0.075, 0.18, 0.039, amber, true);
        p(0, 0.38 + s * 0.317, 0, 1, 0.087, 1.02, steel);
      }
      for (let i = -2; i <= 2; i++) p(i * 0.117, 0.404, 0.501, 0.049, 0.46, 0.042, brass);
      break;
    case 'Tool bench':
      p(0, 0.194, 0, 2.38, 0.388, 0.76, steel);
      p(0, 0.4, 0, 2.39, 0.049, 0.78, brass);
      p(0, 1.06, -0.34, 2.32, 1.21, 0.067, dark);
      p(0, 1.69, -0.27, 2.38, 0.035, 0.23, white, true);
      for (let i = 0; i < 9; i++) {
        const x = i * 0.249 - 1,
          h = 0.26 + 0.064 * (i % 4);
        p(x, 1.43 - h / 2, -0.26, 0.069, h, 0.064, ivory);
        p(x, 1.38 - h, -0.25, 0.126, 0.164, 0.081, i % 2 ? paint : brass);
        p(x, 1.48, -0.25, 0.154, 0.087, 0.09, steel);
        p(x, 0.51, 0.07, 0.213, 0.16, 0.29, i % 2 ? paint : steel);
      }
      for (let i = -1; i <= 1; i++) {
        p(i * 0.77, 0.19, 0.39, 0.72, 0.28, 0.031, dark);
        p(i * 0.77, 0.24, 0.42, 0.3, 0.04, 0.034, ivory);
      }
      break;
    case 'Repair station':
      p(0, 0.685, -0.1, 1.28, 1.37, 0.62, dark);
      p(0, 0.94, 0.18, 1.45, 0.82, 0.23, steel);
      p(0, 0.48, 0.15, 1.48, 0.124, 0.56, paint);
      for (const s of sides) {
        p(s * 0.68, 0.95, 0.31, 0.033, 0.78, 0.07, cyan, true);
        p(s * 0.32, 0.56, 0.342, 0.32, 0.034, 0.15, s > 0 ? amber : cyan, true);
      }
      for (let j = 0; j < 5; j++) p((j - 2) * 0.24, 0.25, 0.255, 0.1, 0.132, 0.041, brass);
      break;
    case 'Heated ramp': {
      const a = Math.atan(rampRise / 20),
        d = Math.hypot(20, rampRise);
      p(0, rampRise / 2 - 0.094, 0, 3.8, 0.18, d, steel, false, 0, a);
      for (const s of sides) {
        p(s * 1.68, rampRise / 2 + 0.012, 0, 0.066, 0.02, d, cyan, true, 0, a);
        p(s * 1.9, rampRise / 2 + 0.86, 0, 0.142, 0.135, d, ivory, false, 0, a);
        p(s * 1.9, rampRise / 2 + 0.23, 0, 0.144, 0.46, d, paint, false, 0, a);
        for (let j = -5; j <= 5; j++)
          p(s * 1.9, rampRise * (0.5 - j / 10) + 0.47, j * 2, 0.146, 0.92, 0.15, dark);
      }
      for (let j = -9; j <= 9; j++)
        p(0, rampRise * (0.5 - j / 20) + 0.012, j, 3.12, 0.021, 0.05, dark, false, 0, a);
      break;
    }
    case 'Arcade':
    case 'Street shelter': {
      const arcade = name === 'Arcade',
        w = arcade ? 42 : 4.34,
        d = arcade ? 7.88 : 10;
      p(0, 3.65, 0, w, 0.22, d, paint);
      for (const s of sides) {
        p(0, 3.47, s * (d / 2 - 0.24), w, 0.16, 0.29, ivory);
        p(0, 3.36, s * (d / 2 - 0.24), w, 0.05, 0.167, white, true);
        if (!arcade) for (const t of sides) p(s * 2, 1.82, t * 4.86, 0.19, 3.64, 0.21, steel);
      }
      for (let i = 0; i < (arcade ? 10 : 1); i++) {
        const x = arcade ? (i - 4.5) * 4 : 0;
        p(x, 3.45, 0, 0.16, 0.25, d, brass);
        p(x, 3.29, 0, 0.1, 0.044, d * 0.72, white, true);
      }
      break;
    }
    case 'Waiting bank':
      p(0, 0.22, 0, 5.75, 0.4, 1.22, steel);
      for (let i = -2.5; i < 3; i++) {
        p(i * 0.95, 0.49, 0.06, 0.914, 0.17, 1.06, paint);
        p(i * 0.95, 0.754, -0.456, 0.916, 0.53, 0.23, '#cc7041', false, 0, -0.1);
        p(i * 0.95, 0.233, 0.619, 0.66, 0.041, 0.045, amber, true);
      }
      break;
    case 'Observation bay':
      p(0, 0.23, 0, 0.16, 0.46, 9.3, dark);
      p(0, 2.79, 0, 0.26, 0.23, 9.3, steel);
      p(-0.145, 2.674, 0, 0.047, 0.044, 9.3, amber, true);
      for (let j = -2; j <= 2; j++) {
        p(0, 1.67, j * 2.21, 0.23, 2.49, 0.18, ivory);
        p(-0.136, 1.73, j * 2.21, 0.044, 1.34, 0.068, white, true);
      }
      p(-0.097, 0.472, 0, 0.22, 0.077, 9.3, brass);
      p(-0.12, 0.35, 0, 0.06, 0.048, 9.3, cyan, true);
      break;
  }
  return pieces;
}

export type Panels = ReturnType<typeof createPanels>['pieces'];
export function install(target: Panels, site: PortSite, item: Installation, owners?: string[]) {
  const [x, y, z] = item.at;
  const frame = new Matrix4().makeRotationY(item.turn ?? 0).setPosition(x, y, z);
  const id = `portParts/${item.model}#${item.key}`;
  if (!portModels[item.model]) throw Error('Missing port model');
  for (const part of portPart(item.model, site)) {
    target.push({ ...part, matrix: part.matrix.premultiply(frame) });
    owners?.push(id);
  }
}
