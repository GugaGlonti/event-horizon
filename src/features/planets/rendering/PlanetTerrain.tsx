import { useFrame } from '@react-three/fiber';
import {
  memo,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  type CubeTexture,
  type Frustum,
  type Group,
  Matrix4,
  type Mesh,
  PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  type Sphere,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { weatherPhase } from '@/engine/planetary/environment';
import { ENVIRONMENT_ART, environmentArt, linearRgb } from '@/engine/planetary/environmentArt';
import { surfacePalette } from '@/engine/planetary/surfaceDescription';
import { TerrainCoverage, terrainParent } from '@/engine/planetary/terrainCoverage';
import { stitchTerrainEdges, terrainEdgeSources } from '@/engine/planetary/terrainEdges';
import {
  type PatchMesh,
  patchKey,
  selectTerrainPatches,
  type TerrainPatch,
  terrainDepthAt,
  terrainRoots,
  terrainSplitKeys,
} from '@/engine/planetary/terrainLod';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { planetCoverInputs } from '@/engine/rendering/planetCover';
import { PLANET_SURFACE_ORDER, planetSurfaceStencil } from '@/engine/rendering/planetDepth';
import { renderDiagnostics, traceRendering } from '@/engine/rendering/renderDiagnostics';
import { advanceBlend, focalPixels, smoothLod } from '@/engine/rendering/renderLod';
import { shadowInputs } from '@/engine/rendering/starShadow';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { CloudNoise } from '@/features/planets/rendering/cloudNoise';
import { SurfaceInspectionContext } from '@/features/planets/rendering/surfaceInspection';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useFlightStore } from '@/stores/flightStore';
import { useSceneStore } from '@/stores/sceneStore';
import { apronCoverage } from './apronCoverage';
import { atmosphereUniforms } from './atmosphereMaterial';
import { BankSurface } from './BankSurface';
import { CityGlow, cityUniforms } from './cityGlow';
import { frontThreshold, publishStorms, stormUniforms, weatherBands } from './cloudPolicy';
import type { PlanetGeneration } from './PlanetGeneration';
import { surfacePatterns } from './regionalSurface';
import { SyntheticSurface } from './SyntheticVision';
import { snowCover } from './snowCover';
import { sampleStarlight, stellarUniforms } from './stellarLighting';
import { type TerrainLeaf, terrainBatch, terrainCells } from './terrainBatch';
import { beyondSeaHorizon, patchTangent } from './terrainHorizon';
import {
  createTerrainDetail,
  setTerrainDraw,
  terrainFragment,
  terrainVertex,
} from './terrainMaterial';
import { useRegionalMap } from './useRegionalMap';
import { useTerrainBrush } from './useTerrainBrush';
import { valleyMistUniforms } from './valleyMist';
import { PLANET_VISUAL_BYTES, reserveVisualBytes, visualMetrics } from './visualBudget';

interface CachedPatch extends TerrainLeaf {
  anchor: LogicalVector;
  positions: Float32Array<ArrayBuffer>;
  release: () => void;
  coarseBounds: Sphere | undefined;
  coarseTangent: number;
  edgeSignature: string;
}
export const terrainMetrics = { patches: 0, cache: 0, generationMs: 0, maxGenerationMs: 0 };
const MAX_CACHED_PATCHES = 384;

