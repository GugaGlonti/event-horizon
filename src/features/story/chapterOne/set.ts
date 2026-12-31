import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { roles, vehicles } from '@/engine/fleet/story/chapterOne/bindings';
import { trunks } from '@/engine/fleet/story/chapterOne/combat';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { clipFor } from '@/features/characters/studyClip';

export const models = [
  roles.player,
  roles.traitor,
  roles.digger,
  roles.survivor,
  ...Object.values(vehicles),
];
export const ice = 0x9bdfff,
  lamp = 0xffaf42,
  iron = 0x293443,
  coal = 0x0c131d,
  blood = 0x6d1116;
export const pi = Math.PI;
export const unit = (t: number) => Math.max(0, Math.min(1, t));
export function place<TObj extends T.Object3D>(
  o: TObj,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  roll = 0,
  pitch = 0,
) {
  o.visible = true;
  o.position.set(x, y, z);
  o.rotation.set(pitch, yaw, roll, 'YXZ');
  return o;
}
function group(parent: T.Object3D) {
  const g = new T.Group();
  parent.add(g);
  return g;
}

class Actor {
  private mixer: T.AnimationMixer;
  private active?: T.AnimationAction;
  private asset: LoadedProductionAsset;
  body: T.Object3D;
  jaw: T.Object3D;
  constructor(parent: T.Object3D, asset: LoadedProductionAsset) {
    this.body = clone(asset.gltf.scene);
    this.jaw = this.body.getObjectByName('Jaw') ?? this.body;
    this.body.traverse((o) => {
      if (o instanceof T.SkinnedMesh) o.frustumCulled = false;
    });
    parent.add(this.body);
    this.mixer = new T.AnimationMixer(this.body);
    this.asset = asset;
  }
  play(time: number, clip = 'Idle') {
    if (this.active?.getClip().name !== clip) {
      this.active?.stop();
      const action = clipFor(this.asset, clip);
      if (!action) throw new Error(`Missing performance ${clip}`);
      this.active = this.mixer.clipAction(action).play();
    }
    this.mixer.setTime(time);
    return this.body;
  }
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.body);
    this.body.traverse((o) => {
      if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
    });
  }
}

