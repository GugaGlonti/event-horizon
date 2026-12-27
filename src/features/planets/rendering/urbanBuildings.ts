import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Uint8BufferAttribute,
  Vector3,
} from 'three';
import {
  type BuildingPart,
  type BuildingTemplate,
  buildingParts,
} from '@/engine/planetary/buildingTemplates';
import { havenCity } from '@/engine/stations/haven';
import { heliosCity } from '@/engine/stations/helios';

export const urbanNames = {
  helios: 'Helios skyline',
  haven: 'Haven skyline',
  rime: 'Rime skyline',
} as const;
export type UrbanSite = keyof typeof urbanNames;
export function urbanSite(cityId: string): UrbanSite | undefined {
  if (cityId === heliosCity) return 'helios';
  if (cityId === havenCity) return 'haven';
  if (cityId === 'rime-regional-0') return 'rime';
}

type Pt = [number, number, number];
type Pair = [number, number];
const sides = [-1, 1];
const stone = 0xefe3c9,
  bronze = 0xb36a38,
  pearl = 0xfff4db,
  charcoal = 0x293848,
  oxide = 0xc85826,
  gold = 0xffb451,
  steel = 0x596a76,
  pool = 0x116360,
  snow = 0xeaf0ff;
export const skin = {
  cladding: 0,
  rooms: 1,
  lobby: 2,
  strip: 3,
  plant: 4,
  shutter: 5,
  collector: 6,
} as const;

// Work in one structural section at a time. Coordinates are fractions of its
// oriented box. Y runs from its underside (0) to its maximum roof height (1).
class Building {
  private xyz: number[] = [];
  private colors: number[] = [];
  private normals: number[] = [];
  private materials: number[] = [];
  private indices: number[] = [];
  private normal = new Vector3();
  private edge = new Vector3();
  private color = new Color();
  section: BuildingPart;
  readonly proxy: boolean;
  readonly site: UrbanSite;
  constructor(section: BuildingPart, site: UrbanSite, proxy: boolean) {
    this.section = section;
    this.site = site;
    this.proxy = proxy;
  }
  finish() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true));
    g.setAttribute('normal', new Int8BufferAttribute(this.normals, 3, true));
    g.setAttribute('skin', new Uint8BufferAttribute(this.materials, 1));
    g.setIndex(this.indices);
    return g;
  }
  face(points: Pt[], color: number, kind: number = skin.cladding) {
    const [a, b, c] = points;
    if (!a || !b || !c) return;
    const {
      size: [w, h, d],
      center: [cx, cy, cz],
    } = this.section;
    const n = this.normal
      .set((b[0] - a[0]) * w, (b[1] - a[1]) * h, (b[2] - a[2]) * d)
      .cross(this.edge.set((c[0] - a[0]) * w, (c[1] - a[1]) * h, (c[2] - a[2]) * d))
      .normalize();
    this.color.setHex(color);
    const offset = this.materials.length;
    for (const [x, y, z] of points) {
      this.xyz.push(cx + x * w, cy + (y - 0.5) * h, cz + z * d);
      this.normals.push(Math.round(127 * n.x), Math.round(127 * n.y), Math.round(127 * n.z));
      const ambient = (0.84 + 0.16 * y) * (0.88 + 0.12 * n.y);
      this.colors.push(
        Math.round(this.color.r * ambient * 255),
        Math.round(this.color.g * ambient * 255),
        Math.round(this.color.b * ambient * 255),
      );
      this.materials.push(kind);
    }
    for (let i = 2; i < points.length; i++) this.indices.push(offset, offset + i - 1, offset + i);
  }
  // Loft a convex plan with clipped or curved corners. Keep the same massing
  // at long range, reducing the arc count and omitting small fittings.
  volume(
    color: number,
    x: number,
    z: number,
    w: number,
    d: number,
    lo: number,
    hi: number,
    cut = 0,
    kind: number = skin.cladding,
    taper = 1,
  ) {
    const ring: Pair[] = [];
    const segments = cut === 0 ? 0 : this.proxy ? 1 : cut > 0.17 ? 4 : cut > 0.07 ? 2 : 1;
    for (let i = 0; i < 4; i++) {
      const u = i === 0 || i === 3 ? 0.5 - cut : cut - 0.5;
      const v = i < 2 ? 0.5 - cut : cut - 0.5;
      for (let j = 0; j <= segments; j++) {
        const a = Math.PI * 0.5 * (i + j / Math.max(1, segments));
        ring.push([w * (u + cut * Math.cos(a)), d * (v + cut * Math.sin(a))]);
      }
    }
    const base = ring.map<Pt>(([u, v]) => [x + u, lo, z + v]);
    const roof = ring.map<Pt>(([u, v]) => [x + u * taper, hi, z + v * taper]);
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const a = base[i],
        b = roof[i],
        c = roof[j],
        d = base[j];
      if (a && b && c && d) this.face([a, b, c, d], color, kind);
    }
    if (!this.proxy && lo > 0) this.face(base, color);
    this.face(
      roof.reverse(),
      color,
      kind === skin.collector || kind === skin.plant ? kind : skin.cladding,
    );
  }
}

