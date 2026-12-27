import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { type Group, type Mesh, PerspectiveCamera, Vector3 } from 'three';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import type { Box } from '@/engine/physics/capsule';
import type { Gallery as Plan } from '@/engine/stations/passengerGallery';
import { halfTurn, type Shop } from './fabrication';
import type { galleryFinish } from './galleryLighting';
import { PartModel } from './Inspection';
import type { Models } from './passengerParts';
import { useOrbit } from './StudioFloor';

function Gate({ gallery, models }: { gallery: Plan; models: Models }) {
  const left = useRef<Group>(null),
    right = useRef<Group>(null);
  useFrame(() => {
    if (left.current && right.current) {
      left.current.position.x = gallery.leaves[0].center.x;
      right.current.position.x = gallery.leaves[1].center.x;
    }
  }, -2);
  return (
    <group position-z={gallery.end}>
      <PartModel model={models.End} at={[0, 0, 0]} />
      <group ref={left}>
        <PartModel model={models.Leaf} at={[0, 0, 0]} />
      </group>
      <group ref={right}>
        <PartModel model={models.Leaf} at={[0, 0, 0]} />
      </group>
    </group>
  );
}
function ProxyBox({ box }: { box: Box }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => ref.current?.position.copy(box.center), -2);
  return (
    <mesh ref={ref} renderOrder={3}>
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
  gallery,
  models,
  shop,
  cutaway,
  diagnostics,
  finish,
}: {
  gallery: Plan;
  models: Models;
  shop: Shop;
  cutaway: boolean;
  diagnostics: boolean;
  finish: ReturnType<typeof galleryFinish>;
}) {
  const floor = useRef<Group>(null);
  useFrame(({ camera, gl, scene }, dt) => {
    if (floor.current && camera instanceof PerspectiveCamera)
      finish.reflection?.capture(gl, scene, camera, floor.current, dt, gallery.leaves[1].center.x);
  }, -1);
  return (
    <>
      <group ref={floor}>
        {gallery.bays.map(({ z }) => (
          <PartModel key={z} model={models.Deck} at={[0, 0, z]} />
        ))}
      </group>
      {gallery.ribs.map((z) => (
        <PartModel key={z} model={models.Frame} at={[0, 0, z]} />
      ))}
      {gallery.bays.map(({ wall, z }) => (
        <group key={z} position-z={z}>
          {!cutaway && <PartModel model={models.Ceiling} at={[0, 0, 0]} />}
          <PartModel model={models.Glazing} at={[-2.95, 0, 0]} turn={halfTurn} />
          <PartModel
            model={wall === 'Seating' ? models.Lining : models[wall]}
            at={[2.95, 0, 0]}
            turn={-halfTurn}
          />
          {wall === 'Airlock' && <PartModel model={models.Arrows} at={[0, 0, 0]} />}
        </group>
      ))}
      <PartModel model={models.Window} at={[0, 0, 2]} turn={Math.PI} />
      <PartModel model={models.Window} at={[0, 0, gallery.end - 4]} />
      {gallery.gated && <Gate gallery={gallery} models={models} />}
      <group position-z={gallery.end - 2}>
        {shop.style !== 'Solara Orbital' && <PartModel model={models.Halo} at={[0, 0, 0]} />}
      </group>
      {gallery.seats.map(({ x, z }) => (
        <group key={`${x},${z}`} position={[x, 0, z]}>
          <PartModel model={models.Seating} at={[0, 0, 0]} turn={-Math.sign(x) * halfTurn} />
          <mesh position-y={0.011} rotation-x={-halfTurn} material={shop.materials.shadow}>
            <planeGeometry args={[1.96, 4.27]} />
          </mesh>
        </group>
      ))}
      {diagnostics &&
        gallery.deck.obstacles.map((box) => (
          <ProxyBox
            key={[box.center.x, box.center.y, box.center.z, box.half.x, box.half.z].join()}
            box={box}
          />
        ))}
    </>
  );
}

export function LayoutCamera({ gallery }: { gallery: Plan }) {
  const { camera, size } = useThree();
  const z = gallery.end / 2 - 1;
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = 35;
    const distance =
      Math.max(16, ((gallery.bays.length * 4 + 7) * size.height) / size.width) * 1.58;
    camera.position
      .set(-0.83, 0.77, 0.45)
      .setLength(distance)
      .add(new Vector3(0, 1.4, z));
    camera.lookAt(0, 1.4, z);
    camera.updateProjectionMatrix();
  }, [camera, z, size, gallery]);
  const target = useMemo<[number, number, number]>(() => [0, 1.4, z], [z]);
  useOrbit(target);
  return null;
}

export function FlyCamera() {
  const { camera } = useThree();
  const keys = useMemo(() => new WalkingKeyboard(true), []);
  useEffect(() => keys.listen(), [keys]);
  useLayoutEffect(() => {
    camera.position.set(-9, 6, 9);
    camera.lookAt(0, 1.8, -5);
    if (camera instanceof PerspectiveCamera) {
      camera.fov = 57;
      camera.updateProjectionMatrix();
    }
  }, [camera]);
  useFrame((_, elapsed) => {
    const k = keys.sample(),
      dt = Math.min(0.1, elapsed);
    const d = (k.run ? 13 : 4) * dt;
    camera.rotation.reorder('YXZ');
    camera.rotation.y += k.orbit * dt * 1.6;
    camera.rotation.x = Math.max(-1.54, Math.min(1.54, camera.rotation.x + k.pitch * dt * 1.35));
    camera.translateZ(-k.forward * d);
    camera.translateX(k.right * d);
    camera.position.y += (k.vertical ?? 0) * d;
    camera.position.clampScalar(-50, 50);
  }, -3);
  return null;
}
