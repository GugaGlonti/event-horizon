import { describe, expect, it } from 'vitest';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { SETTLEMENT_ANCHORS } from '@/engine/world/settlementAnchors';
import { rimeDistrict } from '@/features/planets/rendering/rimeDistrict';
import { UrbanKit } from '@/features/planets/rendering/urbanKit';

function survey() {
  const city = SETTLEMENT_ANCHORS.rime?.find((c) => c.id === 'rime-regional-0');
  const plan = city && urbanPlan(city);
  if (!plan) throw Error('Missing Rime district');
  return plan;
}

describe('Sheltered high street', () => {
  it('keeps the tram line clear and each shop entrance open', () => {
    const plan = survey();
    expect(plan.venues.map((v) => v.id)).toEqual(['bakery', 'post']);
    expect(plan.venues.length + plan.flight.length).toBeLessThanOrEqual(60);
    for (const item of [...plan.venues, ...plan.flight]) {
      const [w, , d] = item.size;
      const extent = (Math.abs(Math.cos(item.yaw)) * w + Math.abs(Math.sin(item.yaw)) * d) / 2;
      expect(Math.abs(item.center[0] - plan.line.x) - extent, item.id).toBeGreaterThan(2.4);
    }
    for (const v of plan.venues) {
      for (let i = 0; i < 30; i++) {
        const x = v.entry[0] - Math.sin(v.yaw) * i * 0.12,
          z = v.entry[2] - Math.cos(v.yaw) * i * 0.12;
        for (const box of plan.solids) {
          const u = x - box.center[0],
            w = z - box.center[2],
            c = Math.cos(box.yaw),
            s = Math.sin(box.yaw);
          expect(
            Math.max(
              Math.abs(u * c - w * s) - box.size[0] / 2,
              Math.abs(w * c + u * s) - box.size[2] / 2,
            ),
            box.id,
          ).toBeGreaterThan(0.34);
        }
      }
    }
  });
  it.each([false, true])('preserves both storefronts and frame budgets at near=%s', (near) => {
    const k = new UrbanKit(),
      city = new UrbanKit();
    rimeDistrict(k, city, survey(), near);
    const owners = new Set<string>();
    let triangles = 0;
    for (const g of [...k.build(), ...city.build()]) {
      triangles += (g.index?.count ?? 0) / 3;
      for (const source of g.userData.sources) owners.add(source.id);
      g.dispose();
    }
    for (const v of survey().venues) expect(owners.has(`urbanVenue/${v.name}#${v.id}`)).toBe(true);
    expect(triangles).toBeLessThan(near ? 70000 : 25000);
  });
});
