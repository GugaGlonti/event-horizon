import { helios } from '@/engine/stations/helios';
import { component, type Point, type PortBatch } from './terminalGeometry';

const ivory = '#e6e5d9';
const slate = '#354557';
const steel = '#7f99a9';
const dark = '#1c2736';
const brass = '#bd713b';
const warm = '#ffbe64';
const panel = 5;
const span = 4 * panel;
const depth = helios.front - helios.back;
const sides = [-1, 1] as const;

interface Bay {
  x: number;
  floor: number;
  mid: number;
  width: number;
  opening?: number;
  through?: boolean;
  end?: -1 | 1 | 'both';
}

// Kit 18 curtain wall. The ten-metre enamel frames hold a pair of five-metre
// panes. Their upper lights receive the same station grid as the hall below.
function curtain(m: PortBatch, light: PortBatch, glass: PortBatch, bay: Bay, side: number) {
  const { x, floor: y, mid, width } = bay;
  const z = mid + side * depth * 0.5;
  const door = side > 0 || bay.through ? bay.opening : undefined;
  const left = x - width * 0.5;
  m.box(ivory, x, y + 8.3, z - side * 0.42, width, 1.35, 0.84);
  light.pane(warm, x, y + 7.5, z, width, 0.16, side);
  m.box(slate, x, y + 17.99, z - side * 0.52, width, 0.8, 1.04);

  // Cut once per doorway rather than clipping each pane. Glass and reveals
  // are continuous behind the mullions. The gallery owns the door jambs.
  function windowStrip(a: number, b: number) {
    const centre = (a + b) / 2;
    const w = b - a;
    glass.pane('#538599', centre, y + 3.84, z, w, 7.68, side);
    m.pane(brass, centre, y + 5.8, z + side * 0.01, w, 0.22, side);
    m.pane(brass, centre, y + 5.8, z - side * 0.16, w, 0.22, -side);
    for (const face of sides) {
      const offset = z + face * 0.066;
      m.pane(brass, centre, y + 0.62, offset, w, 0.15, face);
      light.pane(warm, centre, y + 0.52, offset, w, 0.055, face);
    }
  }
  if (door === undefined) windowStrip(left, left + width);
  else {
    windowStrip(left, door - 3);
    windowStrip(door + 3, left + width);
    // Recessed reveals sit behind the gallery arch, with a second lintel
    // above the barrel vault. Keep the existing doorway signs unobstructed.
    for (const s of sides) {
      m.box(slate, door + s * 3.13, y + 3.31, z - side * 0.57, 0.26, 6.62, 0.29);
      light.pane(warm, door + s * 3.13, y + 5.52, z - side * 0.73, 0.098, 1.97, -side);
    }
    m.box(ivory, door, y + 6.74, z - side * 0.55, 6.71, 0.37, 0.42);
    light.pane(warm, door, y + 6.74, z - side * 0.78, 5.91, 0.1, -side);
  }
  m.pane(slate, x, y + 10.85, z - side * 0.25, width, 0.15, side);
  m.pane(dark, x, y + 13.6, z - side * 0.2, width, 0.3, side);

  for (let i = 0; i < width / panel; i++) {
    const start = left + panel * i;
    const post = start + (i === 0 ? 0.21 : 0);
    const cx = start + panel / 2;
    const primary = start % 10 === 0;
    if (door === undefined || Math.abs(start - door) > 3) {
      m.box(
        primary ? ivory : slate,
        post,
        y + 3.84,
        z - side * 0.19,
        primary ? 0.34 : 0.16,
        7.68,
        0.38,
      );
      if (primary) {
        m.pane(brass, post, y + 3.8, z - side * 0.39, 0.18, 7.5, -side);
        light.pane(warm, post, y + 3.6, z - side * 0.4, 0.065, 5.9, -side);
      }
    }

    // Recessed clerestory behind the sloping bronze ties. Bake the shallow
    // sash and transom details as faces, reserving solid beams for silhouettes.
    const phase = (start / panel + 32) % 7;
    m.pane(
      phase % 3 === 0 ? '#344858' : '#285271',
      cx,
      y + 13.3,
      z - side * 0.7,
      panel,
      8.75,
      side,
    );
    light.pane(phase === 1 ? '#e5833b' : '#ffce87', cx, y + 11.7, z - side * 0.45, 4.52, 4.6, side);
    m.pane(dark, cx - 0.9, y + 11.7, z - side * 0.3, 0.13, 4.8, side);
    light.pane(warm, cx, y + 16.5, z - side * 0.42, 4.7, 0.3, side);
    m.pane(
      primary ? ivory : slate,
      post,
      y + 13.28,
      z - side * 0.05,
      primary ? 0.42 : 0.18,
      8.6,
      side,
    );
    if (primary) {
      const toward = start % 20 === 0 ? 1 : -1;
      const foot = cx - toward * 2.35;
      const head = cx + toward * 2.35;
      const face = z - side * 0.13;
      m.face(
        brass,
        [foot - side * 0.12, y + 9.04, face],
        [foot + side * 0.12, y + 9.04, face],
        [head + side * 0.12, y + 17.6, face],
        [head - side * 0.12, y + 17.6, face],
      );
    }
  }
}

