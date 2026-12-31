import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useContext, useEffect, useMemo, useRef } from 'react';
import {
  Frustum,
  type Group,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import type { WalkingPatch } from '@/engine/characters/fieldWalk';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { bodyRotation, tangentFrame } from '@/engine/planetary/coordinates';
import { environmentArt } from '@/engine/planetary/environmentArt';
import { type SceneryTile, selectSceneryTiles } from '@/engine/planetary/sceneryCells';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import atlas from '@/features/assets/canopyAtlas.json';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SurfaceInspectionContext } from '@/features/planets/rendering/surfaceInspection';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import type { PlanetGeneration } from './PlanetGeneration';
import { createSceneryBatches } from './sceneryBatches';
import { createSceneryDebug } from './sceneryDebug';
import { streamSceneryModels } from './sceneryModels';
import { SceneryStream } from './sceneryStream';
import { useSurfaceTexture } from './useTerrainBrush';
import { valleyMistUniforms } from './valleyMist';
import { emptySceneryStats, visualMetrics } from './visualBudget';
import { createWoodland, type Woodland } from './woodland';

export function SurfaceScenery({
  body,
  session,
  generation,
  terrainWeight,
  star,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  generation: PlanetGeneration;
  terrainWeight: RefObject<number>;
  star: CelestialDefinition | undefined;
}) {
  const lighting = useContext(FlightLightingContext);
  const group = useRef<Group>(null);
  const style = environmentArt(body);
  const canopy = useSurfaceTexture(
    style === 'meadow' || style === 'orchard' ? atlas.file : undefined,
  );
  const gl = useThree((state) => state.gl);
  const active = useRef<{
    batches: ReturnType<typeof createSceneryBatches>;
    stream: SceneryStream;
    loadModels: () => void;
    mistSun: Vector3;
    woodland: Woodland;
    prepared: Set<string>;
  } | null>(null);
  const lastPatch = useRef<WalkingPatch | null>(null);
  const debugRef = useRef<ReturnType<typeof createSceneryDebug>>(null);
  const animate = useRotationEnabled();
  const scratch = useMemo(
    () => ({
      rotation: new Quaternion(),
      planetCenter: new Vector3(),
      eye: new Vector3(),
      pilot: new LogicalVector(),
      lastPilot: new LogicalVector(),
      velocity: new LogicalVector(),
      look: new LogicalVector(),
      lookVector: new Vector3(),
      lastLook: new Vector3(),
      view: { direction: new Vector3(), cornerCosine: 0 },
      ground: new Vector3(),
      predicted: new Vector3(),
      lastBuild: new Vector3(Infinity, Infinity, Infinity),
      projected: 0,
      upcoming: [] as SceneryTile[],
      lastRevision: -1,
      lastAssetRevision: -1,
      wasPublishing: false,
      hasAtlas: false,
      lastQuality: useSceneStore.getState().graphics,
      previous: -Infinity,
      frustum: new Frustum(),
      viewProjection: new Matrix4(),
      worldSphere: new Sphere(),
    }),
    [],
  );

  const inspection = useContext(SurfaceInspectionContext);
  const selectedMode = useSceneStore((state) => state.labDebugMode);
  useEffect(() => {
    const parent = group.current;
    if (!parent) return;
    const art = environmentArt(body);
    const field = valleyMistUniforms(body);
    const mistSun = new Vector3(1, 0, 0);
    const batches = createSceneryBatches(
      art,
      field.count
        ? {
            field,
            radius: { value: body.radius },
            sun: { value: mistSun },
          }
        : undefined,
    );
    const stream = new SceneryStream(body, generation);
    const woodland = createWoodland(
      body.radius,
      batches.cameraLocal.value,
      mistSun,
      field,
      batches.terrainCoverage,
    );
    batches.root.add(woodland.root);
    let cancelModels: (() => void) | undefined;
    parent.add(batches.root);
    active.current = {
      batches,
      stream,
      mistSun,
      woodland,
      prepared: new Set(),
      loadModels: () => {
        cancelModels ??= streamSceneryModels(gl, art, batches.addModel);
      },
    };
    return () => {
      active.current = null;
      cancelModels?.();
      parent.remove(batches.root);
      stream.dispose();
      woodland.dispose();
      batches.dispose();
      visualMetrics.scenery = emptySceneryStats();
      visualMetrics.sceneryCells = visualMetrics.sceneryInstances = 0;
    };
  }, [body, generation, gl]);
  useEffect(() => {
    const parent = group.current;
    if (!parent) return;
    const mode = import.meta.env.DEV
      ? (selectedMode ?? new URLSearchParams(location.search).get('environmentDebug'))
      : null;
    const debug = createSceneryDebug(mode, body);
    if (debug) parent.add(debug.lines);
    debugRef.current = debug;
    return () => {
      debugRef.current = null;
      if (debug) parent.remove(debug.lines);
      debug?.dispose();
    };
  }, [body, selectedMode]);

  useFrame(({ camera, scene, size }) => {
    const root = group.current;
    const runtime = active.current;
    const world = session.renderWorld;
    const center = world.positions.get(body.id);
    if (!root || !runtime || !center || !(camera instanceof PerspectiveCamera)) return;
    root.position.copy(center).sub(session.origin.position);
    bodyRotation(body, world.time, root.quaternion);
    const { batches, stream } = runtime;
    const debug = debugRef.current;
    batches.root.visible = terrainWeight.current > 0;
    batches.terrainCoverage.value = terrainWeight.current;
    const walking = session.visit?.access.away ? session.visit.outdoors : null;
    const patch = walking?.body === body ? walking.current() : null;
    batches.onFoot.value = Number(!!patch);
    batches.breeze.value = animate
      ? world.time * (0.7 + ((inspection?.sky ?? session.viewerSky).weather?.intensity ?? 0))
      : 0;

    scratch.rotation.copy(root.quaternion).invert();
    const sun = star && world.positions.get(star.id);
    if (sun) runtime.mistSun.copy(sun).sub(center).normalize().applyQuaternion(scratch.rotation);
    batches.cameraLocal.value
      .copy(camera.position)
      .sub(root.position)
      .applyQuaternion(scratch.rotation);
    const now = performance.now();
    const dt = now - scratch.previous;
    if (dt < 100) return;
    scratch.previous = now;
    scratch.eye.copy(batches.cameraLocal.value);
    scratch.planetCenter
      .copy(inspection?.position ?? session.viewerPosition)
      .sub(center)
      .applyQuaternion(scratch.rotation);
    const { x, y, z } = scratch.planetCenter;
    scratch.pilot.set(x, y, z);
    scratch.velocity.subVectors(scratch.pilot, scratch.lastPilot).multiplyScalar(1000 / dt);
    if (scratch.velocity.lengthSq() > 6200 ** 2) scratch.velocity.set(0, 0, 0);
    scratch.lastPilot.copy(scratch.pilot);
    camera.getWorldDirection(scratch.lookVector).applyQuaternion(scratch.rotation);
    scratch.look.set(scratch.lookVector.x, scratch.lookVector.y, scratch.lookVector.z);
    const readout = session.planetaryReadout;
    const altitude = Math.max(
      0,
      inspection?.bodyId === body.id
        ? inspection.altitude
        : readout.bodyId === body.id
          ? readout.altitude
          : scratch.pilot.length() - body.radius,
    );
    if (altitude < 18500) runtime.loadModels();
    // Woodland fades to the filtered terrain field before 3.4 km.
    // Lead a descending pilot by one second and allow for nearby uphill cells.
    const limit = style === 'meadow' || style === 'orchard' ? 4100 : 9500;
    scratch.upcoming.length = 0;
    const wanted = selectSceneryTiles(
      body,
      scratch.pilot,
      scratch.velocity,
      scratch.look,
      altitude,
      stream.latencyMs,
      scratch.upcoming,
      limit,
    );
    const moving = scratch.velocity.lengthSq() >= 15 ** 2;
    const ready = stream.update(wanted, now, scratch.upcoming, moving ? 2 : 1);
    if (lighting && altitude < 1600 && terrainWeight.current > 0) {
      // Only offer the close materials of families already in our local tiles.
      // Combined with the frame budget this submits at most one variant per tick.
      for (const tile of ready) {
        if (tile.tile.lod !== 'local') continue;
        let offered = false;
        for (const item of tile.instances) {
          if (runtime.prepared.has(item.kind)) continue;
          const batch = batches.batches.get(item.kind);
          if (!batch) continue;
          if (batch.mesh.visible || lighting.pacing.prepare(gl, scene, camera, batch.mesh)) {
            runtime.prepared.add(item.kind);
          }
          offered = true;
          break;
        }
        if (offered) break;
      }
    }
    const quality = useSceneStore.getState().graphics;
    const projected = size.height * 0.5 * camera.projectionMatrix.elements[5];
    const publishing = batches.isPublishing(now);
    if (
      stream.revision === scratch.lastRevision &&
      patch === lastPatch.current &&
      batches.assets.revision === scratch.lastAssetRevision &&
      scratch.hasAtlas === Boolean(canopy.current) &&
      !publishing &&
      !scratch.wasPublishing &&
      scratch.lastLook.dot(scratch.lookVector) > 0.997 &&
      quality === scratch.lastQuality &&
      scratch.eye.distanceToSquared(scratch.lastBuild) < 7 ** 2 &&
      Math.abs(projected - scratch.projected) < 3 &&
      !debug
    )
      return;

    lastPatch.current = patch;
    scratch.lastRevision = stream.revision;
    scratch.lastAssetRevision = batches.assets.revision;
    scratch.wasPublishing = publishing;
    scratch.hasAtlas = Boolean(canopy.current);
    scratch.lastQuality = quality;
    scratch.lastBuild.copy(scratch.eye);
    scratch.lastLook.copy(scratch.lookVector);
    scratch.projected = projected;
    scratch.ground.copy(scratch.pilot).setLength(body.radius);
    const up = scratch.pilot.clone().normalize();
    const east = new LogicalVector(1, 0, 0).applyQuaternion(tangentFrame(up));
    scratch.view.direction.copy(scratch.lookVector);
    const tangent = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360);
    scratch.view.cornerCosine = 1 / Math.hypot(1, tangent * Math.hypot(1, camera.aspect));
    const crowns = runtime.woodland.sync(
      ready,
      canopy.current,
      1060 + quality.sceneryDetailRange,
      quality.shadowSamples > 0,
    );
    const batchMs = batches.update(
      ready,
      scratch.eye,
      scratch.ground,
      east,
      projected,
      quality,
      now,
      scratch.view,
      runtime.woodland,
      patch?.props,
    );

    camera.updateMatrixWorld();
    root.updateMatrixWorld();
    scratch.frustum.setFromProjectionMatrix(
      scratch.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const bounds = [];
    let visibleBatches = 0;
    for (const { mesh, regional } of batches.batches.values()) {
      if (!mesh.count || !mesh.boundingSphere) continue;
      scratch.worldSphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
      const visible = scratch.frustum.intersectsSphere(scratch.worldSphere);
      if (visible) visibleBatches++;
      if (debug) bounds.push({ sphere: mesh.boundingSphere, regional, visible });
    }
    scratch.predicted
      .copy(scratch.velocity)
      .multiplyScalar(0.9)
      .clampLength(0, 2200)
      .add(scratch.ground)
      .setLength(body.radius + (body.terrain?.relief ?? 0) + 12);
    debug?.update(wanted, ready, bounds, scratch.predicted, scratch.ground);
    visualMetrics.sceneryCells = ready.length;
    visualMetrics.sceneryInstances = batches.counts.local + batches.counts.regional;
    visualMetrics.scenery = {
      wanted: wanted.length,
      pending: stream.pending,
      cache: stream.cacheSize,
      missing:
        wanted.length -
        ready.filter(
          (tile) =>
            tile.fade > 0 &&
            wanted.some(
              (key) =>
                key.lod === tile.tile.lod &&
                key.face === tile.tile.face &&
                key.x === tile.tile.x &&
                key.y === tile.tile.y,
            ),
        ).length,
      generationMs: stream.generationMs,
      latencyMs: stream.latencyMs,
      batchMs,
      visibleBatches,
      local: batches.counts.local,
      regional: batches.counts.regional,
      dropped: batches.counts.dropped,
      crowns,
      triangles: batches.counts.triangles + crowns * 4,
      models: batches.assets.ready,
      modelFailures: batches.assets.failed,
      byKind: { ...batches.byKind },
    };
  });
  return <group userData-profileGroup={import.meta.env.DEV && 'scenery'} ref={group} />;
}
