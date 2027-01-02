import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  type Mesh,
  type MeshBasicMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { applyViewAir } from '@/engine/rendering/airPath';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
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
  const field = useContext(FlightLightingContext);
  const mesh = useRef<Mesh>(null),
    geometry = useMemo(() => new BufferGeometry(), []);
  const paint = useRef<MeshBasicMaterial>(null);
  const sun = useMemo(() => ({ value: new Vector3() }), []);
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
    const center = session.renderWorld.positions.get(body.id);
    if (!mesh.current || !center) return;
    const world = session.renderWorld;
    const star = world.definition.bodies.find((b) => b.kind === 'star');
    const light = star && world.positions.get(star.id);
    if (light) sun.value.copy(light).sub(center).normalize();
    mesh.current.position.copy(center).sub(session.origin.position);
    bodyRotation(body, session.renderWorld.time, mesh.current.quaternion);
    if (!(camera instanceof PerspectiveCamera)) return;
    const altitude = Math.max(10, mesh.current.position.distanceTo(camera.position) - body.radius);
    const pixels = projectedRadius(
      7,
      altitude,
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    weight.current = advanceBlend(
      weight.current,
      ready.current ? smoothLod(0.085, 0.65, pixels) : 0,
      dt,
      0.55,
    );
    mesh.current.visible = weight.current > 0;
    if (paint.current) paint.current.opacity = weight.current;
  });
  return (
    <mesh ref={mesh} visible={false}>
      <primitive object={geometry} attach="geometry" />
      <meshBasicMaterial
        ref={paint}
        alphaHash
        color="#484d45"
        side={DoubleSide}
        onBeforeCompile={(shader) => {
          applyViewAir(shader, field);
          shader.uniforms.uSun = sun;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
        uniform vec3 uSun;
        varying float vNight,vEdge;`,
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
        vNight=1.-smoothstep(-.12,.16,dot(normalize(mat3(modelMatrix)*position),uSun));
        vEdge=float(gl_VertexID%2);`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
        varying float vNight,vEdge;`,
            )
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
        float shoulder=smoothstep(.35,.47,abs(vEdge-.5));
        float spill=mix(shoulder,.36,smoothstep(.04,.3,fwidth(vEdge)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.019,.027)+vec3(1.,.51,.13)*spill,vNight);`,
            );
        }}
      />
    </mesh>
  );
}