function terrace(b: Building, y: number) {
  // A pair of fruit-tree planters flanks the skylight. Small clusters share
  // the building's transform, district residency, power and demolition ID.
  for (const s of sides) {
    b.volume(0x447744, s * 0.274, -0.018, 0.134, 0.516, y, y + 0.026, 0.092, skin.plant);
    if (b.proxy) continue;
    for (let j = -2; j <= 2; j++) {
      const x = s * (0.267 + 0.012 * Math.sin(j * 4)),
        z = j * 0.091;
      const r = 0.038 + 0.012 * Math.cos(j * 2.7),
        h = y + 0.06 + 0.017 * Math.sin(j * 1.94);
      b.volume(0x6a462a, x, z, 0.012, 0.012, y + 0.025, h);
      const tint = (j + s) % 3 === 0 ? 0xe46775 : j % 2 === 0 ? 0x33753d : 0x769439;
      b.volume(tint, x, z, 2 * r, 1.76 * r, h - 0.034, h + 0.017, 0.065, skin.plant, 0.61);
      b.volume(tint, x, z, 1.22 * r, 1.07 * r, h + 0.017, h + 0.032, 0.065, skin.plant, 0.36);
    }
  }
}

function arcade(b: Building, y: number) {
  const haven = b.site === 'haven';
  const base = haven ? pool : bronze;
  // Projecting shop awnings and a bank of recessed doors on both street faces.
  for (const s of sides) {
    const z = s * 0.443;
    b.volume(base, 0, z, 0.438, 0.087, 0, y * 0.749);
    b.volume(0x21404a, 0, s * 0.486, 0.36, 0.016, 0, y * 0.697, 0, skin.lobby);
    b.volume(
      haven ? oxide : bronze,
      0,
      s * 0.428,
      0.52,
      0.139,
      y * 0.75,
      y * 0.831,
      0.03,
      skin.cladding,
      0.84,
    );
    if (b.proxy) continue;
    b.volume(gold, 0, s * 0.492, 0.485, 0.012, y * 0.697, y * 0.755, 0, skin.strip);
    for (let i = -2; i <= 2; i++) b.volume(pearl, i * 0.089, s * 0.496, 0.006, 0.007, 0, y * 0.696);
    for (const side of sides) {
      for (const k of [0.288, 0.387]) {
        const x = side * k;
        b.volume(stone, x, s * 0.457, 0.036, 0.061, 0, y, 0.048);
        b.volume(bronze, x, s * 0.457, 0.046, 0.071, 0, 0.026);
        b.volume(base, x, s * 0.457, 0.048, 0.077, y - 0.024, y);
      }
    }
  }
}

