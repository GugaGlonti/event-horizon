import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { IMPACT_WEAPONS } from '@/engine/combat/combatTypes';
import { extraVertexLimit, refineArmour } from '@/features/combat/armourGeometry';
import { scarLimit } from '@/features/combat/armourShader';
import { DamagedHull } from '@/features/combat/hullArmour';
import { Contact, ImpactState } from '@/features/combat/impactState';

function fixture() {
  const root = new Group(),
    model = new Group();
  root.position.set(314, -700, 81);
  root.rotation.set(0.3, 0.7, 0.1);
  model.name = 'LOD0';
  const plate = new Mesh(new PlaneGeometry(4, 4), new MeshStandardMaterial());
  plate.position.set(0.5, 0, 0.4);
  plate.scale.set(1, 0.75, 1);
  model.add(plate);
  root.add(model);
  const hit = new Contact();
  hit.id = 2;
  hit.radii.setScalar(4);
  hit.outward.set(0, 0, 1);
  hit.strike.set(1, 0, 3);
  hit.incoming.set(0, 0, -1);
  new ImpactState().locate(hit, root, model);
  return { root, model, hit, plate };
}
describe('hull surface damage', () => {
  it('traces an offset round against the actual rotated and rebased model, including its part scale', () => {
    const { hit } = fixture();
    expect(hit.scar).toBe(true);
    expect(hit.point.distanceTo(new Vector3(1, 0, 0.4))).toBeLessThan(1e-8);
    expect(hit.normal.distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-8);
  });
  it('keeps a grazing sphere hit on real metal and reprojects after a model replacement', () => {
    const { root, hit } = fixture();
    const replacement = new Mesh(new BoxGeometry(1, 1, 1));
    root.add(replacement);
    hit.strike.x = 12;
    new ImpactState().locate(hit, root, replacement);
    expect(hit.point.z).toBeCloseTo(0.5);
    expect(hit.point.x).toBeCloseTo(0);
  });
  it('refines only near the strike, preserving UVs and releasing instance buffers on repair', () => {
    const { root, model, plate, hit } = fixture();
    const twin = plate.clone();
    const hull = new DamagedHull(root, model);
    hull.offer(hit, 4, 1);
    hull.update(1, false);
    const request = hull.request();
    const data = refineArmour(request.job);
    request.finish(data);
    hull.update(1.1, false);
    const p = plate.geometry.getAttribute('position'),
      uv = plate.geometry.getAttribute('uv');
    expect(p.count).toBeGreaterThan(twin.geometry.attributes.position?.count ?? 0);
    expect(p.count).toBeLessThanOrEqual(4 + extraVertexLimit);
    for (let v = 0; v < p.count; v += 13) {
      expect(uv.getX(v)).toBeCloseTo(p.getX(v) / 4 + 0.5);
      expect(uv.getY(v)).toBeCloseTo(p.getY(v) / 4 + 0.5);
    }
    expect(plate.material).not.toBe(twin.material);
    expect(hull.uniforms.uPit.value[0]?.y).toBeGreaterThan(0);
    let freed = 0;
    plate.geometry.addEventListener('dispose', () => freed++);
    plate.material.addEventListener('dispose', () => freed++);
    hull.dispose();
    expect(freed).toBe(2);
    expect(plate.geometry).toBe(twin.geometry);
    expect(plate.material).toBe(twin.material);
  });
  it('fits distinct weapon footprints to the same contact without stretching unrelated faces', () => {
    const { root, model, hit } = fixture(),
      hull = new DamagedHull(root, model);
    const footprints = new Set<string>();
    for (const weapon of IMPACT_WEAPONS) {
      hit.id++;
      hit.weapon = weapon;
      hull.begin();
      hull.offer(hit, 1, 1);
      hull.update(1, false);
      const fit = hull.uniforms.uFit.value[0];
      if (!fit) throw Error('Missing contact transform');
      expect(hit.point.clone().applyMatrix4(fit).length()).toBeLessThan(0.000001);
      footprints.add(new Vector3(1, 0.5, 0.5).applyMatrix4(fit).toArray().join(','));
    }
    expect(footprints.size).toBe(IMPACT_WEAPONS.length);
    hull.dispose();
  });
  it('merges repeated shots, rejects stale refinement and caps distinct damage sites', () => {
    const { root, model, hit } = fixture(),
      hull = new DamagedHull(root, model);
    hull.offer(hit, 1, 1);
    hull.update(1, false);
    const request = hull.request();
    hull.begin();
    for (let i = 0; i < 64; i++) {
      const c = new Contact();
      c.id = i + 10;
      c.normal.set(0, 0, 1);
      c.point.set(-1.3 + (i % 10) * 0.24, -1 + Math.floor(i / 10) * 0.25, 0.4);
      hull.offer(c, 1, 1);
      hull.offer(c, 1, 1);
    }
    request.finish(refineArmour(request.job));
    hull.update(2, true);
    expect(hull.marks).toHaveLength(scarLimit);
    expect(hull.marks.map((m) => m.id).sort((a, b) => a - b)).toEqual([68, 69, 70, 71, 72, 73]);
    expect(hull.needsDetail).toBe(true);
    expect(hull.uniforms.uPit.value.every((p) => p.y === 0 && p.w >= 10)).toBe(true);
    const next = hull.request();
    next.finish(refineArmour(next.job));
    hull.update(2, false);
    expect(hull.needsDetail).toBe(false);
    expect(hull.uniforms.uPit.value.every((p) => p.y > 0.175)).toBe(true);
    hull.dispose();
  });
});
