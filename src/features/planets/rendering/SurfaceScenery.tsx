import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  FrontSide,
  type Group,
  type InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { bodyRotation, tangentFrame } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import {
  type SceneryInstance,
  type SceneryKind,
  sceneryCellKey,
  selectSceneryCells,
} from '@/engine/planetary/scenery';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useRotationEnabled } from '@/hooks/useRotationEnabled';
import { useSceneStore } from '@/stores/sceneStore';
import type { PlanetGeneration } from './PlanetGeneration';
import { createSceneryGeometry } from './sceneryGeometry';
import { createSceneryShade, SCENERY_SHADE_LIMIT } from './sceneryShade';
import { reserveVisualBytes, visualMetrics } from './visualBudget';

const families = [
  { kind: 'broadleaf', sector: 'near', capacity: 112 },
  { kind: 'conifer', sector: 'near', capacity: 112 },
  { kind: 'broadleaf', sector: 'west', capacity: 384 },
  { kind: 'broadleaf', sector: 'east', capacity: 384 },
  { kind: 'conifer', sector: 'west', capacity: 384 },
  { kind: 'conifer', sector: 'east', capacity: 384 },
  { kind: 'shrub', sector: 'near', capacity: 368 },
  { kind: 'rock', sector: 'near', capacity: 400 },
  { kind: 'tuft', sector: 'near', capacity: 560 },
  { kind: 'deadwood', sector: 'near', capacity: 96 },
  { kind: 'flowers', sector: 'near', capacity: 280 },
  { kind: 'fungi', sector: 'near', capacity: 128 },
  { kind: 'succulent', sector: 'near', capacity: 112 },
  { kind: 'crystal', sector: 'near', capacity: 112 },
] as const satisfies readonly {
  kind: SceneryKind;
  sector: 'near' | 'west' | 'east';
  capacity: number;
}[];
const plant = new Set<SceneryKind>([
  'broadleaf',
  'conifer',
  'shrub',
  'tuft',
  'flowers',
  'fungi',
  'succulent',
]);
const tree = (kind: SceneryKind) => kind === 'broadleaf' || kind === 'conifer';

