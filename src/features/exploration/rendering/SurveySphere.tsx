import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useImperativeHandle, useMemo, useRef } from 'react';
import { Matrix3, type ShaderMaterial } from 'three';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { GlobeProjection } from '../globeProjection';
import { useSurveyAtlas } from './surveyAtlas';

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
  uniform float uSea;
  uniform bool uGiant;
  uniform float uSeed;
  uniform bool uReady;
  varying vec3 vSphere;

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
    vec3 mint = vec3(.43,1.,.79);
    vec3 color = vec3(.02,.12,.14) + vec3(.01,.12,.1) * sun;
    if (uGiant) {
      // Schematic cloud belts for worlds without a solid surface atlas.
      float belt = latitude * 31. + sin(p.x * 6. + uSeed) * .55 + sin(p.z * 11.) * .25;
      float bands = .5 + .32 * sin(belt) + .13 * sin(belt * 3.2) + .05 * sin(belt * 9.);
      color = mix(vec3(.04,.24,.3), mint, bands) * (.44 + .65 * sun);
    } else if (uReady) {
      vec4 texel = textureCube(uSurface, p);
      float height = texel.a;
      float shore = height - uSea;
      float slope = max(.002, fwidth(height));
      float land = smoothstep(-slope * .55, slope * .55, shore);
      float shelf = exp(-abs(shore) * 25.);
      float ice = smoothstep(.16, .6, texel.b);
      float relief = clamp((dFdx(height) - dFdy(height)) * 4., -.24, .24);
      vec3 sea = vec3(.014,.11,.155) + vec3(.0,.21,.23) * shelf;
      vec3 ground = mix(vec3(.055,.46,.32),vec3(.38,.93,.62),height);
      ground += .32 * sqrt(texel.rgb);
      ground = mix(ground,vec3(.56,.94,.94),ice);
      ground *= .86 + relief;
      ground += lines(height * 10., .6) * mint * .13;
      color = mix(sea, ground, land) * (.49 + .65 * sun);
      color += mint * .62 * (1. - smoothstep(.0, slope * 1.2, abs(shore)));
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
}: {
  body: CelestialDefinition;
  projection: GlobeProjection;
  invalidateRef: RefObject<(() => void) | null>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const atlas = useSurveyAtlas(body, invalidate);
  useImperativeHandle(invalidateRef, () => invalidate, [invalidate]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uFrame: { value: new Matrix3() },
      uSurface: { value: null },
      uSea: { value: body.ocean ? body.ocean.level / (body.terrain?.relief ?? 1) : -1 },
      uGiant: { value: body.kind === 'gas-giant' },
      uSeed: { value: body.surface.seed },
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
