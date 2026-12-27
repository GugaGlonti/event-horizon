import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture,
  Color,
  type Group,
  type InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  PerspectiveCamera,
  type PointLight,
  Quaternion,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { renderDiagnostics, traceRendering } from '@/engine/rendering/renderDiagnostics';
import {
  DetailTransition,
  focalPixels,
  projectedRadius,
  smoothLod,
} from '@/engine/rendering/renderLod';
import { eclipseId } from '@/engine/stations/eclipse';
import { foundryId } from '@/engine/stations/foundry';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime } from '@/engine/stations/rime';
import { solaraId } from '@/engine/stations/solara';
import { stationPose } from '@/engine/stations/stationGeometry';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { SurveyFixtures } from '@/features/characters/SurveyFixtures';
import type { FlightSession } from '@/features/flight/FlightSession';
import { DockingGuide } from '@/features/stations/DockingGuide';
import { useSceneStore } from '@/stores/sceneStore';
import { BerthAccess } from './BerthAccess';
import { berthMarkings } from './berthMarkings';
import { EclipseStation } from './EclipseStation';
import { FoundryStation } from './FoundryStation';
import { SolaraOrbital } from './SolaraOrbital';
import { stationFinish } from './stationFinish';

const stationLivery = {
  orbital: '#829aac',
  industrial: '#af784d',
  research: '#6f9aba',
  trading: '#9e9290',
  surface: '#8992a2',
};

const approachBeacon = productionAsset('meridian-beacon');

function ApproachLights() {
  const view = useProductionAsset(approachBeacon);
  if (view.status !== 'ready') return null;
  return [-78, 78].map((x) => (
    <group
      key={x}
      name="lab:hangar"
      userData={import.meta.env.DEV ? { owner: `meridian-beacon/Approach beacon#${x}` } : {}}
      position={[x, -40, 219]}
      rotation-y={Math.PI}
    >
      <ProductionAsset asset={view.asset} />
    </group>
  ));
}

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

