import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { buildingParts } from '@/engine/planetary/buildingTemplates';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';
import {
  BUILDING_TEMPLATES,
  createBuildingGeometry,
} from '@/features/planets/rendering/buildingGeometry';
import { urbanNames, urbanSite } from '@/features/planets/rendering/urbanBuildings';
import { paintShop } from '@/features/structures/fabrication';
import { kits } from '@/features/structures/registry';

describe('Kit 18 skylines', () => {
  for (const id of ['pelagos-capital-0', 'pelagos-regional-2', 'rime-regional-0']) {
    const site = urbanSite(id);
    if (!site) throw Error(id);
    it(`${site} fits every production section at both tiers`, () => {
      for (const template of BUILDING_TEMPLATES) {
        if (template === 'observatory') continue;
        const sections = buildingParts(template);
        for (const proxy of [true, false]) {
          const g = createBuildingGeometry(
            template,
            site === 'rime' ? 'habitats' : 'towers',
            proxy,
            id,
          );
          try {
            const p = g.getAttribute('position');
            expect(g.getAttribute('skin').count).toBe(p.count);
            expect(g.index?.count ?? Infinity).toBeLessThan(3 * (proxy ? 450 : 3800));
            for (let i = 0; i < p.count; i++) {
              if (
                !sections.some(
                  ({ center: c, size: d }) =>
                    Math.abs(c[0] - p.getX(i)) <= d[0] / 2 + 1e-6 &&
                    Math.abs(c[1] - p.getY(i)) <= d[1] / 2 + 1e-6 &&
                    Math.abs(c[2] - p.getZ(i)) <= d[2] / 2 + 1e-6,
                )
              )
                throw Error(`${site} ${template} vertex ${i} outside authority`);
            }
          } finally {
            g.dispose();
          }
        }
      }
    });
    it(`${site} exposes a continuous street and disposes its finishes`, () => {
      const spec = kits.find((k) => k.id === '18');
      if (!spec) throw Error('Missing Kit 18');
      const p = validateKit(spec.plan(spec.variants.indexOf(urbanNames[site])));
      const walk = structureWalk(joinKits([p]));
      const controls = { ...neutralWalk, forward: 1, run: true };
      for (let i = 0; i < 120 * 42 && walk.pilot.pose.position.z > 3 - p.length; i++)
        walk.step(controls, 1 / 120, false);
      expect(walk.pilot.pose.position.z).toBeLessThanOrEqual(3 - p.length);
      const shop = paintShop('Signature', 'Night', false);
      const models = spec.models(shop, p);
      let disposed = 0;
      try {
        expect(Object.keys(models)).toHaveLength(6);
        for (const group of Object.values(models))
          group.traverse((node) => {
            if (node instanceof Mesh) {
              if (node.geometry.hasAttribute('skin'))
                node.material.addEventListener('dispose', () => disposed++);
              node.geometry.dispose();
            }
          });
        expect(disposed).toBe(8);
      } finally {
        shop.dispose();
      }
    });
  }
  it('keeps the existing styles at all other settlements', () => {
    const g = createBuildingGeometry('setback', 'towers', false, 'rime-outpost-1');
    expect(g.hasAttribute('skin')).toBe(false);
    g.dispose();
  });
});
