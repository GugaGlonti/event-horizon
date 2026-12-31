import {
  Box3,
  type BufferGeometry,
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
  Sphere,
  Vector3,
} from 'three';
import type { WalkingProp } from '@/engine/characters/walkingScenery';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { ENVIRONMENT_ART, type EnvironmentArt } from '@/engine/planetary/environmentArt';
import { type SceneryInstance, type SceneryKind, sceneryFrame } from '@/engine/planetary/scenery';
import { range } from '@/engine/planetary/surfaceNoise';
import { canopyImpostor } from './canopyImpostor';
import type { resolveGraphics } from './celestialQuality';
import { sceneryModels } from './sceneryCatalogue';
import { createSceneryGeometry } from './sceneryGeometry';
import { SCENERY_FAMILIES, sceneryCoverage } from './sceneryLod';
import type { SceneryModel } from './sceneryModels';
import { createSceneryShade, SCENERY_SHADE_LIMIT } from './sceneryShade';
import type { ReadySceneryTile } from './sceneryStream';
import { valleyMist, type valleyMistUniforms } from './valleyMist';
import { reserveVisualBytes } from './visualBudget';
import type { Woodland } from './woodland';

interface SceneryMist {
  field: ReturnType<typeof valleyMistUniforms>;
  radius: { value: number };
  sun: { value: Vector3 };
}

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
  geometry: BufferGeometry,
  impostor: boolean,
  mist: SceneryMist | undefined,
  onFoot: { value: number },
) {
  const authored = geometry.hasAttribute('scenerySurface');
  const coverage = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(
    DynamicDrawUsage,
  );
  geometry.setAttribute('sceneryCoverage', coverage);
  geometry.computeBoundingSphere();
  // Shader-driven deflection is in normalized mesh units.
  const wind = regional ? 0 : SCENERY_FAMILIES[kind].wind;
  const tree = kind === 'broadleaf' || kind === 'conifer';
  if (geometry.boundingSphere) geometry.boundingSphere.radius += wind * 1.25;

  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: kind === 'crystal' ? 0.53 : 0.91,
    side:
      impostor ||
      kind === 'tuft' ||
      kind === 'flowers' ||
      (kind === 'broadleaf' && style === 'coast')
        ? DoubleSide
        : FrontSide,
    ...(kind === 'crystal' && style === 'ember'
      ? { emissive: ENVIRONMENT_ART[style].accent, emissiveIntensity: 0.16 }
      : {}),
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBreeze = breeze;
    shader.uniforms.uTerrainCoverage = terrainCoverage;
    shader.uniforms.uSceneryEye = cameraLocal;
    shader.uniforms.uOnFoot = onFoot;
    if (mist)
      Object.assign(shader.uniforms, mist.field.uniforms, {
        uSceneryRadius: mist.radius,
        uScenerySun: mist.sun,
      });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 sceneryCoverage; varying vec2 vCoverage; uniform float uBreeze; uniform vec3 uSceneryEye; uniform float uOnFoot;
        ${authored ? 'attribute vec2 scenerySurface; varying vec2 vScenerySurface;' : ''}
        ${mist ? `uniform float uSceneryRadius; uniform vec3 uScenerySun; varying vec4 vSceneryMist; varying float vLeafFill; ${valleyMist}` : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vCoverage = sceneryCoverage;
      ${authored ? 'vScenerySurface = scenerySurface;' : ''}
      ${
        mist
          ? `
      vec3 delta = ((instanceMatrix*vec4(position,1.)).xyz-uSceneryEye)/uSceneryRadius;
      float travel=length(delta);
      vLeafFill=smoothstep(-.03,.39,dot(normalize(instanceMatrix[3].xyz),uScenerySun))
        *(.14+.24*clamp(position.y,0.,1.));
      vSceneryMist=valleyInscatter(uSceneryEye/uSceneryRadius,delta/max(1e-8,travel),travel,uScenerySun);
      `
          : ''
      }
      // Use the live eye rather than the asynchronous batch-refresh position.
      vec3 treeOrigin = instanceMatrix[3].xyz - uSceneryEye;
      if (${tree ? 'uOnFoot < .5' : kind === 'rock' ? 'false' : 'uOnFoot > .5'} && dot(treeOrigin, treeOrigin) < 2304.) {
        vec3 canopyCenter = treeOrigin + .52 * instanceMatrix[1].xyz;
        vec3 width = instanceMatrix[0].xyz;
        vec3 height = instanceMatrix[1].xyz;
        float radius = sqrt(.3721 * dot(width, width) + .2116 * dot(height, height));
        vCoverage *= smoothstep(radius + 2.5, radius + 7., length(canopyCenter));
      }
      if (vCoverage.y < .001) { gl_Position=vec4(2.,2.,2.,1.); return; }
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
        `#include <common>
        varying vec2 vCoverage; uniform float uTerrainCoverage;
        ${authored ? 'varying vec2 vScenerySurface;' : ''}
        ${mist ? 'varying vec4 vSceneryMist; varying float vLeafFill;' : ''}`,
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
    if (authored)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = vScenerySurface.x;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vScenerySurface.y;',
        );
    if (mist)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `// Backlit leaves transmit sunlight, with darker stems near their roots.
        float leaf=smoothstep(.02,.075,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));
        outgoingLight+=diffuseColor.rgb*(leaf*vLeafFill);
        outgoingLight=outgoingLight*(1.-vSceneryMist.a)+vSceneryMist.rgb;
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `scenery/${wind}/${Number(authored)}/${Boolean(mist)}`;
  const mesh = new InstancedMesh(geometry, material, capacity);
  if (kind === 'rock' && !impostor) mesh.userData.starCaster = 5;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // Three selects USE_INSTANCING_COLOR at compile time. Allocate the same
  // bounded attribute that setColorAt would create on the first visible frame.
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  mesh.count = 0;
  mesh.visible = false;
  mesh.boundingSphere = new Sphere();
  const bounds = new Box3();
  const target = geometry.boundingSphere;
  const reach = target ? target.radius + target.center.length() : 1;
  const triangles = (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
  const bytes =
    Object.values(geometry.attributes).reduce((n, a) => n + a.array.byteLength, 0) +
    (geometry.index?.array.byteLength ?? 0) +
    capacity * 19 * 4;
  return { mesh, coverage, capacity, bytes, kind, regional, bounds, reach, triangles, padding: 0 };
}

function distributeAcrossTiles(
  tiles: readonly ReadySceneryTile[],
  lod: ReadySceneryTile['tile']['lod'],
  add: (item: SceneryInstance, fade: number, stand: ReturnType<Woodland['stand']>) => void,
  woodland?: Woodland,
) {
  const packets = tiles
    .filter(({ tile }) => tile.lod === lod)
    .map((tile) => ({ ...tile, stand: woodland?.stand(tile.tile) }));
  const max = packets.reduce((length, tile) => Math.max(length, tile.instances.length), 0);
  // Worker packets are ranked by stable per-instance variation. Interleaving
  // lets a tight family budget thin each tile instead of erasing the last tiles.
  for (let slot = 0; slot < max; slot++) {
    for (const tile of packets) {
      const item = tile.instances[slot];
      if (item) add(item, tile.fade, tile.stand);
    }
  }
}

export function createSceneryBatches(style: EnvironmentArt, mist?: SceneryMist) {
  const onFoot = { value: 0 };
  const root = new Group();
  const breeze = { value: 0 };
  const cameraLocal = { value: new Vector3() };
  const terrainCoverage = { value: 1 };
  const batches = new Map<string, ReturnType<typeof createBatch>>();
  const published = new Map<SceneryKind, number>();
  const releases: (() => void)[] = [];
  const assets = { ready: 0, failed: 0, revision: 0 };
  let latestPublish = -Infinity;
  const shade = createSceneryShade(style);
  const shadow = new InstancedMesh(shade.geometry, shade.material, SCENERY_SHADE_LIMIT);
  shadow.instanceMatrix.setUsage(DynamicDrawUsage);
  shadow.count = 0;
  shadow.visible = false;
  root.add(shadow);
  const reserveShade = reserveVisualBytes(SCENERY_SHADE_LIMIT * 16 * 4 + 128);

  function admit(
    key: string,
    kind: SceneryKind,
    capacity: number,
    regional: boolean,
    geometry: BufferGeometry,
    impostor = false,
  ) {
    const batch = createBatch(
      kind,
      style,
      capacity,
      regional,
      breeze,
      cameraLocal,
      terrainCoverage,
      geometry,
      impostor,
      mist,
      onFoot,
    );
    const release = reserveVisualBytes(batch.bytes);
    if (!release) {
      batch.mesh.geometry.dispose();
      batch.mesh.material.dispose();
      batch.mesh.dispose();
      return false;
    }
    releases.push(release);
    batches.set(key, batch);
    root.add(batch.mesh);
    return true;
  }
  function addModel(kind: SceneryKind, model: SceneryModel | undefined, now = performance.now()) {
    const config = SCENERY_FAMILIES[kind];
    const close = model ? (config.close ?? 0) : 0;
    const hasRegional = config.regional > 0;
    const admitted = admit(
      kind,
      kind,
      config.local - close,
      false,
      (hasRegional ? model?.[1] : model?.[2]) ?? createSceneryGeometry(kind, style),
    );
    if (hasRegional) {
      const right = model?.[2].clone();
      const low = config.impostor && model ? canopyImpostor(model[2]) : null;
      for (let side = 0; side < 2; side++) {
        admit(
          `${kind}/${side}`,
          kind,
          config.regional,
          true,
          (side === 0 ? model?.[2] : right) ?? createSceneryGeometry(kind, style, true),
        );
      }
      if (config.impostor && low) admit(`${kind}/impostor`, kind, config.impostor, true, low, true);
    }
    if (model) {
      const detailed = hasRegional ? model[0] : model[1];
      if (close) admit(`${kind}/close`, kind, close, false, detailed);
      else detailed.dispose();
      if (!hasRegional) model[0].dispose();
      if (admitted) assets.ready++;
      else assets.failed++;
    } else if (sceneryModels[style][kind]) assets.failed++;
    assets.revision++;
    latestPublish = now;
    published.set(kind, latestPublish);
  }
  for (const family of Object.keys(SCENERY_FAMILIES)) {
    const kind = family as SceneryKind;
    if (includesKind(style, kind) && !sceneryModels[style][kind]) addModel(kind, undefined);
  }
  const dispose = () => {
    for (const { mesh } of batches.values()) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    shade.geometry.dispose();
    shade.material.dispose();
    shadow.dispose();
    reserveShade?.();
    for (const release of releases) release();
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
  const toItem = new Vector3();
  const detailWeights = new Map<string, number>();
  const localWeights = new Map<string, number>();
  const regionIds = new Set<string>();
  const weights = { detail: 0, regional: 0, upgrade: 0, close: 0, crown: 0 };
  const counts = { local: 0, regional: 0, dropped: 0, triangles: 0 };
  const byKind: Partial<Record<SceneryKind, number>> = {};
  const placement = new WeakMap<SceneryInstance, { matrix: Matrix4; color: Color }>();

  function place(item: SceneryInstance) {
    let cached = placement.get(item);
    if (cached) return cached;
    position.fromArray(item.position);
    const frame = sceneryFrame(item);
    rotation.set(frame.x, frame.y, frame.z, frame.w);
    matrix.compose(position, rotation, scale.set(item.width, item.height, item.width));
    const warmth = item.warmth - 0.5;
    const v = item.tint;
    cached = {
      matrix: matrix.clone(),
      color: tint.setRGB(v * (1 - warmth * 0.15), v, v * (1 + warmth * 0.16)).clone(),
    };
    if (
      (style === 'meadow' || style === 'orchard') &&
      (item.kind === 'broadleaf' || item.kind === 'conifer')
    ) {
      // Match the baked palette, including copper alders, through the mesh handoff.
      const tone = item.detailRank;
      if (item.kind === 'broadleaf' && tone > 0.935)
        cached.color.setRGB(
          v * (4.4 + (tone - 0.935) * 43),
          v * (0.58 + (tone - 0.935) * 17),
          v * 0.64,
        );
      else cached.color.setRGB(v * (0.86 + tone * 1.9), v * (1.15 + tone * 0.95), v * 1.55);
    }
    placement.set(item, cached);
    return cached;
  }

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
    const fixed = place(item);
    const i = batch.mesh.count++;
    counts.triangles += batch.triangles;
    batch.mesh.setMatrixAt(i, fixed.matrix);
    batch.mesh.setColorAt(i, fixed.color);
    batch.bounds.expandByPoint(position.fromArray(item.position));
    batch.padding = Math.max(batch.padding, batch.reach * Math.max(item.width, item.height));
    batch.coverage.setXY(i, from, to);
    byKind[item.kind] = (byKind[item.kind] ?? 0) + 1;
    return true;
  }

  function flush() {
    for (const { mesh, coverage, bounds, padding } of batches.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor, coverage]) {
        if (!attribute) continue;
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
      if (mesh.boundingSphere) {
        bounds.getBoundingSphere(mesh.boundingSphere);
        mesh.boundingSphere.radius += padding;
      }
    }
    shadow.visible = shadow.count > 0;
    if (shadow.visible) {
      shadow.instanceMatrix.clearUpdateRanges();
      shadow.instanceMatrix.addUpdateRange(0, shadow.count * 16);
      shadow.instanceMatrix.needsUpdate = true;
      shadow.computeBoundingSphere();
    }
  }

  const reserved = new Set<string>();
  const neighbours: WalkingProp[] = [];
  function update(
    tiles: readonly ReadySceneryTile[],
    eye: Vector3,
    ground: Vector3,
    east: Readonly<LogicalVector>,
    projectedScale: number,
    quality: ReturnType<typeof resolveGraphics>,
    now: number,
    view?: { direction: Vector3; cornerCosine: number },
    woodland?: Woodland,
    nearby?: readonly WalkingProp[],
  ) {
    const start = performance.now();
    const modelCoverage = (kind: SceneryKind) => range(0, 550, now - (published.get(kind) ?? now));
    const radius = ground.length();
    const detailRange = quality.sceneryDetailRange;
    const coverageOf = (item: SceneryInstance, hasCanopy = false) => {
      position.fromArray(item.position);
      center.copy(position).setLength(radius);
      toItem.copy(position).sub(eye);
      const eyeDistance = toItem.length();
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
      if (view) {
        const margin = 0.19 + Math.min(0.17, item.height / Math.max(12, eyeDistance));
        const cosine = toItem.dot(view.direction) / Math.max(1, eyeDistance);
        const visible = range(
          view.cornerCosine - margin * 2,
          view.cornerCosine - margin * 0.62,
          cosine,
        );
        lod.detail *= visible;
        lod.regional *= visible;
      }
      if (hasCanopy) {
        // The entire woodland remains resident behind the small set of close mesh upgrades.
        const pixels =
          (Math.max(item.width, item.height) * projectedScale) / Math.max(1, eyeDistance);
        lod.upgrade = range(143, 196, pixels) * (1 - range(86, 148, eyeDistance));
        lod.close = range(166, 230, pixels);
      } else if (item.kind === 'broadleaf' || item.kind === 'conifer') {
        if (!item.regional) {
          const density = 1 - 0.62 * range(130, 570, eyeDistance);
          lod.detail *= 1 - range(density - 0.09, density + 0.02, item.detailRank);
        }
      }
      return lod;
    };
    for (const batch of batches.values()) {
      batch.mesh.count = 0;
      batch.bounds.makeEmpty();
      batch.padding = 0;
    }
    shadow.count = 0;
    counts.local = counts.regional = counts.dropped = counts.triangles = 0;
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
      const impostor = batches.get(`${item.kind}/impostor`);
      const available = batch && batch.mesh.count < batch.capacity;
      const availableLow = impostor && impostor.mesh.count < impostor.capacity;
      let split = from;
      if (available) {
        const end = availableLow ? from + (to - from) * weights.crown : to;
        if (end - from >= 0.012 && write(batch, item, from, end)) {
          split = end;
          counts.regional++;
        }
      }
      if (availableLow && to - split >= 0.012 && write(impostor, item, split, to)) {
        counts.regional++;
        return true;
      }
      if (split > from) return true;
      counts.dropped++;
      return false;
    };
    // Reserve the first slots for collision-bearing neighbours, even before
    // worker packets arrive. Never render a second copy from another tier.
    reserved.clear();
    neighbours.length = 0;
    if (nearby) {
      neighbours.push(...nearby);
      const distance = (prop: WalkingProp) =>
        position.fromArray(prop.item.position).distanceToSquared(eye);
      neighbours.sort((a, b) => distance(a) - distance(b));
    }
    for (const { tile, item } of neighbours) {
      const batch = batches.get(item.kind);
      if (!batch) continue;
      const close = batches.get(`${item.kind}/close`);
      const target = close && close.mesh.count < close.capacity ? close : batch;
      if (!write(target, item, 0, 1)) continue;
      reserved.add(item.id);
      counts.local++;
      const stand = woodland?.stand(tile);
      const index = item.canopySlot === undefined ? 0 : stand?.packet.slots[item.canopySlot];
      if (stand && index) {
        stand.detail.setX(index - 1, 1);
        stand.detail.needsUpdate = true;
        stand.touched = true;
      }
    }
    distributeAcrossTiles(
      tiles,
      'local',
      (item, tileFade, stand) => {
        if (reserved.has(item.id)) return;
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
        const treeIndex =
          item.canopySlot === undefined ? 0 : (stand?.packet.slots[item.canopySlot] ?? 0);
        const lod = coverageOf(item, treeIndex > 0);
        const local = tileFade * lod.detail * modelCoverage(item.kind);
        const hasProxy = SCENERY_FAMILIES[item.kind].regional > 0;
        let detail = local * (hasProxy ? lod.upgrade : 1);
        const close = batches.get(`${item.kind}/close`);
        let high = detail * lod.close * quality.detail;
        if (close && high >= 0.012 && write(close, item, 0, high)) counts.local++;
        else high = 0;
        if (detail - high >= 0.012 && write(batch, item, high, detail)) counts.local++;
        else detail = high;
        if (stand && treeIndex) {
          if (detail > 0) {
            stand.detail.setX(treeIndex - 1, detail);
            stand.detail.needsUpdate = true;
            stand.touched = true;
          }
          return;
        }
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
        radial.set(position.x, position.y, position.z).normalize();
        normal.fromArray(item.normal);
        if (
          reserveShade &&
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
      },
      woodland,
    );
    distributeAcrossTiles(
      tiles,
      'regional',
      (item, tileFade, stand) => {
        if (reserved.has(item.id)) return;
        if (stand && item.canopySlot !== undefined) return;
        const lod = coverageOf(item);
        const detail = detailWeights.get(item.id) ?? 0;
        const cover = Math.max(
          localWeights.get(item.id) ?? 0,
          lod.regional * tileFade * modelCoverage(item.kind),
        );
        const end = Math.max(cover, detail);
        if (end - detail < 0.012) return;
        proxy(item, detail, end);
      },
      woodland,
    );
    flush();
    return performance.now() - start;
  }

  return {
    root,
    onFoot,
    breeze,
    cameraLocal,
    terrainCoverage,
    update,
    dispose,
    counts,
    byKind,
    batches,
    addModel,
    assets,
    isPublishing: (now: number) => latestPublish + 550 > now,
  };
}
