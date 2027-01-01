import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  type Group,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import type { ArmourJob, ArmourPart, RefinedPart } from './armourGeometry';
import { armourMaterial } from './armourPreparation';
import { ArmourUniforms, armourProfiles, scarLimit } from './armourShader';
import { impactProfiles } from './impactParticles';
import type { Contact } from './impactState';

const x = new Vector3(),
  y = new Vector3(),
  scale = new Matrix4();
const inverse = new Matrix4();
const maxDetailedHulls = 4;

function partData(geometry: BufferGeometry, transform: Matrix4): ArmourPart {
  const attributes: ArmourPart['attributes'] = {};
  for (const [key, a] of Object.entries(geometry.attributes)) {
    const interleaved = a instanceof InterleavedBufferAttribute;
    attributes[key] = {
      array: a.array,
      stride: interleaved ? a.data.stride : a.itemSize,
      offset: interleaved ? a.offset : 0,
      size: a.itemSize,
      normalized: a.normalized,
      count: a.count,
    };
  }
  return { transform: transform.toArray(), attributes, index: geometry.index?.array };
}

// Shared GLB buffers and materials are read-only. Only a struck instance
// receives a finish, and only its near level can acquire a refined buffer.
class Plate {
  readonly mesh: Mesh;
  readonly source: BufferGeometry;
  readonly original: MeshStandardMaterial;
  readonly transform: Matrix4;
  readonly bounds: Box3;
  private finish?: MeshStandardMaterial;
  private geometry: BufferGeometry | null = null;
  private readonly refined = { value: false };
  constructor(mesh: Mesh, original: MeshStandardMaterial) {
    this.mesh = mesh;
    this.original = original;
    this.source = mesh.geometry;
    this.transform = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    if (!this.source.boundingBox) this.source.computeBoundingBox();
    this.bounds = new Box3();
    if (this.source.boundingBox)
      this.bounds.copy(this.source.boundingBox).applyMatrix4(this.transform);
  }
  coat(uniforms: ArmourUniforms) {
    if (this.finish) return;
    const finish = armourMaterial(this.original, uniforms, this.transform, this.refined);
    this.mesh.material = this.finish = finish;
  }
  install(result: RefinedPart | null) {
    this.geometry?.dispose();
    this.refined.value = !!result;
    this.geometry = null;
    this.mesh.geometry = this.source;
    if (!result) return;
    const geo = new BufferGeometry();
    for (const [name, array] of Object.entries(result.attributes)) {
      geo.setAttribute(name, new BufferAttribute(array, this.source.getAttribute(name).itemSize));
    }
    geo.setIndex(new BufferAttribute(result.index, 1));
    geo.boundingBox = this.source.boundingBox;
    geo.boundingSphere = this.source.boundingSphere;
    this.mesh.geometry = this.geometry = geo;
  }
  dispose() {
    if (this.mesh.material === this.finish) this.mesh.material = this.original;
    if (this.mesh.geometry === this.geometry) this.mesh.geometry = this.source;
    this.geometry?.dispose();
    this.finish?.dispose();
  }
}