function tower(b: Building, template: BuildingTemplate, foot: boolean, crown: boolean) {
  const haven = b.site === 'haven',
    tall = template === 'slab' || template === 'arcade' || template === 'setback';
  const radius = haven ? 0.266 : tall ? 0.048 : 0.122;
  // The arcade's shop occupies the shallow podium, beneath two taller wings.
  const entrance = foot ? (template === 'arcade' ? 0.315 : tall ? 0.143 : 0.224) : 0;
  const top = crown ? 0.879 : 1;
  const width = haven ? 0.931 : 0.922;
  b.volume(haven ? pearl : stone, 0, 0, width, width, entrance, top - 0.015, radius, skin.rooms);
  if (foot) {
    b.volume(charcoal, 0, 0, 0.877, 0.877, 0, entrance, 0.093, skin.lobby);
    b.volume(pearl, 0, 0, 1, 1, entrance - 0.009, entrance + 0.032, radius);
    arcade(b, entrance);
  }
  b.volume(haven ? pearl : stone, 0, 0, 0.99, 0.99, top - 0.026, top, radius);
  if (!b.proxy) {
    b.volume(bronze, 0, 0, 0.964, 0.964, top - 0.051, top - 0.03, radius);
    if (haven) {
      for (const t of [0.33, 0.663]) {
        const y = entrance + t * (top - entrance);
        b.volume(stone, 0, 0, 0.99, 0.99, y - 0.025, y + 0.016, radius);
        b.volume(pool, 0, 0, 0.966, 0.966, y - 0.037, y - 0.026, radius);
      }
    } else {
      for (const s of sides)
        for (const k of [-0.365, -0.178, 0.178, 0.365]) {
          b.volume(stone, k, s * 0.458, 0.039, 0.061, entrance, top - 0.026);
          b.volume(stone, s * 0.458, k, 0.061, 0.039, entrance, top - 0.026);
          b.volume(bronze, k, s * 0.489, 0.012, 0.013, entrance + 0.043, top - 0.092);
        }
    }
  }
  if (!crown) return;
  if (template === 'lowrise') {
    // Support the offset plant room above the west half of the terrace.
    b.volume(steel, -0.15, 0.1, 0.35, 0.4, top, 1, 0.067, skin.lobby);
    b.volume(pool, 0.226, 0, 0.302, 0.426, top, 0.938, 0.061, skin.collector);
    return;
  }
  b.volume(haven ? pool : bronze, 0, 0, 0.443, 0.387, top, 0.952, radius, skin.lobby);
  b.volume(pearl, 0, 0, 0.477, 0.418, 0.952, 0.981, radius);
  b.volume(haven ? pool : charcoal, 0, 0, 0.281, 0.245, 0.981, 1, 0.061, skin.collector);
  if (!tall || haven) terrace(b, top);
  else if (!b.proxy)
    for (const s of sides) {
      b.volume(stone, s * 0.326, 0, 0.078, 0.571, top, 0.932, 0.067);
      b.volume(bronze, s * 0.326, 0, 0.054, 0.507, 0.932, 0.947, 0.05);
      for (let i = -2; i <= 2; i++)
        b.volume(steel, s * 0.326, 0.091 * i, 0.059, 0.03, 0.947, 0.963);
    }
}

function insulated(b: Building, hangar: boolean, crown: boolean) {
  const shell = hangar ? oxide : 0x905738;
  b.volume(shell, 0, 0, 0.924, 0.866, 0, 0.836, 0.095, skin.rooms);
  b.volume(steel, 0, 0, 0.967, 0.92, 0, 0.073, 0.065);
  b.volume(oxide, 0, 0, 0.951, 0.879, 0.799, 0.898, 0.095, skin.cladding, 0.927);
  if (crown) {
    b.volume(snow, 0, 0, 0.892, 0.839, 0.891, 0.922, 0.127, skin.cladding, 0.924);
    b.volume(steel, -0.122, 0, 0.29, 0.238, 0.922, 0.976, 0.075);
    b.volume(snow, -0.122, 0, 0.31, 0.247, 0.976, 1, 0.075);
  } else {
    b.volume(b.site === 'rime' ? snow : pearl, 0, 0, 0.893, 0.839, 0.891, 1, 0.127);
    if (b.proxy && !hangar) return;
  }
  for (const s of sides) {
    b.volume(
      charcoal,
      0,
      s * 0.436,
      0.55,
      0.031,
      0.003,
      0.318,
      0,
      hangar ? skin.shutter : skin.lobby,
    );
    b.volume(oxide, 0, s * 0.451, 0.596, 0.084, 0.307, 0.363, 0.061);
    if (!b.proxy) {
      b.volume(gold, 0, s * 0.488, 0.515, 0.014, 0.283, 0.304, 0, skin.strip);
      for (const j of sides) b.volume(pearl, j * 0.292, s * 0.454, 0.041, 0.067, 0, 0.315);
      if (!crown) continue;
      b.volume(steel, 0.21, s * 0.247, 0.212, 0.102, 0.921, 0.953);
      for (let k = 0; k < 6; k++)
        b.volume(snow, 0.126 + k * 0.033, s * 0.247, 0.01, 0.095, 0.953, 0.968);
    }
  }
  if (b.proxy || (!crown && !hangar)) return;
  // The snow cap turns down over each end of the deep structural ribs.
  for (const x of [-0.416, -0.327, 0.327, 0.416]) {
    for (const s of sides) {
      b.volume(stone, x, s * 0.428, 0.063, 0.122, 0, 0.821);
      b.volume(stone, x, s * 0.384, 0.063, 0.184, 0.814, 0.927, 0.04, skin.cladding, 0.784);
      b.volume(oxide, x, s * 0.489, 0.028, 0.012, 0.325, 0.716);
      b.volume(gold, x, s * 0.489, 0.033, 0.016, 0.159, 0.217, 0, skin.strip);
    }
    b.volume(snow, x, 0, 0.065, 0.824, 0.919, 0.951, 0.044);
  }
  for (const s of sides)
    for (let i = -2; i <= 2; i++) {
      b.volume(charcoal, s * 0.465, i * 0.131, 0.037, 0.047, 0.061, 0.811);
      b.volume(oxide, s * 0.483, i * 0.131, 0.023, 0.039, 0.116, 0.807);
      b.volume(stone, s * 0.453, i * 0.131, 0.075, 0.05, 0.79, 0.904, 0, skin.cladding, 0.687);
    }
}

