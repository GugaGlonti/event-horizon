import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { type Group, type InstancedMesh, Matrix4, Vector3 } from 'three';
import { useSceneStore } from '@/stores/sceneStore';
import type { HangarVisit } from './hangarVisit';

export function WalkingCollision({ visit }: { visit: HangarVisit }) {
  const active = useSceneStore((state) => state.labDebugMode === 'walking');
  return active ? <Volumes visit={visit} /> : null;
}

// Use the current fixed tick, independent of the interpolation and rig animations.
function Volumes({ visit }: { visit: HangarVisit }) {
  const pilot = useRef<Group>(null);
  const boxes = useRef<InstancedMesh>(null);
  const obstacles = visit.deck.obstacles;
  useLayoutEffect(() => {
    const target = boxes.current;
    if (!target) return;
    const transform = new Matrix4(),
      scale = new Vector3();
    obstacles.forEach(({ center, half, axis }, i) => {
      transform.makeRotationY(axis ? -Math.atan2(axis.z, axis.x) : 0);
      transform.scale(scale.set(half.x * 2, half.y * 2, half.z * 2));
      transform.setPosition(center.x, center.y, center.z);
      target.setMatrixAt(i, transform);
    });
    target.instanceMatrix.needsUpdate = true;
    target.computeBoundingSphere();
  }, [obstacles]);
  useFrame(() => {
    const root = pilot.current;
    if (!root) return;
    const walker = visit.access.walker;
    root.visible = !!walker && visit.access.mode === 'walking';
    if (!walker) return;
    const { position, yaw, incline } = walker.pose;
    root.position.copy(position);
    root.rotation.y = yaw;
    const parts = walker.body.capsules;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i],
        mesh = root.children[i];
      if (part && mesh)
        mesh.position.set(0, part.y + part.forward * Math.sin(incline), -part.forward);
    }
    for (let i = 0; i < 4; i++) {
      const dot = root.children[parts.length + i];
      if (!dot) continue;
      dot.visible = walker.grounded;
      if (dot.visible) walker.readSupport(i, dot.position);
    }
  });
  return (
    <>
      <instancedMesh ref={boxes} args={[undefined, undefined, obstacles.length]}>
        <boxGeometry />
        <meshBasicMaterial
          wireframe
          color="#ffad38"
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </instancedMesh>
      <group ref={pilot}>
        {visit.access.pilot.capsules.map((part) => (
          <mesh key={part.forward} renderOrder={20}>
            <capsuleGeometry args={[part.radius, 2 * part.half, 4, 10]} />
            <meshBasicMaterial
              wireframe
              color="#61ffcf"
              transparent
              opacity={0.64}
              depthTest={false}
              depthWrite={false}
            />
          </mesh>
        ))}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={`paw${i}`} renderOrder={21}>
            <sphereGeometry args={[0.035, 8, 6]} />
            <meshBasicMaterial color="#fff348" transparent depthTest={false} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}
