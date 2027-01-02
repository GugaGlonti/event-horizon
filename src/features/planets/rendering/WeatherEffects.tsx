import { useFrame } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  type Group,
  type InstancedBufferGeometry,
  Matrix4,
  type ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { isSnow } from '@/engine/planetary/environment';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { advanceBlend, smoothLod } from '@/engine/rendering/renderLod';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SnowVisibility } from './SnowVisibility';
import { SurfaceInspectionContext } from './surfaceInspection';

/** Bounded camera-local particles; gameplay weather and winds come from shared simulation time. */
export function WeatherEffects({
  session,
  particles,
}: {
  session: FlightSession;
  particles: boolean;
}) {
  const root = useRef<Group>(null),
    material = useRef<ShaderMaterial>(null);
  const geometry = useRef<InstancedBufferGeometry>(null);
  const field = useContext(FlightLightingContext);
  const world = session.renderWorld;
  const tilts = useMemo(
    () => new Map(world.definition.bodies.map((body) => [body.id, body.rotation.tilt])),
    [world],
  );
  const inspection = useContext(SurfaceInspectionContext);
  const reducedMotion = useReducedMotion();
  const positions = useMemo(() => {
    const random = seededRandom(9473);
    return new BufferAttribute(
      Float32Array.from({ length: 384 * 3 }, () => random()),
      3,
    );
  }, []);
  const frame = useMemo(
    () => ({
      up: new Vector3(),
      east: new Vector3(),
      south: new Vector3(),
      basis: new Matrix4(),
    }),
    [],
  );
  const intensity = useRef(0);
  const kind = useRef(0);
  const drift = useMemo(() => new Vector2(), []);
  const travel = useRef(0);
  const previous = useRef(0);
  const uniforms = useMemo(
    () => ({
      uWind: { value: new Vector3() },
      uSnow: { value: 0 },
      uDrift: { value: new Vector2() },
      uTravel: { value: 0 },
      uIntensity: { value: 0 },
      uKind: { value: 0 },
    }),
    [],
  );
  useFrame(({ camera }, dt) => {
    if (!root.current) return;
    const readout = session.planetaryReadout,
      weather = (inspection?.sky ?? session.viewerSky).weather;
    const density = inspection?.density ?? readout.density;
    const amount =
      weather && weather.kind !== 'clear'
        ? weather.intensity * Math.min(1, density) * smoothLod(0.012, 0.12, density)
        : 0;
    const visit = session.visit;
    const walker = visit?.access.walker;
    const sheltered = walker && visit.deck.sheltered(walker.pose.position);
    const outside = sheltered || field?.snowShelter ? 0 : 1 - (field?.fixtures.shelter ?? 0);
    const snow = weather && isSnow(weather.kind);
    const haze =
      snow && density > 0 && (outside > 0 || field?.snowShelter) && weather.visibility < 3200;
    intensity.current =
      density > 0 && outside && particles
        ? advanceBlend(intensity.current, amount * outside, dt, 0.65)
        : 0;
    root.current.visible = Boolean(haze) || intensity.current > 0.001;
    if (!root.current.visible) return;
    if (weather && weather.kind !== 'clear') {
      const next = weather.kind === 'rain' ? 0 : weather.kind === 'ash' ? 3 : 2;
      kind.current = snow ? 1 : advanceBlend(kind.current, next, dt, 0.7);
    }
    root.current.position.copy(camera.position);
    const id = inspection?.bodyId ?? readout.bodyId;
    const center = world.positions.get(id ?? '');
    if (center) {
      const { up, east, south, basis } = frame;
      const tilt = tilts.get(id ?? '') ?? 0;
      up.copy(inspection?.position ?? session.viewerPosition)
        .sub(center)
        .normalize();
      // Match the tilted spin axis used by the shared atmospheric wind sample.
      east.set(-Math.sin(tilt), Math.cos(tilt), 0).cross(up);
      if (east.lengthSq() < 1e-8) east.set(0, 0, 1).cross(up);
      east.normalize();
      south.crossVectors(east, up);
      root.current.quaternion.setFromRotationMatrix(basis.makeBasis(east, up, south));
    }
    const rain = 1 - smoothLod(0, 1, kind.current);
    const speed = rain * 27 + (1 - rain) * (4 + 4 * smoothLod(1, 2, kind.current));
    const time = world.time;
    const step = reducedMotion ? 0 : Math.min(0.1, Math.max(0, time - previous.current));
    previous.current = time;
    travel.current = (travel.current + step * speed) % 70;
    drift.x = (drift.x + (weather?.windEast ?? 0) * step) % 100;
    drift.y = (drift.y - (weather?.windNorth ?? 0) * step) % 100;
    if (!material.current || !geometry.current) return;
    const u = material.current.uniforms as typeof uniforms;
    const blowing = snow ? 1 - smoothLod(100, 1450, weather.visibility) : 0;
    // Reuse the precipitation buffer in a smaller volume, with up to 15 near batches.
    u.uSnow.value = blowing;
    geometry.current.instanceCount = 1 + Math.ceil(15 * blowing);
    u.uWind.value.set(weather?.windEast ?? 0, -speed, -(weather?.windNorth ?? 0));
    u.uDrift.value.copy(drift);
    u.uTravel.value = travel.current;
    u.uIntensity.value = intensity.current;
    u.uKind.value = kind.current;
  });
  return (
    <group ref={root} visible={false}>
      <SnowVisibility session={session} drift={drift} />
      {particles && (
        <points frustumCulled={false} renderOrder={2.8}>
          <instancedBufferGeometry ref={geometry}>
            <primitive object={positions} attach="attributes-position" />
          </instancedBufferGeometry>
          <shaderMaterial
            ref={material}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            vertexShader={`#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform vec2 uDrift;
        uniform vec3 uWind;
        uniform float uKind, uTravel, uSnow;
        varying float vDistance, vNear, vWeight;
        varying vec2 vSlope;
        void main(){
        float layer=float(gl_InstanceID);
        vNear=step(.5,layer);
        vWeight=mix(1.,clamp(1.+15.*uSnow-layer,0.,1.),vNear);
        vec3 size=vec3(100.,70.,100.)*mix(1.,.25,vNear);
        vec3 seed=position;
        if(layer>0.) seed=fract(position.yzx*(layer+1.)+layer*vec3(.317,.811,.137));
        vec3 p=mod(seed*size+vec3(uDrift.x,-uTravel,uDrift.y),size)-.5*size;
        // Vary flake size and tumble as each gust crosses the near field.
        float curl=sin(dot(p,vec3(.45,.7,.25))+seed.y*18.);
        p.y+=vNear*.42*curl;
        vec4 view=modelViewMatrix*vec4(p,1.);
        vDistance=length(view.xyz);
        if(layer>0.) vWeight*=smoothstep(.85,2.,vDistance)*(1.-smoothstep(8.,12.5,vDistance));
        vec2 wind=(modelViewMatrix*vec4(uWind,0.)).xy;
        vSlope=normalize(vec2(wind.x,-wind.y+curl*5.)+vec2(.001));
        float rain=1.-smoothstep(0.,1.,uKind);
        gl_PointSize=mix(clamp(mix(75.,45.,rain)/max(1.,-view.z),1.,5.),
          clamp((48.+165.*seed.x)/max(1.,vDistance),2.,31.),vNear);
        gl_Position=projectionMatrix*view;
        #include <logdepthbuf_vertex>
        }`}
            fragmentShader={`#include <logdepthbuf_pars_fragment>
        uniform float uIntensity,uKind;
        varying float vDistance, vNear, vWeight;
        varying vec2 vSlope;
        void main(){
        #include <logdepthbuf_fragment>
        vec2 p=gl_PointCoord-.5;float shape=1.-smoothstep(.2,.5,length(p*vec2(mix(4.,1.,smoothstep(0.,1.,uKind)),1.)));
        if(vNear>.5) {
          vec2 streak=vec2(dot(p,vSlope),dot(p,vec2(-vSlope.y,vSlope.x))*3.5);
          shape=1.-smoothstep(.02,.5,length(streak));
        }
        vec3 color=mix(vec3(.55,.7,.8),vec3(.9,.95,1.),smoothstep(0.,1.,uKind));
        color=mix(color,vec3(.65,.45,.25),smoothstep(1.,2.,uKind));
        color=mix(color,vec3(.4,.38,.36),smoothstep(2.,3.,uKind));
        color+=vNear*.65;
        gl_FragColor=vec4(color,shape*vWeight*uIntensity*(1.-smoothstep(25.,60.,vDistance))*mix(.6,1.4,vNear));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`}
          />
        </points>
      )}
    </group>
  );
}
