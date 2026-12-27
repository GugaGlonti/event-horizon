import { CylinderGeometry, Group } from 'three';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { skywayDeck } from '@/engine/planetary/skyway';
import {
  transitSize as size,
  type TransitLine,
  transitLine,
} from '@/engine/planetary/urbanTransit';
import type { Fabricator } from '@/features/structures/fabrication';
import { transitPlatform } from '@/features/structures/kits/transit';
import {
  bronze,
  enamel,
  livery,
  rubber,
  sides,
  slate,
  snow,
  transitShop,
} from './urbanTransitParts';
import { upperGuideway } from './urbanTransitSkyway';

const edge = size.width / 2,
  far = edge + size.platformWidth,
  half = size.platformDepth / 2;
const gap = size.door / 2;

function railing(
  b: Fabricator,
  x: number,
  z: number,
  length: number,
  cross = false,
  spacing = 2.1,
) {
  const count = Math.ceil(length / spacing);
  for (let i = 0; i <= count; i++) {
    const off = (i * length) / count - length / 2;
    const px = x + (cross ? off : 0),
      pz = z + (cross ? 0 : off);
    b.block('steel', slate, px, 0.54, pz, 0.087, 1.08, 0.087);
    if (spacing < 3) b.block('steel', bronze, px, 0.091, pz, 0.152, 0.182, 0.152);
  }
  for (const h of [0.31, 0.64, 1.08]) {
    const r = h === 1.08 ? 0.079 : 0.042;
    b.block(
      'steel',
      h === 1.08 ? bronze : slate,
      x,
      h,
      z,
      cross ? length : r,
      r,
      cross ? r : length,
    );
  }
}

function ramp(b: Fabricator, height: number) {
  const h = height - size.pavement,
    w = size.rampWidth,
    d = size.rampLength;
  const mid = far + d * 0.5,
    slope = -Math.atan2(h, d),
    len = Math.hypot(d, h);
  // A solid tapered plinth follows the same incline as the support plane.
  const base = b.block('enamel', enamel, mid, -h / 2 - 0.24, 0, d, h + 0.46, w);
  const pos = base.getAttribute('position');
  for (let i = 0; i < pos.count; i++)
    if (pos.getY(i) > -1) pos.setY(i, -0.01 - (h * (pos.getX(i) - far)) / d);
  base.computeVertexNormals();
  b.block('deck', 0x6e625d, mid, -h / 2 - 0.044, 0, len, 0.08, w, 0, 0, slope);
  for (const s of sides) {
    const z = s * (w / 2 - 0.062);
    b.block('guide', 0, mid, -h / 2 + 0.011, z - s * 0.45, len, 0.019, 0.066, 0, 0, slope);
    for (const off of [0.095, 0.52, 1.085]) {
      b.block(
        'steel',
        off < 1 ? slate : bronze,
        mid,
        -h / 2 + off,
        z,
        len,
        0.088,
        0.087,
        0,
        0,
        slope,
      );
    }
    for (let i = 0; i <= 16; i++) {
      const x = far + (d * i) / 16,
        y = (-h * i) / 16;
      b.block('steel', slate, x, y + 0.55, z, 0.096, 1.1, 0.12);
      b.block('amber', 0, x, y + 0.82, z, 0.117, 0.086, 0.14);
    }
  }
  for (let i = 1; i < 20; i++)
    b.block(
      'steel',
      bronze,
      far + (d * i) / 20,
      (-h * i) / 20 + 0.013,
      0,
      0.042,
      0.016,
      w - 0.32,
      0,
      0,
      slope,
    );
}

function shelter(b: Fabricator, line: TransitLine) {
  const { paint, trim, roof } = livery(line.site);
  const elevation = line.y + (line.site === 'haven' ? 1.43 : 0.2);
  b.block(
    'enamel',
    enamel,
    (edge + far) / 2,
    -elevation / 2 - 0.135,
    0,
    far - edge,
    elevation - 0.27,
    2 * half,
  );
  b.block('steel', trim, (edge + far) / 2, -0.396, 0, far - edge + 0.03, 0.152, 2 * half + 0.017);
  for (const s of sides) {
    const len = half - gap;
    railing(b, edge + 0.11, s * (half + gap) * 0.5, len);
    if (line.ramp) {
      railing(b, far - 0.071, s * (half + size.rampWidth / 2) * 0.5, half - size.rampWidth / 2);
      railing(b, (edge + far) / 2, s * (half - 0.07), far - edge, true);
      for (let i = 0; i < 5; i++) {
        const x = edge + 0.925 + i * 1.537;
        b.block('steel', trim, x, -5.63, s * half, 1.366, 8.35, 0.071);
        b.block('amber', 0, x, -1.7, s * (half + 0.054), 0.941, 0.091, 0.068);
      }
    }
    // Passenger route across the joint of two standard 12 m platform panels.
    b.block('steel', rubber, 6.4, 0.011, s * 1.66, 7.99, 0.018, 0.154);
    b.block('guide', 0, 6.4, 0.024, s * 1.66, 7.99, 0.009, 0.057);
    b.block('enamel', trim, edge + 0.239, 1.735, s * (gap + 0.167), 0.431, 3.47, 0.31, 0.065);
    b.block('amber', 0, edge + 0.462, 1.62, s * (gap + 0.167), 0.032, 2.447, 0.066);
    b.block('steel', bronze, edge + 0.226, 0.313, s * (gap + 0.167), 0.463, 0.613, 0.339);
    // Cantilevered canopy on the guarded side, leaving the full boarding aisle open.
    for (const dz of [4.6, 8.6]) {
      const z = s * dz;
      b.block('enamel', trim, edge + 0.194, 1.684, z, 0.316, 3.368, 0.289);
      b.block('steel', bronze, edge + 0.287, 1.619, z, 0.272, 1.296, 0.21);
      b.block('enamel', roof, 3.481, 2.989, z, 2.35, 0.231, 0.281, 0.067, 0, 0.386);
      b.block('steel', trim, 5.51, 3.421, z, 6.085, 0.212, 0.257, 0.069);
      b.block('lamp', 0, 5.618, 3.303, z, 4.632, 0.041, 0.117);
    }
  }
  if (line.ramp) ramp(b, line.y);
  b.block('enamel', roof, 5.481, 3.685, 0, 6.184, 0.321, 18.212, 0.139);
  b.block('enamel', paint, 8.579, 3.665, 0, 0.128, 0.213, 18.073, 0.052);
  b.block('steel', trim, 5.541, 3.862, 0, 2.417, 0.148, 17.832, 0.051);
  for (let i = -5; i <= 5; i++) {
    b.block('steel', bronze, 5.51, 3.865, i * 1.577, 5.812, 0.053, 0.077);
    b.block('steel', trim, 5.538, 3.946, i * 1.577, 2.028, 0.051, 1.382);
  }
  b.block('steel', bronze, 2.754, 3.079, 0, 0.226, 0.766, 5.984, 0.1);
  b.block('enamel', trim, 2.872, 3.079, 0, 0.081, 0.701, 5.918, 0.037);
  b.block('lamp', 0, 2.814, 2.688, 0, 0.123, 0.036, 4.483);
  for (let i = -6; i <= 6; i++)
    b.block('enamel', paint, 3.148, 0.021, i * 0.219, 0.391, 0.024, 0.126);
}

