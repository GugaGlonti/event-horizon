import { createContext } from 'react';
import { Vector4 } from 'three';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';

// The system owns these shared vectors. City scenes write effective light
// radii in metres. The local sky and the flight lighting read them.
export const CityGlow = createContext<ReadonlyMap<SettlementDefinition, Vector4>>(new Map());
export function citySources(system: StarSystemDefinition) {
  const lights = new Map<SettlementDefinition, Vector4>();
  for (const body of system.bodies)
    for (const city of body.settlements ?? []) {
      const p = surfaceDirection(city.latitude, city.longitude);
      lights.set(city, new Vector4(p.x, p.y, p.z, 0));
    }
  return lights;
}

// Local reflected light fades over the outskirts and on climb-out. A
// brownout changes intensity without changing the physical city footprint.
export function citySpill(radius: number, poweredRadius: number, distance: number) {
  return Math.min(1, poweredRadius / radius) * (1 - smoothLod(0.43, 1.96, distance / radius));
}

const maxSources = 7;
export function cityUniforms(
  body: CelestialDefinition,
  lights: ReadonlyMap<SettlementDefinition, Vector4>,
) {
  return {
    uCities: {
      value: Array.from({ length: maxSources }, (_, i) => {
        const city = body.settlements?.[i];
        return (city && lights.get(city)) || new Vector4(0, 0, 0, 0);
      }),
    },
    uCityCount: { value: Math.min(maxSources, body.settlements?.length ?? 0) },
  };
}

// A shared emission footprint on terrain, coastal waters and the cloud bank.
// Its input is a unit radial vector in the rotating body frame.
export const urbanIrradiance = /* glsl */ `
  uniform vec4 uCities[${maxSources}];
  uniform int uCityCount;
  float urbanLight(vec3 radial,float radius){
    float light=0.;
    for(int i=0;i<${maxSources};i++){
      if(i>=uCityCount)break;
      vec4 city=uCities[i];
      if(city.w<1.)continue;
      vec3 delta=(radial-city.xyz)*(radius/city.w);
      float r2=dot(delta,delta);
      if(r2<12.){
        float pool=exp(-r2*1.6)+.26*exp(-r2*.48);
        light+=pool*min(1.,city.w*.00041);
      }
    }
    return light;
  }
`;
