import { useFrame } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import {
  type BufferAttribute,
  DoubleSide,
  type Group,
  type Points,
  type PointsMaterial,
  Vector3,
} from 'three';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { smoothLod } from '@/engine/rendering/renderLod';
import type { RenderOrigin } from '@/engine/world/RenderOrigin';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { usePlanetaryStore } from '@/stores/planetaryStore';

/** Periodic world-anchored dust and approach beacons remain bounded across origin shifts. */
export function FlightEnvironment({
  world,
  origin,
}: {
  world: SystemRuntime;
  origin: RenderOrigin;
}) {
  const lighting = useContext(FlightLightingContext);
  const prepared = useRef(false);
  const dustObject = useRef<Points>(null);
  const dustMaterial = useRef<PointsMaterial>(null);
  const beacons = useRef<Group>(null);
  const dust = useRef<BufferAttribute>(null);
  const arrival = useMemo(() => new Vector3().fromArray(world.arrival().position), [world]);
  const lastOrigin = useMemo(() => new Vector3(Number.NaN, 0, 0), []);
  const field = useMemo(() => {
    let seed = world.definition.environment.seed;
    return Float32Array.from({ length: 2100 }, () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 4000;
    });
  }, [world]);
  const positions = useMemo(() => new Float32Array(field.length), [field]);
  useFrame(({ gl, scene, camera }) => {
    const density = usePlanetaryStore.getState().readout?.density ?? 0;
    const dustWeight = 1 - smoothLod(0.015, 0.145, density);
    if (dustObject.current) dustObject.current.visible = dustWeight > 0;
    if (dustMaterial.current) dustMaterial.current.opacity = dustWeight * 0.3;
    if (beacons.current) {
      origin.toRender(arrival, beacons.current.position);
      beacons.current.visible = beacons.current.position.lengthSq() < 60000 ** 2;
      // The beacon rings can first enter view as the pilot steps clear of the seat.
      const ring = beacons.current.children[0];
      if (!prepared.current && beacons.current.visible && ring && lighting) {
        prepared.current = lighting.pacing.prepare(gl, scene, camera, ring);
      }
      if (!beacons.current.visible) beacons.current.position.set(0, 0, 0);
    }
    if (lastOrigin.equals(origin.position) || !dust.current) return;
    for (let index = 0; index < field.length; index += 3) {
      positions[index] =
        (((((field[index] ?? 0) - origin.position.x) % 4000) + 4000) % 4000) - 2000;
      positions[index + 1] =
        (((((field[index + 1] ?? 0) - origin.position.y) % 4000) + 4000) % 4000) - 2000;
      positions[index + 2] =
        (((((field[index + 2] ?? 0) - origin.position.z) % 4000) + 4000) % 4000) - 2000;
    }
    dust.current.needsUpdate = true;
    lastOrigin.copy(origin.position);
  });
  return (
    <>
      <points ref={dustObject} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute ref={dust} attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={dustMaterial}
          color="#b9d9e9"
          size={0.85}
          transparent
          opacity={0.3}
          depthWrite={false}
        />
      </points>
      <group ref={beacons}>
        {[180, 400, 680].map((distance) => (
          <mesh key={distance} position={[0, 0, -distance]}>
            <ringGeometry args={[23.8, 24, 64]} />
            {/* A flat ring has no overlapping front and rear surfaces. */}
            <meshBasicMaterial
              color={world.definition.environment.accent}
              transparent
              opacity={0.2}
              side={DoubleSide}
              forceSinglePass
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}
