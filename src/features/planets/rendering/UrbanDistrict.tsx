import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DoubleSide, type Group, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { focalPixels, projectedRadius } from '@/engine/rendering/renderLod';
import type { GridLighting } from './CityLights';
import { streetFinish } from './streetFinish';
import { urbanGeometry } from './urbanGeometry';

export function UrbanDistrict({
  plan,
  landmark,
  grid,
}: {
  plan: UrbanPlan;
  landmark: boolean;
  grid: GridLighting;
}) {
  const ref = useRef<Group>(null);
  const [near, detail] = useState(false);
  const pos = useMemo(() => new Vector3(), []);
  const materials = useMemo(() => {
    const base = { vertexColors: true, side: DoubleSide };
    const shell = new MeshStandardMaterial({ ...base, roughness: 0.58, metalness: 0.14 });
    const light = new MeshBasicMaterial({ ...base, toneMapped: false });
    const glass = new MeshStandardMaterial({
      ...base,
      transparent: true,
      opacity: 0.27,
      roughness: 0.14,
      metalness: 0.32,
      depthWrite: false,
    });
    const water = new MeshStandardMaterial({ ...base, roughness: 0.21, metalness: 0.1 });
    water.onBeforeCompile = (shader) => {
      shader.uniforms.uTide = grid.time;
      shader.vertexShader =
        'varying vec2 vQuay;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvQuay=position.xz;',
        );
      shader.fragmentShader =
        'varying vec2 vQuay;uniform float uTide;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
      // Resolve broad swells offshore, fading the small glints below a pixel.
      float pixelWidth=max(length(dFdx(vQuay)),length(dFdy(vQuay)));
      // Match the colour of the shallow ocean as the harbour water falls
      // to sea level. Yield the coincident outer shoal to the ocean mesh.
      float mouth=smoothstep(405.,1140.,vQuay.x)*step(600.,vQuay.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.59,.56),mouth);
      float resolved=1.-smoothstep(.12,1.15,pixelWidth);
      float longWave=sin(dot(vQuay,vec2(.31,-.23))+.52*uTide);
      float crossWave=cos(dot(vQuay,vec2(.41,.19))-.71*uTide+longWave);
      float ripple=sin(vQuay.y*4.+sin(vQuay.x*1.7+uTide))*cos(vQuay.x*.8-vQuay.y*2.+uTide);
      float swell=(longWave+crossWave)*.5*(1.-smoothstep(1.,9.,pixelWidth));
      diffuseColor.rgb*=1.+.14*resolved*ripple+.10*swell;
      diffuseColor.rgb+=vec3(.18,.22,.21)*resolved*pow(max(0.,ripple),8.);
      `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
      if(vQuay.y>600. && vQuay.x>=1188.) discard;
      vec3 tilt=vec3(.045*swell,0.,.037*crossWave+.072*ripple)*resolved;
      normal=normalize(normal+mat3(viewMatrix)*tilt);`,
          );
    };
    return [shell, light, glass, water] as const;
  }, [grid]);
  const shapes = useMemo(() => urbanGeometry(plan, near, landmark), [plan, near, landmark]);
  const sheen = useMemo(
    () => (near ? streetFinish(plan, shapes, grid) : null),
    [plan, near, shapes, grid],
  );
  useEffect(() => () => sheen?.map.dispose(), [sheen]);
  const pavement = useMemo(() => {
    if (!sheen) return null;
    const p = materials[0].clone();
    p.onBeforeCompile = sheen.finish;
    p.roughness = 0.39;
    return p;
  }, [materials, sheen]);
  useEffect(() => () => pavement?.dispose(), [pavement]);
  useEffect(
    () => () => {
      for (const g of shapes) g.dispose();
    },
    [shapes],
  );
  useEffect(
    () => () => {
      for (const m of materials) m.dispose();
    },
    [materials],
  );
  useFrame(({ camera, size }) => {
    if (!ref.current) return;
    ref.current.worldToLocal(pos.copy(camera.position));
    const [x, y, z] = plan.street;
    const pixels = projectedRadius(
      2,
      Math.hypot(pos.x - x, pos.y - y, pos.z - z),
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    if (near ? pixels < 4 : pixels > 6) detail(!near);
    const night = grid.night.value,
      power = grid.supply.value;
    materials[0].emissive.setRGB(
      0.026 + night * 0.025,
      0.026 + night * 0.012,
      0.029 + night * 0.012,
    );
    pavement?.emissive.copy(materials[0].emissive);
    materials[1].color.setScalar(0.32 + power * (0.86 + 0.25 * night));
    materials[2].emissive.setRGB(0.028, 0.057, 0.086);
    materials[3].emissive.setRGB(0.008, 0.1, 0.108).multiplyScalar(1 - 0.8 * night);
  });
  return (
    <group name="lab:high-street" ref={ref} dispose={null}>
      {shapes.map((g) => (
        <mesh
          key={g.uuid}
          geometry={g}
          material={
            g.userData.urbanMaterial === 0 && pavement
              ? pavement
              : (materials[g.userData.urbanMaterial] ?? materials[0])
          }
        />
      ))}
    </group>
  );
}