export class SetPieces {
  root = new T.Group();
  forest = group(this.root);
  grave = group(this.root);
  cabin = group(this.root);
  sky = group(this.root);
  stars = group(this.root);
  props = group(this.root);
  ambient = new T.HemisphereLight(0xcde6ff, 0x69769c, 1);
  sun = new T.DirectionalLight(0xffedcd, 2.1);
  key = new T.PointLight(lamp, 10, 9);
  flare = new T.PointLight(0xff7320, 0, 14);
  fog = new T.FogExp2(0x688798, 0.036);
  private owned = new Set<{ dispose: () => void }>();
  private finishes = new Map<number, T.Material>();
  private cube = this.own(new T.BoxGeometry());
  private sphere = this.own(new T.SphereGeometry(1, 18, 12));
  private taper = this.own(new T.CylinderGeometry(0.56, 1, 1, 10));
  private own<R extends { dispose: () => void }>(r: R) {
    this.owned.add(r);
    return r;
  }
  private finish(color: number, lit = false) {
    const id = lit ? -color : color;
    let m = this.finishes.get(id);
    if (!m) {
      m = this.own(
        lit
          ? new T.MeshBasicMaterial({ color, toneMapped: false })
          : new T.MeshStandardMaterial({ color, roughness: 0.72 }),
      );
      this.finishes.set(id, m);
    }
    return m;
  }
  box(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    lit = false,
    shape: T.BufferGeometry = this.cube,
  ) {
    const m = new T.Mesh(shape, this.finish(color, lit));
    m.scale.set(w, h, d);
    parent.add(m);
    return place(m, x, y, z);
  }
  ball(
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    lit = false,
  ) {
    return this.box(p, x, y, z, w, h, d, color, lit, this.sphere);
  }
  private vehicle(asset: LoadedProductionAsset, lod = 0) {
    const model = asset.gltf.scene.clone();
    for (const l of asset.entry.lods) {
      const o = model.getObjectByName(l.node);
      if (o) o.visible = l.node === `LOD${lod}`;
    }
    this.props.add(model);
    return model;
  }
  dog: Actor;
  other: Actor;
  bear: Actor;
  friend: Actor;
  mule: T.Group;
  capital: T.Group;
  fighters: T.Group[];
  kl = group(this.props);
  boss = group(this.props);
  guards = Array.from({ length: 4 }, () => group(this.props));
  marks = [-0.12, 0.13].map((x) =>
    this.ball(this.kl, x, 1.56 + x, -0.21, 0.06, 0.053, 0.025, 0xff621c, true),
  );
  pistol = group(this.props);
  stain = group(this.props);
  ribs = group(this.grave);
  lid = group(this.grave);
  door = group(this.cabin);
  chair = group(this.cabin);
  packet = group(this.props);
  pool = this.ball(this.props, 0, 0, 0, 1, 0.01, 1, blood);
  cargo = Array.from({ length: 5 }, () => group(this.props));
  drive = group(this.props);
  damaged = group(this.props);
  shards = Array.from({ length: 14 }, (_, i) =>
    this.box(this.props, 0, 0, 0, 0.16 + (i % 3) * 0.14, 0.24, 0.89, iron),
  );
  rain = group(this.forest);
  private separateDrives() {
    // Split only this chapter's LOD. Retain the leased materials and leave the fleet GLB intact.
    this.mule.updateMatrixWorld(true);
    const lod = this.mule.getObjectByName('LOD0');
    if (!lod) throw Error('Missing Mule shell');
    const center = new T.Vector3(),
      v = new T.Vector3();
    lod.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const geo: T.BufferGeometry = mesh.geometry;
      const pos = geo.getAttribute('position'),
        index = geo.index;
      const shell: number[] = [],
        right: number[] = [];
      for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
        center.setScalar(0);
        for (let j = 0; j < 3; j++) {
          v.fromBufferAttribute(pos, index?.getX(i + j) ?? i + j);
          center.add(v);
        }
        center.multiplyScalar(1 / 3).applyMatrix4(mesh.matrixWorld);
        const nacelle = Math.abs(center.x) > 1.48 && center.z > -0.88;
        if (nacelle && center.x < 0) continue;
        const triangles = nacelle ? right : shell;
        for (let j = 0; j < 3; j++) triangles.push(index?.getX(i + j) ?? i + j);
      }
      for (const triangles of [shell, right]) {
        if (!triangles.length) continue;
        const part = this.own(geo.clone());
        part.setIndex(triangles);
        part.applyMatrix4(mesh.matrixWorld);
        if (triangles === right) part.translate(-2.23, 0.03, -1.37);
        const parent = triangles === right ? this.drive : this.damaged;
        parent.add(new T.Mesh(part, mesh.material));
      }
    });
    this.damaged.scale.setScalar(3);
    this.drive.scale.setScalar(3);
  }
  private halo = this.own(
    new T.SpriteMaterial({
      map: this.radial(),
      color: 0xff9f3a,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  private radial() {
    const pixels = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < 4096; i++) {
      const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
      pixels.set([255, 255, 255, 255 * unit(1 - r) ** 2], i * 4);
    }
    const texture = this.own(new T.DataTexture(pixels, 64, 64));
    texture.needsUpdate = true;
    return texture;
  }
  private explosion() {
    const g = group(this.props);
    const flash = new T.Sprite(this.halo);
    flash.scale.setScalar(5);
    g.add(flash);
    this.ball(g, 0, 0, 0, 0.33, 0.31, 0.33, 0xffefb9, true);
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.39;
      this.box(
        g,
        Math.sin(angle) * 0.68,
        Math.cos(angle) * 0.68,
        0,
        0.029,
        0.4,
        0.031,
        0xffbc58,
        true,
      ).rotation.z = -angle;
    }
    return g;
  }
  blast = this.explosion();
  bursts = Array.from({ length: 10 }, () => this.explosion());
  shadows: { source: T.Object3D; shadow: T.Mesh }[] = [];
  spade = group(this.props);
  ramp = group(this.props);
  trail = group(this.props);
  bandage = group(this.props);
  cockpit = group(this.props);
  smoke = Array.from({ length: 12 }, () => this.ball(this.props, 0, 0, 0, 1, 1, 1, iron));
  beam = this.box(this.props, 0, 0, 0, 0.03, 0.03, 1, 0xffbd66, true);
  fire = this.box(this.props, 0, 0, 0, 0.03, 0.03, 1, 0xff4130, true);
  sight = group(this.props);
  dish = group(this.props);
  scars = Array.from({ length: 18 }, (_, i) =>
    this.ball(
      this.dish,
      Math.sin(i * 2.39) * (8 + i),
      Math.cos(i * 2.39) * (8 + i),
      -5,
      2,
      2,
      2,
      0xff7623,
      true,
    ),
  );
  private trees: T.InstancedMesh[] = [];
  trench = group(this.forest);
  setCrashSite(wreck: boolean) {
    this.trench.visible = wreck;
    // The five collidable trees lining the escape route don't belong in the impact trench.
    for (const [tier, batch] of this.trees.entries()) {
      batch.count = batch.instanceMatrix.count - (wreck ? trunks.length * (tier ? 5 : 1) : 0);
    }
  }
  snow: T.Points;
  planet: T.Mesh;
  moon: T.Mesh;
  constructor(assets: LoadedProductionAsset[]) {
    const get = (id: string) => {
      const a = assets.find((a) => a.entry.id === id);
      if (!a) throw Error(`Missing ${id}`);
      return a;
    };
    this.dog = new Actor(this.props, get(roles.player));
    this.other = new Actor(this.props, get(roles.traitor));
    this.bear = new Actor(this.props, get(roles.survivor));
    this.friend = new Actor(this.props, get(roles.digger));
    this.mule = this.vehicle(get(vehicles.shuttle));
    this.capital = this.vehicle(get(vehicles.capital));
    this.fighters = Array.from({ length: 10 }, () => this.vehicle(get(vehicles.fighter), 1));
    this.root.add(this.sun, this.ambient, this.key, this.flare);
    this.sun.position.set(-5, 6, -6);
    this.separateDrives();
    this.mule.scale.setScalar(3);
    this.capital.scale.setScalar(4);
    const shadowMaterial = this.own(
      new T.MeshBasicMaterial({
        map: this.halo.map,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        color: 0x101521,
      }),
    );
    const disk = this.own(new T.PlaneGeometry(1, 1));
    for (const source of [
      this.dog.body,
      this.other.body,
      this.bear.body,
      this.friend.body,
      this.kl,
      this.boss,
      ...this.guards,
    ]) {
      const shadow = new T.Mesh(disk, shadowMaterial);
      shadow.rotation.x = -pi / 2;
      shadow.scale.set(2, 2.4, 1);
      this.root.add(shadow);
      this.shadows.push({ shadow, source });
    }
    this.box(this.spade, 0, 0.8, 0, 0.045, 1.51, 0.045, 0x52371e);
    this.box(this.spade, 0, 0.13, 0, 0.28, 0.33, 0.055, iron);
    this.box(this.ramp, 0, 0, 0, 4, 0.21, 5, iron);
    for (const s of [-1, 1]) {
      this.box(this.ramp, s * 1.76, 0.17, 0, 0.09, 0.08, 4.9, lamp, true);
      this.box(this.cockpit, s * 0.63, 0.9, 0, 0.18, 1.04, 0.98, iron);
      this.box(this.cockpit, s * 0.58, 1.37, 0, 0.16, 0.29, 0.93, coal);
    }
    this.ball(this.bandage, 0, 0, 0, 0.24, 0.18, 0.25, 0xe5d6b7);
    this.ball(this.bandage, -0.13, 0, -0.078, 0.14, 0.12, 0.19, blood);
    for (let i = 0; i < 32; i++) {
      this.box(
        this.trail,
        Math.sin(i * 9) * 3,
        Math.cos(i * 9) * 3,
        -6,
        0.021,
        0.021,
        13,
        ice,
        true,
      );
    }
    this.woods();
    this.casket();
    this.deck();
    this.cast();
    this.snow = this.dust(this.forest, 2200, 23, 0.043, 0xe5f6ff);
    this.dust(this.stars, 3600, 2400, 2.25, 0xe5efff);
    this.planet = this.globe(1800, false);
    this.moon = this.globe(225, true);
    this.ball(this.packet, 0, 0, 0, 0.17, 0.082, 0.1, 0xc3aa82);
    this.ball(this.packet, 0, 0.046, 0, 0.127, 0.072, 0.076, 0x030605);
    const drops = [];
    for (let i = 0; i < 2000; i++) {
      const x = Math.sin(9.71 * i) * 9,
        y = Math.sin(i * 12.98) * 9,
        z = Math.cos(57.32 * i) * 9;
      drops.push(x, y, z, x + 0.042, y - 0.38, z);
    }
    const rain = this.own(new T.BufferGeometry());
    rain.setAttribute('position', new T.Float32BufferAttribute(drops, 3));
    this.rain.add(
      new T.LineSegments(
        rain,
        this.own(
          new T.LineBasicMaterial({
            color: 0xafcfef,
            opacity: 0.35,
            transparent: true,
            depthWrite: false,
          }),
        ),
      ),
    );
    for (const s of [-1, 1]) {
      this.box(this.sight, s * 0.019, 0, 0, 0.012, 0.0015, 0.001, ice, true);
      this.box(this.sight, 0, s * 0.019, 0, 0.0015, 0.012, 0.001, ice, true);
      this.box(this.dish, s * 38, 0, 0, 12, 105, 6, iron);
    }
    this.ball(this.dish, 0, 0, 0, 37, 37, 4, 0x20343e);
    this.ball(this.dish, 0, 0, -4, 7, 7, 4, lamp, true);
    this.box(this.dish, 0, 0, -4, 66, 2, 2, lamp, true);
    this.box(this.dish, 0, 0, -4, 2, 66, 2, lamp, true);
  }
  private globe(radius: number, grey: boolean) {
    const geo = this.own(new T.SphereGeometry(radius, 96, 56));
    const w = 768,
      h = 384,
      data = new Uint8Array(w * h * 4);
    const c = new T.Color(),
      cloud = new T.Color(0xe4f6ff),
      land = new T.Color(0x688888);
    for (let i = 0; i < w * h; i++) {
      const lon = ((i % w) * 2 * pi) / w,
        lat = (Math.floor(i / w) / h - 0.5) * pi;
      const x = Math.sin(lon) * Math.cos(lat),
        y = Math.sin(lat),
        z = Math.cos(lon) * Math.cos(lat);
      const n =
        Math.sin(6 * x + 2 * Math.cos(8 * y)) +
        Math.sin(7 * z + 5 * y) +
        0.35 * Math.cos(24 * y + 16 * x);
      const swirl =
        Math.sin(32 * y + 7 * n) + Math.sin(61 * z + 4 * n) + 0.55 * Math.cos(187 * y + 58 * x + n);
      c.setHex(grey ? 0xb5b3aa : 0x0e4368);
      if (!grey)
        c.lerp(land, unit((n + 0.12 * swirl - 1) * 6)).lerp(
          cloud,
          unit(0.4 * swirl + 0.29 + Math.abs(y) ** 8) * 0.89,
        );
      c.multiplyScalar(0.92 + n * 0.05 + swirl * 0.05).convertLinearToSRGB();
      data.set([c.r * 255, c.g * 255, c.b * 255, 255], i * 4);
    }
    const map = this.own(new T.DataTexture(data, w, h));
    map.colorSpace = T.SRGBColorSpace;
    map.magFilter = map.minFilter = T.LinearFilter;
    map.needsUpdate = true;
    const m = new T.Mesh(geo, this.own(new T.MeshStandardMaterial({ map })));
    this.sky.add(m);
    return m;
  }
  private dust(p: T.Group, count: number, d: number, size: number, color: number) {
    const points = [];
    for (let i = 0; i < count * 3; i++)
      points.push(d * Math.sin((i + 1) * 812.6) * Math.cos(i * 82.17));
    const geo = this.own(new T.BufferGeometry());
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    const cloud = new T.Points(
      geo,
      this.own(
        new T.PointsMaterial({ color, size, transparent: true, opacity: 0.8, depthWrite: false }),
      ),
    );
    p.add(cloud);
    return cloud;
  }
  private woods() {
    this.box(this.forest, 0, -0.55, -25, 220, 1.1, 220, 0xadc2d5);
    const bark = this.own(new T.CylinderGeometry(0.15, 0.43, 1, 8));
    const pine = this.own(new T.ConeGeometry(1, 1, 32, 2, true));
    const vertices = pine.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const r = 0.93 + 0.18 * Math.cos(13.52 * (i % 33));
      vertices.setXYZ(
        i,
        vertices.getX(i) * r,
        vertices.getY(i) - 0.12 * Math.sin(5.22 * (i % 33)),
        vertices.getZ(i) * r,
      );
    }
    pine.computeVertexNormals();
    const temp = new T.Object3D();
    const trees: Array<[number, number]> = [];
    for (let i = 0; i < 580; i++) {
      const x = Math.sin(456.8 * i) * 42,
        z = Math.cos(i * 18.57) * 63 - 26;
      if (Math.abs(x) > 5 + (z < -44 ? 6 : 0) || z > 14) trees.push([x, z]);
    }
    for (const [x, z] of trunks) trees.push([x, z]);
    for (let j = 0; j < 3; j++) {
      const batch = this.own(
        new T.InstancedMesh(
          j === 0 ? bark : pine,
          this.finish(j === 0 ? 0x382e2a : j === 1 ? 0x132d35 : 0xbad1df),
          trees.length * (j ? 5 : 1),
        ),
      );
      let k = 0;
      for (const [x, z] of trees) {
        const h = 12 + 5 * Math.sin(x * 67 + z);
        for (let l = 0; l < (j ? 5 : 1); l++) {
          const r = h * (0.17 - 0.022 * l) * (j === 2 ? 0.86 : 1);
          temp.position.set(x, j ? h * (0.36 + l * 0.14) + (j === 2 ? 0.28 : 0) : h * 0.48, z);
          temp.rotation.set(0.02 * Math.sin(z), x + l, 0.035 * Math.cos(x));
          if (j) temp.scale.set(r, h * 0.32, r);
          else temp.scale.set(1, h, 1);
          temp.updateMatrix();
          batch.setMatrixAt(k++, temp.matrix);
        }
      }
      this.trees.push(batch);
      this.forest.add(batch);
    }
    for (let i = 0; i < 26; i++) {
      const z = -i * 2.2;
      for (const s of [-1, 1])
        this.ball(
          this.forest,
          s * (5.2 + Math.sin(i * 7)),
          0,
          z,
          2,
          0.24 + 0.19 * Math.cos(i),
          2.7,
          0xabc4d8,
        );
      this.box(this.trench, Math.sin(i) * 0.45, 0.013, z, 8, 0.06, 2.4, 0x302724);
      this.box(this.trench, (i % 2 ? 1 : -1) * 4, 0.16, z, 1.2, 0.7, 2.6, 0x523d2d).rotation.z = i;
    }
  }
  private casket() {
    const wood = 0x67432a;
    this.box(this.grave, 0, 0.016, 0, 1.15, 0.1, 2.25, 0x35261c);
    for (const s of [-1, 1]) {
      this.box(this.grave, s * 0.55, 0.36, 0, 0.08, 0.72, 2.3, wood);
      this.box(this.grave, 0, 0.36, s * 1.1, 1.1, 0.72, 0.08, wood);
    }
    for (let i = 0; i < 8; i++) {
      this.box(this.lid, (i - 3.5) * 0.148, 0.745, 0, 0.148, 0.065, 2.34, i % 2 ? wood : 0x533820);
      const rib = this.box(this.ribs, 0, 0.17, 0.03 * i, 0.14 + i * 0.017, 0.04, 0.018, 0xd1bc92);
      rib.rotation.x = i * 0.07;
    }
    this.ball(this.ribs, 0, 0.17, -0.22, 0.13, 0.125, 0.18, 0xe0d5bb);
    for (const s of [-1, 1]) {
      this.ball(this.ribs, s * 0.07, 0.268, -0.236, 0.041, 0.03, 0.056, coal);
      this.box(this.ribs, s * 0.11, 0.12, 0.37, 0.036, 0.03, 0.31, 0xc4b291).rotation.y = s * 0.44;
    }
    this.box(this.ribs, 0, 0.155, 0.14, 0.032, 0.05, 0.69, 0xbfa882);
    for (const x of [-3.6, 3.8]) {
      this.box(this.grave, x, 0.09, -2, 1.2, 0.19, 2.4, 0x252327);
      this.box(this.grave, x, 0.44, -3, 0.5, 0.88, 0.13, 0x50443e);
    }
    this.box(this.grave, 1, 0.29, 0.88, 0.18, 0.39, 0.18, lamp, true);
  }
  private deck() {
    const c = this.cabin;
    this.box(c, 0, -0.1, -3, 5, 0.2, 16, iron);
    this.box(c, 0, 3.2, -3, 5, 0.2, 16, iron);
    for (const s of [-1, 1]) {
      this.box(c, 2.48 * s, 1.5, -3, 0.12, 3, 16, coal);
      this.box(c, 1.32 * s, 0.008, -3, 0.05, 0.01, 16, lamp, true);
      for (let z = -10; z < 5; z += 2) {
        this.box(c, 2.25 * s, 1.5, z, 0.26, 3, 0.32, iron);
        this.box(c, 2 * s, 2.71, z, 0.28, 1, 0.34, iron).rotation.z = 0.62 * s;
        this.box(c, 1.8 * s, 2.92, z, 0.27, 0.12, 1.6, ice, true);
        this.box(c, 2.05 * s, 0.52, z, 0.31, 0.08, 0.44, lamp, true);
        this.box(c, s, 0, z, 1.94, 0.014, 0.028, coal);
      }
      this.box(this.door, s * 1.23, 1.55, 4.76, 2.5, 3.1, 0.24, iron);
      this.box(this.door, s * 0.08, 1.55, 4.6, 0.06, 2.6, 0.08, lamp, true);
      this.box(this.chair, s * 0.66, 0.5, 0, 0.19, 0.94, 1.3, iron);
      this.box(this.chair, s * 0.8, 0.97, -1, 0.26, 0.26, 2.8, coal);
      this.box(this.chair, s * 0.8, 1.08, -1, 0.1, 0.07, 2.9, ice, true);
    }
    this.box(this.chair, 0, 0.2, 0, 1.3, 0.4, 1, coal);
    this.box(c, 0, 0.36, -10.65, 5, 0.7, 0.67, iron);
    this.box(c, 0, 0.85, -10.3, 2, 0.38, 0.28, 0x19526b, true);
    this.box(c, 1.96, 1.34, 3, 0.24, 0.31, 0.38, 0xff4217, true);
    for (const g of this.cargo) {
      this.box(g, 0, 0, 0, 0.64, 0.48, 0.56, iron);
      for (const s of [-1, 1]) this.box(g, 0.2 * s, 0, 0, 0.07, 0.5, 0.57, 0xba782a);
    }
  }
  private cast() {
    this.box(this.pistol, 0, 0, 0, 0.081, 0.086, 0.36, iron);
    this.box(this.pistol, 0, -0.06, 0.1, 0.06, 0.16, 0.07, coal);
    for (const s of [-1, 1]) {
      this.ball(this.stain, 0.052 * s, 0, 0, 0.026, 0.014, 0.052, blood);
      this.ball(this.stain, 0.053 * s, -0.013, 0.018, 0.018, 0.026, 0.014, blood);
    }
    for (const person of [this.kl, this.boss, ...this.guards]) {
      const kl = person === this.kl,
        leader = person === this.boss;
      const shell = kl ? 0x64778a : leader ? 0x412f29 : iron;
      for (const s of [-1, 1]) {
        this.box(person, 0.16 * s, 0.52, 0, 0.21, 1, 0.23, coal);
        this.box(person, 0.16 * s, 0.43, 0, 0.235, 0.51, 0.29, shell);
        this.box(person, 0.16 * s, 0.08, -0.06, 0.25, 0.16, 0.4, coal);
        this.ball(person, 0.39 * s, 1.62, 0, 0.155, 0.15, 0.19, shell);
        this.box(person, 0.387 * s, 1.32, -0.05, 0.17, 0.55, 0.18, iron);
        this.box(person, 0.39 * s, 1.02, -0.09, 0.18, 0.26, 0.22, coal);
      }
      this.box(person, 0, 1.28, 0, 0.41, 0.83, 0.3, coal);
      this.box(person, 0, 1.54, 0, 0.63, 0.45, 0.4, shell);
      if (kl) {
        for (const s of [-1, 1]) {
          this.box(person, s * 0.24, 1.56, 0.23, 0.09, 0.4, 0.1, iron);
          this.box(person, s * 0.22, 1.91, 0.04, 0.14, 0.25, 0.25, iron);
          this.box(person, s * 0.185, 1.54, -0.22, 0.13, 0.31, 0.04, coal);
        }
        for (let i = 0; i < 4; i++)
          this.box(
            person,
            0,
            1.48 + i * 0.06,
            0.218,
            0.31,
            0.02,
            0.026,
            i === 3 ? ice : coal,
            i === 3,
          );
      }
      if (!kl) this.box(person, 0, 1, 0, 0.6, 1.62, 0.45, shell, false, this.taper);
      this.ball(person, 0, 1.97, 0, 0.255, 0.305, 0.267, shell);
      this.ball(person, 0, 1.953, -0.15, 0.203, 0.212, 0.16, coal);
      this.box(
        person,
        0,
        1.99,
        -0.306,
        0.24,
        0.033,
        0.026,
        kl ? ice : leader ? lamp : 0xff3214,
        true,
      );
      if (!kl) {
        this.box(person, -0.37, 1.49, -0.41, 0.2, 0.17, leader ? 0.86 : 1.55, coal);
        this.box(person, -0.37, 1.55, -0.58, 0.1, 0.04, 0.5, lamp, true);
        person.scale.setScalar(0.91);
      }
    }
  }
  dispose() {
    this.root.removeFromParent();
    for (const a of [this.dog, this.other, this.bear, this.friend]) a.dispose();
    for (const r of this.owned) r.dispose();
  }
}
