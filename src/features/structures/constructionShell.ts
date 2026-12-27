import { type BufferGeometry, type Group, Mesh } from 'three';
import type { KitPlan } from '@/engine/stations/structureKit';
import { brass, Fabricator, graphite, ivory, type Shop, sides } from './fabrication';

export function junction(shop: Shop, p: KitPlan) {
  const b = new Fabricator(shop),
    w = p.width,
    z = 2 - w / 2;
  b.block('deck', 0x776b68, 0, -0.1, z, w, 0.2, w);
  for (const d of sides) {
    b.block('guide', 0, 1.55 * d, 0.003, z, 0.046, 0.006, w);
    b.block('guide', 0, 0, 0.003, z + 1.55 * d, w, 0.006, 0.046);
  }
  b.ring('amber', 0, 0, 0.004, z, 2.4, 0.03);
  const Floor = b.finish();
  b.block('enamel', ivory, 0, 4.92, z, w, 0.23, w);
  for (const r of [2.4, 2, 1.6]) {
    b.ring('steel', brass, 0, 4.65, z, r, 0.12);
    b.ring('lamp', 0, 0, 4.54, z, r, 0.055);
  }
  const Roof = b.finish();
  for (const x of sides)
    for (const d of sides) {
      const u = x * (w / 2 - 0.36),
        v = z + d * (w / 2 - 0.36);
      b.rod('steel', shop.trim, u, 2.4, v, 0.42, 4.8);
      for (const h of [0.3, 1.2, 3.8, 4.5]) b.rod('steel', brass, u, h, v, 0.46, 0.085);
      b.rod('core', 0, u, 2.5, v, 0.43, 0.042);
    }
  return { Floor, Roof, Hall: b.finish() };
}

// The authored masses are shared with the flight collision compiler.
export function silhouette(shop: Shop, p: KitPlan) {
  const b = new Fabricator(shop);
  for (const m of p.site?.masses ?? []) {
    const [x, y, z] = m.at,
      [w, h, d] = m.size;
    const geometry = b.block('enamel', m.landmark ? shop.trim : ivory, x, y, z, w, h, d);
    if (m.turn) geometry.translate(-x, -y, -z).rotateY(m.turn).translate(x, y, z);
    if (m.landmark) b.rod('amber', 0, x, y + h / 2, z, 0.2, 0.6);
  }
  if (!p.site?.masses.length)
    b.block('steel', graphite, 0, p.height / 2, 2 - p.length / 2, p.width, p.height, p.length);
  return b.finish();
}

export function detailRange(distance: number, focal: number, resident: boolean, span = 0) {
  // Full-size shells and spacecraft landmarks remain detailed until their
  // projected span drops below about two desktop widths.
  const near = Math.max(29, Math.min(84, focal / 19), Math.min(350, (span * focal) / 1250));
  return distance < near + (resident ? 10 : 0);
}
export function retire(group: Group) {
  // Repeated panels and belt stripes share one buffer within this room.
  const buffers = new Set<BufferGeometry>();
  group.traverse((o) => {
    if (o instanceof Mesh) buffers.add(o.geometry);
  });
  for (const buffer of buffers) buffer.dispose();
}
