import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  type CubeTexture,
  type Mesh,
  PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, environmentArt, linearRgb } from '@/engine/planetary/environmentArt';
import { surfacePalette } from '@/engine/planetary/surfaceDescription';
import { stitchTerrainEdges } from '@/engine/planetary/terrainEdges';
import {
  patchChildren,
  patchKey,
  selectTerrainPatches,
  type TerrainPatch,
  terrainRoots,
  terrainSplitKeys,
} from '@/engine/planetary/terrainLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import { atmosphereUniforms } from './atmosphereMaterial';
import type { PlanetGeneration } from './PlanetGeneration';
import { sampleStarlight, stellarUniforms } from './stellarLighting';
import { createTerrainDetail, terrainFragment, terrainVertex } from './terrainMaterial';
import { reserveVisualBytes } from './visualBudget';

interface CachedPatch {
  patch: TerrainPatch;
  geometry: BufferGeometry;
  anchor: LogicalVector;
  positions: Float32Array<ArrayBuffer>;
  born: number;
  release: () => void;
}
export const terrainMetrics = { patches: 0, cache: 0, generationMs: 0, maxGenerationMs: 0 };
const MAX_CACHED_PATCHES = 384;
const MORPH_MS = 220;

function Patch({
  entry,
  material,
  session,
  body,
}: {
  entry: CachedPatch;
  material: ShaderMaterial;
  session: FlightSession;
  body: CelestialDefinition;
}) {
  const mesh = useRef<Mesh>(null);
  const rotation = useMemo(() => new Quaternion(), []);
  const eye = useMemo(() => new Vector3(), []);
  const radialAnchor = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const object = mesh.current,
      center = session.exploration.world.positions.get(body.id);
    if (!object || !center) return;
    bodyRotation(body, session.exploration.world.time, rotation);
    radialAnchor.set(entry.anchor.x, entry.anchor.y, entry.anchor.z).applyQuaternion(rotation);
    object.position.copy(radialAnchor).add(center).sub(session.origin.position);
    object.quaternion.copy(rotation);
    // Prune draws behind a conservative inner sphere. Three performs final frustum culling.
    eye.copy(camera.position).add(session.origin.position).sub(center);
    const distance = eye.length();
    const bound = entry.geometry.boundingSphere?.radius ?? body.radius;
    const inner = body.radius * 0.987;
    const outer = body.radius + (body.terrain?.relief ?? 0) + bound;
    const horizon =
      inner ** 2 / Math.max(distance, inner) -
      Math.sqrt(Math.max(0, outer ** 2 - inner ** 2)) *
        Math.sqrt(Math.max(0, 1 - (inner / Math.max(distance, inner)) ** 2));
    object.visible = distance <= inner || eye.dot(radialAnchor) / distance + bound >= horizon;
  });
  return (
    <mesh
      ref={mesh}
      geometry={entry.geometry}
      material={material}
      dispose={null}
      onBeforeRender={() => {
        const morph = material.uniforms.uMorph;
        if (morph)
          morph.value =
            entry.patch.level === 0 ? 1 : Math.min(1, (performance.now() - entry.born) / MORPH_MS);
        material.uniformsNeedUpdate = true;
      }}
    />
  );
}