export function SurfaceScenery({
  body,
  session,
  generation,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  generation: PlanetGeneration;
}) {
  const group = useRef<Group>(null);
  const shadeMesh = useRef<InstancedMesh>(null);
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const quality = useSceneStore((state) => state.graphics);
  const animate = useRotationEnabled();
  const breeze = useMemo(() => ({ value: 0 }), []);
  const style = environmentArt(body);
  const shade = useMemo(() => createSceneryShade(style), [style]);
  const kit = useMemo(
    () =>
      families
        .filter(({ kind }) =>
          style === 'mesa'
            ? ['succulent', 'rock', 'tuft', 'shrub'].includes(kind)
            : style === 'glacier' || style === 'ember' || style === 'regolith'
              ? kind === 'rock' || kind === 'crystal'
              : kind !== 'succulent' &&
                kind !== 'crystal' &&
                (style !== 'bloom' || kind !== 'conifer'),
        )
        .map(({ kind, capacity, sector }) => {
          const distant = sector !== 'near';
          const flexible = plant.has(kind) && !distant && kind !== 'succulent';
          const maxDistance = Math.min(
            quality.sceneryRange,
            {
              tuft: 168,
              flowers: 255,
              shrub: 460,
              fungi: 420,
              deadwood: 480,
              broadleaf: 1350,
              conifer: 1350,
              rock: 1350,
              succulent: 720,
              crystal: 950,
            }[kind],
          );
          const fadeRange = { value: maxDistance };
          const material = new MeshStandardMaterial({
            color: '#ffffff',
            vertexColors: true,
            roughness: kind === 'crystal' ? 0.53 : 0.91,
            side: kind === 'tuft' || kind === 'flowers' ? DoubleSide : FrontSide,
            ...(kind === 'crystal'
              ? { emissive: ENVIRONMENT_ART[style].accent, emissiveIntensity: 0.075 }
              : {}),
          });
          material.onBeforeCompile = (shader) => {
            shader.uniforms.uBreeze = breeze;
            shader.uniforms.uFadeRange = fadeRange;
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nuniform float uBreeze,uFadeRange;')
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
      vec3 center=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      float distanceToEye=length(center-cameraPosition);
      float fade=1.-smoothstep(uFadeRange*.76,uFadeRange,distanceToEye);
      ${flexible ? 'transformed.x += position.y*position.y * .034 * sin(uBreeze + dot(instanceMatrix[3].xz, vec2(.021,.027))) * step(.0001,uBreeze);' : ''}
      transformed*=fade;`,
              );
          };
          material.customProgramCacheKey = () => `scenery-v4/${Number(flexible)}`;
          return {
            kind,
            sector,
            capacity,
            maxDistance,
            geometry: createSceneryGeometry(kind, style, distant),
            material,
          };
        }),
    [style, breeze, quality.sceneryRange],
  );
  const scratch = useMemo(
    () => ({ rotation: new Quaternion(), position: new Vector3(), local: new LogicalVector() }),
    [],
  );

  useEffect(() => {
    let disposed = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    const cells = new Map<string, SceneryInstance[]>();
    const pending = new Map<string, () => void>();
    const batches = new Map(kit.map(({ kind, sector }, index) => [`${kind}/${sector}`, index]));
    let desired = new Set<string>();
    const lastBuild = new Vector3(Infinity, Infinity, Infinity);
    const bytes = kit.reduce(
      (sum, item) =>
        sum +
        Object.values(item.geometry.attributes).reduce((n, a) => n + a.array.byteLength, 0) +
        item.capacity * 19 * 4,
      SCENERY_SHADE_LIMIT * 16 * 4 + 128,
    );
    const release = reserveVisualBytes(bytes);
    const rebuild = () => {
      if (disposed || !release) return;
      const counts = kit.map(() => 0);
      lastBuild.copy(scratch.position);
      const matrix = new Matrix4(),
        position = new Vector3(),
        scale = new Vector3();
      const rotation = new Quaternion(),
        color = new Color();
      let shadeCount = 0;
      const shadow = shadeMesh.current;
      const localUp = new Vector3(0, 1, 0),
        normal = new Vector3(),
        radial = new Vector3();
      const up = scratch.local.clone().normalize();
      const east = new LogicalVector(1, 0, 0).applyQuaternion(tangentFrame(up));
      for (const key of desired) {
        for (const item of cells.get(key) ?? []) {
          const range = position.fromArray(item.position).distanceTo(scratch.position);
          const isPlant = plant.has(item.kind);
          const density = isPlant ? quality.sceneryDensity : quality.objectDensity;
          let family = batches.get(`${item.kind}/near`);
          if (
            tree(item.kind) &&
            (range > quality.treeDetailRange ||
              (counts[family ?? -1] ?? 0) >= (kit[family ?? -1]?.capacity ?? 0) * density)
          ) {
            const side = position.x * east.x + position.y * east.y + position.z * east.z;
            family = batches.get(`${item.kind}/${side < 0 ? 'west' : 'east'}`);
          }
          if (family === undefined) continue;
          const index = counts[family] ?? 0;
          const batch = kit[family],
            mesh = meshes.current[family];
          if (!batch || !mesh || range >= batch.maxDistance || index >= batch.capacity * density)
            continue;
          const logic = new LogicalVector(...item.position).normalize();
          const frame = tangentFrame(logic, item.heading);
          rotation.set(frame.x, frame.y, frame.z, frame.w);
          matrix.compose(position, rotation, scale.set(item.width, item.height, item.width));
          mesh.setMatrixAt(index, matrix);
          const t = item.tint;
          const warmth = item.warmth - 0.5;
          mesh.setColorAt(index, color.setRGB(t * (1 - warmth * 0.13), t, t * (1 + warmth * 0.12)));
          counts[family] = index + 1;
          if (
            shadow &&
            quality.shadowSamples > 0 &&
            range < 155 &&
            shadeCount < SCENERY_SHADE_LIMIT &&
            (tree(item.kind) || (item.kind === 'rock' && item.width > 2.5))
          ) {
            normal.fromArray(item.normal);
            radial.set(logic.x, logic.y, logic.z);
            if (normal.dot(radial) > 0.979) {
              position.addScaledVector(radial, Math.min(0.38, item.height * 0.14) + 0.13);
              rotation.setFromUnitVectors(localUp, normal);
              const width = item.width * (range < 120 ? 1.24 : (1.24 * (155 - range)) / 35);
              matrix.compose(position, rotation, scale.set(width, 1, width * 0.88));
              shadow.setMatrixAt(shadeCount++, matrix);
            }
          }
        }
      }
      for (const [family, mesh] of meshes.current.entries()) {
        if (!mesh) continue;
        mesh.count = counts[family] ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if (mesh.count) mesh.computeBoundingSphere();
      }
      if (shadow) {
        shadow.count = shadeCount;
        shadow.instanceMatrix.needsUpdate = true;
        if (shadeCount) shadow.computeBoundingSphere();
      }
      visualMetrics.sceneryCells = cells.size;
      visualMetrics.sceneryInstances = counts.reduce((a, b) => a + b, 0);
    };
    const schedule = () => {
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        rebuild();
      }, 30);
    };
    const update = () => {
      const center = session.exploration.world.positions.get(body.id);
      if (!center) return;
      bodyRotation(body, session.exploration.world.time, scratch.rotation).invert();
      scratch.position.copy(session.position).sub(center).applyQuaternion(scratch.rotation);
      scratch.local.set(scratch.position.x, scratch.position.y, scratch.position.z);
      const readout = session.planetaryReadout;
      const next =
        readout.bodyId === body.id && readout.altitude < quality.sceneryRange && release
          ? selectSceneryCells(body, scratch.local)
          : [];
      desired = new Set(next.map(sceneryCellKey));
      if (scratch.position.distanceToSquared(lastBuild) > 40 ** 2) schedule();
      for (const [key, cancel] of pending)
        if (!desired.has(key)) {
          cancel();
          pending.delete(key);
        }
      for (const key of cells.keys())
        if (!desired.has(key)) {
          cells.delete(key);
          schedule();
        }
      for (const cell of next) {
        const key = sceneryCellKey(cell);
        if (cells.has(key) || pending.has(key)) continue;
        pending.set(
          key,
          generation.request(
            `${body.id}/scenery/${key}`,
            2,
            { kind: 'scenery', body, cell },
            (response) => {
              pending.delete(key);
              if (disposed || !desired.has(key) || response.result.kind !== 'scenery') return;
              cells.set(key, response.result.instances);
              schedule();
            },
          ),
        );
      }
    };
    const ownedMeshes = meshes.current.filter((mesh) => mesh !== null);
    if (shadeMesh.current) ownedMeshes.push(shadeMesh.current);
    for (const mesh of ownedMeshes) mesh.count = 0;
    update();
    const interval = setInterval(update, 250);
    return () => {
      disposed = true;
      clearInterval(interval);
      if (timer !== undefined) clearTimeout(timer);
      for (const cancel of pending.values()) cancel();
      for (const mesh of ownedMeshes) mesh.dispose();
      release?.();
      visualMetrics.sceneryCells = visualMetrics.sceneryInstances = 0;
    };
  }, [body, session, generation, kit, scratch, quality]);
  useEffect(
    () => () => {
      for (const item of kit) {
        item.geometry.dispose();
        item.material.dispose();
      }
    },
    [kit],
  );
  useEffect(
    () => () => {
      shade.geometry.dispose();
      shade.material.dispose();
    },
    [shade],
  );
  useFrame(() => {
    const root = group.current,
      center = session.exploration.world.positions.get(body.id);
    if (!root || !center) return;
    root.position.copy(center).sub(session.origin.position);
    const time = session.exploration.world.time;
    bodyRotation(body, time, root.quaternion);
    breeze.value = animate ? time * (0.7 + (session.planetaryReadout.weather?.intensity ?? 0)) : 0;
  });
  return (
    <group ref={group}>
      <instancedMesh
        ref={shadeMesh}
        args={[shade.geometry, shade.material, SCENERY_SHADE_LIMIT]}
        dispose={null}
      />
      {kit.map((item, index) => (
        <instancedMesh
          key={`${item.kind}/${item.sector}`}
          ref={(mesh) => {
            meshes.current[index] = mesh;
          }}
          args={[item.geometry, item.material, item.capacity]}
          dispose={null}
        />
      ))}
    </group>
  );
}
