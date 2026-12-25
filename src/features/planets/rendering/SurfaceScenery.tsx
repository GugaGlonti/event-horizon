import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import {
  Frustum,
  type Group,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { bodyRotation, tangentFrame } from '@/engine/planetary/coordinates';
import { environmentArt } from '@/engine/planetary/environmentArt';
import { selectSceneryTiles } from '@/engine/planetary/sceneryCells';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import type { PlanetGeneration } from './PlanetGeneration';
import { createSceneryBatches } from './sceneryBatches';
import { createSceneryDebug } from './sceneryDebug';
import { SceneryStream } from './sceneryStream';
import { emptySceneryStats, visualMetrics } from './visualBudget';

export function SurfaceScenery({
  body,
  session,
  generation,
  terrainWeight,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  generation: PlanetGeneration;
  terrainWeight: RefObject<number>;
}) {
  const group = useRef<Group>(null);
  const active = useRef<{
    batches: ReturnType<typeof createSceneryBatches>;
    stream: SceneryStream;
    debug: ReturnType<typeof createSceneryDebug>;
  } | null>(null);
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
      ground: new Vector3(),
      predicted: new Vector3(),
      lastBuild: new Vector3(Infinity, Infinity, Infinity),
      projected: 0,
      lastRevision: -1,
      lastQuality: useSceneStore.getState().graphics,
      previous: -Infinity,
      frustum: new Frustum(),
      viewProjection: new Matrix4(),
      worldSphere: new Sphere(),
    }),
    [],
  );

  const selectedMode = useSceneStore((state) => state.labDebugMode);
  useEffect(() => {
    const parent = group.current;
    if (!parent) return;
    const batches = createSceneryBatches(environmentArt(body));
    const stream = new SceneryStream(body, generation);
    const mode = import.meta.env.DEV
      ? (selectedMode ?? new URLSearchParams(location.search).get('environmentDebug'))
      : null;
    const debug = createSceneryDebug(mode, body);
    parent.add(batches.root);
    if (debug) parent.add(debug.lines);
    active.current = { batches, stream, debug };
    return () => {
      active.current = null;
      parent.remove(batches.root);
      if (debug) parent.remove(debug.lines);
      stream.dispose();
      batches.dispose();
      debug?.dispose();
      visualMetrics.scenery = emptySceneryStats();
      visualMetrics.sceneryCells = visualMetrics.sceneryInstances = 0;
    };
  }, [body, generation, selectedMode]);

  useFrame(({ camera, size }) => {
    const root = group.current;
    const runtime = active.current;
    const world = session.exploration.world;
    const center = world.positions.get(body.id);
    if (!root || !runtime || !center || !(camera instanceof PerspectiveCamera)) return;
    root.position.copy(center).sub(session.origin.position);
    bodyRotation(body, world.time, root.quaternion);
    const { batches, stream, debug } = runtime;
    batches.root.visible = terrainWeight.current > 0;
    batches.terrainCoverage.value = terrainWeight.current;
    batches.breeze.value = animate
      ? world.time * (0.7 + (session.planetaryReadout.weather?.intensity ?? 0))
      : 0;

    scratch.rotation.copy(root.quaternion).invert();
    batches.cameraLocal.value
      .copy(camera.position)
      .sub(root.position)
      .applyQuaternion(scratch.rotation);
    const now = performance.now();
    const dt = now - scratch.previous;
    if (dt < 100) return;
    scratch.previous = now;
    scratch.eye.copy(batches.cameraLocal.value);
    scratch.planetCenter.copy(session.position).sub(center).applyQuaternion(scratch.rotation);
    const { x, y, z } = scratch.planetCenter;
    scratch.pilot.set(x, y, z);
    scratch.velocity.subVectors(scratch.pilot, scratch.lastPilot);
    if (scratch.velocity.lengthSq() > 2700 ** 2 || !Number.isFinite(dt))
      scratch.velocity.set(0, 0, 0);
    else scratch.velocity.multiplyScalar(1000 / dt);
    scratch.lastPilot.copy(scratch.pilot);
    camera.getWorldDirection(scratch.lookVector).applyQuaternion(scratch.rotation);
    scratch.look.set(scratch.lookVector.x, scratch.lookVector.y, scratch.lookVector.z);
    const readout = session.planetaryReadout;
    const altitude = Math.max(
      0,
      readout.bodyId === body.id ? readout.altitude : scratch.pilot.length() - body.radius,
    );
    const wanted =
      altitude < 9500
        ? selectSceneryTiles(body, scratch.pilot, scratch.velocity, scratch.look, altitude)
        : [];
    const ready = stream.update(wanted, now);
    const quality = useSceneStore.getState().graphics;
    const projected = size.height * 0.5 * camera.projectionMatrix.elements[5];
    if (
      stream.revision === scratch.lastRevision &&
      quality === scratch.lastQuality &&
      scratch.eye.distanceToSquared(scratch.lastBuild) < 7 ** 2 &&
      Math.abs(projected - scratch.projected) < 3 &&
      !debug
    )
      return;

    scratch.lastRevision = stream.revision;
    scratch.lastQuality = quality;
    scratch.lastBuild.copy(scratch.eye);
    scratch.projected = projected;
    scratch.ground.copy(scratch.pilot).setLength(body.radius);
    const up = scratch.pilot.clone().normalize();
    const east = new LogicalVector(1, 0, 0).applyQuaternion(tangentFrame(up));
    const batchMs =
      batches.update(ready, scratch.eye, scratch.ground, east, projected, quality) ?? 0;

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
      byKind: { ...batches.byKind },
    };
  });
  return <group ref={group} />;
}
