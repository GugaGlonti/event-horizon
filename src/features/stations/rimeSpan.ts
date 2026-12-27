import { ExtrudeGeometry, Shape } from 'three';
import { spanCatalogue } from '@/engine/stations/portFrames';
import type { RimeBuilder, RimeMaterial } from './rimeBuilder';

// Kit 21 / Rime pressure span. One sealed unit between expansion joints,
// centred on its deck. Each end owns half a rib, so consecutive units
// close the pressure shell without an overlapping pair of frames.
const frame = spanCatalogue.find((entry) => entry.id === '21');
if (!frame) throw new Error('Missing Kit 21 pressure span');
const { length: rimeSpanLength, model } = frame;

export { rimeSpanLength };

const half = rimeSpanLength / 2;
const pitch = rimeSpanLength / 3;
const slate = 0x303c51;
const trim = 0x78859b;
const shoulder = 3.55;

// All weather, pressure and quilt layers share the same shoulder centres.
function vault(
  b: RimeBuilder,
  finish: RimeMaterial,
  x: number,
  z: number,
  length: number,
  radius: number,
  gauge: number,
  base: number,
) {
  const shape = new Shape();
  const inner = radius - gauge;
  shape.moveTo(-1.6 - radius, base);
  shape.absarc(-1.6, shoulder, radius, Math.PI, Math.PI / 2, true);
  shape.absarc(1.6, shoulder, radius, Math.PI / 2, 0, true);
  shape.lineTo(1.6 + radius, base);
  shape.lineTo(1.6 + inner, base);
  shape.absarc(1.6, shoulder, inner, 0, Math.PI / 2, false);
  shape.absarc(-1.6, shoulder, inner, Math.PI / 2, Math.PI, false);
  shape.lineTo(-1.6 - inner, base);
  shape.closePath();
  const skin = new ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: b.far ? 2 : 4,
  });
  b.add(finish, skin.translate(x, 0, z - length / 2));
}

function deck(b: RimeBuilder, x: number, z: number) {
  b.box(slate, x, -0.595, z, 6.52, 1.13, rimeSpanLength);
  b.box('steel', x, -1.23, z, 5.47, 0.21, rimeSpanLength);
  if (b.far) return;
  // The host can layer its own reflective film over the flush deck.
  const tile = pitch / 3;
  for (let i = 0; i < 9; i++) {
    const at = z - half + (i + 0.5) * tile;
    const panel = i % 3 === 0 ? 0x505568 : 0x53596b;
    b.box(panel, x - 1.005, -0.015, at, 3.73, 0.03, tile - 0.014);
    b.box(panel, x + 2.005, -0.015, at, 1.73, 0.03, tile - 0.014);
  }
  // Flush guide aligned to the cyan strip in the host's RimeFloor film.
  b.box('cyan', x + 1, -0.015, z, 0.08, 0.03, rimeSpanLength);
  for (const s of [-1, 1]) {
    b.box('brass', x + 1 + s * 0.126, -0.015, z, 0.028, 0.03, rimeSpanLength);
    b.box('rubber', x + 1 + s * 0.076, -0.015, z, 0.072, 0.03, rimeSpanLength);
    b.box('steel', x + s * 1.72, -1.43, z, 0.36, 0.25, rimeSpanLength);
    b.box(trim, x + s * 3.19, -0.27, z, 0.27, 0.25, rimeSpanLength);
    b.box('rubber', x + s * 2.93, -0.7, z, 0.65, 0.26, rimeSpanLength);
    b.box('orange', x + s * 3.26, -0.705, z, 0.035, 0.15, rimeSpanLength);
    b.box('amber', x + s * 3.27, -0.63, z, 0.09, 0.21, 0.56);
  }
}

function windows(b: RimeBuilder, x: number, z: number) {
  for (const s of [-1, 1]) {
    b.box(b.far ? 'window' : 'glass', x + s * 2.93, 2.025, z, 0.065, 3.15, rimeSpanLength);
    b.box('petrol', x + s * 2.94, 0.195, z, 0.37, 0.57, rimeSpanLength);
    b.box('steel', x + s * 2.95, 3.565, z, 0.42, 0.3, rimeSpanLength);
    b.box('amber', x + s * 3.13, 0.37, z, 0.048, 0.095, rimeSpanLength);
    if (b.far) continue;
    b.box('brass', x + s * 2.91, 0.488, z, 0.42, 0.06, rimeSpanLength);
    b.box('amber', x + s * 2.74, 0.19, z, 0.037, 0.081, rimeSpanLength);
    b.box(slate, x + s * 2.94, 2.925, z, 0.11, 0.08, rimeSpanLength);
    b.box('brass', x + s * 2.94, 3.405, z, 0.17, 0.036, rimeSpanLength);
    b.line('steel', [x + s * 2.617, 1, z - half], [x + s * 2.617, 1, z + half], 0.048);
    for (const d of [-1, 1]) {
      const at = z + d * (half - 0.17);
      b.box('rubber', x + s * 3.16, 1.72, at, 0.21, 3.49, 0.082);
      b.box('orange', x + s * 3.268, 1.92, at, 0.031, 0.553, 0.081);
      b.box('brass', x + s * 2.617, 1, at, 0.121, 0.121, 0.083);
    }
  }
}

