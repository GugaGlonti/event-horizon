import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  type Mesh,
  type MeshBasicMaterial,
  PerspectiveCamera,
} from 'three';
import { bodyRotation } from '@/engine/planetary/coordinates';
import {
  advanceBlend,
  focalPixels,
  projectedRadius,
  smoothLod,
} from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { PlanetGeneration } from './PlanetGeneration';

export function SurfaceInfrastructure({
  body,
  session,
  generation,
}: {
  body: CelestialDefinition;
  session: FlightSession;
  generation: PlanetGeneration;
}) {
  const mesh = useRef<Mesh>(null),
    geometry = useMemo(() => new BufferGeometry(), []);
  const paint = useRef<MeshBasicMaterial>(null);
  const ready = useRef(false);
  const weight = useRef(0);
  useEffect(() => {
    let disposed = false;
    const cancel = generation.request(
      `${body.id}/roads`,
      3.2,
      { kind: 'roads', body },
      (response) => {
        if (disposed || response.result.kind !== 'roads') return;
        geometry.setAttribute('position', new BufferAttribute(response.result.vertices, 3));
        geometry.setIndex(new BufferAttribute(response.result.triangles, 1));
        geometry.computeBoundingSphere();
        ready.current = true;
      },
    );
    return () => {
      disposed = true;
      cancel();
      ready.current = false;
      weight.current = 0;
      geometry.dispose();
    };
  }, [body, geometry, generation]);
  useFrame(({ camera, size }, dt) => {
    const center = session.exploration.world.positions.get(body.id);
    if (!mesh.current || !center) return;
    mesh.current.position.copy(center).sub(session.origin.position);
    bodyRotation(body, session.exploration.world.time, mesh.current.quaternion);
    if (!(camera instanceof PerspectiveCamera)) return;
    const altitude = Math.max(10, mesh.current.position.distanceTo(camera.position) - body.radius);
    const pixels = projectedRadius(
      7,
      altitude,
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    weight.current = advanceBlend(
      weight.current,
      ready.current ? smoothLod(0.2, 1.1, pixels) : 0,
      dt,
      0.55,
    );
    mesh.current.visible = weight.current > 0;
    if (paint.current) paint.current.opacity = weight.current;
  });
  return (
    <mesh ref={mesh} visible={false}>
      <primitive object={geometry} attach="geometry" />
      <meshBasicMaterial ref={paint} alphaHash color="#484d45" side={DoubleSide} />
    </mesh>
  );
}
