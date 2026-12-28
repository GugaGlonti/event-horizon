import {
  coldCargo,
  kitLift,
  plan,
  portalHeight,
  portalWidth,
  variants,
} from '@/engine/stations/kits/elevators';
import { stationElevator } from '@/engine/stations/kits/stationElevators';
import {
  brass,
  graphite,
  halfTurn,
  ivory,
  liftFabricator,
  rubber,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';
import { cargoLiftModels } from './cargo';
import { stationModels } from './stationElevators';
import { verticalLiftModels } from './vertical';

export const kit: KitSpec = {
  id: '26',
  name: 'Elevators',
  parts: ['Cabin', 'Guides', 'Shutter', 'Landing', 'Enclosure', 'Drive'],
  variants,
  views: { Lift: [4, 5, 7] },
  plan,
  models(shop, p) {
    const drive = p.drives[0];
    if (!drive?.platform) throw Error('Missing elevator drive');
    const { depth: size, width, rise } = drive.platform;
    const h = size / 2;
    const span = p.width;
    const height = p.height - rise;
    const b = liftFabricator(shop);
    const open = drive.label === 'Platform';
    const industrial = drive.label === 'Industrial' || drive.label === 'Freight' || open;
    const panoramic = drive.label === 'Panoramic';
    const express = drive.label === 'Express';
    const shell = industrial ? 0x495661 : express ? 0x222c42 : ivory;
    const trim = industrial ? 0xe58c27 : express ? brass : shop.trim;
    const accent = industrial ? 'amber' : 'guide';

    const apron = (span - size) / 2;
    const edge = h + apron / 2;
    const sideWidth = (span - width) / 2;
    for (const s of sides) {
      b.block('deck', 0x40515f, 0, -0.14, s * edge, span, 0.28, apron);
      b.block('deck', 0x40515f, (s * (width + sideWidth)) / 2, -0.14, 0, sideWidth, 0.28, size);
      b.block('enamel', trim, 0, -0.15, s * (span / 2), span, 0.23, 0.12);
      b.block('glass', 0, s * (span / 2 - 0.06), 0.58, 0, 0.08, 1.16, span);
      b.rod('steel', silver, s * (span / 2 - 0.06), 1.16, 0, 0.055, span, halfTurn);
      for (const offset of [0.52, 2.86]) {
        const length = size + 2 * offset;
        b.block('steel', brass, 0, 0.002, s * (h + offset), length, 0.005, 0.04);
        b.block('steel', brass, s * (h + offset), 0.002, 0, 0.04, 0.005, length);
      }
      for (let j = -4; j <= 4; j++) {
        b.block('matte', rubber, j * 1.1, 0.002, s * edge, 0.015, 0.005, apron);
        b.block(accent, 0, j * 0.25, 0.008, s * (h + 0.24), 0.14, 0.01, 0.08);
      }
    }
    const Landing = b.finish();
    b.block('glass', 0, 0, 0.58, 0, span, 1.16, 0.08);
    b.rod('steel', silver, 0, 1.16, 0, 0.055, span, 0, halfTurn);
    b.block(accent, 0, 0, 1.1, 0, span, 0.024, 0.096);
    for (let i = -3; i <= 3; i++)
      b.block('steel', graphite, (i * (span - 0.15)) / 6, 0.58, 0, 0.075, 1.16, 0.12);
    const Balustrade = b.finish();
    const lift = kitLift(p.name);
    if (lift) {
      const models =
        lift.name === 'Vertical Access'
          ? verticalLiftModels(b)
          : cargoLiftModels(b, p.name === coldCargo);
      return { ...models, Landing, Balustrade };
    }
    const site = stationElevator(p.name);
    if (site) return { ...stationModels(shop, site.name), Landing, Balustrade };

    b.block('steel', graphite, 0, -0.15, 0, size - 0.22, 0.26, size - 0.22, 0.045);
    b.block('deck', industrial ? 0x586365 : 0x354854, 0, -0.025, 0, size - 0.2, 0.05, size - 0.2);
    if (industrial) {
      for (let i = -5; i <= 5; i++)
        b.block('steel', rubber, (i * size) / 12, 0.003, 0, 0.033, 0.007, size - 0.48);
    } else {
      b.ring('steel', brass, 0, 0.001, 0, h * 0.63, 0.016);
      b.ring(accent, 0, 0, 0.002, 0, h * 0.6, 0.009);
    }
    for (const s of sides) {
      b.block(accent, 0, 0, 0.006, s * (h - 0.16), size - 0.3, 0.01, 0.04);
      b.block(accent, 0, s * (h - 0.16), 0.006, 0, 0.04, 0.01, size - 0.3);
      for (const t of sides) {
        const x = s * (h - 0.21),
          z = t * (h - 0.21);
        const post = open ? 1.08 : 3.04;
        b.block('enamel', shell, x, post / 2, z, 0.22, post, 0.22, 0.04);
        b.block(accent, 0, x - s * 0.115, post / 2, z, 0.018, post - 0.35, 0.046);
        b.block('steel', trim, x, 0.24, z, 0.21, 0.47, 0.21);
      }
    }
    // The left side is always closed, including on adjacent-exit cars.
    b.block(
      panoramic ? 'glass' : 'enamel',
      shell,
      -h + 0.16,
      open ? 0.48 : 1.5,
      0,
      0.08,
      open ? 0.94 : 2.98,
      size - 0.36,
    );
    if (open) b.block('steel', graphite, -h + 0.16, 1.24, 0, 0.12, 0.97, 0.42, 0.025);
    for (const s of sides)
      b.block('steel', brass, -h + 0.25, 0.93, s * (h - 0.42), 0.16, 0.07, 0.07);
    b.rod('steel', brass, -h + 0.31, 0.93, 0, 0.042, size - 0.48, halfTurn);
    b.block('matte', rubber, -h + 0.24, 1.38, 0, 0.1, 0.64, 0.36, 0.035);
    for (let i = 0; i < (drive.platform.stops ?? 2); i++)
      b.rod('access', 0, -h + 0.3, 1.2 + i * 0.12, 0, 0.044, 0.03, 0, halfTurn);
    if (!open) {
      b.block(panoramic ? 'glass' : 'enamel', shell, 0, 3.06, 0, size - 0.25, 0.14, size - 0.25);
      for (const s of sides) {
        b.block('steel', trim, s * (h - 0.21), 2.99, 0, 0.2, 0.24, size - 0.2);
        b.block('lamp', 0, s * (h - 0.21), 2.86, 0, 0.16, 0.028, size - 0.48);
        b.block('enamel', shell, 0, 2.99, s * (h - 0.21), size - 0.38, 0.24, 0.2);
      }
      if (!industrial) b.ring('core', 0, 0, 2.95, 0, h * 0.59, 0.037);
    }
    const Cabin = b.finish();
    b.block('amber', 0, 0, 0, 0, 0.024, 0.055, 0.072);
    const Indicator = b.finish();

    for (const s of sides)
      for (const t of sides) {
        const x = s * (h + 0.12),
          z = t * (h + 0.12);
        b.block('steel', graphite, x, p.height / 2, z, 0.32, p.height, 0.32);
        b.rod('steel', silver, x - s * 0.17, p.height / 2, z, 0.052, p.height);
        b.block(accent, 0, x, p.height / 2, z + t * 0.17, 0.048, p.height, 0.035);
        for (let i = 0.36; i < p.height; i += 1.5)
          b.block('enamel', trim, x, i, z, 0.39, 0.13, 0.39);
      }
    const Guides = b.finish();

    b.block(
      panoramic ? 'glass' : 'steel',
      shell,
      0,
      portalHeight / 2,
      0,
      portalWidth,
      portalHeight,
      0.09,
    );
    for (const s of sides) {
      b.block('enamel', trim, s * 1.14, 1.25, 0, 0.12, 2.5, 0.13);
      b.block(accent, 0, s * 1.02, 1.25, 0, 0.035, 2.34, 0.11);
      b.block('steel', graphite, 0, 1.25 + 1.15 * s, 0, 2.4, 0.2, 0.15);
    }
    if (industrial)
      for (let i = 1; i < 10; i++) b.block('steel', rubber, 0, i / 4, 0, 2, 0.025, 0.108);
    b.block('amber', 0, 0, 0.12, 0, 2.26, 0.035, 0.16);
    const Shutter = b.finish();

    for (const s of sides) {
      b.block('glass', 0, s * h, height / 2, 0, 0.06, height, size);
      b.block(
        'glass',
        0,
        (s * (size + portalWidth)) / 4,
        height / 2,
        h,
        (size - portalWidth) / 2,
        height,
        0.06,
      );
      b.block('enamel', shell, 1.36 * s, 1.46, h + 0.07, 0.27, 2.92, 0.31, 0.052);
      b.block('guide', 0, 1.25 * s, 1.34, h + 0.235, 0.03, 2.57, 0.024);
      for (const y of [0.18, 3.4, height - 0.24]) {
        b.block('steel', trim, s * h, y, 0, 0.16, 0.11, size);
        if (s === 1) b.block('steel', trim, 0, y, -h, size, 0.11, 0.16);
      }
    }
    b.block('glass', 0, 0, height / 2, -h, size, height, 0.06);
    b.block(
      'glass',
      0,
      0,
      (height + portalHeight) / 2,
      h,
      portalWidth,
      height - portalHeight,
      0.06,
    );
    b.block('steel', brass, 0, -0.02, h, portalWidth, 0.045, 0.17);
    b.block('enamel', trim, 0, 2.94, h + 0.12, 3.03, 0.78, 0.21, 0.07);
    b.block('core', 0, 0, 2.545, h + 0.12, 2.32, 0.025, 0.16);
    b.block('steel', rubber, 1.38, 1.12, h + 0.23, 0.23, 0.54, 0.08);
    b.rod('access', 0, 1.38, 1.12, h + 0.285, 0.072, 0.044, halfTurn);
    const Enclosure = b.finish();

    b.block('steel', graphite, 0, 0.06, 0, size + 0.62, 0.22, size + 0.62, 0.07);
    for (const s of sides) {
      b.block('enamel', shell, s * h * 0.76, 0.48, 0, 0.58, 0.71, size - 0.42, 0.1);
      b.block('vent', 0, s * h * 0.76, 0.846, 0, 0.39, 0.028, size - 0.95);
      b.rod('steel', trim, s * 0.55, 0.49, 0, 0.46, 0.52, 0, halfTurn);
    }
    b.rod('steel', silver, 0, 0.49, 0, 0.165, size - 0.4, 0, halfTurn);
    return { Cabin, Indicator, Guides, Shutter, Landing, Balustrade, Enclosure, Drive: b.finish() };
  },
};