function Station({
  station,
  session,
  showApproachLights,
}: {
  station: StationDefinition;
  session: FlightSession;
  showApproachLights: boolean;
}) {
  const group = useRef<Group>(null),
    details = useRef<Group>(null),
    hull = useRef<InstancedMesh>(null);
  const detail = useMemo(() => new DetailTransition(), []);
  const detailsMaterials = useRef<Material[]>([]);
  const solara = station.id === solaraId;
  const site = solara
    ? 'orbital'
    : station.id === eclipseId
      ? 'eclipse'
      : station.id === foundryId
        ? 'foundry'
        : null;
  const fixtures = useRef<Group>(null);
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
      station.id === rime.id || site || terminalAt(station.id) ? null : stationName(station.name);
    return {
      boxes:
        station.type === 'surface'
          ? station.boxes.slice(-1)
          : station.boxes.filter((box) => !box.access),
      geometry: new RoundedBoxGeometry(1, 1, 1, 1, station.type === 'surface' ? 0.018 : 0.074),
      material: stationFinish(),
      texture,
      markings: berthMarkings(station),
    };
  }, [station, site]);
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
      resources.markings.geometry.dispose();
    };
  }, [station, resources, detail]);
  useFrame(({ camera, size }, dt) => {
    const object = group.current;
    if (!object || !(camera instanceof PerspectiveCamera)) return;
    const pose = stationPose(session.renderWorld, station);
    object.position.copy(pose.position).sub(session.origin.position);
    object.quaternion.copy(pose.orientation);
    const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    const distance = object.position.distanceTo(camera.position);
    const pixels = projectedRadius(extent, distance, focal);
    const coverage = smoothLod(0.54, 2.25, pixels);
    object.visible = coverage > 0;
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
      resources.markings.update(session.combat.simulation.stations?.occupancy, 'player');
    for (const material of detailsMaterials.current) material.opacity = opacity;
  });
  return (
    <group ref={group} visible={false} name={`lab:station:${station.id}`}>
      <instancedMesh
        name={site ? 'lab:all' : 'lab:port'}
        userData={import.meta.env.DEV && !site ? { owner: 'StationScene/Apron foundation' } : {}}
        ref={hull}
        args={[resources.geometry, resources.material, resources.boxes.length]}
        dispose={null}
      />
      <group ref={fixtures}>
        {site && station.ports[0] && (
          <group name="lab:hangar">
            <SurveyFixtures site={site} position={station.ports[0].position} />
          </group>
        )}
        <BerthAccess station={station} world={session.renderWorld.definition} />
      </group>
      {showApproachLights && <ApproachLights />}
      <group ref={details} visible={false}>
        {solara ? (
          <SolaraOrbital />
        ) : site === 'eclipse' ? (
          <EclipseStation />
        ) : site === 'foundry' ? (
          <FoundryStation />
        ) : (
          resources.texture && (
            <mesh
              position={
                station.type === 'surface'
                  ? [0, 2.25, (station.ports[0]?.position[2] ?? 0) - 41]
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
        <mesh name={site ? 'lab:dock' : 'lab:port'} geometry={resources.markings.geometry}>
          <meshBasicMaterial alphaHash vertexColors toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
function hangarFixture(session: FlightSession) {
  return session.renderWorld.definition.stations?.find((station) => station.id === solaraId);
}

// Keep the light list stable when the opaque tunnel hides station geometry.
// Changing the point-light count synchronously links a new player hull shader.
export function HangarLight({ session }: { session: FlightSession }) {
  const fixture = hangarFixture(session);
  const reserve =
    import.meta.env.DEV &&
    session.realm.metadata.id === 'structure-lab' &&
    session.scenario?.reserveLights;
  const hangarLight = useRef<PointLight>(null);
  const lampOffset = useMemo(() => new Vector3(), []);
  useFrame((_, dt) => {
    const light = hangarLight.current;
    if (!light || !fixture) return;
    const pose = stationPose(session.renderWorld, fixture);
    lampOffset.set(0, 45, 110).applyQuaternion(pose.orientation).add(pose.position);
    light.position.copy(lampOffset).sub(session.origin.position);
    const distance = lampOffset.distanceTo(session.viewerPosition);
    const target = (reserve ? 3800 : 18000) * (1 - smoothLod(155, 640, distance));
    light.intensity += (target - light.intensity) * (1 - Math.exp(-dt * 4));
  });
  return fixture ? (
    <pointLight
      ref={hangarLight}
      color={reserve ? '#ff8b38' : '#b4dcef'}
      intensity={0}
      distance={180}
      decay={2}
    />
  ) : null;
}

export function StationScene({ session }: { session: FlightSession }) {
  const fixture = hangarFixture(session);
  const [nearby, setNearby] = useState<StationDefinition[]>([]);
  const [showApproachLights, setShowApproachLights] = useState(false);
  useEffect(() => {
    const update = () => {
      const distance = fixture
        ? stationPose(session.renderWorld, fixture).position.distanceTo(session.viewerPosition)
        : Infinity;
      setShowApproachLights((present) => distance < (present ? 6500 : 5000));
      setNearby((old) => {
        const next = (session.renderWorld.definition.stations ?? []).filter(
          (station) =>
            stationPose(session.renderWorld, station).position.distanceTo(session.viewerPosition) <
            (station.type === 'surface' ? 210000 : 1_600_000) * (old.includes(station) ? 1.18 : 1),
        );
        return old.length === next.length && old.every((s, i) => s === next[i]) ? old : next;
      });
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [session, fixture]);
  return (
    <>
      {nearby.map((station) => (
        <Station
          key={station.id}
          station={station}
          session={session}
          showApproachLights={showApproachLights && station === fixture}
        />
      ))}
      <DockingGuide session={session} />
    </>
  );
}
