import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { type InstancedMesh, type MeshStandardMaterial, Object3D, PerspectiveCamera } from 'three';
import { focalPixels, lodDither, projectedRadius } from '@/engine/rendering/renderLod';
import type { FlightSession } from '@/features/flight/FlightSession';
import { ENCOUNTER_CONFIG } from '../config';

export function AsteroidInstances({ session }: { session: FlightSession }) {
  const close = useRef<InstancedMesh>(null);
  const distant = useRef<InstancedMesh>(null);
  const object = useMemo(() => new Object3D(), []);
  const focal = useMemo(() => ({ value: 1 }), []);

  function material(isClose: boolean) {
    return (shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) => {
      shader.uniforms.uRockFocal = focal;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uRockFocal; varying float vRockPixels;',
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        vec3 center=(modelViewMatrix*instanceMatrix[3]).xyz;
        vRockPixels=uRockFocal*length(instanceMatrix[0].xyz)/max(.1,length(center));`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vRockPixels;\n${lodDither}`)
        .replace(
          '#include <alphatest_fragment>',
          `#include <alphatest_fragment>
        float m=lodNoise();
        float near=smoothstep(8.,24.,vRockPixels);
        if(m>=smoothstep(.45,1.35,vRockPixels)) discard;
        ${isClose ? 'if(m>=near) discard;' : 'if(m<near) discard;'}`,
        );
    };
  }
  useFrame(({ camera, size }) => {
    if (!close.current || !distant.current || !(camera instanceof PerspectiveCamera)) return;
    focal.value = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    let nearCount = 0;
    let farCount = 0;
    if (!session.exploration.jump.busy)
      for (const rock of session.combat.simulation.obstacles) {
        if (rock.kind !== 'asteroid') continue;
        object.position.copy(rock.position).sub(session.origin.position);
        if (object.position.lengthSq() > 2_000_000 ** 2) continue;
        const pixels = projectedRadius(
          rock.radius,
          camera.position.distanceTo(object.position),
          focal.value,
        );
        if (pixels <= 0.45) continue;
        let seed = 0;
        for (let i = 0; i < rock.id.length; i++) seed = Math.imul(seed, 31) + rock.id.charCodeAt(i);
        object.rotation.set(seed * 0.000004, seed * 0.000009, 0);
        object.scale.setScalar(rock.radius);
        object.updateMatrix();
        if (pixels > 8) close.current.setMatrixAt(nearCount++, object.matrix);
        if (pixels < 24) distant.current.setMatrixAt(farCount++, object.matrix);
      }
    close.current.count = nearCount;
    distant.current.count = farCount;
    if (nearCount) close.current.instanceMatrix.needsUpdate = true;
    if (farCount) distant.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh
        ref={close}
        args={[undefined, undefined, ENCOUNTER_CONFIG.asteroids]}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial
          color="#6a6460"
          roughness={0.95}
          onBeforeCompile={material(true)}
          customProgramCacheKey={() => 'asteroid/detail'}
        />
      </instancedMesh>
      <instancedMesh
        ref={distant}
        args={[undefined, undefined, ENCOUNTER_CONFIG.asteroids]}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#6a6460"
          roughness={0.95}
          onBeforeCompile={material(false)}
          customProgramCacheKey={() => 'asteroid/proxy'}
        />
      </instancedMesh>
    </>
  );
}
