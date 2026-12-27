import { IcosahedronGeometry } from 'three';
import { haven } from '@/engine/stations/haven';
import type { Point, PortBatch } from './terminalGeometry';

const bone = '#ece7d7',
  bark = '#73533d',
  leaf = '#488346',
  lime = '#81ac47',
  pine = '#20574a',
  petal = '#eb789b',
  amber = '#ffc36b';

// Cluster irregular crowns around branching trunks. All of the foliage is
// baked into the same opaque mesh as the terminal, including the terrace.
const crown = new IcosahedronGeometry(1).getAttribute('position');
function cluster(m: PortBatch, x: number, y: number, z: number, r: number, paint: string) {
  const at = (i: number): Point => [
    x + r * (crown.getX(i) + 0.19 * crown.getY(i)),
    y + 0.78 * r * crown.getY(i),
    z + r * (crown.getZ(i) - 0.12 * crown.getX(i)),
  ];
  for (let i = 0; i < crown.count; i += 3) m.face(paint, at(i), at(i + 1), at(i + 2));
}

export function tree(m: PortBatch, x: number, y: number, z: number, h: number, bloom = false) {
  const fork: Point = [x + h * 0.012, y + h * 0.39, z];
  m.drum(bark, x, z, y, y + h * 0.45, h * 0.039, h * 0.022, 7);
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4 + x;
    const spread = h * (0.22 - 0.024 * i);
    const tx = x + Math.sin(angle) * spread,
      tz = z + Math.cos(angle) * spread;
    const ty = y + h * (0.62 + 0.046 * i);
    m.beam(bark, fork, [tx, ty, tz], h * 0.024);
    cluster(
      m,
      tx,
      ty,
      tz,
      h * (0.2 - 0.006 * i),
      bloom ? (i % 2 ? petal : '#ffc1bf') : i < 3 ? pine : i < 6 ? leaf : lime,
    );
    if (h > 12)
      cluster(m, tx + spread * 0.44, ty + h * 0.08, tz, h * 0.105, i % 2 ? lime : '#5f963d');
  }
}

export function terrace(m: PortBatch, light: PortBatch) {
  for (const [i, [x, z]] of haven.garden.entries()) {
    m.drum('#546064', x, z, 0.35, 1.1, 7.4, 7.4, 16);
    m.drum(bone, x, z, 1.1, 1.6, 7.4);
    m.drum(pine, x, z, 1.6, 1.85, 7);
    tree(m, x, 1.85, z, 10.7, i % 3 !== 1);
    for (let j = 0; j < 9; j++) {
      const a = (j * 2 * Math.PI) / 9;
      cluster(m, x + 5 * Math.sin(a), 2.1, z + 5 * Math.cos(a), 1.6, j % 3 ? leaf : lime);
    }
    m.drum('#274c50', x + 6, z, 1.6, 4, 0.21);
    light.drum(amber, x + 6, z, 4, 5, 0.25);
  }
  for (const side of [-1, 1]) {
    // Cascading flower beds along the leading edge of each canopy.
    for (let i = 0; i < 19; i++) {
      const a = (i * Math.PI) / 18;
      const x = side * 68 + 10.5 * Math.cos(a),
        z = -78 + 10.5 * Math.sin(a);
      cluster(m, x, 26.86, z, 1.97, i % 4 === 0 ? petal : i % 3 === 0 ? lime : leaf);
      if (i % 3 === 0) cluster(m, x, 27.7, z, 1.28, '#ffb7ab');
    }
    for (let i = 0; i < 30; i++) {
      const x = side * (45 + i * 2.4);
      const y = side === 1 && i > 16 ? 23.1 : 27.1;
      const z = i > 16 ? -69 : -77;
      cluster(
        m,
        x,
        y,
        z,
        1.75 + Math.sin(i * 12) * 0.54,
        i % 7 === 1 ? petal : i % 3 === 0 ? lime : leaf,
      );
      if (i % 7 === 2) tree(m, x, y, z, 5.6, i % 2 === 0);
    }
  }
}

