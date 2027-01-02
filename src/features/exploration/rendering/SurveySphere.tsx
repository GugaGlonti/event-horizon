import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { DataTexture, LinearFilter, Matrix3, RepeatWrapping, type ShaderMaterial } from 'three';
import type { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { celestialNoise } from '@/features/planets/rendering/celestialNoise';
import { celestialPalette, fallbackSurface } from '@/features/planets/rendering/celestialPalette';
import { gasGiantBelts } from '@/features/planets/rendering/gasGiantMaterial';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useExplorationStore } from '@/stores/explorationStore';
import type { GlobeProjection } from '../globeProjection';
import { paintSurveyLayer, type SurveyLayer, surveyLayers } from '../surveyLayers';
import { weatherWidth } from '../surveyWeather';
import { useSurveyAtlas } from './surveyAtlas';
import { surveyOverlay } from './surveyOverlay';

// The chart is orthographic. The unit sphere fills its square viewport exactly.
const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vSphere;
  void main() {
    vSphere = position;
    gl_Position = vec4(position.xy, -position.z * .5, 1.);
    #include <logdepthbuf_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform mat3 uFrame;
  uniform samplerCube uSurface;
  uniform sampler2D uWeather;
  uniform bool uShowWeather;
  uniform vec3 uA,uB,uC,uWater,uShallows;
  uniform float uSea;
  uniform bool uGiant;
  uniform float uSeed;
  uniform bool uReady;
  varying vec3 vSphere;

  ${celestialNoise}
  ${fallbackSurface}
  ${gasGiantBelts}

  ${surveyOverlay}

  // Screen-space line weights on the curved surface.
  float lines(float units, float width) {
    float distanceToLine = abs(fract(units + .5) - .5);
    float footprint = clamp(fwidth(units), .0001, .12);
    return 1. - smoothstep(0., footprint * width, distanceToLine);
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vSphere);
    vec3 p = n * uFrame;
    float latitude = asin(clamp(p.y, -1., 1.));
    float longitude = atan(p.z, p.x);
    vec3 light = normalize(vec3(-.6,.75,.65));
    float sun = max(0., dot(light,n));
    vec3 color;
    float coast = 0.;
    if (uGiant) {
      // Freeze the orbital cloud pattern in the chart's rotating body frame.
      float jet, filaments, oval, wall;
      vec3 warped;
      color = gasGiantBelts(p, 0., jet, warped, filaments, oval, wall);
    } else if (uReady) {
      vec4 texel = textureCube(uSurface, p);
      float height = texel.a;
      float shore = height - uSea;
      float slope = max(.002, fwidth(height));
      float land = smoothstep(-slope * .55, slope * .55, shore);
      float shelf = exp(-abs(shore) * 25.);
      float relief = clamp((dFdx(height) - dFdy(height)) * 4., -.32, .32);
      vec3 sea = mix(uWater * .71, uShallows, shelf * .92);
      vec3 ground = texel.rgb * (1. + relief + lines(height * 10., .6) * .22);
      color = mix(sea, ground, land);
      coast = 1. - smoothstep(.0, slope * 1.2, abs(shore));
    } else {
      color = fallbackSurface(p);
    }

    // Light the linear surface colors before adding the display-space chart overlay.
    gl_FragColor = vec4(color * (.29 + .94 * sun), 1.);
    #include <colorspace_fragment>
    vec3 mint = vec3(.43,1.,.79);
    color = mix(gl_FragColor.rgb, mint, coast * .4);
    if (uShowWeather) {
      vec2 uv = vec2(longitude / (2. * PI), latitude / PI) + .5;
      color = surveyOverlay(color,p,n.xy,uv,latitude);
    }
    float meridian = lines(longitude * (12. / PI), 1.) * smoothstep(.01,.2,cos(latitude));
    float parallel = lines(latitude * (12. / PI), 1.);
    float equator = 1. - smoothstep(.0, fwidth(latitude)*1.5, abs(latitude));
    float grid = max(parallel,meridian) * .28 + equator * .24;
    color = mix(color, vec3(.63,1.,.91), grid);
    float limb = 1. - max(0., n.z);
    color += vec3(.04,.44,.49) * pow(limb, 2.8) + mint * pow(limb, 10.);
    gl_FragColor = vec4(color,1.);
  }
