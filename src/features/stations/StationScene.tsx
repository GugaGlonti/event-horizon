import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  type Group,
  type InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  type PointLight,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderDiagnostics, traceRendering } from '@/engine/rendering/renderDiagnostics';
import {
  DetailTransition,
  focalPixels,
  projectedRadius,
  smoothLod,
} from '@/engine/rendering/renderLod';
import { stationPose } from '@/engine/stations/stationGeometry';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { DockingGuide } from '@/features/stations/DockingGuide';
import { useSceneStore } from '@/stores/sceneStore';

const stationLivery = {
  orbital: '#829aac',
  industrial: '#af784d',
  research: '#6f9aba',
  trading: '#9e9290',
  surface: '#8992a2',
};

function dockingMarks(station: StationDefinition) {
  const parts: BufferGeometry[] = [];
  const orientation = new Quaternion();
  const translation = new Vector3();
  const add = (
    source: BufferGeometry,
    color: string,
    portOrientation?: Quaternion,
    portPosition?: Vector3,
  ) => {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (source !== geometry) source.dispose();
    if (portOrientation) geometry.applyQuaternion(portOrientation);
    if (portPosition) geometry.translate(portPosition.x, portPosition.y, portPosition.z);
    const count = geometry.getAttribute('position').count;
    const paint = new Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) paint.toArray(colors, i * 3);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(geometry);
  };
  for (const port of station.ports) {
    orientation.fromArray(port.orientation);
    translation.fromArray(port.position);
    const y = port.kind === 'hangar' ? -5.85 : -4.8;
    add(
      new RingGeometry(10, 11, 32).rotateX(-Math.PI / 2).translate(0, y, 0),
      '#8de8ec',
      orientation,
      translation,
    );
    for (const x of [-14, 14])
      add(
        new PlaneGeometry(2, 25).rotateX(-Math.PI / 2).translate(x, y + 0.02, 0),
        '#eac76b',
        orientation,
        translation,
      );
    for (let i = 0; i < 4; i++)
      add(
        new BoxGeometry(2, 2, 3).translate((i % 2 ? 1 : -1) * 20, 12, Math.floor(i / 2) * 60),
        '#f2c567',
        orientation,
        translation,
      );
  }
  if (station.id === 'solara-orbital') {
    for (const x of [-79, 79]) add(new BoxGeometry(2, 2, 280).translate(x, 65, 90), '#93dcf2');
  }
  const merged = parts.length ? mergeGeometries(parts) : null;
  for (const geometry of parts) geometry.dispose();
  return merged;
}

const approachBeacon = productionAsset('meridian-beacon');

