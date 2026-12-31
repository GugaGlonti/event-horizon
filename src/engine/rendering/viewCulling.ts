import {
  Box3,
  type BufferAttribute,
  type Camera,
  type DataTexture,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  Sphere,
  Vector3,
} from 'three';
import { type CurveStats, packCurves, prepareCurves, selectCurves } from './curveDetail';
import type { deckInputs } from './indirectShader';
import { type Rejection, ViewBounds } from './viewBounds';

export type BlockTriangles = 48 | 192;
export interface ViewStats extends CurveStats {
  tested: number;
  frustum: number;
  floor: number;
  ceiling: number;
  disc: number;
  horizon: number;
  triangles: number;
  draws: number;
}
interface Batch {
  label: string;
  mesh: Mesh;
  select: (view: ViewCulling) => void;
  reset: () => void;
  invalidate: () => void;
}

function opaque(mesh: Mesh) {
  const m = mesh.material;
  return (
    !Array.isArray(m) &&
    m.visible &&
    m.opacity === 1 &&
    !m.transparent &&
    m.colorWrite &&
    m.depthWrite &&
    !mesh.castShadow &&
    !('wireframe' in m && m.wireframe) &&
    mesh.geometry.drawRange.start === 0 &&
    mesh.geometry.drawRange.count === Infinity
  );
}

// Keep one indexed draw. Trim invisible end runs without an upload. Pack
// internal runs only when they would otherwise cost more than a quarter of the
// remaining batch. Original order, vertex data and inspection IDs survive.
function ranges(mesh: Mesh, label: string, triangles: BlockTriangles): Batch | null {
  const chunk = triangles * 3;
  const geometry = mesh.geometry;
  const { index } = geometry;
  if (!index || index.count < chunk * 2) return null;
  const p = geometry.getAttribute('position');
  const point = new Vector3();
  const bounds: Box3[] = [];
  for (let i = 0; i < index.count; i += chunk) {
    const box = new Box3();
    const end = Math.min(i + chunk, index.count);
    for (let j = i; j < end; j++) box.expandByPoint(point.fromBufferAttribute(p, index.getX(j)));
    bounds.push(box.expandByScalar(0.04));
  }
  const independent = !mesh.userData.starCaster || !!mesh.userData.starProxy;
  const curves = independent ? prepareCurves(geometry) : undefined;
  const original = index.array;
  const packed = original.slice();
  const blocks = bounds.map((_, i) => original.subarray(i * chunk, (i + 1) * chunk));
  const reasons = new Array<Rejection | null>(bounds.length);
  let resident = false,
    previousCompact = false,
    previousFirst = 0,
    previousLast = 0,
    packedCount = 0;
  const invalidate = () => {
    if (resident) index.needsUpdate = true;
    resident = false;
  };
  return {
    label,
    mesh,
    select(view) {
      if (mesh.geometry !== geometry || geometry.index !== index || index.array !== original)
        return invalidate();
      let changed = !resident;
      let first = bounds.length,
        last = 0,
        kept = 0;
      for (let i = 0; i < bounds.length; i++) {
        const reason = view.test(bounds[i]);
        if (previousCompact && !!reasons[i] !== !!reason) changed = true;
        reasons[i] = reason;
        if (!reason) {
          first = Math.min(first, i);
          last = i + 1;
          kept++;
        }
      }
      if (!curves && kept === bounds.length) return invalidate();
      // A direct caster shares its index with the light pass. It can use
      // end trimming, but never a persistent camera index.

      const compact = independent && kept > 0 && kept * 4 < 3 * (last - first);
      // Interior visibility changes do not change the submitted indices
      // while the camera uses the whole retained interval.
      changed ||= previousCompact !== compact || previousFirst !== first || previousLast !== last;
      previousCompact = compact;
      previousFirst = first;
      previousLast = last;
      if (curves) {
        selectCurves(
          curves,
          view.bounds,
          mesh.matrixWorld,
          view.stats,
          reasons,
          chunk,
          first,
          last,
          compact,
        );
        changed ||= curves.changed;
      }
      const reduce = curves && curves.saved > 0;
      const pack = compact || reduce;
      if (!pack) invalidate();
      let count = 0;
      for (let i = 0; i < bounds.length; i++) {
        const reason = reasons[i];
        if (reason && (compact || i < first || i >= last)) view.note(label, i, reason);
        if (changed && compact && !reduce && !reason) {
          const block = blocks[i];
          if (block) {
            packed.set(block, count);
            count += block.length;
          }
        }
      }
      if (pack) {
        if (changed && reduce)
          count = packCurves(
            curves,
            packed,
            original,
            blocks,
            chunk,
            reasons,
            first,
            last,
            compact,
          );
        index.array = packed;
        if (changed) {
          packedCount = count;
          index.needsUpdate = true;
          resident = true;
        } else count = packedCount;
      } else if (kept) count = Math.min(last * chunk, index.count) - first * chunk;
      if (count === index.count) return;
      view.trim(mesh, (index.count - count) / 3, count);
      if (count) geometry.setDrawRange(pack ? 0 : first * chunk, count);
    },
    invalidate,
    reset() {
      if (index.array === packed) index.array = original;
      geometry.setDrawRange(0, Infinity);
    },
  };
}

