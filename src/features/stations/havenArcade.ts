import { haven } from '@/engine/stations/haven';
import { serviceAisle, serviceLocations, serviceWidth } from '@/engine/stations/portServices';
import { component, type PortBatch } from './terminalGeometry';

const ivory = '#f3ecda',
  teal = '#104849',
  slate = '#243d47',
  copper = '#af6e39',
  gold = '#ffbe68';
const runner = '#153b42',
  jade = '#67ffdf';
const floor = 6.6;
const aisle = serviceAisle;

/** The shared arcade owns the ceiling and the suites own their doors. This trim stops at
 * the edges of the service floor. The two emblems match the clinic cross and the cargo bays. */
export function serviceArcades(m: PortBatch, light: PortBatch) {
  const { x, sideX, z } = serviceLocations('haven');
  for (const counter of [x, sideX]) {
    const s = Math.sign(counter),
      medical = counter === x;
    const accent = medical ? jade : gold;
    const entrance = s * haven.halfWidth;
    const mid = entrance + 21 * s;
    if (import.meta.env.DEV)
      component(`havenArcade/${medical ? 'Clinic' : 'Supply'} entrance`, m, light);
    // Offset the cheeks into the collidable wall rather than narrowing the opening.
    const arch = entrance - s * 0.065;
    m.box(teal, arch, 11.31, aisle, 0.52, 2.52, 10.15);
    m.box(ivory, arch, 12.66, aisle, 0.65, 0.26, 10.54);
    m.box(slate, arch - s * 0.29, 11.25, aisle, 0.12, 2.01, 4.2);
    light.box(accent, arch, 10.02, aisle, 0.59, 0.08, 7.99);
    for (const dir of [-1, 1]) {
      const cheek = aisle + dir * 4.38;
      m.box(ivory, arch, 8.52, cheek, 0.54, 3.84, 0.76);
      m.box(copper, arch, 7.11, cheek, 0.62, 1, 0.84);
      light.box(accent, arch - s * 0.31, 8.8, cheek - dir * 0.21, 0.086, 2.24, 0.088);
      m.beam(ivory, [arch, 9.43, cheek], [arch, 10.38, cheek - dir * 1.25], 0.28, 0.32);
      for (const h of [11.12, 11.36]) {
        light.box(gold, arch - s * 0.28, h, aisle + dir * 3.48, 0.055, 0.074, 2.23);
      }
    }
    const sign = arch - s * 0.38;
    if (medical) {
      light.box(jade, sign, 11.26, aisle, 0.08, 1.66, 0.52);
      light.box(jade, sign, 11.26, aisle, 0.082, 0.52, 1.66);
    } else {
      for (const dz of [-0.9, 0, 0.9]) {
        // Stacked transfer chevrons point into the supply room.
        for (const h of [-0.58, 0.58])
          light.beam(
            gold,
            [sign, 11.26 + h, aisle + dz + 0.24],
            [sign, 11.26, aisle + dz - 0.24],
            0.22,
            0.13,
          );
      }
    }

    // Illuminated inlays continue along the landing, then turn into the shared door opening.
    const start = entrance - 12 * s;
    for (const dir of [-1, 1]) {
      const length = Math.abs(counter - start) + dir * 1.12;
      const rail = start + s * length * 0.5;
      const rz = aisle + dir * 1.12;
      const end = counter + s * dir * 1.12;
      m.box(runner, rail, floor + 0.019, rz, length, 0.017, 0.19);
      light.box(accent, rail, floor + 0.034, rz, length, 0.012, 0.048);
      m.box(runner, end, floor + 0.019, (rz + z) / 2, 0.19, 0.017, rz - z);
      light.box(accent, end, floor + 0.034, (rz + z) / 2, 0.048, 0.012, rz - z);
    }
    for (let i = 0; i < 7; i++) {
      const centre = entrance + s * (i * 6 - 8);
      for (const dir of [-1, 1]) {
        const left = centre - s * 0.18,
          right = centre + s * 0.18;
        // Keep both windings up on the mirrored gallery.
        const dz = dir * 0.41;
        const w = dir * 0.11;
        light.face(
          accent,
          [left, floor + 0.023, aisle + dz],
          [left + w, floor + 0.023, aisle + dz],
          [right + w, floor + 0.023, aisle],
          [right, floor + 0.023, aisle],
        );
      }
    }

    // Recessed seawall panels and pilasters behind the arcade, clear of the two service rooms.
    for (const side of [-1, 1]) {
      const wall = side > 0 ? aisle + 4 : aisle - 18;
      const face = wall - side * 0.042;
      m.box(teal, mid, 7.06, face, 42, 0.9, 0.09);
      m.box(copper, mid, 7.56, face, 42, 0.1, 0.11);
      light.box(accent, mid, 6.81, face - side * 0.05, 42, 0.06, 0.025);
      for (let j = 0; j < 10; j++) {
        const sx = mid + s * (j - 4.5) * 4;
        const colour = medical ? '#357770' : '#38515b';
        m.pane(colour, sx, 8.8, face, 3.74, 2.23, -side);
        m.pane(slate, sx, 8.82, face - side * 0.014, 3.48, 1.91, -side);
        m.pane(j % 3 === 0 ? colour : '#628786', sx, 8.87, face - side * 0.019, 3.35, 1.73, -side);
        light.pane(accent, sx, 9.58, face - side * 0.023, 3.04, 0.05, -side);
        m.pane(copper, sx, 8.04, face - side * 0.024, 3.41, 0.085, -side);
        for (let l = 0; l < 3; l++)
          m.pane(teal, sx - 1.42 + 0.18 * l, 8.8, face - side * 0.027, 0.06, 1.53, -side);
      }
    }
    const jamb = counter - (s * serviceWidth) / 2;
    const width = Math.abs(jamb - entrance);
    for (const row of [-101, -106, -110]) {
      const sx = (jamb + entrance) / 2;
      m.box(teal, sx, 10.9, row, width, 0.36, 0.78);
      m.box(copper, sx, 10.69, row, width, 0.09, 0.55);
      light.box(gold, sx, 10.61, row, width - 1.15, 0.095, 0.34);
    }
  }
}