type Site = ArmourJob['sites'][number];
export class DamagedHull {
  readonly model: Object3D;
  readonly uniforms = new ArmourUniforms();
  readonly marks: Contact[] = [];
  private readonly plates: Plate[] = [];
  private covered: Site[] = [];
  private readonly ids = new Float64Array(scarLimit);
  private readonly deepening = new Float32Array(scarLimit);
  private readonly radii = new Float32Array(scarLimit);
  distance = Infinity;
  scale = 1;
  detailed = false;
  needsDetail = false;
  constructor(root: Group, model: Object3D) {
    this.model = model;
    root.updateWorldMatrix(true, true);
    inverse.copy(root.matrixWorld).invert();
    model.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof MeshStandardMaterial)
        this.plates.push(new Plate(o, o.material));
    });
  }
  begin() {
    this.marks.length = 0;
  }
  offer(c: Contact, distance: number, scale: number) {
    this.distance = distance;
    this.scale = scale;
    // A tight burst should deepen one site instead of evicting every
    // nearby scar. Keep the more recent contacts when the budget is full.
    const radius = impactProfiles[c.weapon].radius * scale * 0.81;
    for (let i = 0; i < this.marks.length; i++) {
      const other = this.marks[i];
      if (
        !other ||
        other.weapon !== c.weapon ||
        other.normal.dot(c.normal) < 0.84 ||
        other.point.distanceToSquared(c.point) > (0.22 * radius) ** 2
      )
        continue;
      this.deepening[i] = Math.min(1.48, (this.deepening[i] ?? 1) + 0.12);
      if (other.id < c.id) this.marks[i] = c;
      return;
    }
    let slot = this.marks.length;
    if (slot >= scarLimit) {
      slot = 0;
      for (let i = 1; i < scarLimit; i++)
        if ((this.marks[i]?.id ?? 0) < (this.marks[slot]?.id ?? 0)) slot = i;
      if (c.id < (this.marks[slot]?.id ?? 0)) return;
    }
    this.marks[slot] = c;
    this.deepening[slot] = 1;
  }
  update(time: number, reduced: boolean) {
    const u = this.uniforms;
    let changed = u.uScarCount.value !== this.marks.length;
    u.uScarCount.value = this.marks.length;
    this.needsDetail = false;
    for (const [i, c] of this.marks.entries()) {
      const fit = u.uFit.value[i],
        params = u.uPit.value[i],
        drive = u.uDrive.value[i],
        alloy = u.uAlloy.value[i];
      if (!fit || !params || !drive || !alloy) continue;
      const profile = armourProfiles[c.weapon],
        radius = impactProfiles[c.weapon].radius * this.scale * 0.81;
      if (this.ids[i] !== c.id || changed) {
        changed = true;
        this.ids[i] = c.id;
        this.radii[i] = radius;
        y.copy(c.incoming).addScaledVector(c.normal, -c.incoming.dot(c.normal));
        if (y.lengthSq() < 0.001) y.set(0, 0, 1);
        if (Math.abs(y.normalize().dot(c.normal)) > 0.99) y.set(0, 1, 0);
        x.crossVectors(c.normal, y).normalize();
        y.crossVectors(x, c.normal).normalize();
        fit
          .makeBasis(x, y, c.normal)
          .setPosition(c.point)
          .invert()
          .premultiply(scale.makeScale(profile.aspect / radius, 1 / radius, 1 / radius));
        drive.copy(c.normal).multiplyScalar(radius);
        alloy.set(c.color.r, c.color.g, c.color.b, profile.kind);
        for (const plate of this.plates)
          if (plate.bounds.distanceToPoint(c.point) < 1.17 * radius) plate.coat(u);
      }
      let ready = false;
      for (const site of this.covered) {
        if (
          site.radius >= radius * 0.95 &&
          c.point.distanceToSquared(site) < (0.095 * radius) ** 2
        ) {
          ready = true;
          break;
        }
      }
      if (!ready) this.needsDetail = true;
      params.set(
        profile.rim,
        ready ? profile.depth * (this.deepening[i] ?? 1) : 0,
        (c.id * 7.713) % 100,
        reduced ? 10 : Math.max(0, time - c.time),
      );
    }
  }
  request() {
    const sites = this.marks.map((c, i) => ({
      x: c.point.x,
      y: c.point.y,
      z: c.point.z,
      radius: this.radii[i] ?? 0,
    }));
    const plates = this.plates.filter((p) =>
      sites.some((site) => p.bounds.distanceToPoint(x.copy(site)) < site.radius),
    );
    const parts = plates.map((p) => partData(p.source, p.transform));
    return {
      job: { sites, parts },
      finish: (data: (RefinedPart | null)[]) => {
        for (const plate of this.plates) {
          const i = plates.indexOf(plate);
          plate.install(data[i] ?? null);
        }
        this.covered = sites;
      },
    };
  }
  release() {
    if (!this.covered.length) return;
    for (const plate of this.plates) plate.install(null);
    this.covered = [];
  }
  dispose() {
    for (const plate of this.plates) plate.dispose();
  }
}

export class HullArmour {
  private readonly active = new Map<Group, DamagedHull>();
  private readonly close: DamagedHull[] = [];
  private worker: Worker | null = null;
  private pending: DamagedHull | null = null;
  private disabled = false;
  begin() {
    for (const hull of this.active.values()) hull.begin();
  }
  offer(root: Group, model: Object3D, c: Contact, distance: number, scale: number) {
    let hull = this.active.get(root);
    if (hull?.model !== model) {
      hull?.dispose();
      hull = new DamagedHull(root, model);
      this.active.set(root, hull);
    }
    hull.offer(c, distance, scale);
  }
  finish(time: number, reduced: boolean) {
    this.close.length = 0;
    for (const [root, hull] of this.active) {
      if (!hull.marks.length) {
        hull.dispose();
        this.active.delete(root);
        continue;
      }
      hull.detailed = false;
      if (hull.distance < (hull.scale * 85) ** 2) this.close.push(hull);
    }
    this.close.sort((a, b) => a.distance / a.scale ** 2 - b.distance / b.scale ** 2);
    for (const [index, hull] of this.close.entries()) hull.detailed = index < maxDetailedHulls;
    for (const hull of this.active.values()) {
      if (!hull.detailed) hull.release();
      hull.update(time, reduced);
    }
    if (this.pending || this.disabled) return;
    for (const hull of this.close) {
      if (!hull.detailed || !hull.needsDetail) continue;
      // Keep one job in flight. A completed result only grants displacement
      // at sites it actually refined, even if a burst arrived in the meantime.
      const { job, finish } = hull.request();
      this.worker ??= new Worker(new URL('./armourWorker.ts', import.meta.url), {
        type: 'module',
      });
      const worker = this.worker;
      this.pending = hull;
      worker.onmessage = ({ data }: MessageEvent<(RefinedPart | null)[]>) => {
        if (this.pending !== hull) return;
        if (hull.detailed && this.close.includes(hull)) finish(data);
        this.pending = null;
        worker.onmessage = null;
      };
      worker.onerror = () => {
        this.disabled = true;
        this.dispose();
      };
      worker.postMessage(job);
      break;
    }
  }
  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending = null;
    this.close.length = 0;
    for (const hull of this.active.values()) hull.dispose();
    this.active.clear();
  }
}
