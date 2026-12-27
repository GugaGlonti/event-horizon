import type { Point, PortBatch } from '@/features/stations/terminalGeometry';

const green = ['#246543', '#59873c', '#6a9f48', '#194630', '#478053'];
const pink = ['#ee226b', '#f94283', '#d71c70', '#ff8a93'];
const turn = 2 * Math.PI;

/** Folded leaves avoid crossed, camera-facing planes even under a glass canopy. */
function leaf(
  m: PortBatch,
  paint: string,
  a: Point,
  b: Point,
  span: number,
  curve: number,
  heading: number,
) {
  const [x, y, z] = a;
  const cx = (x + b[0]) * 0.5,
    cy = (y + b[1]) * 0.5 + curve,
    cz = (z + b[2]) * 0.5;
  const left: Point = [cx + Math.sin(heading) * span, cy, cz - Math.cos(heading) * span];
  const right: Point = [2 * cx - left[0], cy, 2 * cz - left[2]];
  const rib: Point = [cx, cy + span * 0.43, cz];
  m.face(paint, a, right, rib);
  m.face(paint, right, b, rib);
  m.face(paint, a, rib, left);
  m.face(paint, left, rib, b);
  m.face('#437341', a, left, b, right);
}

export function bouquet(
  m: PortBatch,
  x: number,
  y: number,
  z: number,
  r: number,
  flowers = true,
  count = 14,
  blossom: PortBatch = m,
) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + x * 5 + z * 2,
      w = r * (0.6 + 0.43 * Math.cos(i * 13.4));
    const b: Point = [
      x + Math.cos(a) * w,
      y + (0.45 + 0.46 * Math.sin(i * 3.71)) * r,
      z + Math.sin(a) * w,
    ];
    leaf(m, green[i % green.length] ?? '#488440', [x, y, z], b, r * 0.21, 0.22 * r, a);
    if (flowers && i % 2 === 0) {
      const c = pink[(i / 2) % pink.length] ?? '#ee2866';
      const [u, h, v] = b;
      blossom.drum(c, u, v, h - 0.085 * r, h + 0.14 * r, 0.08 * r, 0.24 * r, 5);
      m.face(
        '#ffb881',
        [u, h + 0.23 * r, v],
        [u + 0.11 * r, h + 0.14 * r, v],
        [u, h + 0.14 * r, v + 0.13 * r],
      );
    }
  }
}
export function palm(m: PortBatch, x: number, y: number, z: number, h: number, near: boolean) {
  const lean = Math.sin(6 * x - z) * 0.12 * h;
  const crown: Point = [x + lean, y + h * 0.81, z];
  m.beam('#815133', [x, y, z], crown, 0.044 * h);
  m.drum('#5d783d', crown[0], z, crown[1] - 0.1 * h, crown[1] + 0.01 * h, 0.026 * h, 0.07 * h, 7);
  const n = near ? 19 : 10;
  for (let i = 0; i < n; i++) {
    const a = (turn * i) / n + x;
    const reach = h * (0.26 + 0.085 * Math.cos(23 * a));
    leaf(
      m,
      green[i % 5] ?? '#448441',
      crown,
      [
        x + lean + Math.cos(a) * reach,
        y + h * (0.73 + 0.14 * Math.sin(i * 7)),
        z + Math.sin(a) * reach,
      ],
      h * (near ? 0.044 : 0.071),
      0.13 * h,
      a,
    );
  }
}
