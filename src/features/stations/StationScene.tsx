import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture,
  Color,
  type Group,
  type InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Points,
  Quaternion,
  Vector3,
} from 'three';
import { updateViewAir } from '@/engine/rendering/airPath';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { orbitalEffectOrder } from '@/engine/rendering/planetDepth';
import { renderDiagnostics, traceRendering } from '@/engine/rendering/renderDiagnostics';
import {
  DetailTransition,
  focalPixels,
  projectedRadius,
  smoothLod,
} from '@/engine/rendering/renderLod';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import { eclipseId } from '@/engine/stations/eclipse';
import { foundryId } from '@/engine/stations/foundry';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime } from '@/engine/stations/rime';
import { solaraId } from '@/engine/stations/solara';
import { stationPose } from '@/engine/stations/stationGeometry';
import type { FlightSession } from '@/features/flight/FlightSession';
import { createAnchorLighting } from '@/features/planets/rendering/stellarLighting';
import { DockingGuide } from '@/features/stations/DockingGuide';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import { BerthAccess } from './BerthAccess';
import { berthMarkings } from './berthMarkings';
import { EclipseStation } from './EclipseStation';
import { FoundryStation } from './FoundryStation';
import { MantaStation } from './MantaStation';
import { OrbitalOperations } from './OrbitalOperations';
import { orbitalStructureSource, stationBoxGeometry, stationFinish } from './stationFinish';
import { type StationResidency, stationResidency } from './stationResidency';

const stationLivery = {
  orbital: '#829aac',
  industrial: '#af784d',
  research: '#6f9aba',
  trading: '#9e9290',
  surface: '#8992a2',
};

function stationName(name: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#061015';
    context.fillRect(0, 0, 512, 64);
    context.font = 'bold 34px monospace';
    context.fillStyle = '#8de8ec';
    context.textAlign = 'center';
    context.fillText(name.toUpperCase(), 256, 43, 480);
  }
  return new CanvasTexture(canvas);
}

