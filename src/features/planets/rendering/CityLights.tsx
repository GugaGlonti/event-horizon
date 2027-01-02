import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  type Points,
  type ShaderMaterial,
} from 'three';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { applyViewAir } from '@/engine/rendering/airPath';
import { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { celestialOrder } from '@/engine/rendering/planetDepth';
import type { SurfaceLight } from '@/engine/rendering/surfaceLighting';
import { useFixtureBank } from '@/engine/rendering/useFixtureBank';
import { cityCircuits, cityLights, LIGHT_STRIDE } from './cityCircuits';
import type { CityRenderLayout } from './planetGenerationJobs';
import { reserveVisualBytes } from './visualBudget';
export interface GridLighting {
  incident: SurfaceLight;
  supply: { value: number };
  time: { value: number };
  night: { value: number };
  faction: { value: number };
}

// Distant planets switch to orbital clouds in the celestial queue.
// Keep the powered points and both styles of street map under that layer.
export function cityOverlayOrder(light: SurfaceLight, far: number, local = 0) {
  const radius = light.uPathRadius.value;
  return radius
    ? celestialOrder(light.uAirEye.value.length() * radius, far, 'surface') + local * 1e-10
    : local;
}

export function CityLights({
  city,
  layout,
  grid,
}: {
  city: SettlementDefinition;
  layout: CityRenderLayout;
  grid: GridLighting;
}) {
  const ref = useRef<ShaderMaterial>(null);
  const resident = useRef(false);
  const lamps = useMemo(() => {
    const bank = new FixtureBank(city.id);
    const values = cityLights(city, layout, bank);
    const buffer = new InterleavedBuffer(values, LIGHT_STRIDE);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute('aLamp', new InterleavedBufferAttribute(buffer, 2, 3));
    return { bank, geometry, bytes: values.byteLength };
  }, [city, layout]);
  const frame = useRef<Points>(null);
  useFixtureBank(lamps.bank, frame);
  const uniforms = useMemo(
    () => ({ uSupply: grid.supply, uNight: grid.night, uTime: grid.time, uScale: { value: 1 } }),
    [grid],
  );
  useLayoutEffect(() => {
    const release = reserveVisualBytes(lamps.bytes);
    resident.current = Boolean(release);
    return () => {
      release?.();
      lamps.geometry.dispose();
    };
  }, [lamps]);
  useFrame(({ size, gl, camera }) => {
    if (frame.current) frame.current.renderOrder = cityOverlayOrder(grid.incident, camera.far, -4);
    const u = ref.current?.uniforms;
    if (!u?.uSupply || !u.uNight || !u.uScale || !u.uTime) return;
    lamps.bank.supply = grid.supply.value;
    lamps.bank.brightness = resident.current ? grid.night.value : 0;
    u.uNight.value = grid.night.value;
    u.uSupply.value = grid.supply.value;
    u.uTime.value = grid.time.value;
    u.uScale.value = size.height * gl.getPixelRatio() * 0.5;
    if (ref.current) ref.current.visible = resident.current && grid.night.value > 0;
  });
  return (
    <points ref={frame} renderOrder={-4}>
      <primitive object={lamps.geometry} attach="geometry" />
      <shaderMaterial
        onBeforeCompile={(shader) => applyViewAir(shader, grid.incident, true)}
        ref={ref}
        uniforms={uniforms}
        transparent
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
        vertexShader={`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    ${cityCircuits}
    attribute vec2 aLamp;
    uniform float uNight,uTime,uScale;
    varying vec3 vGlow;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      #include <logdepthbuf_vertex>
      float d=max(1.,-view.z);
      float pixels=aLamp.y*projectionMatrix[1][1]*uScale/d;
      float power=circuitPower(aLamp.x);
      vec3 color=districtLight(aLamp.x);
      if(aLamp.x<0.){
        power=1.;
        color=vec3(1.,.085,.024);
        if(aLamp.x< -4.){
          color=vec3(.11,.62,1.);
          power=.58+.92*pow(max(0.,cos(position.z*.026+uTime*4.)),6.);
        }
      }
      gl_PointSize=clamp(pixels*2.15,5.5,72.);
      vGlow=color*power*uNight*1.35*(1.-smoothstep(60000.,104000.,d))*smoothstep(.0,.68,pixels);
    }`}
        fragmentShader={`
      #include <logdepthbuf_pars_fragment>
      varying vec3 vGlow;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 uv=gl_PointCoord*2.-1.;
        float r=dot(uv,uv);
        float halo=exp(-5.*r)*.26+exp(-18.*r)*.32+exp(-120.*r);
        gl_FragColor=vec4(vGlow*halo,1.);
      }`}
      />
    </points>
  );
}
