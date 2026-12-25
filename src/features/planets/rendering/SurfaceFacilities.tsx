import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { type Group, Quaternion, Vector3 } from 'three';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import type { LandingZoneDefinition } from '@/engine/planetary/planetTypes';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';

function SurfacePad({
  body,
  zone,
  session,
}: {
  body: CelestialDefinition;
  zone: LandingZoneDefinition;
  session: FlightSession;
}) {
  const group = useRef<Group>(null);
  const local = useMemo(() => {
    const direction = surfaceDirection(zone.latitude, zone.longitude);
    const frame = tangentFrame(direction);
    return { direction, frame: new Quaternion(frame.x, frame.y, frame.z, frame.w) };
  }, [zone]);
  const scratch = useMemo(() => ({ up: new Vector3(), rotation: new Quaternion() }), []);
  const palette = ENVIRONMENT_ART[environmentArt(body)];
  const radius = Math.min(56, zone.radius * 0.64);
  useFrame(() => {
    const root = group.current;
    const center = session.exploration.world.positions.get(zone.id);
    if (!root || !center) return;
    root.visible = center.distanceToSquared(session.position) < 28000 ** 2;
    if (!root.visible) return;
    bodyRotation(body, session.exploration.world.time, scratch.rotation);
    scratch.up.copy(local.direction).applyQuaternion(scratch.rotation);
    root.quaternion.copy(scratch.rotation).multiply(local.frame);
    // Navigation raises its marker two metres. Place the deck flush with the landing datum.
    root.position.copy(center).sub(session.origin.position).addScaledVector(scratch.up, -2);
  });
  return (
    <group ref={group} visible={false}>
      <mesh position={[0, -0.09, 0]}>
        <cylinderGeometry args={[radius, radius, 0.25, 16]} />
        <meshStandardMaterial color="#41505e" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.026, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 16]}>
        <ringGeometry args={[radius, radius * 1.105, 16]} />
        <meshStandardMaterial color={palette.construction} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 16]}>
        <ringGeometry args={[radius * 0.9, radius * 0.95, 16]} />
        <meshStandardMaterial color={palette.trim} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.046, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.44, radius * 0.46, 48]} />
        <meshStandardMaterial color={palette.accent} roughness={0.8} />
      </mesh>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[i * radius * 0.49, 0.043, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.21, radius * 1.65]} />
          <meshStandardMaterial color="#777675" roughness={1} />
        </mesh>
      ))}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((heading) => (
        <group key={heading} rotation={[0, (heading * Math.PI) / 180, 0]}>
          <mesh position={[0, 0.045, radius * 0.66]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.75, radius * 0.18]} />
            <meshStandardMaterial color={palette.construction} roughness={0.83} />
          </mesh>
          <mesh position={[0, 0.19, radius * 0.85]}>
            <boxGeometry args={[1.3, 0.31, 0.75]} />
            <meshStandardMaterial color="#4b4638" roughness={0.74} metalness={0.38} />
          </mesh>
          <mesh position={[0, 0.351, radius * 0.85]}>
            <boxGeometry args={[0.88, 0.055, 0.38]} />
            <meshStandardMaterial color="#8bfbdf" emissive="#67e5c4" emissiveIntensity={2.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function SurfaceFacilities({
  body,
  session,
}: {
  body: CelestialDefinition;
  session: FlightSession;
}) {
  return (
    <>
      {body.landingZones?.map((zone) => (
        <SurfacePad key={zone.id} body={body} zone={zone} session={session} />
      ))}
    </>
  );
}
