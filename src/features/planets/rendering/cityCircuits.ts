import type { CityLayout } from '@/engine/planetary/cityLayout';
import { type CityState, destroyed } from '@/engine/planetary/cityState';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import type { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { smoothLod } from '@/engine/rendering/renderLod';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime } from '@/engine/stations/rime';

export function districtCircuit(district: string) {
  switch (district) {
    case 'industry':
      return 1;
    case 'habitat':
      return 2;
    case 'research':
      return 3;
    case 'civic':
      return 4;
    case 'spaceport':
      return 5;
    default:
      return 0;
  }
}

// A settlement with no modelled generators has a local supply. Always examine
// the intact plan so removing the last generator cannot restore power.
export function gridSupply({ buildings }: Pick<CityLayout, 'buildings'>, state?: CityState) {
  if (!state) return 1;
  let generation = 0,
    live = 0;
  for (const building of buildings) {
    if (building.use !== 'power') continue;
    generation++;
    if (!destroyed(state, building.id)) live++;
  }
  return generation ? live / generation : 1;
}

export function gridDrill(elapsed: number) {
  return 1 - smoothLod(9, 12, elapsed) + smoothLod(23, 29, elapsed);
}

export const cityCircuits = /* glsl */ `
uniform float uSupply;
float circuitPower(float district){
  float threshold=.94-.16*district;
  return smoothstep(threshold-.095,threshold,uSupply);
}
vec3 districtLight(float district){
  if(district<1.5)return vec3(1.,.235,.043);
  if(district<2.5)return vec3(1.,.57,.21);
  if(district<3.5)return vec3(.16,.76,1.);
  if(district<4.5)return vec3(1.,.78,.44);
  return vec3(.11,.48,1.);
}
`;

// Interleaved records in the same tangent frame as the pavement. A negative
// circuit denotes independent safety power. Keep the lamp budget per city.
export const LIGHT_STRIDE = 5;
export const MAX_CITY_LIGHTS = 4096;
const districtPaint = ['#ff8540', '#ff8540', '#ffc786', '#6febff', '#ffe4b1'];
export function cityLights(
  city: SettlementDefinition,
  { roads, buildings }: Pick<CityLayout, 'roads' | 'buildings'>,
  fixtures?: FixtureBank,
) {
  const data: number[] = [];
  function lamp(x: number, y: number, z: number, circuit: number, span: number) {
    if (data.length < MAX_CITY_LIGHTS * LIGHT_STRIDE) data.push(x, y, z, circuit, span);
  }
  for (const b of buildings) {
    const [x, centerY, z] = b.center,
      h = b.size[1],
      base = centerY - h / 2,
      roof = centerY + h / 2;
    if (b.template === 'observatory') {
      for (const [y, r, n] of [
        [56, 110, 40],
        [366, 101, 44],
        [394, 100, 36],
        [514, 25, 10],
      ] as const) {
        for (let i = 0; i < n; i++) {
          const angle = (i * Math.PI * 2) / n;
          lamp(
            x + r * Math.cos(angle),
            base + y,
            z + r * Math.sin(angle),
            y === 366 || y === 514 ? 3 : 4,
            24,
          );
        }
      }
      lamp(x, roof + 1, z, -1, 62);
    } else if (h > 145 || b.use === 'power') lamp(x, roof + 1, z, -1, 23);
    else lamp(x, roof + 1, z, districtCircuit(b.districtId), 15);
  }
  const port = terminalAt(`${city.id}-spaceport`);
  if (port) {
    const z = city.radius * 0.64;
    for (let x = 4 - port.halfWidth; x <= port.halfWidth - 4; x += 8)
      lamp(x, 14, z + port.front + 1, 2, 12);
    for (const x of port.padX) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) lamp(x + port.gate + side * 3.5, 7.6, z - 11 - i * 11, 2, 6);
      }
    }
    if (port.site === 'helios') {
      lamp(port.tower, 66, z - 49, -1, 24);
      for (const side of [-1, 1]) lamp(port.yard + side * 43, 65, z - 24, -1, 18);
    } else {
      lamp(port.supply, 44, z - 83, -1, 18);
      for (const x of port.trees) lamp(x, 28, z - 92, 2, 15);
      for (const x of port.padX)
        for (const side of [-1, 1]) {
          for (let i = 0; i < 10; i++) lamp(x + side * 32, 2.7, z + 50 + i * 18, -5, 13);
        }
    }
  }
  if (`${city.id}-spaceport` === rime.id) {
    const z = city.radius * 0.64;
    for (const x of rime.padX) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) lamp(x + side * 32, 2.7, z + 49 + i * 14, -5, 13);
      }
    }
    for (let x = 6 - rime.halfWidth; x < rime.halfWidth; x += 12)
      lamp(x, rime.deck + 7, z + rime.front + 1, 2, 12);
  }
  if (city.kind === 'capital') {
    for (const x of [-136, -64, -36, 36, 64, 136]) {
      for (let i = 0; i <= 17; i++) lamp(x, 2.7, city.radius * 0.64 + i * 21 + 54, -5, 20);
    }
  }
  // Reserve enough slots for the intact skyline and runway. Share the road
  // allowance across the whole network, even if it exceeds the lamp budget.
  const budget = MAX_CITY_LIGHTS - 1024;
  const total = roads.reduce((count, r) => count + Math.ceil(r.size[0] / 41), 0);
  let sample = 0;
  for (const {
    center: [x, y, z],
    grade = 0,
    district,
    size: [length, , width],
    orientation: [, s, , c],
  } of roads) {
    const count = Math.ceil(length / 41);
    for (let i = 0; i < count; i++) {
      sample += budget;
      if (sample < total) continue;
      sample -= total;
      const along = length * ((i + 0.5) / count - 0.5);
      const px = x + along * (1 - 2 * s * s),
        pz = z - along * 2 * s * c;
      if (port?.site === 'haven' && Math.abs(px) < 148 && Math.abs(pz - city.radius * 0.64) < 216)
        continue;
      const circuit = districtCircuit(district ?? 'habitat');
      const height = y + along * grade + 4.82;
      if (data.length < MAX_CITY_LIGHTS * LIGHT_STRIDE)
        fixtures?.add({
          id: `street/${data.length}`,
          at: [px, height, pz],
          aim: [0, -1, 0],
          circuit,
          paint: districtPaint[circuit] ?? '#5eb8ff',
          range: 15,
          output: 1.55,
        });
      lamp(px, height, pz, circuit, width > 20 ? 23 : 14);
    }
  }
  return new Float32Array(data);
}