function utilities(b: Building, template: BuildingTemplate, foot: boolean) {
  const rime = b.site === 'rime',
    cream = rime ? snow : stone;
  if (foot) {
    b.volume(rime ? steel : cream, 0, 0, 0.944, 0.946, 0, 0.914, 0.135, skin.rooms);
    b.volume(cream, 0, 0, 1, 1, 0.881, 0.945, 0.124);
    b.volume(cream, 0, 0, 0.937, 0.937, 0.945, 1, 0.118, skin.cladding, 0.972);
    if (!b.proxy)
      for (const s of sides) {
        for (const j of [-3, -2, -1, 0, 1, 2, 3]) {
          b.volume(cream, j * 0.127, s * 0.458, 0.029, 0.075, 0, 0.871);
          b.volume(rime ? oxide : bronze, j * 0.127, s * 0.493, 0.018, 0.012, 0.121, 0.821);
        }
        b.volume(charcoal, s * 0.473, 0, 0.04, 0.371, 0, 0.464, 0, skin.shutter);
      }
    return;
  }
  const station = template === 'reactor';
  const radius = station ? 0.491 : 0.33;
  b.volume(
    rime ? oxide : steel,
    0,
    0,
    0.962,
    0.962,
    0,
    0.862,
    radius,
    station ? skin.rooms : skin.cladding,
    0.785,
  );
  b.volume(cream, 0, 0, 0.844, 0.844, 0.846, 0.931, radius);
  b.volume(charcoal, 0, 0, 0.676, 0.676, 0.931, 1, radius, skin.collector);
  if (!b.proxy)
    for (const y of [0.137, 0.683, 0.81]) {
      const w = 1 - 0.195 * y;
      b.volume(
        y > 0.8 ? gold : cream,
        0,
        0,
        w,
        w,
        y - 0.037,
        y,
        radius,
        y > 0.8 ? skin.strip : skin.cladding,
      );
    }
}

export function urbanGeometry(template: BuildingTemplate, site: UrbanSite, proxy: boolean) {
  const parts = buildingParts(template);
  const first = parts[0];
  if (!first) throw Error('Missing architectural envelope');
  const b = new Building(first, site, proxy);
  for (const [i, section] of parts.entries()) {
    b.section = section;
    const crown = section.center[1] + section.size[1] / 2 >= 0.499;
    if (template === 'industrial' || template === 'reactor') utilities(b, template, i === 0);
    else if (section.shape === 'roof') {
      b.volume(
        site === 'rime' ? snow : pearl,
        0,
        0,
        0.948,
        0.946,
        0,
        0.792,
        0.14,
        skin.cladding,
        0.851,
      );
      b.volume(steel, 0, 0, 0.787, 0.718, 0.784, 0.872, 0.083);
      b.volume(
        site === 'rime' ? snow : bronze,
        0,
        0,
        0.736,
        0.695,
        0.872,
        proxy ? 1 : 0.981,
        0.109,
      );
      if (!proxy)
        for (let k = -2; k <= 2; k++)
          b.volume(steel, k * 0.138, 0, 0.084, 0.524, 0.981, 1, 0.05, skin.collector);
    } else if (template === 'lowrise' && i === 1) {
      b.volume(steel, 0, 0, 0.955, 0.956, 0, 0.76, 0.083, skin.lobby);
      b.volume(pearl, 0, 0, 0.998, 0.998, 0.743, 1, 0.077);
    } else if (site === 'rime' || template === 'hangar') {
      if (i > 0) {
        b.volume(0x9b5633, 0, 0, 0.96, 0.96, 0, 0.934, 0.102, skin.rooms);
        b.volume(snow, 0, 0, 0.995, 0.995, 0.921, 1, 0.114);
        if (!proxy)
          for (const s of sides)
            for (const j of sides)
              b.volume(stone, s * 0.419, j * 0.457, 0.134, 0.072, 0.012, 0.932);
      } else insulated(b, template === 'hangar', crown);
    } else tower(b, template, i === 0, crown || template === 'lowrise');
  }
  return b.finish();
}