// Turn the Kit 18 Warren truss across the short axis. Its bottom chord
// carries the diffuser, with all bracing above 5.9 m of passenger clearance.
function ceiling(m: PortBatch, light: PortBatch, x: number, y: number, mid: number) {
  const low = y + 6.04,
    high = y + 7.61;
  m.box(slate, x, high, mid, 0.72, 0.32, depth);
  m.box(ivory, x, low, mid, 0.59, 0.28, depth);
  light.fixtures?.add({
    id: `ceiling/${x}`,
    at: [x, low - 0.29, mid],
    strip: depth / 2 - 1,
    aim: [0, -1, 0],
    paint: '#ffcf88',
    range: 11,
    output: 2.05,
    bounds: [
      [-helios.halfWidth, y - 0.18, helios.back],
      [helios.halfWidth, y + 7.8, helios.front],
    ],
  });
  light.box('#ffe2aa', x, low - 0.16, mid, 0.34, 0.09, depth - 2);
  const half = depth / 2 - 2;
  for (let i = 0; i < 8; i++) {
    const z = mid - half + i * panel;
    // Open-channel web. The upper return and end caps are hidden by the
    // chord or the ceiling, so these members only need three exposed faces.
    const paint = i === 0 || i === 7 ? brass : steel;
    const a = i % 2 === 0 ? low : high,
      b = i % 2 === 0 ? high : low;
    const l: Point = [x - 0.14, a - 0.11, z],
      r: Point = [x + 0.14, a - 0.11, z];
    const endL: Point = [x - 0.14, b - 0.11, z + panel],
      endR: Point = [x + 0.14, b - 0.11, z + panel];
    m.face(paint, l, r, endR, endL);
    m.face(paint, l, endL, [endL[0], b + 0.11, z + panel], [l[0], a + 0.11, z]);
    m.face(paint, endR, r, [r[0], a + 0.11, z], [endR[0], b + 0.11, z + panel]);
  }
  for (const s of sides) {
    const end = mid + s * half;
    m.beam(ivory, [x, low, end], [x, high, mid + s * (half + 1.85)], 0.43, 0.53);
    m.box(brass, x, low, end, 0.78, 0.36, 0.86);
  }
}

function inlay(
  batch: PortBatch,
  paint: string,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
) {
  const l = x - w / 2,
    r = x + w / 2;
  const front = z + d / 2,
    back = z - d / 2;
  batch.face(paint, [l, y, front], [r, y, front], [r, y, back], [l, y, back]);
}

