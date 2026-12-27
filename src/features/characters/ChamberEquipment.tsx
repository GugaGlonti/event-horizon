import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  Vector3,
} from 'three';
import { cabinPressure } from '@/engine/characters/ChamberAirlock';
import { tetherAnchor } from '@/engine/characters/ChamberTether';
import type { GravityChamber } from '@/engine/characters/GravityChamber';

const up = new Vector3(0, 1, 0);
const segments = 20;

export function ChamberEquipment({ chamber }: { chamber: GravityChamber }) {
  const cable = useRef<InstancedMesh>(null);
  const jacket = useRef<MeshBasicMaterial>(null);
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const gauge = useRef<Mesh>(null);
  const scratch = useMemo(
    () => ({
      joint: new Object3D(),
      from: new Vector3(),
      to: new Vector3(),
      direction: new Vector3(),
      harness: new Vector3(),
      anchor: new Vector3().copy(tetherAnchor),
    }),
    [],
  );

  useFrame(() => {
    const { tether, walker, airlock } = chamber;
    if (left.current && right.current && gauge.current) {
      const travel = 0.75 + 1.48 * airlock.travel;
      left.current.position.x = -travel;
      right.current.position.x = travel;
      gauge.current.scale.x = airlock.pressure / cabinPressure;
    }
    const mesh = cable.current;
    if (!mesh || !jacket.current) return;
    mesh.visible = tether.attached;
    if (!mesh.visible) return;
    jacket.current.color.set(tether.taut ? '#ffae40' : '#6afcdc');
    const { joint, from, to, harness, anchor, direction } = scratch;
    harness.copy(walker.pose.position);
    harness.y += walker.body.height / 2;
    const distance = harness.distanceTo(anchor);
    const bow = Math.min(1.25, Math.sqrt(Math.max(0, tether.length ** 2 - distance ** 2)) * 0.4);
    from.copy(anchor);
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      to.lerpVectors(anchor, harness, t);
      to.x += 4 * bow * t * (1 - t);
      joint.position.lerpVectors(from, to, 0.5);
      direction.subVectors(to, from);
      joint.scale.y = direction.length() + 0.003;
      joint.quaternion.setFromUnitVectors(up, direction.normalize());
      joint.updateMatrix();
      mesh.setMatrixAt(i - 1, joint.matrix);
      from.copy(to);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={cable} args={[undefined, undefined, segments]} frustumCulled={false}>
        <cylinderGeometry args={[0.012, 0.012, 1, 6]} />
        <meshBasicMaterial ref={jacket} />
      </instancedMesh>
      {/* A moving inner shutter covers the fixed vacuum bulkhead. */}
      <group position={[0, 1.35, -8.65]}>
        {[-1, 1].map((side) => (
          <group key={side} ref={side < 0 ? left : right}>
            <mesh>
              <boxGeometry args={[1.48, 2.64, 0.045]} />
              <meshStandardMaterial color="#456273" />
            </mesh>
            <mesh position={[-side * 0.65, 0, 0.025]}>
              <boxGeometry args={[0.044, 2.45, 0.01]} />
              <meshBasicMaterial color="#ffc260" />
            </mesh>
            {[-0.8, 0.8].map((y) => (
              <mesh key={y} position={[side * 0.05, y, 0.025]}>
                <boxGeometry args={[1.1, 0.095, 0.01]} />
                <meshBasicMaterial color="#182e3f" />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[0, 1.52, 0]}>
          <boxGeometry args={[3, 0.12, 0.03]} />
          <meshBasicMaterial color="#203442" />
        </mesh>
        <mesh ref={gauge} position={[0, 1.52, 0.024]}>
          <boxGeometry args={[3, 0.08, 0.01]} />
          <meshBasicMaterial color="#62ffd6" />
        </mesh>
      </group>
    </>
  );
}
