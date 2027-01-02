import { Data3DTexture, DataUtils, HalfFloatType, LinearFilter, Vector3 } from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { MAX_FRESH_CM, SNOW_GRID, snowClimate, snowNode } from '@/engine/planetary/snow';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { reserveVisualBytes } from './visualBudget';

// Four samples across = the observer's cell and one full cell beyond each face.
// Only the window moves. Each texel belongs to a fixed body-local coordinate.
export function snowCover(body: CelestialDefinition) {
  if (!snowClimate(body)) return null;
  const data = new Uint16Array(4 * 4 * 4 * 4);
  const texture = new Data3DTexture(data, 4, 4, 4);
  texture.type = HalfFloatType;
  texture.minFilter = texture.magFilter = LinearFilter;
  const origin = new Vector3();
  const wind = new LogicalVector();
  const center = new Vector3();
  const uniforms = {
    uPowder: { value: texture },
    uSnowOrigin: { value: origin },
    uSnowRange: { value: 0 },
  };
  let release: (() => void) | null = null;
  let previous = -Infinity;
  return {
    uniforms,
    dispose() {
      release?.();
      release = null;
      texture.dispose();
      previous = -Infinity;
      uniforms.uSnowRange.value = 0;
    },
    update(eye: Vector3, time: number) {
      const size = body.radius / SNOW_GRID;
      if (eye.length() > body.radius + (body.terrain?.relief ?? 0) + size) {
        uniforms.uSnowRange.value = 0;
        previous = -Infinity;
        return;
      }
      center.copy(eye).normalize().multiplyScalar(SNOW_GRID).floor().addScalar(-1);
      const clock = Math.floor(time * 2) * 0.5;
      if (previous === clock && center.equals(origin)) return;
      origin.copy(center);
      previous = clock;
      let index = 0,
        peak = 0;
      for (let z = 0; z < 4; z++)
        for (let y = 0; y < 4; y++)
          for (let x = 0; x < 4; x++) {
            const cm = snowNode(body, clock, origin.x + x, origin.y + y, origin.z + z, wind);
            peak = Math.max(peak, cm);
            data[index++] = DataUtils.toHalfFloat(wind.x);
            data[index++] = DataUtils.toHalfFloat(wind.y);
            data[index++] = DataUtils.toHalfFloat(wind.z);
            data[index++] = DataUtils.toHalfFloat(cm);
          }
      if (peak > 0.01) release ??= reserveVisualBytes(data.byteLength);
      uniforms.uSnowRange.value = release && peak > 0.01 ? size : 0;
      if (uniforms.uSnowRange.value) texture.needsUpdate = true;
    },
  };
}

export const snowShader = /* glsl */ `
#ifdef FRESH_SNOW
uniform highp sampler3D uPowder;
uniform vec3 uSnowOrigin;
uniform float uSnowRange;
float snowDepth(vec3 up,vec3 normal,float distance){
  if(distance>=uSnowRange)return 0.;
  vec3 uv=(up*${SNOW_GRID.toFixed(1)}-uSnowOrigin+.5)*.25;
  vec4 sampleSnow=textureLod(uPowder,uv,0.);
  vec3 wind=sampleSnow.xyz/max(.001,sampleSnow.w);
  wind-=up*dot(up,wind);
  float drift=1.+clamp(6.*dot(normal,wind),-.8,1.3);
  float depth=sampleSnow.w*drift*smoothstep(.55,.95,dot(up,normal));
  return min(${MAX_FRESH_CM.toFixed(1)},depth)*(1.-smoothstep(.65,1.,distance/uSnowRange));
}
#endif
`;
