import { useFrame } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import { BufferAttribute, type Group, type ShaderMaterial, Vector2, Vector3 } from 'three';
import { tangentFrame } from '@/engine/planetary/coordinates';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { advanceBlend, smoothLod } from '@/engine/rendering/renderLod';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SurfaceInspectionContext } from './surfaceInspection';

/** Bounded camera-local particles; gameplay weather and winds come from shared simulation time. */
export function WeatherEffects({ session }: { session: FlightSession }) {
  const root = useRef<Group>(null),
    material = useRef<ShaderMaterial>(null);
  const field = useContext(FlightLightingContext);
  const inspection = useContext(SurfaceInspectionContext);
  const reducedMotion = useReducedMotion();
  const positions = useMemo(
    () =>
      new BufferAttribute(
        Float32Array.from(
          { length: 384 * 3 },
          (_, i) => ((i * 137 + Math.floor(i / 3) * 71) % 997) / 997,
        ),
        3,
      ),
    [],
  );
  const scratch = useMemo(() => new Vector3(), []);
  const intensity = useRef(0);
  const kind = useRef(0);
  const drift = useMemo(() => new Vector2(), []);
  const travel = useRef(0);
  const previous = useRef(0);
  const uniforms = useMemo(
    () => ({
      uDrift: { value: new Vector2() },
      uTravel: { value: 0 },
      uIntensity: { value: 0 },
      uKind: { value: 0 },
    }),
    [],
  );
  useFrame(({ camera }, dt) => {
    if (!root.current || !material.current) return;
    const readout = session.planetaryReadout,
      weather = (inspection?.sky ?? session.viewerSky).weather;
    const density = inspection?.density ?? readout.density;
    const amount =
      weather && weather.kind !== 'clear'
        ? weather.intensity * Math.min(1, density) * smoothLod(0.012, 0.12, density)
        : 0;
    const outside = 1 - (field?.fixtures.shelter ?? 0);
    intensity.current =
      density > 0 ? advanceBlend(intensity.current, amount * outside, dt, 0.65) : 0;
    root.current.visible = intensity.current > 0.001;
    if (!root.current.visible) return;
    if (weather && weather.kind !== 'clear') {
      const next =
        weather.kind === 'rain' ? 0 : weather.kind === 'snow' ? 1 : weather.kind === 'ash' ? 3 : 2;
      kind.current = advanceBlend(kind.current, next, dt, 0.7);
    }
    root.current.position.copy(camera.position);
    const center = session.renderWorld.positions.get(readout.bodyId ?? '');
    if (center) {
      scratch
        .copy(inspection?.position ?? session.viewerPosition)
        .sub(center)
        .normalize();
      const frame = tangentFrame(scratch);
      root.current.quaternion.set(frame.x, frame.y, frame.z, frame.w);
    }
    const rain = 1 - smoothLod(0, 1, kind.current);
    const speed = rain * 27 + (1 - rain) * (4 + 4 * smoothLod(1, 2, kind.current));
    const time = session.renderWorld.time;
    const step = reducedMotion ? 0 : Math.min(0.1, Math.max(0, time - previous.current));
    previous.current = time;
    travel.current = (travel.current + step * speed) % 70;
    drift.x = (drift.x + (weather?.windEast ?? 0) * step) % 100;
    drift.y = (drift.y - (weather?.windNorth ?? 0) * step) % 100;
    const u = material.current.uniforms;
    u.uDrift?.value.copy(drift);
    if (u.uTravel) u.uTravel.value = reducedMotion ? 0 : travel.current;
    if (u.uIntensity) u.uIntensity.value = intensity.current;
    if (u.uKind) u.uKind.value = kind.current;
  });
  return (
    <group ref={root} visible={false}>
      <points frustumCulled={false} renderOrder={2}>
        <bufferGeometry>
          <primitive object={positions} attach="attributes-position" />
        </bufferGeometry>
        <shaderMaterial
          ref={material}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          vertexShader={`#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform vec2 uDrift;uniform float uKind,uTravel;varying float vDistance;void main(){
        vec3 p=position*vec3(100.,70.,100.);float rain=1.-smoothstep(0.,1.,uKind);
        p.xz=mod(p.xz+uDrift,100.)-50.;p.y=mod(p.y-uTravel,70.)-35.;
        vec4 view=modelViewMatrix*vec4(p,1.);vDistance=length(view.xyz);
        gl_PointSize=clamp(mix(75.,45.,rain)/max(1.,-view.z),1.,5.);
        gl_Position=projectionMatrix*view;
        #include <logdepthbuf_vertex>
        }`}
          fragmentShader={`#include <logdepthbuf_pars_fragment>
        uniform float uIntensity,uKind;varying float vDistance;void main(){
        #include <logdepthbuf_fragment>
        vec2 p=gl_PointCoord-.5;float shape=1.-smoothstep(.2,.5,length(p*vec2(mix(4.,1.,smoothstep(0.,1.,uKind)),1.)));
        vec3 color=mix(vec3(.55,.7,.8),vec3(.9,.95,1.),smoothstep(0.,1.,uKind));
        color=mix(color,vec3(.65,.45,.25),smoothstep(1.,2.,uKind));
        color=mix(color,vec3(.4,.38,.36),smoothstep(2.,3.,uKind));
        gl_FragColor=vec4(color,shape*uIntensity*(1.-smoothstep(25.,60.,vDistance))*.6);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`}
        />
      </points>
    </group>
  );
}
