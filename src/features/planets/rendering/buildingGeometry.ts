import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type BuildingTemplate, buildingParts } from '@/engine/planetary/buildingTemplates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import type { FramePacing } from '@/engine/rendering/framePacing';
import { urbanGeometry, urbanSite } from './urbanBuildings';
import { reserveVisualBytes } from './visualBudget';
export const BUILDING_TEMPLATES: readonly BuildingTemplate[] = [
  'slab',
  'arcade',
  'reactor',
  'observatory',
  'setback',
  'lowrise',
  'hangar',
  'industrial',
  'habitat',
];
export function createBuildingGeometry(
  template: BuildingTemplate,
  style: SettlementDefinition['style'],
  proxy = false,
  cityId?: string,
) {
  const site = cityId && urbanSite(cityId);
  if (site && template !== 'observatory') return urbanGeometry(template, site, proxy);
  const parts: BufferGeometry[] = [];
  for (const part of buildingParts(template)) {
    let original: BufferGeometry;
    if (part.shape === 'roof') {
      original = new CylinderGeometry(0.35, 0.5, 1, 4);
      original.rotateY(Math.PI / 4);
      original.scale(Math.SQRT2, 1, Math.SQRT2);
    } else if (part.shape === 'round' && template === 'habitat' && style !== 'habitats') {
      original = new SphereGeometry(
        0.5,
        proxy ? 8 : 16,
        proxy ? 3 : 7,
        0,
        Math.PI * 2,
        0,
        Math.PI / 2,
      );
      original.scale(1, 2, 1);
      original.translate(0, -0.5, 0);
    } else if (part.shape === 'round')
      original = new CylinderGeometry(template === 'reactor' ? 0.36 : 0.5, 0.5, 1, proxy ? 8 : 16);
    else if (!proxy)
      original = new RoundedBoxGeometry(1, 1, 1, 1, template === 'hangar' ? 0.045 : 0.077);
    else original = new BoxGeometry(1, 1, 1);
    const geometry = original.index ? original.toNonIndexed() : original;
    if (geometry !== original) original.dispose();
    if (!proxy && part.shape === 'box') geometry.scale(0.949, 1, 0.95);
    geometry.scale(...part.size);
    geometry.translate(...part.center);
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position'),
      normals = geometry.getAttribute('normal');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const roof = normals.getY(i) > 0.5,
        contact = 0.78 + (positions.getY(i) + 0.5) * 0.22;
      const value = contact * (roof ? 0.78 : 1);
      colors.set([value, value * (roof ? 0.96 : 1), value * (roof ? 0.9 : 1)], i * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  // Cornices and mechanical galleries stay inside the corresponding structural section.
  if (!proxy && template !== 'observatory') {
    function trim(g: BufferGeometry, tint: readonly number[]) {
      const part = g.index ? g.toNonIndexed() : g;
      if (part !== g) g.dispose();
      part.deleteAttribute('uv');
      const count = part.getAttribute('position').count,
        colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set(tint, i * 3);
      part.setAttribute('color', new BufferAttribute(colors, 3));
      parts.push(part);
    }
    const pale = [1.21, 1.3, 1.32],
      bronze = [1.26, 0.71, 0.22];
    for (const part of buildingParts(template)) {
      const [x, y, z] = part.center,
        [w, h, d] = part.size;
      if (part.shape === 'box') {
        for (const level of [-0.44, 0.36, 0.46]) {
          trim(
            new BoxGeometry(w, 0.038 * h, d).translate(x, y + h * level, z),
            level === 0.36 ? bronze : pale,
          );
        }
        for (const side of [-1, 1])
          for (const face of [-1, 1]) {
            trim(
              new BoxGeometry(0.064 * w, h * 0.94, 0.11 * d).translate(
                x + side * 0.456 * w,
                y,
                z + face * 0.445 * d,
              ),
              pale,
            );
          }
      } else if (template === 'reactor') {
        for (const level of [0.18, 0.43]) {
          trim(
            new CylinderGeometry(0.49 * w, 0.49 * w, h * 0.055, 16).translate(x, y + h * level, z),
            bronze,
          );
        }
      }
    }
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Invalid building kit.');
  return merged;
}

// Orbit and long-range jumps need only the footprints. Share one lazy kit
// per system and keep a built template for the rest of that system's life.
export function createBuildingKit() {
  const built = new Map<string, BufferGeometry>();
  const releases: (() => void)[] = [];
  let accounted = 0;
  let next = 0;
  let approaching: SettlementDefinition | undefined;
  return {
    get(city: SettlementDefinition, template: BuildingTemplate, proxy: boolean) {
      const key = `${urbanSite(city.id) ?? city.style}/${template}/${proxy}`;
      let geometry = built.get(key);
      if (!geometry) {
        geometry = createBuildingGeometry(template, city.style, proxy, city.id);
        built.set(key, geometry);
      }
      return geometry;
    },
    approach(city: SettlementDefinition | undefined) {
      if (city === approaching) return;
      approaching = city;
      next = 0;
    },
    prepare(pacing: FramePacing) {
      if (!approaching) return;
      const template = BUILDING_TEMPLATES[next >> 1];
      if (!template || !pacing.claimPreparation()) return;
      this.get(approaching, template, (next & 1) === 0);
      next++;
    },
    // Charge new buffers once outside React render. Keep CPU geometry
    // usable across Strict Mode's effect cleanup and re-attachment.
    account() {
      if (accounted === built.size) return;
      let index = 0;
      for (const geometry of built.values()) {
        if (index++ < accounted) continue;
        const bytes = Object.values(geometry.attributes).reduce(
          (sum, attr) => sum + attr.array.byteLength,
          geometry.index?.array.byteLength ?? 0,
        );
        const release = reserveVisualBytes(bytes);
        if (!release) break;
        releases.push(release);
        accounted++;
      }
    },
    dispose() {
      for (const geometry of built.values()) geometry.dispose();
      for (const release of releases) release();
      releases.length = accounted = 0;
    },
  };
}
