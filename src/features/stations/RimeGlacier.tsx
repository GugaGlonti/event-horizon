import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  BufferAttribute,
  DoubleSide,
  type Group,
  Matrix4,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { isSnow } from '@/engine/planetary/environment';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { smoothLod } from '@/engine/rendering/renderLod';
import { rimeSite } from '@/engine/stations/rime';
import type { FlightSession } from '@/features/flight/FlightSession';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { glacierGeometry } from './rimeGlacierGeometry';
import {
  glacierFragment,
  glacierVertex,
  spindriftFragment,
  spindriftVertex,
} from './rimeGlacierShaders';

// All Rime hull volumes are axis-aligned in apron space. Keep the snow outside the same
// enclosed spaces that block approach, including the long, glass boarding passages.
const shelters = rimeSite.graph.boxes.flatMap((box) => [
  new Vector3(...box.center),
  new Vector3(...box.size).multiplyScalar(0.5).addScalar(0.5),
]);
const snowDefines = { SHELTER_COUNT: shelters.length / 2 };
const passes = ['sky', 'ridges', 'mist', 'fog'] as const;
const defines = { sky: {}, ridges: { RIDGES: 1 }, mist: { HAZE: 1 }, fog: { HAZE: 1 } };
const radii = { sky: 11000, mist: 595, fog: 323 };

/** Local ice-field vista. Depth-tested behind the real port, city and surrounding terrain.
 * Thin ice haze at two distances gives the city aerial perspective without sampling the framebuffer.
 */
