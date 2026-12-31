import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BoxGeometry,
  DoubleSide,
  type Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { focalPixels, projectedRadius } from '@/engine/rendering/renderLod';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import { useViewBatches } from '@/engine/rendering/useViewBatches';
import type { GridLighting } from './CityLights';
import type { PlanetGeneration } from './PlanetGeneration';
import { restoreStreetDetail, type StreetDetail } from './streetDetail';
import { streetFinish } from './streetFinish';
import { urbanGeometry } from './urbanGeometry';
import { reserveVisualBytes } from './visualBudget';

export function UrbanDistrict({
  plan,
  landmark,
  generation,
  grid,
}: {
  plan: UrbanPlan;
  landmark: boolean;
  generation: PlanetGeneration;
  grid: GridLighting;
}) {
  const ref = useRef<Group>(null);
  const lighting = useContext(FlightLightingContext);
  const [near, detail] = useState(false);
  const [prepare, setPrepare] = useState(false);
  const [resident, setResident] = useState<{
    plan: UrbanPlan;
    landmark: boolean;
    data: StreetDetail;
  } | null>(null);
  useEffect(() => {
    if (!prepare) {
      setResident(null);
      return;
    }
    let cancel: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const request = () => {
      cancel = generation.request(
        `street/${plan.id}/${plan.seed}/${plan.version}/${landmark}`,
        2,
        { kind: 'street', plan, landmark },
        ({ result, ms }) => {
          if (result.kind !== 'street') return;
          if (import.meta.env.DEV)
            renderDiagnostics.profile?.event(`street-ready:${plan.id}:${Math.round(ms)}`);
          setResident({ plan, landmark, data: result.detail });
        },
        () => {
          if (generation.failures < 4) retry = setTimeout(request, 500);
        },
      );
    };
    request();
    return () => {
      cancel?.();
      clearTimeout(retry);
    };
  }, [plan, landmark, generation, prepare]);
  const pos = useMemo(() => new Vector3(), []);
  const [blockers] = useState<{ starCaster?: number; starProxy?: import('three').BufferGeometry }>(
    {},
  );
  useLayoutEffect(() => {
    const solids = plan.solids.filter((v) => v.size[1] > 0.6);
    if (!solids.length) return;
    // 24 xyz vertices and 36 indices per box. Reserve before creating the proxy.
    const release = reserveVisualBytes(
      solids.length * (24 * 12 + 36 * (solids.length * 24 >= 65535 ? 4 : 2)),
    );
    if (!release) return;
    const volumes = solids.map((v) => {
      const g = new BoxGeometry(...v.size).rotateY(v.yaw).translate(...v.center);
      g.deleteAttribute('normal');
      g.deleteAttribute('uv');
      return g;
    });
    const merged = mergeGeometries(volumes);
    for (const g of volumes) g.dispose();
    blockers.starProxy = merged;
    blockers.starCaster = 2;
    return () => {
      delete blockers.starProxy;
      delete blockers.starCaster;
      release();
      merged.dispose();
    };
  }, [plan, blockers]);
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
    shell.onBeforeCompile = (shader) => lightSurface(shader, grid.incident);
    glass.onBeforeCompile = shell.onBeforeCompile;
    return [shell, light, glass, water] as const;
  }, [grid]);
  // Keep the coarse buffers for reversal. Only switch the material and mesh
  // together, after the worker returns the exact lighting mask for this plan.
  const coarse = useMemo(() => urbanGeometry(plan, false, landmark), [plan, landmark]);
  const data = resident?.plan === plan && resident.landmark === landmark ? resident.data : null;
  const fine = useMemo(() => data && restoreStreetDetail(data), [data]);
  const shapes = near && fine ? fine : coarse;
  const batches = useMemo(
    () => Object.fromEntries(shapes.map((g, i) => [`${plan.id}/street/${i}`, g])),
    [plan, shapes],
  );
  // Street furniture spans many blocks in one draw. Keep the bounds local
  // to a few adjacent props without splitting the draw or its shadow proxy.
  useViewBatches(ref, batches, 48);
  const firstSolid = shapes.find((g) => g.userData.urbanMaterial === 0);
  const sheen = useMemo(
    () => (fine && data ? streetFinish(plan, fine, grid, data.mask) : null),
    [plan, fine, grid, data],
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
  // Use the worker's real geometry and receiver. The unmounted mesh borrows
  // both and never participates in culling, drawing or shadow selection.
  const preview = useMemo(() => {
    const solid = fine?.find((g) => g.userData.urbanMaterial === 0);
    return solid && pavement ? { mesh: new Mesh(solid, pavement), ready: false } : null;
  }, [fine, pavement]);
  useEffect(() => {
    if (import.meta.env.DEV) {
      const triangles = shapes.reduce((n, g) => n + (g.index?.count ?? 0) / 3, 0);
      renderDiagnostics.profile?.event(`street-mesh:${plan.id}:${triangles}`);
    }
    return () => {
      for (const g of shapes) g.dispose();
    };
  }, [plan, shapes]);
  useEffect(
    () => () => {
      for (const m of materials) m.dispose();
    },
    [materials],
  );
  useFrame(({ gl, scene, camera, size }) => {
    if (!ref.current) return;
    ref.current.worldToLocal(pos.copy(camera.position));
    const [x, y, z] = plan.street;
    const pixels = projectedRadius(
      2,
      Math.hypot(pos.x - x, pos.y - y, pos.z - z),
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    // Prefetch ahead of the existing 6/4 px crossing and bound residency
    // on departure. Active terrain retains priority in the shared queue.
    if (prepare ? pixels < 1.5 : pixels > 3) setPrepare(!prepare);
    if (near ? pixels < 4 : pixels > 6) detail(!near);
    if (lighting && preview && !preview.ready && !near && pixels > 3) {
      preview.ready = lighting.pacing.prepare(gl, scene, camera, preview.mesh);
    }
    const night = grid.night.value,
      power = grid.supply.value;
    materials[1].color.setScalar(0.32 + power * (0.86 + 0.25 * night));
  });
  return (
    <group name="lab:high-street" ref={ref} dispose={null}>
      {shapes.map((g) => (
        <mesh
          key={g.uuid}
          userData={g === firstSolid ? blockers : {}}
          geometry={g}
          material={
            near && g.userData.urbanMaterial === 0 && pavement
              ? pavement
              : (materials[g.userData.urbanMaterial] ?? materials[0])
          }
        />
      ))}
    </group>
  );
}