function Station({ entry, session }: { entry: StationResidency; session: FlightSession }) {
  const { station } = entry;
  const travelProgram = useRef(false);
  const viewer = useContext(FlightLightingContext);
  const animate = useRotationEnabled();
  const anchor = useMemo(
    () => createAnchorLighting(session.renderWorld, station.parentId, viewer),
    [session, station, viewer],
  );
  const group = useRef<Group>(null),
    details = useRef<Group>(null),
    hull = useRef<InstancedMesh>(null);
  const detail = useMemo(() => new DetailTransition(), []);
  const detailsMaterials = useRef<Material[]>([]);
  const orbitalEffects = useRef<(Mesh | Points)[]>([]);
  const solara = station.id === solaraId;
  const site = solara
    ? 'orbital'
    : station.id === eclipseId
      ? 'eclipse'
      : station.id === foundryId
        ? 'foundry'
        : null;
  const fixtures = useRef<Group>(null);
  const surface = station.type === 'surface';
  useLayoutEffect(() => {
    if (surface) return;
    // Include the moving apron traffic as well as the station's own windows.
    const effects: (Mesh | Points)[] = [];
    group.current?.traverse((node) => {
      if (!(node instanceof Mesh || node instanceof Points)) return;
      if (!Array.isArray(node.material) && node.material.transparent) effects.push(node);
    });
    orbitalEffects.current = effects;
    return () => {
      orbitalEffects.current = [];
    };
  }, [surface]);
  const extent = useMemo(
    () =>
      station.boxes.reduce(
        (radius, box) =>
          Math.max(radius, Math.hypot(...box.center) + Math.hypot(...box.size) * 0.5),
        1,
      ),
    [station],
  );
  const resources = useMemo(() => {
    const texture =
      station.id === rime.id ||
      site ||
      terminalAt(station.id) ||
      station.boxes.every((box) => box.access)
        ? null
        : stationName(station.name);
    return {
      boxes:
        station.type === 'surface'
          ? station.boxes.slice(-1)
          : station.boxes.filter((box) => !box.access),
      geometry: stationBoxGeometry(surface),
      material: stationFinish(),
      texture,
      markings: berthMarkings(station),
    };
  }, [station, site, surface]);
  // Both representations share one anchor even while the viewer crosses a penumbra.
  useLayoutEffect(() => {
    const restore: (() => void)[] = [];
    const bound = new Set<MeshStandardMaterial>();
    function bind(material: MeshStandardMaterial) {
      if (bound.has(material)) return;
      bound.add(material);
      const finish = material.onBeforeCompile;
      const key = material.customProgramCacheKey;
      const name = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        finish.call(material, shader, renderer);
        lightSurface(shader, anchor.light);
      };
      material.customProgramCacheKey = () => `surface/${name}`;
      material.needsUpdate = true;
      restore.push(() => {
        material.onBeforeCompile = finish;
        material.customProgramCacheKey = key;
      });
    }
    bind(resources.material);
    details.current?.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const material = node.material;
      if (Array.isArray(material)) {
        for (const part of material) if (part instanceof MeshStandardMaterial) bind(part);
      } else if (material instanceof MeshStandardMaterial) bind(material);
    });
    return () => {
      for (const reset of restore) reset();
    };
  }, [resources, anchor]);
  useEffect(() => {
    if (hull.current) {
      const matrix = new Matrix4(),
        rotation = new Quaternion();
      const boxes = resources.boxes;
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        if (!box) continue;
        matrix.compose(
          new Vector3().fromArray(box.center),
          rotation.fromArray(box.orientation ?? [0, 0, 0, 1]),
          new Vector3().fromArray(box.size),
        );
        hull.current.setMatrixAt(i, matrix);
        hull.current.setColorAt(
          i,
          new Color(
            terminalAt(station.id)
              ? '#505e6d'
              : box.role === 'hangar'
                ? '#758c98'
                : box.role === 'arm'
                  ? '#a58e65'
                  : stationLivery[station.type],
          ),
        );
      }
      hull.current.instanceMatrix.needsUpdate = true;
      if (hull.current.instanceColor) hull.current.instanceColor.needsUpdate = true;
      hull.current.computeBoundingSphere();
    }
    const decorative: Material[] = [];
    details.current?.traverse((object) => {
      if ('isMesh' in object && object.isMesh) {
        const part = object as Mesh;
        if (!Array.isArray(part.material)) decorative.push(part.material);
      }
    });
    detailsMaterials.current = decorative;
    const instance = hull.current;
    return () => {
      instance?.dispose();
      detailsMaterials.current = [];
      if (detail.detailed) renderDiagnostics.stationDetails--;
      detail.detailed = false;
      detail.weight = 0;
      resources.geometry.dispose();
      resources.material.dispose();
      resources.texture?.dispose();
      resources.markings?.geometry.dispose();
    };
  }, [station, resources, detail]);
  useEffect(() => {
    if (surface && hull.current && resources.boxes[0]?.role === 'hangar')
      return viewer?.planetCover.mount(hull.current);
  }, [resources, surface, viewer]);
  useFrame(({ camera, size, gl, scene }, dt) => {
    const object = group.current;
    if (!object || !(camera instanceof PerspectiveCamera)) return;
    // The light count changes in transit. Compile the real, mounted exterior
    // under those lights before it first appears against the destination sky.
    if (!session.exploration.jump.busy) travelProgram.current = false;
    // setColorAt installs the instance colour attribute in the mount effect.
    // Compiling earlier builds a different, unused program without USE_COLOR.
    else if (!travelProgram.current && hull.current?.instanceColor && viewer) {
      travelProgram.current = viewer.pacing.prepare(gl, scene, camera, hull.current);
    }
    if (entry.ahead) {
      object.visible = false;
      return;
    }
    const pose = stationPose(session.renderWorld, station);
    object.position.copy(pose.position).sub(session.origin.position);
    object.quaternion.copy(pose.orientation);
    const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    const distance = object.position.distanceTo(camera.position);
    const pixels = projectedRadius(extent, distance, focal);
    const coverage = smoothLod(0.54, 2.25, pixels);
    object.visible = coverage > 0;
    if (object.visible && surface && anchor.parent)
      updateViewAir(
        anchor.light,
        anchor.parent,
        session.renderWorld.positions.get(anchor.parent.id),
        session.origin.position,
        camera.position,
      );
    if (object.visible && orbitalEffects.current.length) {
      const order = orbitalEffectOrder(session.renderWorld, session.origin, camera, pose.position);
      for (const effect of orbitalEffects.current) effect.renderOrder = order;
    }
    if (object.visible)
      anchor.update(
        session.renderWorld,
        pose.position,
        viewer,
        session.exploration.jump.coverage,
        import.meta.env.DEV && session.realm.metadata.id === 'structure-lab'
          ? session.scenario?.orbitalShade
          : 0,
        animate,
      );
    resources.material.opacity = coverage;

    const detailPixels =
      projectedRadius(19, distance, focal) * useSceneStore.getState().graphics.stationDetail;
    const previous = detail.detailed;
    const weight = detail.update(detailPixels, 0.98, 0.65, true, dt, 0.48);
    if (previous !== detail.detailed) {
      renderDiagnostics.stationDetails += detail.detailed ? 1 : -1;
      traceRendering('station-detail', station.id);
    }
    const opacity = weight * smoothLod(0.54, 3.2, detailPixels) * coverage;
    if (site && hull.current) {
      resources.material.opacity = coverage * (1 - opacity);
      hull.current.visible = opacity < 1;
    }
    if (fixtures.current)
      fixtures.current.visible =
        projectedRadius(5, distance, focal) > (fixtures.current.visible ? 0.78 : 1);
    if (details.current) details.current.visible = opacity > 0;
    if (opacity > 0)
      resources.markings?.update(session.combat.simulation.stations?.occupancy, 'player');
    for (const material of detailsMaterials.current) material.opacity = opacity;
  });
  return (
    <group ref={group} visible={false} name={`lab:station:${station.id}`}>
      <instancedMesh
        name={site ? 'lab:all' : surface ? 'lab:port' : 'lab:exterior'}
        userData={{
          starCaster: site || terminalAt(station.id) ? 0 : 3,
          ...(import.meta.env.DEV && !site
            ? { owner: surface ? 'StationScene/Apron foundation' : orbitalStructureSource }
            : {}),
        }}
        ref={hull}
        args={[resources.geometry, resources.material, resources.boxes.length]}
        dispose={null}
      />
      <group ref={fixtures}>{entry.fixtures && <BerthAccess station={station} />}</group>
      {site && <OrbitalOperations stationId={station.id} session={session} />}
      <group ref={details} visible={false}>
        {solara ? (
          <MantaStation session={session} />
        ) : site === 'eclipse' ? (
          <EclipseStation incident={anchor.light} />
        ) : site === 'foundry' ? (
          <FoundryStation />
        ) : (
          resources.texture && (
            <mesh
              name={surface ? 'lab:port' : 'lab:exterior'}
              position={
                station.type === 'surface'
                  ? [0, 2.25, (resources.boxes[0]?.center[2] ?? 0) - 41]
                  : station.id === 'vesper-outpost'
                    ? [0, 43, 1]
                    : [0, -26, 37]
              }
              rotation-x={station.type === 'surface' ? -Math.PI / 2 : 0}
            >
              <planeGeometry args={station.type === 'surface' ? [92, 11.5] : [98, 12.25]} />
              <meshBasicMaterial alphaHash map={resources.texture} />
            </mesh>
          )
        )}
        {resources.markings && (
          <mesh
            name={solara ? 'lab:hangar' : site ? 'lab:dock' : 'lab:port'}
            geometry={resources.markings.geometry}
          >
            <meshBasicMaterial alphaHash vertexColors toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}
export function StationScene({ session }: { session: FlightSession }) {
  const [nearby, setNearby] = useState<StationResidency[]>([]);
  useEffect(() => {
    const update = (predict: boolean) => {
      const world = session.renderWorld;
      const arrival =
        predict && session.exploration.jump.phase === 'EXITING'
          ? session.journey.arrivalPosition
          : null;
      setNearby((old) => {
        const next: StationResidency[] = [];
        for (const station of world.definition.stations ?? []) {
          const { position } = stationPose(world, station);
          const entry = stationResidency(
            station,
            position.distanceTo(session.viewerPosition),
            arrival ? position.distanceTo(arrival) : Infinity,
            old.find((item) => item.station === station),
          );
          if (entry) next.push(entry);
        }
        return old.length === next.length && old.every((s, i) => s === next[i]) ? old : next;
      });
    };
    // Leave the destination's first masked frame free of speculative work.
    update(false);
    const timer = setInterval(() => update(true), 250);
    return () => clearInterval(timer);
  }, [session]);
  return (
    <>
      {nearby.map((entry) => (
        <Station key={entry.station.id} entry={entry} session={session} />
      ))}
      <DockingGuide session={session} />
    </>
  );
}