const TerrainCell = memo(function TerrainCell({
  leaves,
  material,
  coverage,
  weight,
}: {
  leaves: TerrainLeaf[];
  material: ShaderMaterial;
  coverage: TerrainCoverage;
  weight: RefObject<number>;
}) {
  const mesh = useRef<Mesh>(null);
  const light = useContext(FlightLightingContext);
  const [a, b, c, d] = leaves;
  const batch = useMemo(
    () => terrainBatch([a, b, c, d].filter((leaf) => leaf !== undefined)),
    [a, b, c, d],
  );
  // The opaque shader is shared. Retain the exact morph and offsets for this cell's overlay.
  const patch = useMemo(
    () => ({ uMorph: { value: 0 }, uPatchOrigins: { value: batch.origins } }),
    [batch],
  );
  const materials = useMemo(() => [material], [material]);
  useLayoutEffect(() => {
    const node = mesh.current;
    if (!light || !node) return;
    const select = (frustum: Frustum) => {
      if (!node.visible || !node.parent?.visible) return;
      if (!batch.select(node.matrixWorld, frustum)) return node;
      light.visibility.mergedTerrainDraws += batch.savings();
    };
    light.visibility.terrain.add(select);
    return () => {
      light.visibility.terrain.delete(select);
      batch.geometry.dispose();
    };
  }, [batch, light]);
  useLayoutEffect(() => {
    batch.refresh();
  });
  return (
    <mesh
      ref={mesh}
      renderOrder={PLANET_SURFACE_ORDER}
      geometry={batch.geometry}
      frustumCulled={false}
      material={materials}
      dispose={null}
      onBeforeRender={() => {
        if (!a || !material.uniforms.uPatchOrigins) return;
        material.uniforms.uPatchOrigins.value = batch.origins;
        material.uniformsNeedUpdate = true;
        patch.uMorph.value = coverage.morph(a.patch, performance.now());
        setTerrainDraw(material, patch.uMorph.value, weight.current, a.patch.level);
      }}
    >
      <SyntheticSurface patch={patch} />
    </mesh>
  );
});

