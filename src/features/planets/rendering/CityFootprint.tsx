import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  type Color,
  Float32BufferAttribute,
  type Mesh,
  type ShaderMaterial,
} from 'three';
import { PAVING_STRIDE } from '@/engine/planetary/cityPaving';
import { hasMarina, MARINA } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { iceLabs } from '@/engine/planetary/rimeStreet';
import { havenBands, havenSurface } from '@/engine/planetary/urbanWater';
import { applyViewAir } from '@/engine/rendering/airPath';
import { smoothLod } from '@/engine/rendering/renderLod';
import { cityOverlayOrder, type GridLighting } from './CityLights';
import { cityCircuits, districtCircuit } from './cityCircuits';
import type { CityRenderLayout } from './planetGenerationJobs';
import { reserveVisualBytes } from './visualBudget';

// Coarse aerial projection. Keep the gaps in the surveyed network, including
// unoccupied slopes and water. Overdraw is limited to the actual plots.
export function cityFootprint(layout: CityRenderLayout, city: SettlementDefinition) {
  const vertices: number[] = [],
    indices: number[] = [],
    attributes: number[] = [];
  const { paving } = layout;
  for (let i = 0; i < paving.vertices.length; i += PAVING_STRIDE) {
    vertices.push(
      paving.vertices[i] ?? 0,
      paving.vertices[i + 1] ?? 0,
      paving.vertices[i + 2] ?? 0,
    );
    attributes.push(0, 0);
  }
  for (const index of paving.indices) indices.push(index);
  function quad(
    x: number,
    y: number,
    z: number,
    length: number,
    width: number,
    s: number,
    c: number,
    grade: number,
    kind: number,
    circuit: number,
  ) {
    const base = vertices.length / 3,
      dx = 1 - 2 * s * s,
      dz = -2 * s * c;
    for (const v of [-width / 2, width / 2]) {
      for (const u of [-length / 2, length / 2]) {
        vertices.push(x + dx * u - dz * v, y + u * grade, z + dz * u + dx * v);
        attributes.push(kind, circuit);
      }
    }
    indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  // At altitude the close water meshes have retired. Trace their same
  // bank pairs in this batch under the quay roads and bridge crossings.
  function bank(x: number, z: number, u: number, v: number, first: boolean) {
    const base = vertices.length / 3;
    const level = (x: number, z: number) =>
      hasMarina(city) ? 0.14 : havenSurface(city.survey, x, z);
    vertices.push(x, level(x, z), z, u, level(u, v), v);
    attributes.push(-1, 0, -1, 0);
    if (!first) indices.push(base - 2, base - 1, base, base - 1, base + 1, base);
  }
  if (hasMarina(city)) {
    for (let i = 0; i <= 36; i++) {
      const angle = MARINA.start + ((MARINA.end - MARINA.start) * i) / 36;
      const x = Math.cos(angle) * city.radius,
        z = Math.sin(angle) * city.radius;
      bank(x * MARINA.outer, z * MARINA.outer, x * MARINA.inner, z * MARINA.inner, i === 0);
    }
  } else if (city.id === 'pelagos-regional-2') {
    for (const strip of havenBands)
      for (const [i, [x, north, south]] of strip.entries()) {
        bank(x, city.radius * 0.64 + north, x, city.radius * 0.64 + south, i === 0);
      }
  }
  function dome(x: number, y: number, z: number, r: number, circuit: number) {
    const base = vertices.length / 3;
    vertices.push(x, y, z);
    attributes.push(2, circuit);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      vertices.push(x + r * Math.cos(a), y, z + r * Math.sin(a));
      attributes.push(2, circuit);
      indices.push(base, base + 1 + ((i + 1) % 16), base + 1 + i);
    }
  }
  if (city.id === 'rime-regional-0') {
    for (const [x, z, r, h] of iceLabs)
      dome(x, h + 7, city.radius * 0.64 + z, r, districtCircuit('research'));
  }
  for (const {
    center: [x, y, z],
    size: [l, , w],
    orientation: [, s, , c],
    grade,
    district,
  } of layout.roads) {
    quad(x, y, z, l, w, s, c, grade ?? 0, 1, districtCircuit(district ?? 'habitat'));
  }
  for (const b of layout.buildings) {
    const [x, y, z] = b.center,
      [w, h, d] = b.size;
    if (b.template === 'observatory') {
      dome(x, y + h / 2, z, w / 2, districtCircuit(b.districtId));
      continue;
    }
    quad(
      x,
      y + h / 2,
      z,
      w,
      d,
      b.orientation?.[1] ?? 0,
      b.orientation?.[3] ?? 1,
      0,
      2,
      districtCircuit(b.districtId),
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('aSite', new Float32BufferAttribute(attributes, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function CityFootprint({
  layout,
  roofLight,
  grid,
  city,
}: {
  layout: CityRenderLayout;
  roofLight: Color;
  grid: GridLighting;
  city: SettlementDefinition;
}) {
  const mesh = useRef<Mesh>(null),
    paint = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => cityFootprint(layout, city), [layout, city]);
  const admitted = useRef(false);
  useLayoutEffect(() => {
    const release = reserveVisualBytes(
      geometry.getAttribute('position').count * 20 + (geometry.index?.array.byteLength ?? 0),
    );
    admitted.current = !!release;
    return () => {
      release?.();
      geometry.dispose();
    };
  }, [geometry]);
  useFrame(({ camera }) => {
    const object = mesh.current,
      u = paint.current?.uniforms;
    if (!object?.parent || !u?.uOrbit || !u.uSupply || !u.uNight) return;
    const orbit = smoothLod(32000, 85000, object.parent.position.distanceTo(camera.position));
    object.visible = admitted.current && orbit > 0;
    object.renderOrder = cityOverlayOrder(grid.incident, camera.far);
    if (u.uRoof) u.uRoof.value = roofLight;
    u.uOrbit.value = orbit;
    u.uSupply.value = grid.supply.value;
    u.uNight.value = grid.night.value;
  });
  return (
    <mesh ref={mesh}>
      <primitive object={geometry} attach="geometry" />
      <shaderMaterial
        onBeforeCompile={(shader) => applyViewAir(shader, grid.incident)}
        ref={paint}
        transparent
        depthWrite={false}
        uniforms={{
          uSupply: { value: 1 },
          uRoof: { value: roofLight },
          uNight: { value: 0 },
          uOrbit: { value: 0 },
          uBasin: { value: hasMarina(city) ? city.radius : 0 },
        }}
        vertexShader={`#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 aSite;
      varying vec2 vSite,vTangent;
      uniform float uOrbit;
      void main(){
        vSite=aSite;vTangent=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position + vec3(0.,2.+uOrbit*18.,0.),1.);
        #include <logdepthbuf_vertex>
      }`}
        fragmentShader={`#include <logdepthbuf_pars_fragment>
      ${cityCircuits}
      varying vec2 vSite,vTangent;
      uniform vec3 uRoof;
      uniform float uNight,uOrbit,uBasin;
      void main(){
        #include <logdepthbuf_fragment>
        float street=1.-step(.4,abs(vSite.x-1.));
        float building=step(1.5,vSite.x);
        vec3 day=vec3(.21,.23,.22)+building*vec3(.22,.19,.14)-street*.1;
        float lit=circuitPower(vSite.y)*(street*.94+building*.7);
        vec3 lamps=districtLight(vSite.y)*1.6;
        gl_FragColor=vec4(mix(day*uRoof,lamps,uNight),uOrbit*mix(.36+.36*building+.12*street,lit,uNight));
        if(vSite.x<-.5){
          float r=length(vTangent);
          float edge=min(r-uBasin*${MARINA.inner},uBasin*${MARINA.outer}-r);
          float shallows=uBasin>0.?1.-smoothstep(6.,96.,edge):.47;
          vec3 water=mix(vec3(.012,.088,.15),vec3(.034,.307,.36),shallows);
          water*=.93+.055*sin(dot(vTangent,vec2(.041,.032)));
          vec3 lights=vec3(.03,.38,.48)*uNight*uSupply*pow(shallows,4.);
          gl_FragColor=vec4(water*uRoof+lights,uOrbit*.83);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
      />
    </mesh>
  );
}
