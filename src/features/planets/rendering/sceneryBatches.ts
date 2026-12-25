import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { tangentFrame } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, type EnvironmentArt } from '@/engine/planetary/environmentArt';
import type { SceneryInstance, SceneryKind } from '@/engine/planetary/scenery';
import { range } from '@/engine/planetary/surfaceNoise';
import type { resolveGraphics } from './celestialQuality';
import { createSceneryGeometry } from './sceneryGeometry';
import { SCENERY_FAMILIES, sceneryCoverage } from './sceneryLod';
import { createSceneryShade, SCENERY_SHADE_LIMIT } from './sceneryShade';
import type { ReadySceneryTile } from './sceneryStream';
import { reserveVisualBytes } from './visualBudget';

function includesKind(style: EnvironmentArt, kind: SceneryKind) {
  switch (style) {
    case 'mesa':
      return kind === 'succulent' || kind === 'rock';
    case 'glacier':
    case 'ember':
    case 'regolith':
      return kind === 'rock' || kind === 'crystal';
    default:
      return (
        kind !== 'succulent' && kind !== 'crystal' && (style !== 'bloom' || kind !== 'conifer')
      );
  }
}

function createBatch(
  kind: SceneryKind,
  style: EnvironmentArt,
  capacity: number,
  regional: boolean,
  breeze: { value: number },
  cameraLocal: { value: Vector3 },
  terrainCoverage: { value: number },
) {
  const geometry = createSceneryGeometry(kind, style, regional);
  const coverage = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(
    DynamicDrawUsage,
  );
  geometry.setAttribute('sceneryCoverage', coverage);
  geometry.computeBoundingSphere();
  // Shader-driven deflection is in normalized mesh units.
  const wind = regional ? 0 : SCENERY_FAMILIES[kind].wind;
  const cameraClearance = kind === 'broadleaf' || kind === 'conifer';
  if (geometry.boundingSphere) geometry.boundingSphere.radius += wind * 1.25;

  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: kind === 'crystal' ? 0.53 : 0.91,
    side:
      kind === 'tuft' || kind === 'flowers' || (kind === 'broadleaf' && style === 'coast')
        ? DoubleSide
        : FrontSide,
    ...(kind === 'crystal' && style === 'ember'
      ? { emissive: ENVIRONMENT_ART[style].accent, emissiveIntensity: 0.16 }
      : {}),
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBreeze = breeze;
    shader.uniforms.uTerrainCoverage = terrainCoverage;
    if (cameraClearance) shader.uniforms.uSceneryEye = cameraLocal;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 sceneryCoverage; varying vec2 vCoverage; uniform float uBreeze; uniform vec3 uSceneryEye;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vCoverage = sceneryCoverage;
      ${
        cameraClearance
          ? `
      // Use the live eye rather than the asynchronous batch-refresh position.
      vec3 treeOrigin = instanceMatrix[3].xyz - uSceneryEye;
      if (dot(treeOrigin, treeOrigin) < 2304.) {
        vec3 canopyCenter = treeOrigin + .52 * instanceMatrix[1].xyz;
        vec3 width = instanceMatrix[0].xyz;
        vec3 height = instanceMatrix[1].xyz;
        float radius = sqrt(.3721 * dot(width, width) + .2116 * dot(height, height));
        vCoverage *= smoothstep(radius + 2.5, radius + 7., length(canopyCenter));
      }`
          : ''
      }
      ${
        wind
          ? `transformed.x += max(0.,position.y)*max(0.,position.y) * ${wind.toFixed(3)}
         * sin(uBreeze + dot(instanceMatrix[3].xz, vec2(.021,.027))) * step(.0001,uBreeze);`
          : ''
      }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vCoverage; uniform float uTerrainCoverage;',
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
      if (vCoverage.x > 0. || vCoverage.y < 1. || uTerrainCoverage < 1.) {
        vec2 p = floor(gl_FragCoord.xy);
        float mask = fract(52.9829189 * fract(dot(p, vec2(.06711056,.00583715))));
        if (mask < vCoverage.x*uTerrainCoverage || mask >= vCoverage.y*uTerrainCoverage) discard;
      }`,
      );
  };
  material.customProgramCacheKey = () => `scenery/${wind}/${Number(cameraClearance)}`;
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = 0;
  mesh.visible = false;
  const bytes =
    Object.values(geometry.attributes).reduce((n, a) => n + a.array.byteLength, 0) +
    (geometry.index?.array.byteLength ?? 0) +
    capacity * 19 * 4;
  return { mesh, coverage, capacity, bytes, kind, regional };
}

function distributeAcrossTiles(
  tiles: readonly ReadySceneryTile[],
  lod: ReadySceneryTile['tile']['lod'],
  add: (item: SceneryInstance, fade: number) => void,
) {
  const packets = tiles.filter(({ tile }) => tile.lod === lod);
  const max = packets.reduce((length, tile) => Math.max(length, tile.instances.length), 0);
  // Worker packets are ranked by stable per-instance variation. Interleaving
  // lets a tight family budget thin each tile instead of erasing the last tiles.
  for (let slot = 0; slot < max; slot++) {
    for (const tile of packets) {
      const item = tile.instances[slot];
      if (item) add(item, tile.fade);
    }
  }
}

export function createSceneryBatches(style: EnvironmentArt) {
  const root = new Group();
  const breeze = { value: 0 };
  const cameraLocal = { value: new Vector3() };
  const terrainCoverage = { value: 1 };
  const batches = new Map<string, ReturnType<typeof createBatch>>();
  const shade = createSceneryShade(style);
  const shadow = new InstancedMesh(shade.geometry, shade.material, SCENERY_SHADE_LIMIT);
  shadow.instanceMatrix.setUsage(DynamicDrawUsage);
  shadow.count = 0;
  shadow.visible = false;
  root.add(shadow);
  let bytes = SCENERY_SHADE_LIMIT * 16 * 4 + 128;
  for (const [family, config] of Object.entries(SCENERY_FAMILIES)) {
    const kind = family as SceneryKind;
    if (!includesKind(style, kind)) continue;
    const local = createBatch(
      kind,
      style,
      config.local,
      false,
      breeze,
      cameraLocal,
      terrainCoverage,
    );
    batches.set(kind, local);
    root.add(local.mesh);
    bytes += local.bytes;
    if (config.regional > 0) {
      for (let side = 0; side < 2; side++) {
        const batch = createBatch(
          kind,
          style,
          config.regional,
          true,
          breeze,
          cameraLocal,
          terrainCoverage,
        );
        batches.set(`${kind}/${side}`, batch);
        root.add(batch.mesh);
        bytes += batch.bytes;
      }
    }
  }
  const release = reserveVisualBytes(bytes);
  const dispose = () => {
    for (const { mesh } of batches.values()) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    shade.geometry.dispose();
    shade.material.dispose();
    shadow.dispose();
    release?.();
  };

  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3();
  const tint = new Color();
  const normal = new LogicalVector();
  const radial = new LogicalVector();
  const shadeUp = new Vector3(0, 1, 0);
  const shadeNormal = new Vector3();
  const center = new Vector3();
  const detailWeights = new Map<string, number>();
  const localWeights = new Map<string, number>();
  const regionIds = new Set<string>();
  const weights = { detail: 0, regional: 0, upgrade: 0 };
  const counts = { local: 0, regional: 0, dropped: 0 };
  const byKind: Partial<Record<SceneryKind, number>> = {};

  function write(
    batch: ReturnType<typeof createBatch>,
    item: SceneryInstance,
    from: number,
    to: number,
  ) {
    if (batch.mesh.count >= batch.capacity) {
      counts.dropped++;
      return false;
    }
    position.fromArray(item.position);
    radial.set(position.x, position.y, position.z).normalize();
    normal.fromArray(item.normal);
    if (SCENERY_FAMILIES[item.kind].followsSlope)
      radial.multiplyScalar(0.45).addScaledVector(normal, 0.55).normalize();
    const frame = tangentFrame(radial, item.heading);
    rotation.set(frame.x, frame.y, frame.z, frame.w);
    matrix.compose(position, rotation, scale.set(item.width, item.height, item.width));
    const i = batch.mesh.count++;
    const warmth = item.warmth - 0.5;
    const v = item.tint;
    batch.mesh.setMatrixAt(i, matrix);
    batch.mesh.setColorAt(i, tint.setRGB(v * (1 - warmth * 0.15), v, v * (1 + warmth * 0.16)));
    batch.coverage.setXY(i, from, to);
    byKind[item.kind] = (byKind[item.kind] ?? 0) + 1;
    return true;
  }

  function flush() {
    for (const { mesh, coverage } of batches.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor, coverage]) {
        if (!attribute) continue;
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
      mesh.computeBoundingSphere();
    }
    shadow.visible = shadow.count > 0;
    if (shadow.visible) {
      shadow.instanceMatrix.clearUpdateRanges();
      shadow.instanceMatrix.addUpdateRange(0, shadow.count * 16);
      shadow.instanceMatrix.needsUpdate = true;
      shadow.computeBoundingSphere();
    }
  }

  function update(
    tiles: readonly ReadySceneryTile[],
    eye: Vector3,
    ground: Vector3,
    east: Readonly<LogicalVector>,
    projectedScale: number,
    quality: ReturnType<typeof resolveGraphics>,
  ) {
    if (!release) return;
    const start = performance.now();
    const radius = ground.length();
    const detailRange = quality.sceneryDetailRange;
    const coverageOf = (item: SceneryInstance) => {
      position.fromArray(item.position);
      center.copy(position).setLength(radius);
      const eyeDistance = position.distanceTo(eye);
      const lod = sceneryCoverage(
        item.kind,
        item.width,
        item.height,
        eyeDistance,
        projectedScale,
        center.distanceTo(ground),
        detailRange,
        weights,
      );
      if (item.kind === 'broadleaf' || item.kind === 'conifer') {
        if (!item.regional) {
          const density = 1 - 0.62 * range(130, 570, eyeDistance);
          lod.detail *= 1 - range(density - 0.09, density + 0.02, item.detailRank);
        }
      }
      return lod;
    };
    for (const { mesh } of batches.values()) mesh.count = 0;
    shadow.count = 0;
    counts.local = counts.regional = counts.dropped = 0;
    for (const { kind } of batches.values()) byKind[kind] = 0;
    detailWeights.clear();
    localWeights.clear();
    regionIds.clear();
    for (const tile of tiles) {
      if (tile.tile.lod !== 'regional') continue;
      for (const item of tile.instances) regionIds.add(item.id);
    }
    const proxy = (item: SceneryInstance, from: number, to: number) => {
      const side =
        (position.x - ground.x) * east.x +
        (position.y - ground.y) * east.y +
        (position.z - ground.z) * east.z;
      const batch = batches.get(`${item.kind}/${side < 0 ? 0 : 1}`);
      if (!batch || !write(batch, item, from, to)) return false;
      counts.regional++;
      return true;
    };
    distributeAcrossTiles(tiles, 'local', (item, tileFade) => {
      const batch = batches.get(item.kind);
      if (!batch) return;
      if (SCENERY_FAMILIES[item.kind].decorative && item.detailRank > quality.sceneryDensity)
        return;
      if (
        item.kind === 'rock' &&
        !item.regional &&
        item.width < 2 &&
        item.detailRank > quality.objectDensity
      )
        return;
      const lod = coverageOf(item);
      const local = tileFade * lod.detail;
      const hasProxy = SCENERY_FAMILIES[item.kind].regional > 0;
      let detail = local * (hasProxy ? lod.upgrade : 1);
      if (detail >= 0.012 && write(batch, item, 0, detail)) counts.local++;
      else detail = 0;
      // A regional copy fills the rest of the same dither interval when available.
      // For resident objects without a regional copy, draw the simplified mesh here.
      let coverage = detail;
      if (regionIds.has(item.id)) {
        localWeights.set(item.id, local);
        if (detail > 0) detailWeights.set(item.id, detail);
        coverage = local;
      } else if (hasProxy && local - detail > 0.012 && proxy(item, detail, local)) {
        coverage = local;
      }
      if (coverage === 0) return;
      const range = position.distanceTo(eye);
      if (
        quality.shadowSamples > 0 &&
        shadow.count < SCENERY_SHADE_LIMIT &&
        range < 155 &&
        (item.kind === 'broadleaf' ||
          item.kind === 'conifer' ||
          (item.kind === 'rock' && item.width > 2.5)) &&
        normal.dot(radial) > 0.979
      ) {
        shadeNormal.set(normal.x, normal.y, normal.z);
        position.addScaledVector(shadeNormal, Math.min(0.46, item.height * 0.14) + 0.14);
        const width = item.width * Math.min(1, (155 - range) / 35) * coverage;
        rotation.setFromUnitVectors(shadeUp, shadeNormal);
        matrix.compose(position, rotation, scale.set(width * 1.24, 1, width * 0.88));
        shadow.setMatrixAt(shadow.count++, matrix);
      }
    });
    distributeAcrossTiles(tiles, 'regional', (item, tileFade) => {
      const lod = coverageOf(item);
      const detail = detailWeights.get(item.id) ?? 0;
      const cover = Math.max(localWeights.get(item.id) ?? 0, lod.regional * tileFade);
      const end = Math.max(cover, detail);
      if (end - detail < 0.012) return;
      proxy(item, detail, end);
    });
    flush();
    return performance.now() - start;
  }

  return { root, breeze, cameraLocal, terrainCoverage, update, dispose, counts, byKind, batches };
}