// A return wall closes the last frame in a run. One sheet of glass takes
// the place of a transparent box to avoid blending front and back faces twice.
function endWall(m: PortBatch, light: PortBatch, glass: PortBatch, bay: Bay, side: number) {
  const { mid, floor: y, width } = bay;
  const x = bay.x + side * (width / 2 - (bay.end === 'both' ? 0.8 : 0));
  const front = mid + depth / 2,
    back = mid - depth / 2;
  glass.face('#538599', [x, y, front], [x, y, back], [x, y + 7.82, back], [x, y + 7.82, front]);
  const casing = bay.end === 'both' ? 0.8 : 0.22;
  const outer = x + side * casing;
  m.box(steel, x, y + 13.4, mid, 2 * casing, 10, depth - 0.18);
  m.box(dark, x + side * (casing - 0.09), y + 12.54, mid, 0.19, 7.26, depth - 0.21);
  for (let i = 0; i < 11; i++) {
    const u = front - (4 * i + 0.14);
    const v = u - 3.72;
    const a = side > 0 ? u : v,
      b = side > 0 ? v : u;
    const band = (batch: PortBatch, colour: string, base: number, height: number, off: number) => {
      const edge = outer + side * off;
      batch.face(
        colour,
        [edge, y + base, a],
        [edge, y + base, b],
        [edge, y + base + height, b],
        [edge, y + base + height, a],
      );
    };
    band(light, i % 3 ? '#ffc87b' : '#e69b4c', 9.56, 4.21, 0.033);
    band(m, slate, 10.82, 0.16, 0.045);
    band(light, warm, 16.57, 0.18, 0.038);
  }
  m.box(ivory, x, y + 8.27, mid, 0.67, 1.31, depth);
  light.box(warm, x, y + 7.55, mid, 0.33, 0.12, depth);
  for (let z = back + 0.18; z < front; z += 4) m.box(dark, x, y + 3.84, z, 0.4, 7.68, 0.36);
}

function frame(m: PortBatch, light: PortBatch, glass: PortBatch, bay: Bay) {
  const { x, floor: y, mid, width } = bay;
  if (import.meta.env.DEV) component(`portFrames/HeliosSpan#${x}`, m, light, glass);
  m.box('#8994a1', x, y - 0.1, mid, width, 0.2, depth);
  m.box(steel, x, y + 8.4, mid, width, 1.3, depth - 1.6);
  m.box(dark, x, y + 13.4, mid, bay.end === 'both' ? width - 2 : width, 10, depth - 7);
  for (const s of sides) {
    curtain(m, light, glass, bay, s);
    if (bay.end === 'both' || bay.end === s) endWall(m, light, glass, bay, s);
    const line = mid + s * (depth / 2 - 6);
    inlay(m, dark, x, y + 0.02, line, width, 0.65);
    inlay(light, warm, x, y + 0.033, line, width, 0.1);
    inlay(m, slate, x, y + 0.021, mid + s * 2.96, width, 0.21);
    inlay(m, brass, x, y + 0.024, mid + s * 2.96, width, 0.055);
  }
  for (let beam = x - width / 2 + panel; beam < x + width / 2; beam += panel * 2) {
    ceiling(m, light, beam, y, mid);
    inlay(m, slate, beam, y + 0.011, mid, 0.035, depth - 1);
  }
}

// The lab specimen is an open transfer bay. Production places the same
// assembly in apron metres, with full glazing where no gallery is attached.
export function heliosSpan(m: PortBatch, light: PortBatch, glass: PortBatch) {
  frame(m, light, glass, {
    x: 0,
    floor: 0,
    mid: 0,
    width: span,
    opening: 0,
    through: true,
    end: 'both',
  });
}

export function terminalSpans(m: PortBatch, light: PortBatch, glass: PortBatch) {
  const { front, back, halfWidth, padX, gate } = helios;
  const mid = (front + back) / 2;
  const floor = 6.6;
  for (let x = -halfWidth + span; x < halfWidth; x += span) {
    const pad = padX.find((p) => Math.abs(p + gate - x) < panel);
    frame(m, light, glass, {
      x,
      floor,
      mid,
      width: span,
      ...(pad === undefined ? {} : { opening: pad + gate }),
    });
  }
  for (const s of sides)
    frame(m, light, glass, { x: s * (halfWidth - span / 4), floor, mid, width: span / 2, end: s });
}
