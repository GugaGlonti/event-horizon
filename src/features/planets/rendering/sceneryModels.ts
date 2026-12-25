import {
  BufferAttribute,
  BufferGeometry,
  Matrix3,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EnvironmentArt } from '@/engine/planetary/environmentArt';
import type { SceneryKind } from '@/engine/planetary/scenery';
import { productionAsset } from '@/features/assets/assetCatalogue';
import {
  acquireProductionAsset,
  type LoadedProductionAsset,
} from '@/features/assets/useProductionAsset';

type ModelIds = Partial<Record<SceneryKind, string>>;
const undergrowth: ModelIds = {
  shrub: 'willow-scrub',
  deadwood: 'fallen-alder',
  tuft: 'fescue',
  flowers: 'ridge-flowers',
};
export const sceneryModels: Record<EnvironmentArt, ModelIds> = {
  meadow: {
    broadleaf: 'river-alder',
    conifer: 'ridge-fir',
    rock: 'moraine-boulders',
    ...undergrowth,
  },
  orchard: {
    broadleaf: 'copper-hornbeam',
    conifer: 'ridge-fir',
    rock: 'moraine-boulders',
    ...undergrowth,
  },
  coast: { broadleaf: 'reef-palm', conifer: 'ridge-fir', rock: 'moraine-boulders', ...undergrowth },
  bloom: { broadleaf: 'lantern-bloom', rock: 'moraine-boulders', ...undergrowth },
  mesa: { rock: 'red-scree' },
  glacier: { rock: 'moraine-boulders', crystal: 'blue-seracs' },
  ember: { rock: 'basalt-outcrop' },
  regolith: { rock: 'moraine-boulders' },
};

export type SceneryModel = readonly [BufferGeometry, BufferGeometry, BufferGeometry];

/** Consolidate glTF primitives for one instanced draw per family and tier. */
export function sceneryModel(asset: LoadedProductionAsset): SceneryModel {
  const { entry, gltf } = asset;
  const width = Math.max(entry.dimensions[0], entry.dimensions[2]);
  const height = entry.lods[0]?.maximum[1] ?? entry.dimensions[1];
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const normalMatrix = new Matrix3();
  const position = new Vector3();
  const surfaceNormal = new Vector3();
  const loaded: BufferGeometry[] = [];

  function tier(level: number) {
    const root = scene.getObjectByName(`LOD${level}`);
    const parts: BufferGeometry[] = [];
    try {
      root?.traverse((object) => {
        if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
        const source = object.geometry;
        const vertices = source.getAttribute('position');
        const normals = source.getAttribute('normal');
        if (!vertices || !normals) return;
        const count = vertices.count;
        const xyz = new Float32Array(count * 3);
        const normal = new Float32Array(count * 3);
        const color = new Float32Array(count * 3);
        const surface = new Float32Array(count * 2);
        const { color: base, roughness, emissiveIntensity, emissive } = object.material;
        const glow = Math.max(emissive.r, emissive.g, emissive.b) * emissiveIntensity;
        normalMatrix.getNormalMatrix(object.matrixWorld);
        for (let i = 0; i < count; i++) {
          position.fromBufferAttribute(vertices, i).applyMatrix4(object.matrixWorld);
          xyz.set([position.x / width, position.y / height, position.z / width], i * 3);
          surfaceNormal.fromBufferAttribute(normals, i).applyNormalMatrix(normalMatrix);
          surfaceNormal
            .set(surfaceNormal.x * width, surfaceNormal.y * height, surfaceNormal.z * width)
            .normalize();
          normal.set([surfaceNormal.x, surfaceNormal.y, surfaceNormal.z], i * 3);
          const shade =
            0.81 + Math.max(0, position.y / height) * 0.21 + Math.max(0, surfaceNormal.y) * 0.16;
          color.set([base.r * shade, base.g * shade, base.b * shade], i * 3);
          surface.set([roughness, glow], i * 2);
        }
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(xyz, 3));
        geometry.setAttribute('normal', new BufferAttribute(normal, 3));
        geometry.setAttribute('color', new BufferAttribute(color, 3));
        geometry.setAttribute('scenerySurface', new BufferAttribute(surface, 2));
        geometry.setIndex(
          source.index?.clone() ??
            new BufferAttribute(
              Uint16Array.from({ length: count }, (_, i) => i),
              1,
            ),
        );
        parts.push(geometry);
      });
      const merged = parts.length && mergeGeometries(parts);
      if (!merged) throw new Error(`${entry.id} has no instancing geometry for LOD ${level}.`);
      merged.computeBoundingSphere();
      loaded.push(merged);
      return merged;
    } finally {
      for (const part of parts) part.dispose();
    }
  }
  try {
    return [tier(0), tier(1), tier(2)];
  } catch (error) {
    for (const geometry of loaded) geometry.dispose();
    throw error;
  }
}

/** Load the nearest world's palette first, with two mesh decodes in flight. */
export function streamSceneryModels(
  gl: WebGLRenderer,
  style: EnvironmentArt,
  publish: (kind: SceneryKind, model: SceneryModel | undefined) => void,
) {
  const queue = Object.entries(sceneryModels[style]) as [SceneryKind, string][];
  const active = new Set<() => void>();
  let stopped = false;

  function drain() {
    while (!stopped && queue.length && active.size < 2) {
      const next = queue.shift();
      if (!next) break;
      const [kind, id] = next;
      const lease = acquireProductionAsset(gl, productionAsset(id));
      active.add(lease.release);
      lease.result
        .then((asset) => {
          if (!stopped) publish(kind, sceneryModel(asset));
        })
        .catch(() => {
          if (!stopped) publish(kind, undefined);
        })
        .finally(() => {
          active.delete(lease.release);
          lease.release();
          drain();
        });
    }
  }

  drain();
  return () => {
    stopped = true;
    for (const release of active) release();
    active.clear();
  };
}
