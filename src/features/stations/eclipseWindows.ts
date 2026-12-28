import {
  arrivals,
  eclipseDeck,
  eclipseRoom,
  listeningDome,
  orrerySide,
  structuralPod,
} from '@/engine/stations/eclipse';
import { amber, brass, bronze, dark, type EclipseBatch, iron, ivory } from './eclipseParts';

// Each bay is cut from both the cylindrical skin and the pressure liner.
export const orreryBays = [-28, -15] as const;
export const structuralBays = [-29, -15, 15, 31] as const;
export const bayHalf = 4.6;
const floor = eclipseRoom[1];
const X = eclipseDeck.mastX;
const Z = eclipseDeck.mastZ;

export function sideWindows(k: EclipseBatch, pod: boolean, radius: number) {
  const { m, light, glass } = k;
  const banks = pod ? orreryBays : structuralBays;
  const side = pod ? orrerySide : structuralPod.side;
  const outer = radius + 0.13;
  const depth = outer - side;
  const end = pod ? -3 : structuralPod.end;
  for (const d of [-1, 1]) {
    const z = (r: number) => (pod ? eclipseRoom[2] : Z) + d * r;
    const liner = (a: number, b: number) => {
      if (b <= a) return;
      const x = X + (a + b) / 2;
      m.pane(iron, x, floor + 2, z(side), b - a, 4, -d);
      m.pane(bronze, x, floor + 0.29, z(side - 0.01), b - a, 0.58, -d);
      light.pane(amber, x, floor + 0.28, z(side - 0.02), b - a, 0.045, -d);
      if (b - a > 1.3) {
        m.box(brass, x, floor + 2.18, z(side - 0.05), 0.38, 1.71, 0.12);
        light.pane(amber, x, floor + 2.18, z(side - 0.12), 0.21, 1.49, -d);
      }
    };
    let start = pod ? -39 : -structuralPod.end;
    for (const centre of banks) {
      k.source(pod ? 'Orrery side windows' : 'Structural pod windows', `${centre}-${d}`);
      if (!pod && d > 0 && start < 0 && centre > 0) {
        liner(start, -2.62);
        start = 2.62;
      }
      if (!pod && d < 0)
        for (const gate of arrivals.gates) {
          if (gate > start && gate < centre - bayHalf) {
            liner(start, gate - arrivals.halfDoor);
            start = gate + arrivals.halfDoor;
          }
        }
      liner(start, centre - bayHalf);
      start = centre + bayHalf;
      const x = X + centre;
      const mid = z(side + depth / 2);
      // The deep sill meets the curved hull below the glass. Keep all
      // mullions close to the glass for a wide field of view from the deck.
      m.box(bronze, x, floor + 0.04, mid, 9.24, 0.88, depth);
      m.box(brass, x, floor + 3.89, mid, 9.24, 0.4, depth);
      // Recessed rubber, rolled brass edging and a narrow reading light.
      for (const face of [-1, 1]) {
        const surface = face > 0 ? outer : side;
        const lip = (offset: number) => z(surface + face * offset);
        const normal = d * face;
        m.pane(dark, x, floor + 0.055, lip(0.01), 9.24, 0.78, normal);
        m.pane(brass, x, floor + 0.38, lip(0.02), 9.23, 0.09, normal);
        m.pane(bronze, x, floor + 0.12, lip(0.02), 9.23, 0.25, normal);
        m.pane(dark, x, floor + 3.88, lip(0.01), 9.23, 0.31, normal);
        light.pane(amber, x, floor + 3.84, lip(0.02), 8.73, 0.087, normal);
        for (const s of [-1, 1]) {
          m.pane(brass, x + s * 4.53, floor + 2.07, lip(0.02), 0.127, 3.54, normal);
          light.pane(amber, x + s * 4.13, floor + 0.12, lip(0.03), 0.33, 0.048, normal);
        }
      }
      for (const sign of [-1, 1]) {
        m.box(dark, x + sign * 4.48, floor + 2.08, mid, 0.28, 3.26, depth);
        m.box(brass, x + sign * 1.48, floor + 2.08, z(outer - 0.12), 0.18, 3.26, 0.29);
      }
      for (const j of [-1, 0, 1]) {
        const pane = x + 2.96 * j;
        glass.pane('#a5c1c6', pane, floor + 2.085, z(outer - 0.12), 2.88, 3.22, d);
        // Small chamfers leave the whole central field clear at pilot height.
        for (const s of [-1, 1]) {
          for (const t of [-1, 1]) {
            const x0 = pane + s * 1.41,
              y0 = floor + 2.085 + t * 1.61,
              z0 = z(outer - 0.1);
            m.face(brass, [x0, y0, z0], [x0 - s * 0.28, y0, z0], [x0, y0 - t * 0.28, z0]);
          }
        }
      }
    }
    liner(start, end);
    const width = pod ? 36 : 2 * end;
    const mid = X + end - width / 2;
    m.pane(ivory, mid, floor + 5.25, z(side), width, 2.5, -d);
    m.pane(bronze, mid, floor + 4.18, z(side - 0.012), width, 0.24, -d);
    m.pane(brass, mid, floor + 4.33, z(side - 0.02), width, 0.054, -d);
  }
}

export function structuralInterior(k: EclipseBatch) {
  const { m, light } = k;
  const { end, side } = structuralPod;
  k.source('Structural pod', 'deck');
  m.box('#554c48', X, floor - 0.09, Z, 2 * end, 0.18, 2 * side);
  m.box(iron, X, floor + 6.53, Z, 2 * end, 0.16, 2 * side);
  for (const d of [-1, 1]) {
    if (d > 0) m.box(iron, X + end, floor + 3.25, Z, 0.2, 6.5, 2 * side);
    else
      for (const s of [-1, 1])
        m.box(
          iron,
          X - end,
          floor + 3.25,
          Z + (s * (side + listeningDome.passage)) / 2,
          0.2,
          6.5,
          side - listeningDome.passage,
        );
    m.box(brass, X + d * 2.35, floor + 0.008, Z + 7.7, 0.089, 0.016, side - 3);
    for (const z of [-9.7, 9.7]) {
      m.box(brass, X + d * 21, floor + 0.007, Z + z, 33.8, 0.014, 0.07);
      m.box(iron, X + d * 21, floor + 0.007, Z + z * 0.97, 33.8, 0.014, 0.14);
    }
    for (const z of d > 0 ? [-8, 0, 8] : [-8, 8]) {
      light.box(amber, X + d * (end - 0.12), floor + 2.75, Z + z, 0.06, 3.24, 0.11);
    }
    for (const offset of [7, 23, 37]) {
      const x = X + d * offset;
      m.box(bronze, x, floor + 6.23, Z, 0.54, 0.56, 2 * side);
      light.box(amber, x, floor + 5.93, Z, 0.19, 0.05, 2 * side - 1);
      for (const s of offset === 23 ? [1] : [-1, 1])
        m.box(brass, x, floor + 3, Z + s * (side - 0.11), 0.36, 6, 0.22);
    }
  }
  // The head of the bridge is open all the way to the central arrival gate.
  for (const d of [-1, 1]) {
    m.box(bronze, X + d * 2.72, floor + 2.03, Z + side, 0.24, 4.06, 0.49);
    light.box(amber, X + d * 2.72, floor + 2.03, Z + side - 0.26, 0.09, 3.9, 0.05);
  }
}