function roof(b: RimeBuilder, x: number, z: number) {
  vault(b, 'ivory', x, z, rimeSpanLength, 1.47, 0.16, 3.54);
  vault(b, 'snow', x, z, rimeSpanLength - 0.15, 1.565, 0.1, 3.54);
  if (b.far) return;
  vault(b, 'quilt', x, z, rimeSpanLength, 1.3, 0.07, 3.54);
  b.box('rubber', x, 4.58, z, 0.88, 0.38, rimeSpanLength);
  for (const s of [-1, 1]) {
    b.box('brass', x + s * 0.43, 4.404, z, 0.053, 0.085, rimeSpanLength);
    b.box('steel', 0, 0, 0, 0.34, 0.15, rimeSpanLength)
      .rotateZ(-s * 0.58)
      .translate(x + s * 2.39, 4.29, z);
    b.box('amber', x + s * 2.35, 4.18, z, 0.14, 0.08, rimeSpanLength);
  }
}

function pressureRib(b: RimeBuilder, x: number, z: number, width: number) {
  vault(b, slate, x, z, width, 1.63, 0.43, -0.86);
  if (b.far) return;
  vault(b, 'ivory', x, z, width * 0.86, 1.21, 0.17, 0);
  for (const s of [-1, 1]) {
    b.box('steel', x + s * 2.708, 0.974, z, 0.31, 0.06, width * 0.82);
    b.box('petrol', x + s * 2.682, 1.42, z, 0.138, 2.87, width * 0.96);
    b.box('brass', x + s * 2.645, 2.386, z, 0.069, 0.78, width * 0.82);
    b.box('amber', x + s * 2.602, 2.386, z, 0.068, 0.62, width * 0.54);
    b.box('steel', x + s * 2.682, 0.337, z, 0.16, 0.674, width);
    b.box('orange', x + s * 2.584, 0.497, z, 0.041, 0.093, width * 0.88);
  }
}

// A warm air slot washes each pair of panes. Recess the intake, sensor
// and centre light in the fixed mullion so both sides keep their views.
function heatedBay(b: RimeBuilder, x: number, z: number) {
  b.box('amber', x, 4.363, z, 0.165, 0.062, pitch - 0.62);
  for (const s of [-1, 1]) {
    b.box(slate, x + s * 2.94, 1.91, z, 0.14, 3.07, 0.098);
    b.box('brass', x + s * 2.865, 1.7, z, 0.026, 2.31, 0.048);
    b.box('rubber', x + s * 3.204, -0.46, z, 0.035, 0.07, 1.3);
    b.box('rubber', x + s * 2.878, 0.522, z, 0.19, 0.021, pitch - 0.66);
    b.box('amber', x + s * 2.785, 0.537, z, 0.023, 0.019, pitch - 0.83);
    b.box('steel', x + s * 2.798, 0.72, z, 0.153, 0.44, 0.248);
    b.box('cyan', x + s * 2.72, 0.778, z, 0.018, 0.033, 0.122);
    b.box('steel', x + s * 2.848, 3.179, z, 0.12, 0.476, 1.01);
    b.box('rubber', x + s * 2.775, 3.179, z, 0.039, 0.356, 0.899);
    for (let i = -1; i <= 1; i++)
      b.box(trim, x + s * 2.748, 3.18 + i * 0.102, z, 0.037, 0.035, 0.861);
    for (const d of [-1, 1]) {
      b.box('brass', x + s * 2.722, 3.179, z + d * 0.478, 0.039, 0.298, 0.047);
      b.box('orange', x + s * 2.826, 0.531, z + d * 1.932, 0.067, 0.032, 0.157);
    }
  }
}

// Used directly by the catalogue specimen and by every production placement.
export function rimeSpan(b: RimeBuilder, x = 0, z = 0, key = 'sample') {
  if (import.meta.env.DEV) b.source(`portFrames/${model}#${key}`);
  deck(b, x, z);
  windows(b, x, z);
  roof(b, x, z);
  for (let i = 0; i <= 3; i++) {
    const at = z - half + i * pitch;
    const inset = i === 0 ? 0.084 : i === 3 ? -0.084 : 0;
    pressureRib(b, x, at + inset, inset ? 0.168 : 0.256);
    if (!b.far && i < 3) heatedBay(b, x, at + pitch / 2);
  }
}