function ApproachLights() {
  const view = useProductionAsset(approachBeacon);
  if (view.status !== 'ready') return null;
  return [-78, 78].map((x) => (
    <group key={x} position={[x, -40, 219]} rotation-y={Math.PI}>
      <ProductionAsset asset={view.asset} />
    </group>
  ));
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
  const ring = useRef<Mesh>(null);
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
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#061015';
      context.fillRect(0, 0, 512, 64);
      context.font = '32px monospace';
      context.fillStyle = '#8de8ec';
      context.textAlign = 'center';
      context.fillText(station.name.toUpperCase(), 256, 43);
    }
    const texture = new CanvasTexture(canvas);
    return {
      geometry: new BoxGeometry(1, 1, 1),
      material: new MeshStandardMaterial({
        color: '#8e9ca7',
        metalness: 0.65,
        roughness: 0.62,
        alphaHash: true,
      }),
      texture,
      markings: dockingMarks(station),
    };
  }, [station]);
  useEffect(() => {
    if (hull.current) {
      const matrix = new Matrix4(),
        rotation = new Quaternion();
      const boxes = station.type === 'surface' ? station.boxes.slice(-1) : station.boxes;
      for (let i = 0; i < (station.type === 'surface' ? 1 : station.boxes.length); i++) {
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
            box.role === 'hangar'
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
      resources.texture.dispose();
      resources.markings?.dispose();
    };
  }, [station, resources, detail]);
  useFrame(({ camera, size }, dt) => {
    const object = group.current;
    if (!object || !(camera instanceof PerspectiveCamera)) return;
    const pose = stationPose(session.exploration.world, station);
    object.position.copy(pose.position).sub(session.origin.position);
    object.quaternion.copy(pose.orientation);
    const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    const distance = object.position.distanceTo(camera.position);
    const pixels = projectedRadius(extent, distance, focal);
    const coverage = smoothLod(0.54, 2.25, pixels);
    object.visible = coverage > 0;
    resources.material.opacity = coverage;
    if (ring.current && !Array.isArray(ring.current.material))
      ring.current.material.opacity = coverage;
    const detailPixels =
      projectedRadius(19, distance, focal) * useSceneStore.getState().graphics.stationDetail;
    const previous = detail.detailed;
    const weight = detail.update(detailPixels, 0.98, 0.65, true, dt, 0.48);
    if (previous !== detail.detailed) {
      renderDiagnostics.stationDetails += detail.detailed ? 1 : -1;
      traceRendering('station-detail', station.id);
    }
    const opacity = weight * smoothLod(0.54, 3.2, detailPixels) * coverage;
    if (details.current) details.current.visible = opacity > 0;
    for (const material of detailsMaterials.current) material.opacity = opacity;
  });
  return (
    <group ref={group} visible={false}>
      <instancedMesh
        ref={hull}
        args={[
          resources.geometry,
          resources.material,
          station.type === 'surface' ? 1 : station.boxes.length,
        ]}
        dispose={null}
      />
      {station.type === 'orbital' && station.id === 'solara-orbital' && (
        <mesh ref={ring} position={[0, 110, -230]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[260, 12, 8, 64]} />
          <meshStandardMaterial alphaHash color="#7f95a0" metalness={0.7} roughness={0.5} />
        </mesh>
      )}
      {showApproachLights && <ApproachLights />}
      <group ref={details} visible={false}>
        <mesh
          position={
            station.id === 'solara-orbital'
              ? [0, 100, 242]
              : station.type === 'surface'
                ? [0, 100, 5]
                : [0, 45, 136]
          }
        >
          <planeGeometry args={[150, 19]} />
          <meshBasicMaterial alphaHash map={resources.texture} />
        </mesh>
        {resources.markings && (
          <mesh geometry={resources.markings}>
            <meshBasicMaterial alphaHash vertexColors />
          </mesh>
        )}
      </group>
    </group>
  );
}
export function StationScene({ session }: { session: FlightSession }) {
  const hangarLight = useRef<PointLight>(null);
  const fixture = session.exploration.world.definition.stations?.find(
    (station) => station.id === 'solara-orbital',
  );
  const lampOffset = useMemo(() => new Vector3(), []);
  useFrame((_, dt) => {
    const light = hangarLight.current;
    if (!light || !fixture) return;
    const pose = stationPose(session.exploration.world, fixture);
    lampOffset.set(0, 45, 110).applyQuaternion(pose.orientation).add(pose.position);
    light.position.copy(lampOffset).sub(session.origin.position);
    const distance = lampOffset.distanceTo(session.position);
    const target = 18000 * (1 - smoothLod(155, 640, distance));
    light.intensity += (target - light.intensity) * (1 - Math.exp(-dt * 4));
  });
  const [nearby, setNearby] = useState<StationDefinition[]>([]);
  const [showApproachLights, setShowApproachLights] = useState(false);
  useEffect(() => {
    const update = () => {
      const distance = fixture
        ? stationPose(session.exploration.world, fixture).position.distanceTo(session.position)
        : Infinity;
      setShowApproachLights((present) => distance < (present ? 6500 : 5000));
      setNearby((old) => {
        const next = (session.exploration.world.definition.stations ?? []).filter(
          (station) =>
            stationPose(session.exploration.world, station).position.distanceTo(session.position) <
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
      {fixture && (
        <pointLight ref={hangarLight} color="#b4dcef" intensity={0} distance={180} decay={2} />
      )}
      <DockingGuide session={session} />
    </>
  );
}