// Retain the attribute identity and capacity. CPU arrays are restored after
// every draw. Reuse an identical GPU prefix only on camera-exclusive batches.
// Queue a full upload before any other consumer can read the original data.
function stream(attribute: BufferAttribute) {
  const source = attribute.array,
    temp = source.slice(),
    size = attribute.itemSize;
  return {
    pack(ids: Uint32Array, count: number, changed: boolean) {
      attribute.array = temp;
      if (!changed) return;
      for (let i = 0; i < count; i++) {
        const offset = (ids[i] ?? 0) * size;
        for (let j = 0; j < size; j++) temp[i * size + j] = source[offset + j] ?? 0;
      }
      attribute.needsUpdate = true;
    },
    reset() {
      if (attribute.array !== temp) return;
      attribute.array = source;
    },
    invalidate() {
      attribute.needsUpdate = true;
    },
  };
}

function instances(
  mesh: InstancedMesh,
  label: string,
  records: DataTexture | undefined,
  moving: boolean,
): Batch {
  const { geometry, instanceMatrix, instanceColor } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const source = geometry.boundingBox;
  const capacity = instanceMatrix.count;
  const ids = new Uint32Array(capacity);
  const streams = [stream(instanceMatrix)];
  if (instanceColor) streams.push(stream(instanceColor));
  // The door pocket centre and the maritime clip flag both address the
  // original instance. Remap every such scalar along with its transform.
  for (const attr of Object.values(geometry.attributes)) {
    if (attr instanceof InstancedBufferAttribute) streams.push(stream(attr));
  }
  const bytes = records?.image.data;
  const packed = bytes?.slice();
  const matrix = new Matrix4(),
    box = new Box3(),
    sweep = new Box3();
  const bounds = Array.from({ length: capacity }, () => new Box3());
  // City placements are immutable for this subscription. Lift parts are
  // translated every frame. Include both ends of each motion segment.

  let count = 0,
    residentCount = 0,
    recordVersion = -1;
  function invalidate() {
    if (!residentCount) return;
    for (const attr of streams) attr.invalidate();
    if (records) records.needsUpdate = true;
    residentCount = 0;
  }
  return {
    invalidate,
    label,
    mesh,
    select(view) {
      if (
        !source ||
        mesh.instanceMatrix !== instanceMatrix ||
        mesh.instanceColor !== instanceColor ||
        mesh.geometry !== geometry ||
        mesh.count > capacity ||
        mesh.userData.mask?.enabled.value ||
        mesh.userData.districtFilter?.value
      )
        return invalidate();
      count = mesh.count;
      let changed = moving || !residentCount;
      let kept = 0;
      for (let i = 0; i < count; i++) {
        const cached = bounds[i];
        if (!cached) return;
        if (moving || cached.isEmpty()) {
          mesh.getMatrixAt(i, matrix);
          box.copy(source).applyMatrix4(matrix).expandByScalar(0.05);
          if (moving) sweep.copy(box).union(cached);
          cached.copy(box);
        }
        if (!view.reject(moving ? sweep : cached, label, i)) {
          if (ids[kept] !== i) changed = true;
          ids[kept++] = i;
        }
      }
      if (kept === count) return invalidate();
      view.trim(
        mesh,
        ((count - kept) * (geometry.index?.count ?? geometry.getAttribute('position').count)) / 3,
        kept,
      );
      if (!kept) return invalidate();
      changed ||= kept !== residentCount;
      residentCount = kept;
      for (const attr of streams) attr.pack(ids, kept, changed);
      if (records && packed && bytes) {
        records.image.data = packed;
        if (changed || recordVersion !== records.version) {
          for (let i = 0; i < kept; i++) {
            const offset = (ids[i] ?? 0) * 4;
            for (let j = 0; j < 4; j++) packed[i * 4 + j] = bytes[offset + j] ?? 0;
          }
          records.needsUpdate = true;
          recordVersion = records.version;
        }
      }
      mesh.count = kept;
    },
    reset() {
      mesh.count = count;
      for (const attr of streams) attr.reset();
      if (records && bytes && records.image.data === packed) {
        records.image.data = bytes;
      }
      // The next shadow pass can read a lift before the next camera pass.
      if (moving) invalidate();
    },
  };
}