`;

export function SurveySphere({
  body,
  projection,
  invalidateRef,
  weatherTime,
  layer,
  sun,
  onWeatherAvailable,
}: {
  body: CelestialDefinition;
  projection: GlobeProjection;
  invalidateRef: RefObject<(() => void) | null>;
  weatherTime: number | null;
  layer: SurveyLayer;
  sun: Vector3;
  onWeatherAvailable: (available: boolean) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const width = useThree((s) => s.size.width);
  const reduced = useReducedMotion();
  const atlas = useSurveyAtlas(body, invalidate);
  useImperativeHandle(invalidateRef, () => invalidate, [invalidate]);
  const material = useRef<ShaderMaterial>(null);
  const weather = useRef<DataTexture | null>(null);
  const enabled = weatherTime !== null;
  useLayoutEffect(() => {
    if (!enabled) return;
    // A busy system can leave less than 50 KiB for the chart. Keep tracks and
    // site samples at full precision even when the background raster must shrink.
    const bytes = (size: number) => size * (size / 2) * 4;
    let size = weatherWidth;
    let release = reserveVisualBytes(bytes(size));
    if (!release) {
      size /= 2;
      release = reserveVisualBytes(bytes(size));
    }
    onWeatherAvailable(Boolean(release));
    if (!release) return;
    const map = new DataTexture(new Uint8Array(bytes(size)), size, size / 2);
    map.wrapS = RepeatWrapping;
    map.minFilter = map.magFilter = LinearFilter;
    weather.current = map;
    return () => {
      weather.current = null;
      map.dispose();
      release();
    };
  }, [enabled, onWeatherAvailable]);
  useLayoutEffect(() => {
    const map = weather.current;
    if (map?.image.data instanceof Uint8Array && weatherTime !== null) {
      paintSurveyLayer(body, weatherTime, map.image.data, layer, sun, map.image.width);
      map.needsUpdate = true;
    }
    invalidate();
  }, [body, weatherTime, layer, sun, invalidate]);
  const animateWind = enabled && layer === 'Wind' && !reduced;
  useLayoutEffect(() => {
    if (!animateWind) return;
    return useExplorationStore.subscribe((next, prev) => {
      if (next.chart.time !== prev.chart.time) invalidate();
    });
  }, [animateWind, invalidate]);
  const uniforms = useMemo(
    () => ({
      uFrame: { value: new Matrix3() },
      uSurface: { value: null },
      uWeather: { value: null },
      uShowWeather: { value: false },
      uLayer: { value: 0 },
      uChartWidth: { value: 0 },
      uWindTick: { value: 0 },
      uSea: { value: body.ocean ? body.ocean.level / (body.terrain?.relief ?? 1) : -1 },
      uGiant: { value: body.kind === 'gas-giant' },
      ...celestialPalette(body),
      uReady: { value: false },
    }),
    [body],
  );
  useFrame(() => {
    const live = material.current?.uniforms;
    if (!live?.uFrame || !live.uSurface || !live.uReady) return;
    live.uFrame.value.copy(projection.frame);
    live.uSurface.value = atlas.current;
    live.uReady.value = Boolean(atlas.current);
    if (live.uWeather && live.uShowWeather && live.uLayer && live.uChartWidth && live.uWindTick) {
      live.uLayer.value = surveyLayers.indexOf(layer);
      live.uChartWidth.value = width;
      live.uWindTick.value = animateWind ? useExplorationStore.getState().chart.time % 3600 : 0;
      live.uWeather.value = weather.current;
      live.uShowWeather.value = Boolean(weather.current);
    }
  });
  return (
    <mesh frustumCulled={false}>
      <sphereGeometry args={[1, 128, 80]} />
      <shaderMaterial
        ref={material}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        toneMapped={false}
      />
    </mesh>
  );
}
