import type { Point, PortBatch } from './terminalGeometry';

// Flush brass marquetry. Wind the faces upwards so the inlay catches the
// same light as the surrounding floor without an extra cylindrical mesh.
export function floorDial(
  m: PortBatch,
  x: number,
  y: number,
  z: number,
  radius: number,
  edge: string,
  field: string,
  highlight: string,
  rays: number,
) {
  const point = (angle: number, r: number, lift = 0): Point => [
    x + radius * r * Math.cos(angle),
    y + lift,
    z + radius * r * Math.sin(angle),
  ];
  const step = (Math.PI * 2) / rays;
  for (let i = 0; i < rays * 4; i++) {
    const a = (i * step) / 4,
      b = ((i + 1) * step) / 4;
    m.face(edge, point(a, 1), point(a, 0.955), point(b, 0.955), point(b, 1));
    m.face(field, point(a, 0.955), [x, y, z], point(b, 0.955));
  }
  for (let i = 0; i < rays; i++) {
    const a = i * step;
    const tip = point(a, i % 2 ? 0.59 : 0.9, 0.003);
    const middle = point(a, 0, 0.003);
    m.face(highlight, tip, middle, point(a + step / 2, 0.22, 0.003));
    m.face(edge, tip, point(a - step / 2, 0.22, 0.003), middle);
  }
}
