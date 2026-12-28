import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { box } from '@/engine/characters/boardingLayout';
import { type BuildingTemplate, buildingParts } from '@/engine/planetary/buildingTemplates';
import { kitPlan, tread } from '@/engine/stations/structureKit';
import { cityCircuits } from '@/features/planets/rendering/cityCircuits';
import {
  type UrbanSite,
  urbanGeometry,
  urbanNames,
} from '@/features/planets/rendering/urbanBuildings';
import { urbanFinish } from '@/features/planets/rendering/urbanFinish';
import { Fabricator, type Shop } from './fabrication';
import type { KitSpec } from './kitSpec';

const sites = ['helios', 'haven', 'rime'] as const;
const pairs = [
  ['Tower court', ['slab', 'setback']],
  ['Arcade', ['arcade']],
  ['Hangar', ['hangar']],
  ['Garden court', ['habitat', 'lowrise']],
  ['Works', ['industrial', 'reactor']],
] as const;
export function frontage(template: string) {
  return pairs.find(([, templates]) => templates.some((t) => t === template))?.[0];
}
const pavement = 'Pavement';
const width = 62,
  length = 118,
  edge = 18,
  spacing = 28,
  side = 24;

function height(site: UrbanSite, t: BuildingTemplate) {
  if (t === 'hangar') return 14;
  if (t === 'industrial' || t === 'lowrise') return 17;
  if (site === 'rime') return 22;
  if (t === 'setback') return site === 'helios' ? 68 : 42;
  return t === 'slab' || t === 'arcade' ? 39 : 23;
}

// Five street frontages expose every production envelope. Each paired block
// owns two neighbours. Their sidewalk remains continuous through both ends.
export function urbanSample(site: UrbanSite) {
  const p = kitPlan('18', urbanNames[site], width, height(site, 'setback'), length);
  p.endProfile = { width: 10, height: 4 };
  p.floor.push(tread(0, 0, 2 - length / 2, width, length));
  p.pieces.push({
    model: pavement,
    at: [0, 0, 2 - length / 2],
    layer: 'deck',
    explode: [0, -4, 0],
  });
  const rows = [0, 0];
  for (const [i, [model, parts]] of pairs.entries()) {
    const s = i === 0 || i === 3 ? -1 : 1;
    const slot = s < 0 ? 0 : 1;
    const start = rows[slot] ?? 0;
    rows[slot] = start + parts.length;
    const z = 2 - 3 - (start + parts.length / 2) * spacing;
    p.pieces.push({
      model,
      at: [s * edge, 0, z],
      turn: (-s * Math.PI) / 2,
      explode: [s * 12, 1, 0],
    });
    for (const [j, t] of parts.entries()) {
      const h = height(site, t);
      for (const {
        center: [x, y, d],
        size: [w, v, l],
      } of buildingParts(t)) {
        p.obstacles.push(
          box(
            s * (edge - side * d),
            (y + 0.5) * h,
            z + s * ((j - (parts.length - 1) / 2) * spacing + x * side),
            side * l,
            h * v,
            side * w,
          ),
        );
      }
    }
  }
  return p;
}

function sampleModels(shop: Shop, site: UrbanSite) {
  const b = new Fabricator(shop);
  b.block('deck', 0x46525b, 0, -0.12, 0, width, 0.24, length);
  for (const s of [-1, 1]) {
    b.block('deck', 0xc6b494, s * 4.74, 0.005, 0, 2.52, 0.012, length);
    b.block('guide', 0, s * 3.436, 0.012, 0, 0.053, 0.013, length);
    for (let i = 0; i < 38; i++)
      b.block('amber', 0, s * 1.537, 0.006, i * 3 - 55.5, 0.073, 0.011, 1.42);
  }
  const models: Record<string, Group> = { [pavement]: b.finish() };
  for (const [name, parts] of pairs) {
    const group = new Group();
    for (const [i, t] of parts.entries()) {
      const h = height(site, t);
      const geometry = urbanGeometry(t, site, false);
      const material = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.65,
        metalness: 0.1,
      });
      // This mesh owns its finish. The inspection stage releases geometry once
      // after all presentation clones and thumbnails have gone away.
      geometry.addEventListener('dispose', () => material.dispose());
      material.customProgramCacheKey = () => `urban-sample/${site}`;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uSupply = { value: shop.light === 'Blackout' ? 0 : 1 };
        shader.uniforms.uCityNight = { value: shop.light === 'Daylight' ? 0 : 1 };
        shader.uniforms.uFaction = { value: shop.light === 'Emergency' ? 1 : 0 };
        shader.uniforms.uSize = { value: new Vector3(side, h, side) };
        const declarations = 'varying vec3 vFacade,vFacadeNormal,vDimensions;\n';
        shader.vertexShader =
          declarations +
          'uniform vec3 uSize;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvFacade=position*uSize;vDimensions=uSize;vFacadeNormal=normal;',
          );
        shader.fragmentShader =
          declarations +
          cityCircuits +
          `
          uniform float uCityNight,uFaction;
          const float vCircuit=4.;
          float panelLine(float v,float width,float span){
            float p=v/width;
            float aa=clamp(fwidth(p),.001,.48);
            return (1.-smoothstep(span-aa,span+aa,min(fract(p),1.-fract(p))))*(1.-smoothstep(.20,.45,aa));
          }
        ` +
          shader.fragmentShader;
        urbanFinish(shader, site);
      };
      const child = new Mesh(geometry, material);
      child.scale.set(side, h, side);
      child.position.set((i - (parts.length - 1) / 2) * spacing, h * 0.5, 0);
      group.add(child);
    }
    models[name] = group;
  }
  return models;
}
export function urbanVariant(name: string) {
  return sites.find((site) => urbanNames[site] === name);
}
export function withSkyline(spec: KitSpec): KitSpec {
  return {
    ...spec,
    variants: [...spec.variants, ...sites.map((s) => urbanNames[s])],
    plan: (variant) => {
      const site = sites[variant - spec.variants.length];
      return site ? urbanSample(site) : spec.plan(variant);
    },
    models: (shop, p) => {
      const site = urbanVariant(p.name);
      return site ? sampleModels(shop, site) : spec.models(shop, p);
    },
  };
}
