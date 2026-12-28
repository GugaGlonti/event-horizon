import { mantaBay } from '@/engine/stations/mantaHangar';
import { radial } from './mantaHull';
import { component, type Point, PortBatch } from './terminalGeometry';

const { deck, radius, aperture, throat } = mantaBay;
// Each corner arc is tangent to the deck and the inside of the circular mouth.
export const cornerRadius = 7.5;
const cy = cornerRadius - deck;
const angle = Math.acos(cy / (aperture - cornerRadius));
const cx = (aperture - cornerRadius) * Math.sin(angle);

function surround(end: number, inset: number, depth: number) {
  const ring: Point[] = [];
  const arc = (x: number, y: number, r: number, start: number, sweep: number, steps: number) => {
    for (let i = 0; i <= steps; i++) {
      if (i === 0 && ring.length) continue;
      const a = start + (sweep * i) / steps;
      ring.push([
        end * (x + (r - inset) * Math.cos(a)),
        y + (r - inset) * Math.sin(a),
        end * (throat + depth),
      ]);
    }
  };
  arc(-cx, -cy, cornerRadius, Math.PI / 2, Math.PI - angle, 36);
  arc(0, 0, aperture, 1.5 * Math.PI - angle, 2 * angle, 96);
  arc(cx, -cy, cornerRadius, angle - Math.PI / 2, Math.PI - angle, 36);
  return ring;
}

export function mantaBulkheads() {
  const walls = new PortBatch();
  for (const end of [-1, 1]) {
    component(`mantaBay/Threshold#${end > 0 ? 'Front' : 'Rear'}`, walls);
    // A small overlap tucks the edges into the tapered lining.
    const r = radius + 0.04;
    const half = Math.acos(-deck / r);
    const z = end * (throat + 0.04);
    const edge = (i: number) => radial(r, Math.PI - end * half * ((2 * i) / 96 - 1), z);
    for (let i = 0; i < 96; i++) walls.face('#000000', [0, deck, z], edge(i), edge(i + 1));

    // Roll the ivory moulding over a brass return. The black backing
    // receives the inlay in thresholdPaint, the rim uses its own normals.
    let outer = surround(end, 1.94, 0);
    for (const [inset, depth, finish] of [
      [2.05, 0.17, '#b67c47'],
      [2.26, 0.26, '#f1dab9'],
      [4.08, 0.26, '#fff0d9'],
      [4.32, 0.19, '#ecd3af'],
      [4.5, 0, '#ba8148'],
    ] as const) {
      const inner = surround(end, inset, depth);
      for (let i = 0; i < outer.length; i++) {
        const j = (i + 1) % outer.length;
        const a = outer[i],
          b = outer[j],
          c = inner[j],
          d = inner[i];
        if (!a || !b || !c || !d) throw Error('Incomplete bulkhead surround');
        walls.face(finish, a, b, c, d);
      }
      outer = inner;
    }
  }
  return walls.build(true);
}