/** Geometry is generated off-thread, cached with a hard cap, and atomically replaces its parent. */
export function PlanetTerrain({
  body,
  session,
  onReady,
  weight,
  aerial,
  generation,
  atlas,
  star,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  onReady: () => void;
  weight: RefObject<number>;
  aerial: RefObject<number>;
  generation: PlanetGeneration;
  atlas: CubeTexture | null;
  star: CelestialDefinition | undefined;
}) {
  const inspection = useContext(SurfaceInspectionContext);
  const sea = body.ocean ? body.radius + body.ocean.level : 0;
  const eyeAxis = useMemo(() => new Vector3(), []);
  const viewerLight = useContext(FlightLightingContext);
  const system = session.renderWorld.definition;
  const aprons = useMemo(() => apronCoverage(system, body), [system, body]);
  const selectedMode = useSceneStore((state) => state.labDebugMode);
  const debug = import.meta.env.DEV
    ? (selectedMode ?? new URLSearchParams(location.search).get('environmentDebug'))
    : null;
  const ready = useRef(false);
  const requestedAt = useRef(performance.now());
  const root = useRef<Group>(null);
  const [visible, setVisible] = useState<CachedPatch[]>([]);
  const cells = useMemo(() => Array.from(terrainCells(visible)), [visible]);
  const displayed = useRef<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    displayed.current = new Set(visible.map(({ patch }) => patchKey(patch)));
  }, [visible]);
  const cache = useMemo(() => new Map<string, CachedPatch>(), []);
  const target = useRef(terrainRoots());
  const drain = useRef(() => {});
  const coverage = useMemo(() => new TerrainCoverage(), []);
  const elapsed = useRef(1);
  const detail = useMemo(createTerrainDetail, []);
  const brush = useTerrainBrush();
  const snow = useMemo(() => snowCover(body), [body]);
  useEffect(() => () => snow?.dispose(), [snow]);
  const region = useRegionalMap(body, true, generation, 'relief');
  const palette = useMemo(() => surfacePalette(body), [body]);
  const art = ENVIRONMENT_ART[environmentArt(body)];
  const quality = useSceneStore((state) => state.graphics);
  const animate = useRotationEnabled();
  const cloudNoise = useContext(CloudNoise);
  const lights = useContext(CityGlow);
  const air = useMemo(() => atmosphereUniforms(body), [body]);
  const mist = useMemo(() => valleyMistUniforms(body), [body]);
  const lighting = useMemo(() => stellarUniforms(star), [star]);
  const field = useSyncExternalStore(session.fleet.subscribe, () =>
    session.visit?.outdoors?.body.id === body.id ? session.visit.outdoors : null,
  );
  const width = (body.terrain?.patchResolution ?? 16) + 1;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        ...planetSurfaceStencil,
        wireframe: debug === 'terrain',
        // One active terrain program. Remove other archetypes' material work at compile time.
        defines: {
          ...(field ? { WALKING_BANK: 1 } : {}),
          ...(snow ? { FRESH_SNOW: 1 } : {}),
          PATCH_VERTICES: width * (width + 4), // grid and four edge skirts
          TERRAIN_TYPE: surfacePatterns[body.surface.pattern].toFixed(1),
        },
        vertexShader: terrainVertex,
        fragmentShader: terrainFragment,
        uniforms: {
          ...shadowInputs(viewerLight ?? undefined),
          ...(viewerLight?.planetCover.uniforms ?? planetCoverInputs()),
          ...region.uniforms,
          ...snow?.uniforms,
          ...(field
            ? {
                uBank: { value: 0 },
                uInlay: { value: 0 },
                uBankCenter: { value: new Vector3() },
                uBankX: { value: new LogicalVector() },
                uBankZ: { value: new LogicalVector() },
                uBankBounds: { value: new Vector4() },
              }
            : {}),
          uApron: { value: new Matrix4() },
          uApronActive: { value: false },
          uAerial: { value: 0 },
          uLandRelief: { value: body.terrain?.relief ?? 1 },
          uOceanRadius: { value: sea },
          uSeaLevel: { value: body.ocean?.level ?? -10000 },
          uPatchOrigins: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] },
          uPatchDepth: { value: 0 },
          uTerrainWeight: { value: 1 },
          uEnvironmentDebug: {
            value:
              debug === 'density' ? 1 : debug === 'biome' ? 2 : debug === 'terrain-lod' ? 3 : 0,
          },
          ...air,
          ...mist.uniforms,
          ...lighting,
          ...cityUniforms(body, lights),
          uAnimation: { value: new Vector2() },
          uWeatherBands: { value: new Vector4() },
          uFrontThreshold: { value: new Vector2() },
          ...stormUniforms(),
          uCloudNoise: { value: cloudNoise },
          uClouds: { value: body.climate?.cloudCover ?? 0 },
          uSeed: { value: (body.surface.seed % 1024) * 0.63 },
          uDetailQuality: { value: 0 },
          uShadowSamples: { value: 0 },
          uTerrainMap: { value: null },
          uMapStrength: { value: 0 },
          uReliefRatio: { value: (body.terrain?.relief ?? 0) / body.radius },
          uLocalLight: { value: new Vector3() },
          uMorph: { value: 1 },
          uRadius: { value: body.radius },
          uShipCenter: { value: new Vector3() },
          uShipRight: { value: new Vector3() },
          uShipForward: { value: new Vector3() },
          uShipContact: { value: 0 },
          uFlightLamps: { value: new Vector2() },
          uGlowForest: { value: Number(body.id === 'elysium') },
          uDetail: { value: detail },
          uPackedBrush: { value: null },
          uBrushWeight: { value: 0 },
          uVegetation: { value: new Vector3(...palette.vegetation) },
          uForestTone: { value: new Vector3(...palette.woodland) },
          uShade: { value: new Vector3(...linearRgb(art.shade)) },
          uStone: { value: new Vector3(...palette.stone) },
          uSediment: { value: new Vector3(...palette.sediment) },
          uFrozen: { value: new Vector3(...palette.frozen) },
        },
      }),
    [
      body,
      width,
      sea,
      field,
      viewerLight,
      region.uniforms,
      snow,
      cloudNoise,
      detail,
      palette,
      art,
      air,
      mist,
      lighting,
      lights,
      debug,
    ],
  );
  const scratch = useMemo(
    () => ({
      point: new Vector3(),
      direction: new Vector3(),
      rotation: new Quaternion(),
      previousEye: new Vector3(),
      pilot: new Vector3(),
      localEye: new Vector3(),
      toBody: new Matrix4(),
      lead: new Vector3(),
    }),
    [],
  );
  useEffect(() => {
    let disposed = false,
      busy = false;
    let runningKey = '';
    const completed = new Map<
      string,
      { patch: TerrainPatch; data: PatchMesh; ms: number; readyAt: number }
    >();
    let cancel = () => {};
    const desired = new Map<string, TerrainPatch>();
    let shown = new Set<string>();
    let lastLeaves: CachedPatch[] = [];
    const failures = new Map<string, number>();
    const add = (patch: TerrainPatch) => {
      const key = patchKey(patch);
      if (desired.has(key)) return;
      desired.set(key, patch);
      if (patch.level > 0) add(terrainParent(patch));
    };
    const pump = () => {
      if (disposed || busy || completed.size >= 4) return;
      // Preserve the coarsest-first order and stable ties without building
      // and sorting a fresh request list on every frame.
      let next: TerrainPatch | undefined;
      for (const [key, candidate] of desired) {
        if (next && candidate.level >= next.level) continue;
        if (cache.has(key) || completed.has(key) || (failures.get(key) ?? 0) >= 2) continue;
        next = candidate;
        if (candidate.level === 0) break;
      }
      if (next) {
        busy = true;
        runningKey = patchKey(next);
        traceRendering('terrain-request', runningKey);
        cancel = generation.request(
          `${body.id}/terrain/${patchKey(next)}`,
          next.level === 0 ? 0 : 1,
          { kind: 'terrain', body, patch: next },
          (response) => {
            if (disposed || response.result.kind !== 'terrain') return;
            busy = false;
            completed.set(patchKey(next), {
              patch: next,
              data: response.result.data,
              ms: response.ms,
              readyAt: performance.now(),
            });
            pump();
          },
          () => {
            busy = false;
            const key = patchKey(next);
            failures.set(key, (failures.get(key) ?? 0) + 1);
          },
        );
      }
    };
    const receive = (patch: TerrainPatch, data: PatchMesh, ms: number) => {
      if (disposed) return;
      const bytes =
        data.positions.byteLength +
        data.coarse.byteLength +
        data.normals.byteLength +
        data.elevations.byteLength +
        data.directions.byteLength +
        data.cover.byteLength +
        data.climate.byteLength +
        data.wetness.byteLength +
        data.indices.byteLength +
        data.elevations.length;
      // Preserve the six roots and initial refinement before spending memory on shadows.
      if (cache.size < 24 && visualMetrics.bytes + bytes > PLANET_VISUAL_BYTES)
        viewerLight?.yieldToTerrain?.(patch.level === 0);
      // A city inspection can fill the shared graphics budget before the cache
      // reaches its patch limit. Trade only obsolete, unpinned tiles for new detail.
      if (
        cache.size >= MAX_CACHED_PATCHES ||
        (inspection && visualMetrics.bytes + bytes > PLANET_VISUAL_BYTES)
      ) {
        const pinned = new Set(coverage.pinned);
        const unused = [...cache].find(
          ([key]) =>
            !desired.has(key) && !shown.has(key) && !pinned.has(key) && !displayed.current.has(key),
        );
        if (!unused) return;
        unused[1].geometry.dispose();
        unused[1].release();
        cache.delete(unused[0]);
      }
      const release = reserveVisualBytes(bytes);
      if (!release) return;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(data.positions.slice(), 3));
      const edgeLock = new Uint8Array(data.elevations.length);
      const resolution = body.terrain?.patchResolution ?? 16;
      const width = resolution + 1;
      for (let i = 0; i < edgeLock.length; i++) {
        let x = i % width;
        let y = Math.floor(i / width);
        if (y >= width) {
          const skirt = y - width;
          const k = x;
          x = skirt === 0 ? k : skirt === 1 ? resolution : skirt === 2 ? resolution - k : 0;
          y = skirt === 0 ? 0 : skirt === 1 ? k : skirt === 2 ? resolution : resolution - k;
        }
        // Siblings morph in lockstep. Exterior boundaries stay on stitched visible edges.
        if (
          (x === 0 && patch.x % 2 === 0) ||
          (x === resolution && patch.x % 2 === 1) ||
          (y === 0 && patch.y % 2 === 0) ||
          (y === resolution && patch.y % 2 === 1)
        )
          edgeLock[i] = 1;
      }
      geometry.setAttribute('aEdgeLock', new BufferAttribute(edgeLock, 1));
      geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
      geometry.setAttribute('aCoarse', new BufferAttribute(data.coarse, 3));
      geometry.setAttribute('aElevation', new BufferAttribute(data.elevations, 1));
      geometry.setAttribute('aDirection', new BufferAttribute(data.directions, 3));
      geometry.setAttribute('aCover', new BufferAttribute(data.cover, 4));
      geometry.setAttribute('aClimate', new BufferAttribute(data.climate, 4));
      geometry.setAttribute('aWetness', new BufferAttribute(data.wetness, 1, true));
      geometry.setIndex(new BufferAttribute(data.indices, 1));
      geometry.computeBoundingSphere();
      const bounds = geometry.boundingSphere;
      if (bounds) {
        const sample = new Vector3();
        for (let i = 0; i < data.coarse.length; i += 3)
          bounds.radius = Math.max(
            bounds.radius,
            sample.fromArray(data.coarse, i).distanceTo(bounds.center),
          );
      }
      const anchor = new LogicalVector().fromArray(data.anchor);
      const coarseTangent = sea ? patchTangent(anchor, data.coarse, sea) : 0;
      if (sea)
        geometry.userData.tangent = Math.max(
          coarseTangent,
          patchTangent(anchor, data.positions, sea),
        );
      cache.set(patchKey(patch), {
        patch,
        geometry,
        anchor,
        center: new Vector3(anchor.x, anchor.y, anchor.z),
        aboveHorizon: true,
        coarseTangent,
        positions: data.positions,
        release,
        coarseBounds: bounds?.clone(),
        edgeSignature: '|||',
      });
      terrainMetrics.generationMs = ms;
      terrainMetrics.maxGenerationMs = Math.max(terrainMetrics.maxGenerationMs, ms);
      traceRendering('terrain-ready', patchKey(patch));
    };
    drain.current = () => {
      const start = performance.now();
      const cap = useSceneStore.getState().graphics.terrainUploads;
      let budget = cap;
      let uploads = 0;
      for (const [key, { patch, data, ms, readyAt }] of completed) {
        if (!desired.has(key)) {
          completed.delete(key);
          continue;
        }
        if (!uploads) {
          budget =
            viewerLight?.pacing.uploads(
              cap,
              start - readyAt,
              patch.level === 0 || !weight.current,
            ) ?? cap;
          if (!budget) break;
        }
        completed.delete(key);
        receive(patch, data, ms);
        if (++uploads === budget || performance.now() - start > 1.1) break;
      }
      // The scheduler pumps on selection and completion. An idle frame
      // cannot make another request eligible unless it freed a queue slot.
      if (uploads) pump();
    };
    const interval = setInterval(() => {
      desired.clear();
      for (const patch of target.current) add(patch);
      for (const key of failures.keys()) if (!desired.has(key)) failures.delete(key);
      if (busy && !desired.has(runningKey)) {
        cancel();
        busy = false;
      }
      coverage.update(
        target.current,
        cache,
        performance.now(),
        useSceneStore.getState().graphics.leaves,
        traceRendering,
        weight.current > 0,
      );
      const leaves = [...coverage.leaves.keys()].flatMap((key) => {
        const entry = cache.get(key);
        return entry ? [entry] : [];
      });
      const keep = new Set(coverage.leaves.keys());
      const pinned = new Set(coverage.pinned);
      if (leaves.length !== lastLeaves.length || leaves.some((p, i) => p !== lastLeaves[i])) {
        const coverage = new Map(leaves.map((entry) => [patchKey(entry.patch), entry]));
        for (const entry of leaves) {
          const position = entry.geometry.getAttribute('position');
          const sources = terrainEdgeSources(entry.patch, coverage);
          const signature = sources
            .map((source) => (source ? patchKey(source.patch) : ''))
            .join('|');
          if (signature !== entry.edgeSignature && position.array instanceof Float32Array) {
            entry.edgeSignature = signature;
            stitchTerrainEdges(
              entry,
              coverage,
              body.terrain?.patchResolution ?? 16,
              position.array,
              sources,
            );
            position.needsUpdate = true;
            if (sea)
              entry.geometry.userData.tangent = Math.max(
                entry.coarseTangent,
                patchTangent(entry.anchor, position.array, sea),
              );
            entry.geometry.computeBoundingSphere();
            if (entry.coarseBounds) entry.geometry.boundingSphere?.union(entry.coarseBounds);
          }
        }
        lastLeaves = leaves;
        setVisible(leaves);
      }
      shown = keep;
      for (const [key, entry] of cache)
        if (
          cache.size > 256 &&
          !desired.has(key) &&
          !keep.has(key) &&
          !pinned.has(key) &&
          !displayed.current.has(key)
        ) {
          entry.geometry.dispose();
          entry.release();
          cache.delete(key);
        }
      terrainMetrics.patches = leaves.length;
      terrainMetrics.cache = cache.size;
      renderDiagnostics.terrainDepth = leaves.reduce(
        (depth, leaf) => Math.max(depth, leaf.patch.level),
        0,
      );
      renderDiagnostics.terrainTransitions = coverage.pending;
      pump();
    }, 100);
    return () => {
      disposed = true;
      drain.current = () => {};
      clearInterval(interval);
      cancel();
      for (const entry of cache.values()) {
        entry.geometry.dispose();
        entry.release();
      }
      cache.clear();
      coverage.clear();
      renderDiagnostics.terrainDepth = renderDiagnostics.terrainTransitions = 0;
      terrainMetrics.patches = terrainMetrics.cache = terrainMetrics.generationMs = 0;
    };
  }, [body, cache, coverage, generation, weight, inspection, viewerLight, sea]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    if (material.uniforms.uTerrainMap) material.uniforms.uTerrainMap.value = atlas;
    if (material.uniforms.uMapStrength) material.uniforms.uMapStrength.value = 0;
  }, [material, atlas]);
  useEffect(() => {
    const release = reserveVisualBytes((128 * 128 * 4 * 4) / 3);
    return () => {
      detail.dispose();
      release?.();
    };
  }, [detail]);
  const coveredFaces = useMemo(
    () => new Set(visible.map((entry) => entry.patch.face)).size,
    [visible],
  );
  useFrame(({ camera, size, viewport }, dt) => {
    drain.current();
    const world = session.renderWorld,
      center = world.positions.get(body.id);
    const group = root.current;
    if (!center || !group) return;
    group.position.copy(center).sub(session.origin.position);
    bodyRotation(body, world.time, group.quaternion);
    if (mist.count) mist.rotate(group.quaternion);
    scratch.rotation.copy(group.quaternion).invert();
    scratch.localEye.copy(camera.position).sub(group.position).applyQuaternion(scratch.rotation);
    const distance = scratch.localEye.length();
    const active = material.uniforms.uApronActive;
    const apron = material.uniforms.uApron;
    if (active && apron) {
      active.value = false;
      for (const site of aprons) {
        if (site.center.distanceToSquared(scratch.localEye) > 1600 ** 2) continue;
        group.updateMatrix();
        scratch.toBody.copy(group.matrix).invert();
        apron.value.multiplyMatrices(site.local, scratch.toBody);
        active.value = true;
        break;
      }
    }
    if (material.uniforms.uAerial) material.uniforms.uAerial.value = aerial.current;
    snow?.update(scratch.localEye, world.time);
    region.update.current(scratch.localEye, dt, material);
    if (!ready.current && coveredFaces === 6) {
      const desiredDepth = terrainDepthAt(target.current, scratch.localEye);
      const nearDepth = Math.max(0, Math.min(7, desiredDepth - 1));
      const visibleDepth = terrainDepthAt(coverage.leaves.values(), scratch.localEye);
      const distant = distance > body.radius + (body.terrain?.relief ?? 0) + 6200;
      if (distant || visibleDepth >= nearDepth || performance.now() - requestedAt.current > 2100) {
        ready.current = true;
        onReady();
      }
    }
    const inner = sea || body.radius * 0.987;
    eyeAxis.copy(scratch.localEye).normalize();
    const limb = Math.sqrt(Math.max(0, 1 - (inner / Math.max(distance, inner)) ** 2));
    const surface = body.radius + (body.terrain?.relief ?? 0);
    const innerHorizon = inner ** 2 / Math.max(distance, inner);
    const profile = import.meta.env.DEV ? renderDiagnostics.profile : null;
    const selectionStart = profile ? performance.now() : 0;
    group.visible = weight.current > 0;
    for (const child of visible) {
      const geometry = child.geometry;
      const bounds = geometry.boundingSphere;
      const tangent: number | undefined = geometry.userData.tangent;
      if (sea) {
        child.aboveHorizon =
          distance <= sea + 2 ||
          !bounds ||
          tangent === undefined ||
          (tangent > 0 &&
            !beyondSeaHorizon(
              eyeAxis,
              child.center,
              bounds.center,
              bounds.radius,
              tangent,
              innerHorizon,
              limb,
            ));
        profile?.visibility(group.visible && child.aboveHorizon);
        continue;
      }
      const bound = bounds?.radius ?? body.radius;
      const horizon =
        innerHorizon - Math.sqrt(Math.max(0, (surface + bound) ** 2 - inner ** 2)) * limb;
      child.aboveHorizon =
        distance <= inner || scratch.localEye.dot(child.center) / distance + bound >= horizon;
      profile?.visibility(group.visible && child.aboveHorizon);
    }
    elapsed.current += dt;
    if (elapsed.current >= 0.15) {
      const interval = elapsed.current;
      elapsed.current = 0;
      scratch.point.copy(scratch.localEye);
      if (camera instanceof PerspectiveCamera) {
        camera.getWorldDirection(scratch.direction).applyQuaternion(scratch.rotation);
        scratch.pilot
          .copy(inspection?.position ?? session.viewerPosition)
          .sub(center)
          .applyQuaternion(scratch.rotation);
        scratch.lead.subVectors(scratch.pilot, scratch.previousEye);
        const travel = scratch.lead.length();
        const approaching = travel > 14 && travel < interval * 6200;
        if (approaching)
          scratch.lead.multiplyScalar(Math.min(1.1 / interval, 2850 / travel)).add(scratch.point);
        scratch.previousEye.copy(scratch.pilot);
        const tangent = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360);
        const diagonal = Math.atan(tangent * Math.hypot(1, camera.aspect));
        // Reserve draw headroom for the cockpit and its shadow pass at orbital
        // distances. Keep normal surface detail, split ranking and sibling residency.
        const cockpit =
          useFlightStore.getState().cameraMode === 'cockpit' &&
          !session.visit?.access.away &&
          !session.inspection;
        const reserve = cockpit ? smoothLod(8000, 16000, distance - body.radius) : 0;
        const budget =
          quality.leaves - 3 * Math.floor((Math.max(0, quality.leaves - 90) * reserve) / 3);
        target.current = selectTerrainPatches(body, scratch.point, budget, {
          pixelsPerRadian: focalPixels(
            size.height * viewport.dpr,
            camera.projectionMatrix.elements[5],
          ),
          errorPixels: quality.terrainError,
          maxDepth: quality.subdivision,
          direction: scratch.direction,
          cornerSin: Math.sin(diagonal),
          cornerCos: Math.cos(diagonal),
          previousSplits: terrainSplitKeys(target.current),
          ...(approaching ? { lead: scratch.lead } : {}),
        });
      }
    }
    profile?.time('terrain', performance.now() - selectionStart);
    if (star) sampleStarlight(world, star, center, body, lighting);
    const localLight = material.uniforms.uLocalLight;
    const strength = material.uniforms.uMapStrength;
    if (localLight && strength) {
      localLight.value.copy(lighting.uLight.value).applyQuaternion(scratch.rotation);
      strength.value = advanceBlend(
        strength.value,
        atlas && quality.shadowSamples > 0 ? 1 : 0,
        dt,
        0.6,
      );
    }
    if (material.uniforms.uShadowSamples && quality.shadowSamples > 0)
      material.uniforms.uShadowSamples.value = quality.shadowSamples;
    if (material.uniforms.uDetailQuality)
      material.uniforms.uDetailQuality.value = advanceBlend(
        material.uniforms.uDetailQuality.value,
        quality.detail,
        dt,
        0.65,
      );
    air.uAirEye.value
      .copy(camera.position)
      .add(session.origin.position)
      .sub(center)
      .divideScalar(body.radius);
    const uniforms = material.uniforms;
    if (uniforms.uPackedBrush && uniforms.uBrushWeight) {
      uniforms.uPackedBrush.value = brush.current;
      uniforms.uBrushWeight.value = advanceBlend(
        uniforms.uBrushWeight.value,
        brush.current ? 1 : 0,
        dt,
        0.6,
      );
    }
    const altitude = session.planetaryReadout.altitude;
    const shadow = session.planetaryReadout.bodyId === body.id && quality.shadowSamples > 0;
    if (uniforms.uShipContact)
      uniforms.uShipContact.value = shadow
        ? (1 - smoothLod(52, 240, altitude)) * (1 - session.exploration.jump.coverage)
        : 0;
    const lamps =
      session.planetaryReadout.bodyId === body.id &&
      !session.combat.simulation.player.health.destroyed;
    uniforms.uFlightLamps?.value.set(
      lamps ? (1 - smoothLod(115, 270, altitude)) * (1 - session.exploration.jump.coverage) : 0,
      session.controller.enginePower,
    );
    uniforms.uShipCenter?.value.copy(session.renderPosition);
    uniforms.uShipRight?.value.set(1, 0, 0).applyQuaternion(session.orientation);
    uniforms.uShipForward?.value.set(0, 0, -1).applyQuaternion(session.orientation);
    const time = animate ? world.time : 0;
    if (uniforms.uWeatherBands) weatherBands(body, world.time, uniforms.uWeatherBands.value);
    if (uniforms.uFrontThreshold) frontThreshold(body, world.time, uniforms.uFrontThreshold.value);
    publishStorms(
      body,
      world.time,
      uniforms as ReturnType<typeof stormUniforms>,
      viewerLight?.lightning,
    );
    uniforms.uAnimation?.value.set(time, (weatherPhase(body, world.time) % 1) * Math.PI * 2);
  });
  return (
    <group userData-profileGroup={import.meta.env.DEV && 'terrain'} ref={root}>
      {field && <BankSurface field={field} body={body} material={material} weight={weight} />}
      {cells.map(([key, leaves]) => (
        <TerrainCell
          key={key}
          leaves={leaves}
          material={material}
          coverage={coverage}
          weight={weight}
        />
      ))}
    </group>
  );
}
