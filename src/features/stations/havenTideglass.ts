import { haven } from '@/engine/stations/haven';
import { component, type Point, type PortBatch } from './terminalGeometry';

const teal = '#104849',
  ivory = '#f3ecda',
  copper = '#af6e39',
  gold = '#ffbe68';

export const havenMargin = 6.15;

type Bay = {
  at: Point;
  side: number;
  index: number;
  across?: boolean;
  entrances?: readonly number[];
};

/** Kit 22 double-height curtain wall. The two four-metre lights share an eight-metre
 * eave. Coordinates below are along the sill, above the deck, and normal to the pane.
 * Turning the sill through 90 degrees places these same bays along the lab aisle. */
function tideglass(m: PortBatch, light: PortBatch, glass: PortBatch, bay: Bay) {
  const {
    at: [x, y, z],
    side,
    across,
    index,
    entrances,
  } = bay;
  if (import.meta.env.DEV)
    component(
      `portFrames/Haven tideglass#${side > 0 ? 'sea' : 'garden'}-${index}`,
      m,
      light,
      glass,
    );
  const point = (u: number, h: number, v: number): Point =>
    across ? [x + v, y + h, z - u] : [x + u, y + h, z + v];
  function box(
    batch: PortBatch,
    paint: string,
    u: number,
    h: number,
    v: number,
    w: number,
    rise: number,
    d: number,
  ) {
    if (across) batch.box(paint, x + v, y + h, z - u, d, rise, w);
    else batch.box(paint, x + u, y + h, z + v, w, rise, d);
  }
  function pane(
    batch: PortBatch,
    paint: string,
    u: number,
    h: number,
    v: number,
    w: number,
    rise: number,
    facing = side,
  ) {
    const l = u - w * 0.5 * facing,
      r = u + w * 0.5 * facing,
      b = h - rise * 0.5,
      t = b + rise;
    batch.face(paint, point(l, b, v), point(r, b, v), point(r, t, v), point(l, t, v));
  }

  // Long recessed luminaires are visible from two faces and below. Their backs
  // sit against the eave and both ends meet mullions, so omit the hidden quads.
  function lamp(
    paint: string,
    u: number,
    h: number,
    v: number,
    width: number,
    height: number,
    depth: number,
  ) {
    const l = u - width * 0.5,
      r = u + width * 0.5,
      b = h - height * 0.5;
    const min = v - depth * 0.5,
      max = v + depth * 0.5;
    pane(light, paint, u, h, min, width, height, -1);
    pane(light, paint, u, h, max, width, height, 1);
    light.face(paint, point(l, b, min), point(r, b, min), point(r, b, max), point(l, b, max));
  }

  // The sill includes its own deck margin. Adjacent bays butt together along
  // both axes, with one continuous level for the garden and the transit gallery.
  box(m, '#a6b0ad', 0, -0.1, -side * havenMargin * 0.5, 8, 0.2, havenMargin);
  function stripe(batch: PortBatch, paint: string, offset: number, width: number, h: number) {
    const near = -side * offset - width * 0.5,
      far = near + width;
    batch.face(paint, point(-4, h, near), point(-4, h, far), point(4, h, far), point(4, h, near));
  }
  stripe(m, teal, 1.43, 0.34, 0.012);
  stripe(m, copper, 1.23, 0.055, 0.014);
  stripe(light, gold, 1.43, 0.06, 0.017);
  box(m, teal, 0, 8.05, 0, 8, 1.48, 3.55);
  box(m, ivory, 0, 8.6, 0, 8, 0.56, 3.7);
  lamp(gold, 0, 7.27, side * 1.72, 7.95, 0.13, 0.21);
  box(light, gold, 0, 15, 0, 6.45, 0.16, 0.32);
  box(m, copper, 0, 12.9, 0, 8, 0.16, 0.51);
  for (const [j, u] of [-2, 2].entries()) {
    const n = index * 2 + j;
    box(m, teal, u - 1.87, 12.15, 0, 0.26, 6.9, 0.54);
    pane(light, n % 5 === 1 ? '#e49545' : '#ffe09e', u, 11.78, -side * 2.9, 3.95, 6.3);
    pane(glass, '#549692', u, 12.15, 0, 4, 6.69);
    // Trim only the lower sash around an active boarding tube. Its centre isn't
    // aligned to the bay grid, so skipping a whole pane leaves a gap at one jamb.
    let lo = u - 2,
      hi = u + 2;
    if (entrances)
      for (const px of entrances) {
        const offset = px + haven.gate - x;
        if (offset >= u) hi = Math.min(hi, offset - 3.1);
        else lo = Math.max(lo, offset + 3.1);
      }
    const width = hi - lo;
    if (width < 0.05) continue;
    const centre = (lo + hi) * 0.5;
    pane(glass, '#ce9856', centre, 3.68, 0, width, 7.36);
    box(m, teal, lo + 0.115, 3.66, 0, 0.23, 7.32, 0.38);
    box(m, copper, centre, 6.11, 0, width, 0.18, 0.24);
    lamp('#ffc989', centre, 7.01, -side * 0.33, width - 0.035, 0.29, 0.29);
    pane(light, gold, centre, 0.45, side * 0.22, width, 0.078);
    pane(light, gold, centre, 0.45, -side * 0.22, width, 0.078, -side);
    if (!j) box(light, gold, lo + 0.115, 3.85, side * 0.21, 0.13, 6.53, 0.1);
    box(m, copper, centre, 6.6, 0, 0.14, 1.5, 0.3);
  }
}

export function havenFrontage(m: PortBatch, light: PortBatch, glass: PortBatch, z: number) {
  const sea = z === haven.front;
  for (let i = 0; i < haven.halfWidth / 4; i++) {
    tideglass(m, light, glass, {
      at: [4 - haven.halfWidth + 8 * i, 6.6, z],
      index: i,
      side: sea ? 1 : -1,
      entrances: sea ? haven.padX : [],
    });
  }
}

export function havenSpan(m: PortBatch, light: PortBatch, glass: PortBatch) {
  for (const side of [-1, 1])
    tideglass(m, light, glass, { at: [side * havenMargin, 0, 0], side, index: 0, across: true });
}
