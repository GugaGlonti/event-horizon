import { laneWidth } from '@/engine/stations/structureDistricts';
import type { KitPlan } from '@/engine/stations/structureKit';
import { brass, Fabricator, graphite, halfTurn, ivory, type Shop, sides } from './fabrication';

export function transferHall(shop: Shop, p: KitPlan) {
  const b = new Fabricator(shop);
  const w = p.width;
  b.block('deck', 0x776b68, 0, -0.1, -4, w, 0.2, 12);
  for (const side of sides) {
    b.block('steel', brass, 0, 0.002, -4 + side * 1.94, w, 0.008, 0.12);
    b.block('guide', 0, 0, 0.009, -4 + side * 1.94, w, 0.008, 0.055);
  }
  for (let x = -w / 2 + laneWidth / 2; x < w / 2; x += laneWidth) {
    for (const side of sides) {
      b.block('steel', brass, x + side * 1.52, 0.002, -7.98, 0.12, 0.008, 4.02);
      b.block('guide', 0, x + side * 1.52, 0.009, -7.98, 0.055, 0.008, 4.02);
    }
    for (let i = 0; i < 3; i++)
      b.block('amber', 0, x, 0.009, -6.5 - i * 0.26, 1.52 - 0.26 * i, 0.007, 0.084);
  }
  const Floor = b.finish();
  b.block('enamel', ivory, 0, 5.52, -4, w, 0.24, 12);
  for (let x = -w / 2 + laneWidth / 2; x < w / 2; x += laneWidth) {
    for (const s of sides) {
      b.block('steel', shop.trim, x, 5.34, -4 + 4.3 * s, laneWidth, 0.14, 1.4);
      b.block('lamp', 0, x, 5.24, -4 + 4.3 * s, laneWidth - 0.32, 0.06, 0.24);
    }
    for (const r of [2.28, 1.85, 1.25]) {
      b.ring('steel', brass, x, 4.87, -4, r, 0.097);
      b.ring('core', 0, x, 4.79, -4, r, 0.049);
    }
  }
  const Roof = b.finish();
  for (const side of sides) {
    b.block('glass', 0, side * (w / 2 - 0.06), 2.7, -4, 0.12, 5.4, 12);
    for (let z = -10; z <= 2; z += 2)
      b.block('steel', graphite, side * (w / 2 - 0.07), 2.7, z, 0.14, 5.4, 0.085);
  }
  // Direction panels set into fluted, brass-edged bays beside each collar.
  for (let x = -w / 2 + laneWidth / 2; x < w / 2; x += laneWidth) {
    b.block('steel', brass, x, 3.8, -9.868, 4.88, 1.03, 0.12, 0.05);
    for (const side of sides) {
      const a = x + 5 * side;
      b.block('steel', shop.trim, a, 2.36, -9.87, 5.09, 4.62, 0.14, 0.06);
      b.block('steel', brass, a, 2.52, -9.736, 4.36, 0.94, 0.13, 0.06);
      for (const y of [0.23, 1.13, 3.78, 4.32])
        b.block('steel', brass, a, y, -9.769, 5.05, 0.062, 0.07);
      for (const y of [0.41, 4.08]) b.block('lamp', 0, a, y, -9.769, 4.72, 0.083, 0.073);
      for (let j = 0; j < 10; j++)
        b.block(
          'steel',
          j % 3 === 0 ? brass : graphite,
          x + side * (7.68 + 0.21 * j),
          2.52,
          -9.85,
          0.093,
          4.9,
          0.18,
        );
      b.block('enamel', ivory, a, 1.46, -9.765, 4.8, 0.46, 0.085, 0.04);
      b.block('amber', 0, a, 1.46, -9.716, 4.72, 0.066, 0.02);
    }
  }
  for (let x = -w / 2; x <= w / 2; x += laneWidth) {
    for (const s of sides) {
      b.rod('steel', brass, x, 4.74, -4 + s * 4.86, 0.085, 6.6, halfTurn);
      b.block('enamel', ivory, x, 5.17, -4, 0.76, 0.38, 12, 0.1);
      b.block('amber', 0, x, 4.95, -4, 0.14, 0.08, 12);
      b.block('steel', shop.trim, x, 2.64, -4 + s * 5.96, 0.28, 5.28, 0.15);
    }
  }
  return { Floor, Roof, Hall: b.finish() };
}
