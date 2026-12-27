import { createContext } from 'react';
import { Vector4 } from 'three';
import { Vector3 } from '@/engine/math/linear';
import type { CityLayout } from '@/engine/planetary/cityLayout';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';

import { districtCircuit } from './cityCircuits';

// Only the three surveyed cities use this field. Each of the 16 sectors
// stores an emission centroid in body coordinates, and a live intensity.
// Bound the shader to the two surveys on Pelagos, the busiest body.
const sectors = 16,
  maximumSurveys = 2;
interface Glow extends Vector4 {
  field?: { centers: Vector4[]; loads: number[][]; lastSupply: number };
}
export function populateGlow(
  source: Glow,
  city: SettlementDefinition,
  radius: number,
  layout: Pick<CityLayout, 'roads' | 'buildings'>,
) {
  const field = source.field;
  if (!field) return;
  const frame = tangentFrame(surfaceDirection(city.latitude, city.longitude));
  const cell = (n: number) => Math.max(0, Math.min(3, Math.floor(2 + (n * 2) / city.radius)));
  const load = (x: number, z: number, weight: number, channel: number) => {
    const i = cell(x) + 4 * cell(z);
    const p = field.centers[i],
      loads = field.loads[i];
    if (!p || !loads) return;
    p.x += x * weight;
    p.z += z * weight;
    p.w += weight;
    loads[channel] = (loads[channel] ?? 0) + weight;
  };
  for (const point of field.centers) point.set(0, 0, 0, 0);
  for (const values of field.loads) values.fill(0);
  for (const b of layout.buildings) {
    const [x, , z] = b.center,
      [w, h, d] = b.size;
    load(x, z, w * d * (1 + h / 125), districtCircuit(b.districtId));
  }
  for (const r of layout.roads)
    load(
      r.center[0],
      r.center[2],
      r.size[0] * r.size[2] * 0.75,
      districtCircuit(r.district ?? 'habitat'),
    );
  for (const point of field.centers) {
    if (!point.w) continue;
    const offset = new Vector3(point.x / point.w, 0, point.z / point.w).applyQuaternion(frame);
    point.set(
      source.x + offset.x / radius,
      source.y + offset.y / radius,
      source.z + offset.z / radius,
      0,
    );
  }
  field.lastSupply = -1;
}
export function updateGlow(
  source: Glow,
  city: SettlementDefinition,
  night: number,
  supply: number,
) {
  source.w = city.radius * night * supply;
  const field = source.field;
  if (!field || field.lastSupply === supply) return;
  field.lastSupply = supply;
  for (const [i, p] of field.centers.entries()) {
    let weight = 0;
    const loads = field.loads[i];
    if (!loads) continue;
    for (let c = 0; c < loads.length; c++) {
      const threshold = 0.94 - 0.16 * c;
      weight += (loads[c] ?? 0) * smoothLod(threshold - 0.095, threshold, supply);
    }
    p.w = 1 - Math.exp(-weight / (0.015 * city.radius ** 2));
  }
}

// The system owns these shared vectors. City scenes write effective light
// radii in metres. The local sky and the flight lighting read them.
export const CityGlow = createContext<ReadonlyMap<SettlementDefinition, Glow>>(new Map());
export function citySources(system: StarSystemDefinition) {
  const lights = new Map<SettlementDefinition, Glow>();
  for (const body of system.bodies)
    for (const city of body.settlements ?? []) {
      const p = surfaceDirection(city.latitude, city.longitude);
      const source: Glow = new Vector4(p.x, p.y, p.z, 0);
      if (city.survey)
        source.field = {
          centers: Array.from({ length: sectors }, () => new Vector4(0, 0, 0, 0)),
          loads: Array.from({ length: sectors }, () => Array<number>(6).fill(0)),
          lastSupply: -1,
        };
      lights.set(city, source);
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
  lights: ReadonlyMap<SettlementDefinition, Glow>,
) {
  const centers: Vector4[] = [];
  const grids = Array.from({ length: maxSources }, (_, i) => {
    const city = body.settlements?.[i],
      field = city && lights.get(city)?.field;
    if (!city || !field || centers.length >= sectors * maximumSurveys)
      return new Vector4(0, 0, 0, 0);
    const start = centers.length;
    centers.push(...field.centers);
    return new Vector4(city.radius, start, 0, 0);
  });
  while (centers.length < sectors * maximumSurveys) centers.push(new Vector4(0, 0, 0, 0));
  return {
    uCityCells: { value: centers },
    uCityFields: { value: grids },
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
  uniform vec4 uCityCells[${sectors * maximumSurveys}];
  uniform vec4 uCityFields[${maxSources}];
  uniform int uCityCount;
  float urbanLight(vec3 radial,float radius){
    float light=0.;
    for(int i=0;i<${maxSources};i++){
      if(i>=uCityCount)break;
      vec4 city=uCities[i];
      if(city.w<1.)continue;
      vec2 field=uCityFields[i].xy;
      if(field.x>0.){
        vec3 local=(radial-city.xyz)*(radius/field.x);
        if(dot(local,local)<3.5){
          float pool=0.;
          for(int j=0;j<${sectors};j++){
            vec4 source=uCityCells[int(field.y)+j];
            vec3 d=(radial-source.xyz)*(radius/field.x);
            pool+=source.w*exp(-dot(d,d)*13.);
          }
          light+=pool*city.w/field.x;
        }
        continue;
      }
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
