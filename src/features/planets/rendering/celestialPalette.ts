import { Color } from 'three';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export function celestialPalette(body: CelestialDefinition) {
  const art = ENVIRONMENT_ART[environmentArt(body)];
  return {
    uA: { value: new Color(body.surface.palette[0]) },
    uB: { value: new Color(body.surface.palette[1]) },
    uC: { value: new Color(body.surface.palette[2]) },
    uWater: { value: new Color(body.ocean?.color ?? art.water).lerp(new Color(art.water), 0.62) },
    uShallows: { value: new Color(art.shallows) },
    uSeed: { value: (body.surface.seed % 1024) * 0.63 },
  };
}

// Use the same body-fixed colors in flight and on the chart while the atlas loads.
export const fallbackSurface = /* glsl */ `
  vec3 fallbackSurface(vec3 p) {
    float coarse = fbm(p*6.+uSeed);
    vec3 color = mix(uA,uB,smoothstep(.22,.80,coarse));
    return mix(color,uC,smoothstep(.74,.97,abs(p.y))*.65);
  }
`;
