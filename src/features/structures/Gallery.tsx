import { useFrame, useThree } from '@react-three/fiber';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import type { Box } from '@/engine/physics/capsule';
import { focalPixels } from '@/engine/rendering/renderLod';
import type { Assembly, Point } from '@/engine/stations/structureKit';
import type { StructureRun } from '@/engine/stations/structureWalk';
import { InspectionKey, rememberCamera } from '@/features/assets/inspectionCamera';
import { halfTurn, type Shop } from './fabrication';
import type { galleryFinish } from './galleryLighting';
import { assemble, type Built } from './kitAssembly';
import { StudioFloor, useOrbit } from './StudioFloor';
import type { NoclipSpeeds } from './useNoclipSpeed';

function ProxyBox({ box }: { box: Box }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => ref.current?.position.copy(box.center), -2);
  return (
    <mesh ref={ref} rotation-y={box.axis ? Math.atan2(-box.axis.z, box.axis.x) : 0} renderOrder={3}>
      <boxGeometry args={[box.half.x * 2, box.half.y * 2, box.half.z * 2]} />
      <meshBasicMaterial
        color="#68ffba"
        wireframe
        transparent
        opacity={0.59}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}
export function Gallery({
  assembly,
  run,
  built,
  shop,
  finish,
  diagnostics,
  mode,
  part,
}: {
  assembly: Assembly;
  run: StructureRun;
  built: Built;
  shop: Shop;
  finish: ReturnType<typeof galleryFinish>;
  diagnostics: boolean;
  mode: string;
  part: string | null;
}) {
  const { root, floor, moving, visibility, conveyors, dispose } = useMemo(
    () => assemble(assembly, built, run, mode, part, shop),
    [assembly, built, run, mode, part, shop],
  );
  useEffect(() => dispose, [dispose]);
  useFrame(({ camera, gl, scene, size }, dt) => {
    const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    visibility(camera.position.x, camera.position.z, focal, true, camera.position.y);
    for (const move of conveyors) move(dt);
    let state = 0;
    for (const update of moving) state += update();
    if (camera instanceof PerspectiveCamera)
      finish.reflection?.capture(
        gl,
        scene,
        camera,
        floor,
        dt,
        state,
        run.pilot.pose.position.y - run.pilot.pose.airborneHeight,
      );
    visibility(camera.position.x, camera.position.z, focal, false, camera.position.y);
  }, -1);
  const first = assembly.sections[0]?.plan;
  return (
    <>
      <primitive object={root} dispose={null} />
      {first?.id === '01' &&
        first.pieces.map(
          ({ model, at: [x, y, z] }) =>
            model === 'Seating' && (
              <mesh
                key={`${x},${z}`}
                position={[x, y + 0.011, z]}
                rotation-x={-halfTurn}
                material={shop.materials.shadow}
              >
                <planeGeometry args={[1.96, 4.27]} />
              </mesh>
            ),
        )}
      {diagnostics && assembly.graph && (
        <group>
          {mode === 'Noclip' &&
            assembly.graph.boxes.map((b) => (
              <mesh
                key={b.buildingId ?? b.center.join(',')}
                position={[...b.center]}
                quaternion={b.orientation ? [...b.orientation] : [0, 0, 0, 1]}
                renderOrder={4}
              >
                <boxGeometry args={[...b.size]} />
                <meshBasicMaterial
                  wireframe
                  color="#ff9e38"
                  depthTest={false}
                  transparent
                  opacity={0.8}
                />
              </mesh>
            ))}
          {assembly.graph.marks.map((m) => (
            <mesh key={m.id} position={m.at} renderOrder={5}>
              <octahedronGeometry args={[0.21]} />
              <meshBasicMaterial
                color={m.kind === 'route' ? '#ffde87' : '#5adcff'}
                transparent
                opacity={0.85}
                depthTest={false}
              />
            </mesh>
          ))}
        </group>
      )}
      {diagnostics &&
        !(assembly.graph && mode === 'Noclip') &&
        run.deck.obstacles.map((b, i) => <ProxyBox key={`${String(i)},${b.half.y}`} box={b} />)}
      {diagnostics &&
        !(assembly.graph && mode === 'Noclip') &&
        run.deck.floor.map((t, i) => <Support key={`${t.x},${t.z},${String(i)}`} patch={t} />)}
      {mode !== 'Noclip' && mode !== 'Walkthrough' && (
        <Framing root={root} layout={mode === 'Layout'} isolated={!!part} />
      )}
    </>
  );
}
function Support({ patch: t }: { patch: StructureRun['deck']['floor'][number] }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.set(t.x, t.height + 0.018, t.z);
  }, -1);
  return (
    <mesh
      ref={ref}
      position={[t.x, t.height + 0.018, t.z]}
      rotation={[Math.atan(t.grade), (t as typeof t & { turn?: number }).turn ?? 0, 0, 'YXZ']}
    >
      <boxGeometry args={[t.width, 0.01, t.depth * Math.hypot(1, t.grade)]} />
      <meshBasicMaterial wireframe color="#ffb445" depthTest={false} transparent opacity={0.75} />
    </mesh>
  );
}
function Framing({
  root,
  layout,
  isolated,
}: {
  root: import('three').Group;
  layout: boolean;
  isolated: boolean;
}) {
  const { camera, size } = useThree();
  const bounds = useMemo(() => new Box3().setFromObject(root), [root]);
  const [x, y, z] = bounds.getCenter(new Vector3()).toArray();
  const target = useMemo<Point>(() => [x, y, z], [x, y, z]);
  const [width, height, depth] = bounds.getSize(new Vector3()).toArray();
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = 32;
    const axis = new Vector3(
      ...((layout ? [-0.82, 1, 0.28] : isolated ? [0.43, 0.34, 1] : [-0.66, 0.58, 1]) as Point),
    ).normalize();
    const right = new Vector3().crossVectors(camera.up, axis).normalize();
    const up = new Vector3().crossVectors(axis, right);
    const slope = Math.tan((camera.fov * Math.PI) / 360);
    let distance = 1;
    // Fit the near corners of both long galleries and tall towers.
    for (const x of [-width / 2, width / 2])
      for (const y of [-height / 2, height / 2])
        for (const z of [-depth / 2, depth / 2]) {
          const corner = new Vector3(x, y, z);
          const radius = Math.max(
            (Math.abs(corner.dot(right)) * size.height) / size.width,
            Math.abs(corner.dot(up)),
          );
          distance = Math.max(distance, corner.dot(axis) + (radius * 1.1) / slope);
        }
    camera.position
      .copy(axis)
      .multiplyScalar(distance)
      .add(new Vector3(...target));
    camera.lookAt(...target);
    camera.updateProjectionMatrix();
  }, [target, width, height, depth, size, camera, layout, isolated]);
  useOrbit(target);
  return layout ? null : (
    <group position={[x, bounds.min.y + 0.21, z]}>
      <StudioFloor exploded={false} isolated dark={false} />
    </group>
  );
}
export function NoclipCamera({
  speeds,
  x,
  y,
  z,
  inside,
  turn,
  span,
  ring,
}: {
  x: number;
  y: number;
  z: number;
  speeds: NoclipSpeeds;
  inside: boolean;
  turn: number;
  span: number;
  ring: Point | undefined;
}) {
  const { camera } = useThree();
  const key = useContext(InspectionKey);
  const keys = useMemo(() => new WalkingKeyboard(true), []);
  useEffect(() => keys.listen(), [keys]);
  useLayoutEffect(() => {
    // A neighbouring district can fill the usual exterior inspection view.
    if (ring) {
      camera.position.set(
        ring[0] + Math.cos(turn) * 53,
        ring[1] + 58,
        ring[2] - Math.sin(turn) * 53 + 48,
      );
      camera.lookAt(...ring);
    } else if (span > 100) {
      camera.position.set(x - 116, y + 108, z + 99);
      camera.lookAt(x, y + 9, z - 87);
    } else {
      if (inside) camera.position.set(x + Math.sin(turn), y + 2.18, z + Math.cos(turn));
      else camera.position.set(x - 9, y + 6, z + 9);
      camera.lookAt(x - 5 * Math.sin(turn), y + 1.8, z - 5 * Math.cos(turn));
    }
    if (camera instanceof PerspectiveCamera) {
      camera.fov = 57;
      camera.updateProjectionMatrix();
    }
    return rememberCamera(key, camera);
  }, [camera, x, y, z, inside, turn, span, ring, key]);
  useFrame((_, elapsed) => {
    const k = keys.sample(),
      dt = Math.min(0.1, elapsed);
    const d = (k.run ? speeds.fast : speeds.normal) * dt;
    camera.rotation.reorder('YXZ');
    camera.rotation.y += k.orbit * dt * 1.6;
    camera.rotation.x = Math.max(-1.54, Math.min(1.54, camera.rotation.x + k.pitch * dt * 1.35));
    camera.translateZ(-k.forward * d);
    camera.translateX(k.right * d);
    camera.position.y += (k.vertical ?? 0) * d;
    camera.position.clampScalar(-520, 520);
  }, -3);
  return null;
}