/** Geometry is generated off-thread, cached with a hard cap, and atomically replaces its parent. */
export function PlanetTerrain({
  body,
  session,
  onReady,
  generation,
  atlas,
  star,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  onReady: () => void;
  generation: PlanetGeneration;
  atlas: CubeTexture | null;
  star: CelestialDefinition | undefined;
}) {
  const debug = import.meta.env.DEV
    ? new URLSearchParams(location.search).get('environmentDebug')
    : null;
  const ready = useRef(false);
  const [visible, setVisible] = useState<CachedPatch[]>([]);
  const cache = useMemo(() => new Map<string, CachedPatch>(), []);
  const target = useRef(terrainRoots());
  const elapsed = useRef(1);
  const detail = useMemo(createTerrainDetail, []);
  const palette = useMemo(() => surfacePalette(body), [body]);
  const art = ENVIRONMENT_ART[environmentArt(body)];
  const quality = useSceneStore((state) => state.graphics);
  const animate = useRotationEnabled();
  const air = useMemo(() => atmosphereUniforms(body), [body]);
  const lighting = useMemo(() => stellarUniforms(star), [star]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        wireframe: debug === 'terrain',
        vertexShader: terrainVertex,
        fragmentShader: terrainFragment,
        uniforms: {
          uEnvironmentDebug: { value: debug === 'density' ? 1 : debug === 'biome' ? 2 : 0 },
          ...air,
          ...lighting,
          uAnimation: { value: new Vector2() },
          uClouds: { value: body.climate?.cloudCover ?? 0 },
          uSeed: { value: (body.surface.seed % 1024) * 0.63 },
          uDetailQuality: { value: quality.detail },
          uShadowSamples: { value: quality.shadowSamples },
          uTerrainMap: { value: null },
          uMapStrength: { value: 0 },
          uReliefRatio: { value: (body.terrain?.relief ?? 0) / body.radius },
          uLocalLight: { value: new Vector3() },
          uMorph: { value: 1 },
          uRadius: { value: body.radius },
          uWaterLevel: { value: body.ocean?.level ?? -10000 },
          uShipCenter: { value: new Vector3() },
          uShipRight: { value: new Vector3() },
          uShipForward: { value: new Vector3() },
          uShipContact: { value: 0 },
          uDetail: { value: detail },
          uVegetation: { value: new Vector3(...palette.vegetation) },
          uForestTone: { value: new Vector3(...linearRgb(art.canopy)) },
          uShade: { value: new Vector3(...linearRgb(art.shade)) },
          uStone: { value: new Vector3(...palette.stone) },
          uSediment: { value: new Vector3(...palette.sediment) },
          uFrozen: { value: new Vector3(...palette.frozen) },
          uType: {
            value: { ocean: 0, desert: 1, ice: 2, volcanic: 3, bands: 4, cratered: 5 }[
              body.surface.pattern
            ],
          },
        },
      }),
    [body, detail, palette, art, air, lighting, quality, debug],
  );
  const scratch = useMemo(
    () => ({
      point: new Vector3(),
      direction: new Vector3(),
      rotation: new Quaternion(),
      previousEye: new Vector3(),
      lead: new Vector3(),
    }),
    [],
  );
  useEffect(() => {
    let disposed = false,
      busy = false;
    let cancel = () => {};
    const desired = new Map<string, TerrainPatch>();
    let shown = new Set<string>();
    let lastLeaves: CachedPatch[] = [];
    const failures = new Map<string, number>();
    const add = (patch: TerrainPatch) => {
      desired.set(patchKey(patch), patch);
      if (patch.level > 0)
        add({
          face: patch.face,
          level: patch.level - 1,
          x: Math.floor(patch.x / 2),
          y: Math.floor(patch.y / 2),
        });
    };
    const pump = () => {
      if (disposed || busy) return;
      const next = [...desired.values()]
        .filter((p) => !cache.has(patchKey(p)) && (failures.get(patchKey(p)) ?? 0) < 2)
        .sort((a, b) => a.level - b.level)[0];
      if (next) {
        busy = true;
        cancel = generation.request(
          `${body.id}/terrain/${patchKey(next)}`,
          next.level === 0 ? 0 : 1,
          { kind: 'terrain', body, patch: next },
          (response) => {
            if (disposed || response.result.kind !== 'terrain') return;
            receive(next, response.result.data, response.ms);
          },
          () => {
            busy = false;
            const key = patchKey(next);
            failures.set(key, (failures.get(key) ?? 0) + 1);
          },
        );
      }
    };
    const receive = (
      patch: TerrainPatch,
      data: import('@/engine/planetary/terrainLod').PatchMesh,
      ms: number,
    ) => {
      if (disposed) return;
      busy = false;
      // Keep drawn parents pinned while new coverage streams, with a hard transient ceiling.
      if (cache.size >= MAX_CACHED_PATCHES) {
        const unused = [...cache].find(([key]) => !desired.has(key) && !shown.has(key));
        if (!unused) return;
        unused[1].geometry.dispose();
        unused[1].release();
        cache.delete(unused[0]);
      }
      const release = reserveVisualBytes(
        data.positions.byteLength +
          data.coarse.byteLength +
          data.normals.byteLength +
          data.elevations.byteLength +
          data.directions.byteLength +
          data.cover.byteLength +
          data.climate.byteLength +
          data.indices.byteLength +
          data.elevations.length,
      );
      if (!release) return;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(data.positions.slice(), 3));
      const edgeLock = new Uint8Array(data.elevations.length);
      const resolution = body.terrain?.patchResolution ?? 16;
      const width = resolution + 1;
      for (let i = 0; i < edgeLock.length; i++) {
        if (i < width || i >= width * resolution || i % width === 0 || i % width === resolution)
          edgeLock[i] = 1;
      }
      geometry.setAttribute('aEdgeLock', new BufferAttribute(edgeLock, 1));
      geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
      geometry.setAttribute('aCoarse', new BufferAttribute(data.coarse, 3));
      geometry.setAttribute('aElevation', new BufferAttribute(data.elevations, 1));
      geometry.setAttribute('aDirection', new BufferAttribute(data.directions, 3));
      geometry.setAttribute('aCover', new BufferAttribute(data.cover, 4));
      geometry.setAttribute('aClimate', new BufferAttribute(data.climate, 2));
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
      cache.set(patchKey(patch), {
        patch,
        geometry,
        anchor: new LogicalVector().fromArray(data.anchor),
        positions: data.positions,
        born: performance.now(),
        release,
      });
      terrainMetrics.generationMs = ms;
      terrainMetrics.maxGenerationMs = Math.max(terrainMetrics.maxGenerationMs, ms);
      pump();
    };
    const interval = setInterval(() => {
      desired.clear();
      for (const patch of target.current) add(patch);
      for (const key of failures.keys()) if (!desired.has(key)) failures.delete(key);
      const now = performance.now();
      const targetKeys = new Set(target.current.map(patchKey));
      const leaves: CachedPatch[] = [];
      const descend = (patch: TerrainPatch, justSplit = false) => {
        const key = patchKey(patch);
        const entry = cache.get(key);
        if (!entry) return;
        const children = patchChildren(patch);
        if (
          !justSplit &&
          !targetKeys.has(key) &&
          (!shown.has(key) || patch.level === 0 || now - entry.born >= MORPH_MS) &&
          children.every((p) => cache.has(patchKey(p)))
        )
          for (const child of children) descend(child, shown.has(key) || shown.size === 0);
        else leaves.push(entry);
      };
      for (const root of terrainRoots()) descend(root);
      const keep = new Set(leaves.map((p) => patchKey(p.patch)));
      for (const entry of leaves) {
        const parent =
          entry.patch.level > 0
            ? patchKey({
                face: entry.patch.face,
                level: entry.patch.level - 1,
                x: Math.floor(entry.patch.x / 2),
                y: Math.floor(entry.patch.y / 2),
              })
            : '';
        if (!shown.has(patchKey(entry.patch)) && shown.has(parent)) entry.born = now;
      }
      if (leaves.length !== lastLeaves.length || leaves.some((p, i) => p !== lastLeaves[i])) {
        const coverage = new Map(leaves.map((entry) => [patchKey(entry.patch), entry]));
        for (const entry of leaves) {
          const position = entry.geometry.getAttribute('position');
          if (position.array instanceof Float32Array) {
            stitchTerrainEdges(
              entry,
              coverage,
              body.terrain?.patchResolution ?? 16,
              position.array,
            );
            position.needsUpdate = true;
            entry.geometry.computeBoundingSphere();
          }
        }
        lastLeaves = leaves;
        setVisible(leaves);
      }
      shown = keep;
      for (const [key, entry] of cache)
        if (cache.size > 256 && !desired.has(key) && !keep.has(key)) {
          entry.geometry.dispose();
          entry.release();
          cache.delete(key);
        }
      terrainMetrics.patches = leaves.length;
      terrainMetrics.cache = cache.size;
      pump();
    }, 100);
    return () => {
      disposed = true;
      clearInterval(interval);
      cancel();
      for (const entry of cache.values()) {
        entry.geometry.dispose();
        entry.release();
      }
      cache.clear();
      terrainMetrics.patches = terrainMetrics.cache = terrainMetrics.generationMs = 0;
    };
  }, [body, cache, generation]);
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
    if (!ready.current && coveredFaces === 6) {
      ready.current = true;
      onReady();
    }
    const world = session.exploration.world,
      center = world.positions.get(body.id);
    if (!center) return;
    elapsed.current += dt;
    if (elapsed.current >= 0.15) {
      const interval = elapsed.current;
      elapsed.current = 0;
      bodyRotation(body, world.time, scratch.rotation).invert();
      scratch.point
        .copy(camera.position)
        .add(session.origin.position)
        .sub(center)
        .applyQuaternion(scratch.rotation);
      if (camera instanceof PerspectiveCamera) {
        camera.getWorldDirection(scratch.direction).applyQuaternion(scratch.rotation);
        scratch.lead.subVectors(scratch.point, scratch.previousEye);
        const travel = scratch.lead.length();
        const approaching = travel > 14 && travel < 800;
        if (approaching)
          scratch.lead.multiplyScalar(Math.min(1.0 / interval, 950 / travel)).add(scratch.point);
        scratch.previousEye.copy(scratch.point);
        const tangent = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360);
        const diagonal = Math.atan(tangent * Math.hypot(1, camera.aspect));
        target.current = selectTerrainPatches(body, scratch.point, quality.leaves, {
          pixelsPerRadian: (size.height * viewport.dpr) / (2 * tangent),
          errorPixels: quality.terrainError,
          direction: scratch.direction,
          cornerSin: Math.sin(diagonal),
          cornerCos: Math.cos(diagonal),
          previousSplits: terrainSplitKeys(target.current),
          ...(approaching ? { lead: scratch.lead } : {}),
        });
      }
    }
    if (star) sampleStarlight(world, star, center, body, lighting);
    const localLight = material.uniforms.uLocalLight;
    const strength = material.uniforms.uMapStrength;
    if (localLight && strength && atlas && quality.shadowSamples > 0) {
      bodyRotation(body, world.time, scratch.rotation).invert();
      localLight.value.copy(lighting.uLight.value).applyQuaternion(scratch.rotation);
      strength.value = Math.min(1, strength.value + dt * 1.8);
    }
    air.uAirEye.value
      .copy(camera.position)
      .add(session.origin.position)
      .sub(center)
      .divideScalar(body.radius);
    const uniforms = material.uniforms;
    const altitude = session.planetaryReadout.altitude;
    const shadow =
      session.planetaryReadout.bodyId === body.id &&
      quality.shadowSamples > 0 &&
      session.exploration.jump.coverage === 0;
    if (uniforms.uShipContact)
      uniforms.uShipContact.value = shadow ? Math.max(0, Math.min(1, (240 - altitude) / 180)) : 0;
    uniforms.uShipCenter?.value.copy(session.renderPosition);
    uniforms.uShipRight?.value.set(1, 0, 0).applyQuaternion(session.orientation);
    uniforms.uShipForward?.value.set(0, 0, -1).applyQuaternion(session.orientation);
    uniforms.uAnimation?.value.set(animate ? world.time : 0, 0);
  });
  return (
    <group>
      {visible.map((entry) => (
        <Patch
          key={patchKey(entry.patch)}
          entry={entry}
          material={material}
          session={session}
          body={body}
        />
      ))}
    </group>
  );
}