function tracks(b: Fabricator, line: TransitLine) {
  const len = line.a - line.b + 12;
  if (line.site === 'haven') return;
  const raised = line.ramp,
    deck = raised ? -0.725 : -0.122;
  b.block('steel', slate, 0, deck - 0.159, 0, 4.788, 0.318, len);
  for (const s of sides) {
    const x = s * 1.444;
    b.block('steel', rubber, x, deck + 0.032, 0, 0.274, 0.064, len);
    b.block('steel', 0xc7b394, x, deck + 0.069, 0, 0.157, 0.068, len);
    b.block('steel', raised ? enamel : snow, s * 2.176, deck + 0.118, 0, 0.425, 0.287, len);
    b.block('guide', 0, s * 2.071, deck + 0.266, 0, 0.048, 0.012, len);
  }
  for (let i = 0; i < len; i += 1.46)
    b.block('steel', 0x674635, 0, deck + 0.017, i - len / 2, 3.651, 0.034, 0.226);
  if (raised) {
    b.block('enamel', enamel, 0, -1.309, 0, 4.799, 0.562, len);
    b.block('steel', bronze, 0, -1.285, 0, 4.815, 0.076, len);
    const bays = Math.ceil(len / 24);
    for (let i = 0; i < bays; i++) {
      const z = ((i + 0.5) / bays - 0.5) * len;
      b.add(new CylinderGeometry(0.771, 1.173, 7.772, 10), 'enamel', enamel, 0, -6.669, z);
      b.add(new CylinderGeometry(2.252, 0.759, 1.521, 10), 'enamel', enamel, 0, -2.14, z);
      b.rod('steel', bronze, 0, -2.923, z, 0.839, 0.157);
      b.rod('steel', slate, 0, -9.736, z, 1.424, 1.11);
    }
  } else {
    railing(b, -edge, 0, len, false, 4.25);
    railing(b, edge, 0, len - 12 - 2 * half, false, 4.25);
    for (const s of sides) railing(b, 0, (s * len) / 2, size.width, true);
  }
}

// No DOM, textures, or animation state in this path. The inspection worker
// traverses precisely these placements, including the production railings.
export function transitArchitecture(city: SettlementDefinition) {
  const root = new Group();
  root.name = 'lab:transit';
  const line = transitLine(city);
  if (!line) return root;
  const { builder, bake, finish } = transitShop(line.site);
  const place = (group: Group, owner: string, z: number) => {
    group.userData.owner = owner;
    group.position.set(line.x, line.y, z);
    root.add(group);
  };
  for (const [key, z] of [
    ['south', line.a],
    ['north', line.b],
  ] as const) {
    const plates = sides.map((s) => {
      const plate = transitPlatform(builder);
      plate.rotation.y = Math.PI / 2;
      plate.position.set(edge + size.platformWidth / 2, 0, (s * size.platformDepth) / 4);
      return plate;
    });
    place(bake(...plates), `urbanKit/16#${key}`, z);
    shelter(builder, line);
    place(bake(builder.finish()), `urban/Transit shelter#${key}`, z);
  }
  if (line.site !== 'haven') {
    tracks(builder, line);
    place(bake(builder.finish()), 'urban/Transit platform#route', (line.a + line.b) / 2);
  }
  if (line.site === 'helios') {
    upperGuideway(builder);
    const bridge = bake(builder.finish());
    bridge.userData.owner = 'urban/Transit skyway#express';
    bridge.position.set(0, skywayDeck, city.radius * 0.64);
    root.add(bridge);
  }
  finish();
  root.updateMatrixWorld();
  return root;
}