export class ViewCulling {
  // Terrain ranges replace Three's per-mesh frustum test, including in
  // reflected and reference views that bypass optional main-camera culling.
  mergedTerrainDraws = 0;
  coverageDraws = 0;
  shadowSceneDraws(draws: number) {
    return draws + this.mergedTerrainDraws - this.coverageDraws;
  }
  readonly terrain = new Set<(frustum: Frustum) => Mesh | undefined>();
  private hiddenCells: Mesh[] = [];
  restoreTerrain() {
    for (const mesh of this.hiddenCells) mesh.visible = true;
    this.hiddenCells.length = 0;
  }
  prepareTerrain(camera: Camera) {
    this.restoreTerrain();
    this.mergedTerrainDraws = 0;
    this.coverageDraws = 0;
    if (!this.terrain.size) return;
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
      camera.reversedDepth,
    );
    for (const select of this.terrain) {
      const hidden = select(this.frustum);
      // Three uploads attributes even for an empty list of draw groups.
      if (hidden) {
        this.hiddenCells.push(hidden);
        hidden.visible = false;
      }
    }
  }
  readonly horizons = new Set<(camera: Camera, target: Sphere) => boolean>();
  private target = new Sphere();
  private entries = new Set<Batch>();
  private changed: Batch[] = [];
  private current: Batch | undefined;
  readonly bounds = new ViewBounds();
  private clip = new Matrix4();
  private frustum = new Frustum();
  private disabled: Mesh[] = [];
  readonly stats: ViewStats = {
    fullShell: 0,
    coarseShell: 0,
    fullDrum: 0,
    coarseDrum: 0,
    shellSavings: 0,
    drumSavings: 0,
    tested: 0,
    frustum: 0,
    floor: 0,
    ceiling: 0,
    disc: 0,
    horizon: 0,
    triangles: 0,
    draws: 0,
  };
  explain: ((label: string, index: number, reason: Rejection) => void) | undefined;

  mount(
    mesh: Mesh,
    label: string,
    data?: DataTexture | 'placements',
    triangles: BlockTriangles = 192,
  ) {
    const batch =
      mesh instanceof InstancedMesh
        ? instances(mesh, label, data === 'placements' ? undefined : data, data === undefined)
        : ranges(mesh, label, triangles);
    if (batch) this.entries.add(batch);
    return () => {
      batch?.invalidate();
      if (batch) this.entries.delete(batch);
    };
  }
  test(box: Box3 | undefined) {
    this.stats.tested++;
    return box ? this.bounds.reject(box) : null;
  }
  note(label: string, index: number, reason: Rejection) {
    this.stats[reason]++;
    this.explain?.(label, index, reason);
  }
  reject(box: Box3 | undefined, label: string, index: number) {
    const reason = this.test(box);
    if (reason) this.note(label, index, reason);
    return !!reason;
  }
  trim(mesh: Mesh, triangles: number, remaining: number) {
    if (!this.current) return;
    this.stats.triangles += triangles;
    if (remaining) this.changed.push(this.current);
    else {
      this.stats.draws++;
      mesh.visible = false;
      this.disabled.push(mesh);
    }
  }
  begin(camera: Camera, cover?: ReturnType<typeof deckInputs>, height = 0) {
    const s = this.stats;
    s.tested = s.frustum = s.floor = s.ceiling = s.disc = s.horizon = s.triangles = s.draws = 0;
    s.fullShell = s.coarseShell = s.fullDrum = s.coarseDrum = s.shellSavings = s.drumSavings = 0;
    this.bounds.begin(camera, cover, height);
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const batch of this.entries) {
      const { mesh } = batch;
      let parent: Object3D | null = mesh;
      while (parent?.visible) parent = parent.parent;
      if (
        parent ||
        mesh.children.length ||
        !mesh.layers.test(camera.layers) ||
        !opaque(mesh) ||
        (mesh.frustumCulled && !this.frustum.intersectsObject(mesh))
      ) {
        batch.invalidate();
        continue;
      }
      this.current = batch;
      // Three has already built this sphere for its ordinary frustum test.
      // Moving instances have no valid static sphere and must use swept boxes.
      const sphere =
        mesh instanceof InstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere;
      if (mesh.frustumCulled && sphere && this.horizons.size) {
        this.target.copy(sphere).applyMatrix4(mesh.matrixWorld);
        let hidden = false;
        for (const behind of this.horizons) {
          if (!behind(camera, this.target)) continue;
          this.stats.tested++;
          this.note(batch.label, -1, 'horizon');
          const size = mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count;
          this.trim(mesh, (size * (mesh instanceof InstancedMesh ? mesh.count : 1)) / 3, 0);
          hidden = true;
          break;
        }
        if (hidden) {
          batch.invalidate();
          continue;
        }
      }
      this.bounds.batch(mesh.matrixWorld);
      batch.select(this);
    }
    this.current = undefined;
  }
  invalidate() {
    for (const batch of this.entries) batch.invalidate();
  }
  restore() {
    for (const batch of this.changed) batch.reset();
    for (const mesh of this.disabled) mesh.visible = true;
    this.disabled.length = this.changed.length = 0;
  }
}
