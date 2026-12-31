import { useFrame } from '@react-three/fiber';
import { type RefObject, useRef, useState } from 'react';
import {
  type BufferAttribute,
  type Group,
  type LineSegments,
  type Mesh,
  type Object3D,
  Vector3,
} from 'three';

// A treadmill in the actor's local frame. Both takes keep the same scale.
// Shift only the floor marks, leaving the actor and camera stationary.
export function StudyTrack({
  time,
  size,
  speed,
}: {
  time: RefObject<number>;
  size: number;
  speed: number;
}) {
  const marks = useRef<LineSegments>(null);
  const gap = size / 10;
  const [lines] = useState(() => {
    const points = [];
    for (let i = -6; i < 6; i++) points.push(-size * 0.29, 0, i * gap, size * 0.29, 0, i * gap);
    return new Float32Array(points);
  });
  useFrame(() => {
    if (marks.current) marks.current.position.z = (time.current * speed) % gap;
  });
  return (
    <lineSegments ref={marks} position-y={0.002}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[lines, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#c3e3e1" />
    </lineSegments>
  );
}

// Read the two mounted skeletons after ProductionAsset has sampled the mixer.
// The markers indicate pad height only. They never affect the collision probes.
export function StudyJoints({ root, pad }: { root: RefObject<Group | null>; pad: number }) {
  const points = useRef<BufferAttribute>(null);
  const paws = useRef<(Mesh | null)[]>([]);
  const [lines] = useState(() => new Float32Array(40 * 6));
  const links = useRef<Object3D[]>([]);
  const feet = useRef<Object3D[]>([]);
  const [v] = useState(() => new Vector3());
  useFrame(() => {
    if (!points.current || !root.current) return;
    if (!links.current.length) {
      const seat = root.current.getObjectByName('Seat');
      if (!seat) return;
      seat.traverse((child) => {
        if (
          child !== seat &&
          child.type === 'Bone' &&
          child.parent &&
          !/Eye|Brow|Gaze|Jaw|Primary|Secondary|Lid/.test(child.name)
        ) {
          // The coil controls are siblings, but the skin follows them in sequence.
          const index = child.name.startsWith('Coil') ? Number(child.name.slice(4)) : 0;
          const previous = index ? seat.getObjectByName(`Coil${index - 1}`) : undefined;
          links.current.push(previous ?? child.parent, child);
          if (/Paw|Foot/.test(child.name)) feet.current.push(child);
        }
      });
    }
    const position = points.current;
    for (const [i, joint] of links.current.entries()) {
      joint.getWorldPosition(v);
      position.setXYZ(i, v.x, v.y, v.z);
    }
    position.needsUpdate = true;
    for (const [i, joint] of feet.current.entries()) {
      const marker = paws.current[i];
      if (!marker) continue;
      joint.getWorldPosition(v);
      marker.visible = v.y <= pad + 0.003;
      marker.position.set(v.x, 0.008, v.z);
    }
  });
  return (
    <>
      <lineSegments frustumCulled={false} renderOrder={4}>
        <bufferGeometry>
          <bufferAttribute ref={points} attach="attributes-position" args={[lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial depthTest={false} transparent color="#7effff" />
      </lineSegments>
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          visible={false}
          renderOrder={5}
          ref={(node) => {
            paws.current[i] = node;
          }}
        >
          <sphereGeometry args={[Math.max(0.005, pad * 0.36), 12, 8]} />
          <meshBasicMaterial depthTest={false} transparent color="#ffbc55" />
        </mesh>
      ))}
    </>
  );
}
