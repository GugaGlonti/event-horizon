import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { FlightSession } from '@/features/flight/FlightSession';

export function ReferenceCourse({ session }: { session: FlightSession }) {
  const course = useRef<Group>(null);
  const markers = session.exploration.world.definition.referenceMarkers;
  useFrame(() => {
    course.current?.position.copy(session.origin.position).negate();
  });
  if (session.combat.plan || !markers?.length) return null;
  return (
    <group ref={course}>
      {markers.map((marker, index) => (
        <group key={marker.label} position={[...marker.position]}>
          <mesh>
            <ringGeometry args={[26, 29, 4]} />
            <meshBasicMaterial side={2} color={index % 2 ? '#f0b968' : '#76b5a6'} />
          </mesh>
          {Array.from({ length: index + 1 }, (_, tick) => (tick - index / 2) * 5).map((x) => (
            <mesh key={x} position={[x, 37, 0]}>
              <planeGeometry args={[2, 8]} />
              <meshBasicMaterial side={2} color="#c7ddb2" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
