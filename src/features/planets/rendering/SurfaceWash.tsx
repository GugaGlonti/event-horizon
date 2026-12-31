import { useFrame } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  Color,
  type Points,
  Quaternion,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { terrainHeight } from '@/engine/planetary/terrain';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const worldUp = new Vector3(0, 1, 0);
const palette = {
  temperate: '#9b8261',
  oceanic: '#919382',
  desert: '#d1a26d',
  barren: '#99928c',
  frozen: '#c4e1f3',
  volcanic: '#776762',
  'gas-giant': '#a7a5a0',
};

/** Bounded surface particles driven by the normal descent and takeoff state. */
export function SurfaceWash({ session }: { session: FlightSession }) {
  const lighting = useContext(FlightLightingContext);
  const prepared = useRef(false);
  const reduced = useReducedMotion();
  const points = useRef<Points>(null);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uStrength: { value: 0 },
      uColor: { value: new Color() },
    }),
    [],
  );
  const positions = useMemo(() => {
    const random = seededRandom(947);
    return new BufferAttribute(
      Float32Array.from({ length: 96 * 3 }, () => random()),
      3,
    );
  }, []);
  const scratch = useMemo(
    () => ({
      up: new Vector3(),
      local: new Vector3(),
      rotation: new Quaternion(),
    }),
    [],
  );
  useFrame(({ gl, scene, camera }) => {
    if (!points.current || !material.current) return;
    const readout = session.planetaryReadout;
    if (!prepared.current && !reduced && lighting && readout.bodyId && readout.altitude < 1500) {
      prepared.current = lighting.pacing.prepare(gl, scene, camera, points.current);
    }
    const thrust =
      readout.phase === 'taking-off'
        ? 1
        : readout.phase === 'landed'
          ? 0
          : Math.max(0, Math.min(1, -readout.verticalSpeed * 0.13));
    points.current.visible = false;
    if (reduced || readout.altitude > 34 || thrust < 0.06 || session.exploration.jump.coverage > 0)
      return;
    const world = session.renderWorld;
    const body = world.definition.bodies.find((candidate) => candidate.id === readout.bodyId);
    const center = body && world.positions.get(body.id);
    if (!center || !body.terrain) return;
    scratch.up.copy(session.position).sub(center).normalize();
    bodyRotation(body, world.time, scratch.rotation).invert();
    scratch.local.copy(scratch.up).applyQuaternion(scratch.rotation);
    const elevation = terrainHeight(body, scratch.local);
    if (elevation <= (body.ocean?.level ?? -Infinity)) return;
    points.current.quaternion.setFromUnitVectors(worldUp, scratch.up);
    points.current.position
      .copy(center)
      .sub(session.origin.position)
      .addScaledVector(scratch.up, body.radius + elevation + 0.32);
    points.current.visible = true;
    const u = material.current.uniforms;
    if (u.uTime) u.uTime.value = world.time;
    if (u.uStrength) u.uStrength.value = thrust * Math.max(0, 1 - readout.altitude / 35);
    u.uColor?.value.set(palette[body.archetype ?? 'barren']);
  });
  return (
    <points ref={points} visible={false} frustumCulled={false} renderOrder={3}>
      <bufferGeometry>
        <primitive object={positions} attach="attributes-position" />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime,uStrength;
varying float vOpacity;
void main(){
  float age=fract(position.z+uTime*mix(.57,.84,position.y));
  float angle=position.x*6.2831853;
  float reach=2.+age*(10.+position.y*12.);
  vec3 p=vec3(cos(angle)*reach,sin(age*3.14159)*(.28+position.y*1.35),sin(angle)*reach);
  vec4 view=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*view;
  gl_PointSize=clamp((72.+age*72.)/max(2.,-view.z),1.,21.);
  vOpacity=uStrength*smoothstep(0.,.20,age)*(1.-smoothstep(.41,1.,age))*.36;
  #include <logdepthbuf_vertex>
}`}
        fragmentShader={`
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
varying float vOpacity;
void main(){
  #include <logdepthbuf_fragment>
  float edge=length(gl_PointCoord-.5);
  gl_FragColor=vec4(uColor,vOpacity*(1.-smoothstep(.08,.50,edge)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`}
      />
    </points>
  );
}