export function RimeGlacier({ session }: { session: FlightSession }) {
  const root = useRef<Group>(null);
  const lighting = useContext(FlightLightingContext);
  const materials = useRef<(ShaderMaterial | null)[]>([]);
  const reduced = useReducedMotion();
  const geometry = useMemo(glacierGeometry, []);
  const allocated = useRef(false);
  const snow = useRef<ShaderMaterial>(null);
  const previous = useRef(0);
  const particles = useMemo(() => {
    let seed = 9103;
    return new BufferAttribute(
      Float32Array.from({ length: 6144 * 3 }, () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return (seed / 4294967296) * 264;
      }),
      3,
    );
  }, []);
  const flurry = useMemo(
    () => ({
      uEye: { value: new Vector3() },
      uDrift: { value: new Vector3() },
      uWind: { value: new Vector3() },
      uDensity: { value: 0 },
      uShelters: { value: shelters },
    }),
    [],
  );
  const uniforms = useMemo(
    () => ({
      uFade: { value: 0 },
      uDay: { value: 0 },
      uTwilight: { value: 0 },
      uSunset: { value: 0 },
      uCloud: { value: 0 },
      uStorm: { value: 0 },
      uTime: { value: 0 },
      uSun: { value: new Vector3() },
    }),
    [],
  );
  const scratch = useMemo(
    () => ({ camera: new Vector3(), sun: new Vector3(), inverse: new Matrix4() }),
    [],
  );

  const shelter = useMemo(
    () => ({
      inverse: scratch.inverse,
      offset: new Vector3(),
      half: new Vector3(),
    }),
    [scratch],
  );
  useEffect(
    () => () => {
      if (lighting?.snowShelter === shelter) lighting.snowShelter = null;
    },
    [lighting, shelter],
  );

  useEffect(() => {
    const bytes = Object.values(geometry.attributes).reduce(
      (sum, a) => sum + a.array.byteLength,
      geometry.index?.array.byteLength ?? 0,
    );
    const release = reserveVisualBytes(bytes + 3 * 24000 + particles.array.byteLength);
    allocated.current = !!release;
    return () => {
      release?.();
      geometry.dispose();
    };
  }, [geometry, particles]);

  useFrame(({ camera }) => {
    if (!root.current) return;
    root.current.updateWorldMatrix(true, false);
    const { inverse, camera: eye, sun } = scratch;
    inverse.copy(root.current.matrixWorld).invert();
    eye.copy(camera.position).applyMatrix4(inverse);
    const distance = eye.length();
    // Reuse the spindrift volumes so a window still looks out into the storm.
    if (lighting?.snowShelter === shelter) lighting.snowShelter = null;
    if (lighting && distance < 240 && session.visit?.access.walker) {
      for (let i = 0; i < shelters.length; i += 2) {
        const center = shelters[i],
          half = shelters[i + 1];
        if (!center || !half) continue;
        const p = shelter.offset.subVectors(eye, center);
        if (Math.abs(p.x) < half.x && Math.abs(p.y) < half.y && Math.abs(p.z) < half.z) {
          shelter.half.copy(half);
          lighting.snowShelter = shelter;
          break;
        }
      }
    }
    const fade = (1 - smoothLod(335, 1250, distance)) * (1 - smoothLod(121, 495, Math.abs(eye.y)));
    root.current.visible = allocated.current && fade > 0.001;
    if (!root.current.visible) return;
    const world = session.renderWorld;
    const star = world.positions.get('vesper-star');
    const body = session.viewerPosition;
    if (star)
      sun.set(star.x - body.x, star.y - body.y, star.z - body.z).transformDirection(inverse);
    const { solarElevation, weather } = session.viewerSky;
    const elevation = solarElevation ?? (Math.asin(sun.y) * 180) / Math.PI;
    const twilight = smoothLod(-22, 0, elevation);
    const day = smoothLod(2, 31, elevation);
    if (snow.current) {
      const density = weather && isSnow(weather.kind) ? weather.intensity * fade : 0;
      snow.current.visible = density > 0.001;
      if (snow.current.visible && weather) {
        const { uDensity, uEye, uDrift, uWind } = snow.current.uniforms as typeof flurry;
        uDensity.value = density;
        uEye.value.copy(eye);
        uWind.value.set(weather.windEast, -5.7, -weather.windNorth);
        const dt = reduced ? 0 : Math.min(0.1, Math.max(0, world.time - previous.current));
        const d = uDrift.value.addScaledVector(uWind.value, dt);
        d.set(d.x % 264, d.y % 264, d.z % 264);
      }
      previous.current = world.time;
    }
    for (let index = 0; index < materials.current.length; index++) {
      const material = materials.current[index];
      if (!material) continue;
      const u = material.uniforms as typeof uniforms;
      u.uFade.value =
        index < 2
          ? fade
          : fade * (1 - smoothLod(0.68, 0.996, distance / radii[index === 2 ? 'mist' : 'fog']));
      material.visible = u.uFade.value > 0.001;
      u.uSun.value.copy(sun);
      u.uDay.value = day;
      u.uTwilight.value = twilight;
      u.uSunset.value = smoothLod(-15, -3, elevation) * (1 - smoothLod(5, 21, elevation));
      u.uStorm.value = weather?.intensity ?? 0;
      u.uCloud.value = weather?.cloudCover ?? 0;
      u.uTime.value = reduced ? 0 : world.time;
    }
  });

  return (
    <group ref={root}>
      <points renderOrder={2.2} frustumCulled={false}>
        <bufferGeometry>
          <primitive object={particles} attach="attributes-position" />
        </bufferGeometry>
        <shaderMaterial
          ref={snow}
          uniforms={flurry}
          defines={snowDefines}
          vertexShader={spindriftVertex}
          fragmentShader={spindriftFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </points>
      {passes.map((pass, i) => (
        <mesh key={pass} renderOrder={pass === 'sky' ? 2.1 : -3 + i * 0.25}>
          {pass === 'ridges' ? (
            <primitive attach="geometry" object={geometry} />
          ) : (
            <sphereGeometry args={[radii[pass], 32, 16]} />
          )}
          <shaderMaterial
            ref={(m) => {
              materials.current[i] = m;
            }}
            uniforms={uniforms}
            defines={defines[pass]}
            vertexShader={glacierVertex}
            fragmentShader={glacierFragment}
            transparent
            side={pass === 'ridges' ? DoubleSide : BackSide}
            forceSinglePass
            depthWrite={pass === 'ridges'}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
