import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const styles = ['Signature', 'Port Helios', 'Pelagos Haven', 'Solara Orbital'] as const;
export type Style = (typeof styles)[number];
export const lights = ['Daylight', 'Night', 'Emergency', 'Blackout'] as const;
export type Lighting = (typeof lights)[number];
export const parts = ['Frame', 'Deck', 'Glazing', 'Airlock', 'Ceiling', 'Seating'] as const;
export type Part = (typeof parts)[number];

export function canvasMap(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Could not create gallery texture');
  paint(ctx);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function paintShop(style: Style, light: Lighting, textures = true) {
  // Permanent kit inserts bake only geometry and vertex colour, including in workers.
  const map = textures ? canvasMap : () => null;
  const dark = light === 'Blackout';
  const alarm = light === 'Emergency';
  const grill = map(512, 512, (c) => {
    c.fillStyle = '#5e5a56';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 32; j++) {
        const x = i * 16 + 8,
          y = j * 16 + 8;
        c.fillStyle = '#a39380';
        c.beginPath();
        c.arc(x, y + 1.6, 5.1, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#100f0e';
        c.beginPath();
        c.arc(x, y, 5.2, 0, Math.PI * 2);
        c.fill();
      }
  });
  const sign = map(512, 128, (c) => {
    c.fillStyle = '#06222b';
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#ffe4b2';
    c.shadowColor = '#ff8400';
    c.shadowBlur = 14;
    c.font = 'bold 70px monospace';
    c.textAlign = 'center';
    c.fillText('GATE 01', 256, 88);
  });
  const metal = (roughness: number, metalness: number) =>
    new MeshStandardMaterial({ vertexColors: true, metalness, roughness });
  // The six lamp colours share one unlit batch per part.
  const emission = {
    amber: new Color(dark ? '#904321' : alarm ? '#ff3423' : '#ff8307'),
    lamp: new Color(dark ? '#392f29' : alarm ? '#ff4132' : '#ffebc1'),
    core: new Color(dark ? '#ff9b36' : alarm ? '#ff9473' : '#fffad9'),
    guide: new Color(alarm ? '#ff7052' : '#57efff'),
    white: new Color(alarm ? '#ffe9c2' : '#eaffff'),
    access: new Color('#51ff8a'),
  };
  const glass = new MeshStandardMaterial({
    color: '#86c8df',
    transparent: true,
    opacity: 0.145,
    side: DoubleSide,
    depthWrite: false,
    roughness: 0.13,
    metalness: 0.48,
  });
  glass.forceSinglePass = true;
  const materials = {
    enamel: metal(0.215, 0.19),
    steel: metal(0.34, 0.72),
    deck: metal(0.43, 0.64),
    matte: metal(0.47, 0.04),
    glass,
    vent: new MeshStandardMaterial({ map: grill, roughness: 0.51, metalness: 0.38 }),
    sign: new MeshBasicMaterial({
      map: sign,
      color: dark ? '#555555' : '#ffffff',
      toneMapped: false,
    }),
    lampBatch: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    shadow: new MeshBasicMaterial({
      map: map(128, 128, (c) => {
        const fade = c.createRadialGradient(64, 64, 5, 64, 64, 64);
        fade.addColorStop(0, '#000b');
        fade.addColorStop(0.58, '#0006');
        fade.addColorStop(1, '#0000');
        c.fillStyle = fade;
        c.fillRect(0, 0, 128, 128);
      }),
      transparent: true,
      depthWrite: false,
    }),
  };
  // Some station builders own complete batches, including their sign atlases.
  const extraMaterials = new Set<Material>();
  const external = new Map<Group, () => void>();
  return {
    external,
    ownMaterial<T extends Material>(material: T) {
      extraMaterials.add(material);
      return material;
    },
    materials,
    emission,
    style,
    light,
    trim: style === 'Port Helios' ? 0xd8630b : style === 'Solara Orbital' ? 0x202536 : 0x075055,
    dispose() {
      for (const release of external.values()) release();
      external.clear();
      for (const m of extraMaterials) m.dispose();
      extraMaterials.clear();
      for (const m of Object.values(materials)) {
        m.map?.dispose();
        m.dispose();
      }
    },
  };
}
export type Shop = ReturnType<typeof paintShop>;
type Batch = keyof Shop['materials'];
export const surface = {
  generic: 0,
  arch: 1,
  door: 2,
  panel: 3,
  seat: 4,
  ceiling: 5,
  window: 6,
} as const;
type Finish = Exclude<Batch, 'lampBatch'> | keyof Shop['emission'];
function isLamp(shop: Shop, finish: Finish): finish is keyof Shop['emission'] {
  return Object.hasOwn(shop.emission, finish);
}
export const ivory = 0xe9dbcf,
  graphite = 0x44434a,
  silver = 0xaea49a,
  rubber = 0x141519,
  brass = 0xd59649,
  petrol = 0x09464d;
export const sides = [-1, 1];
export const halfTurn = Math.PI / 2;

// One draw per finish per reusable part. Bake tint and local transforms into the part once.
export class Fabricator {
  private batches = new Map<Batch, BufferGeometry[]>();
  readonly shop: Shop;
  constructor(shop: Shop) {
    this.shop = shop;
  }
  add(source: BufferGeometry, finish: Finish, tint: number, x: number, y: number, z: number) {
    const g = source.index ? source.toNonIndexed() : source;
    if (g !== source) source.dispose();
    const n = g.getAttribute('position').count;
    const rgb = new Float32Array(3 * n);
    const lamp = isLamp(this.shop, finish);
    const key: Batch = lamp ? 'lampBatch' : finish;
    const c = lamp ? this.shop.emission[finish] : new Color(tint);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new BufferAttribute(rgb, 3));
    g.translate(x, y, z);
    const batch = this.batches.get(key) ?? [];
    batch.push(g);
    this.batches.set(key, batch);
    return g;
  }
  block(
    f: Finish,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    rx = 0,
    rz = 0,
  ) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d);
    return this.add(g.rotateX(rx).rotateZ(rz), f, c, x, y, z);
  }
  rod(f: Finish, c: number, x: number, y: number, z: number, r: number, h: number, rx = 0, rz = 0) {
    this.add(new CylinderGeometry(r, r, h, 12).rotateX(rx).rotateZ(rz), f, c, x, y, z);
  }
  ring(f: Finish, c: number, x: number, y: number, z: number, r: number, t: number) {
    this.add(new TorusGeometry(r, t, 8, 64).rotateX(halfTurn), f, c, x, y, z);
  }
  leaf(x: number, y: number, z: number, c: number, angle: number, tilt: number, length: number) {
    this.add(
      new SphereGeometry(1, 5, 3)
        .scale(length * 0.36, length, 0.015)
        .rotateX(tilt)
        .rotateY(angle),
      'matte',
      c,
      x,
      y,
      z,
    );
  }
  // Continuous U section, measured from the walking surface.
  arch(
    f: Finish,
    c: number,
    w: number,
    h: number,
    r: number,
    band: number,
    z: number,
    d: number,
    bevel = 0.009,
    bottom = 0,
  ) {
    const s = new Shape(),
      x = w / 2,
      a = x - r,
      b = h - r;
    s.moveTo(-x, bottom);
    s.lineTo(-x, b);
    s.absarc(-a, b, r, Math.PI, halfTurn, true);
    s.lineTo(a, h);
    s.absarc(a, b, r, halfTurn, 0, true);
    s.lineTo(x, bottom);
    s.lineTo(x - band, bottom);
    s.lineTo(x - band, b);
    s.absarc(a, b, r - band, 0, halfTurn, false);
    s.lineTo(-a, h - band);
    s.absarc(-a, b, r - band, halfTurn, Math.PI, false);
    s.lineTo(-x + band, bottom);
    s.closePath();
    this.add(
      new ExtrudeGeometry(s, {
        depth: d,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        bevelEnabled: bevel > 0,
        curveSegments: 7,
      }),
      f,
      c,
      0,
      0,
      z - d / 2,
    );
  }
  finish(profile: keyof typeof surface = 'generic') {
    const group = new Group();
    for (const [key, batch] of this.batches) {
      const geometry = mergeGeometries(batch);
      for (const g of batch) g.dispose();
      if (this.shop.materials[key] instanceof MeshStandardMaterial) {
        const tags = new Uint8Array(geometry.getAttribute('position').count);
        geometry.setAttribute('profile', new BufferAttribute(tags.fill(surface[profile]), 1));
      }
      group.add(new Mesh(geometry, this.shop.materials[key]));
    }
    this.batches.clear();
    return group;
  }
}

// The lift's low-power sill markers and buttons stay visible on reserve power.
// Keep other kits in the same assembly on their own lighting circuits.
export function liftFabricator(shop: Shop) {
  if (shop.light !== 'Blackout') return new Fabricator(shop);
  return new Fabricator({
    ...shop,
    emission: {
      ...shop.emission,
      core: new Color('#764431'),
      guide: new Color('#23646e'),
      white: new Color('#586165'),
      access: new Color('#24693d'),
    },
  });
}