export function conservatory(m: PortBatch, light: PortBatch, glass: PortBatch) {
  const { centre, spring, width, radius, rise } = haven.vault;
  const w = width / 2;
  const at = (x: number, i: number): Point => {
    const a = (i * Math.PI) / 24;
    return [x, spring + rise * Math.sin(a), centre + radius * Math.cos(a)];
  };
  // Transparent barrel roof with opaque structural arches, narrow glazing
  // bars and continuous longitudinal seams. Avoid extra overlapping panes.
  for (let i = 0; i < 24; i++) {
    glass.face('#8bcbd2', at(-w, i), at(w, i), at(w, i + 1), at(-w, i + 1));
    if (i % 2 === 0) m.beam('#2b5556', at(-w, i), at(w, i), 0.26);
    for (let j = -12; j <= 12; j += 3) {
      const x = (w * j) / 12;
      const a = at(x, i),
        b = at(x, i + 1);
      m.beam(bone, a, b, 1.7, 1.44);
      if (i < 10)
        light.face(
          amber,
          [x - 0.7, a[1], a[2] + 0.89],
          [x - 0.5, a[1], a[2] + 0.89],
          [x - 0.5, b[1], b[2] + 0.89],
          [x - 0.7, b[1], b[2] + 0.89],
        );
    }
    for (const x of [-w, w]) {
      glass.face('#67aeaf', [x, spring, centre], at(x, i), at(x, i + 1));
      if (i % 2 === 1) m.beam('#244348', [x, spring, at(x, i)[2]], at(x, i), 0.33);
    }
  }
  // Upper research balconies frame the open atrium. Trees grow from the
  // public floor below, through the central opening into the glass roof.
  for (const [i, x] of haven.trees.entries()) {
    const z = haven.treeZ;
    m.box('#305852', x, 7.06, z, 7, 0.94, 7);
    m.box(bone, x, 7.48, z, 7.06, 0.22, 7.06);
    m.box(pine, x, 7.62, z, 6.65, 0.12, 6.65);
    tree(m, x, 7.6, z, i === 1 ? 46 : i === 2 ? 45 : 40);
    for (let k = 0; k < 8; k++) {
      cluster(
        m,
        x + 2.35 * Math.cos(k * 0.785),
        7.83,
        z + 2.35 * Math.sin(k * 0.785),
        0.94,
        k % 3 ? leaf : lime,
      );
    }
    light.box(amber, x, 7.27, z + 3.525, 6.93, 0.11, 0.08);
  }
  for (const side of [-1, 1]) {
    for (const z of [-88, -121]) {
      for (let i = 0; i < 3; i++)
        tree(m, side * (7 + 24 * i), 26.2, z, 15 + 5 * Math.cos(i * 1.7 + side));
    }
    for (const y of [26, 35]) {
      const z = centre + side * (y === 26 ? 16 : 12);
      m.box(bone, 0, y, z, 151, 0.9, 5);
      light.box(amber, 0, y - 0.3, z + 2.6, 151, 0.15, 0.12);
      m.box('#265e5f', 0, y + 1.55, z + 2, 151, 0.19, 0.19);
      for (let x = -74; x <= 74; x += 4) m.box('#467472', x, y + 1, z + 2, 0.13, 1.28, 0.13);
      for (let x = -72; x <= 72; x += 24) {
        if (y === 26) m.box(bone, x, 20, z, 0.66, 12, 0.66);
        else m.beam(bone, [x, 26, centre + side * 16], [x, 35, z], 0.66);
      }
    }
  }
  // Branches in the front planting beds are visible in silhouette at night.
  for (let i = 0; i < 18; i++) {
    const x = -72 + i * 8.5;
    m.box('#2b6758', x, 26.8, -87, 8.5, 1.6, 3.8);
    cluster(m, x, 28.2, -87, 2.4, i % 2 ? leaf : lime);
    light.box(amber, x, 28, -85, 1.5, 0.4, 0.35);
  }
}
