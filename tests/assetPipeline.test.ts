import { describe, expect, it } from 'vitest';
import { assetManifest } from '@/engine/assets/assetManifest';
import { capitalTypes } from '@/engine/combat/capital';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { assetLodCuts } from '@/engine/rendering/assetLod';
import manifest from '@/features/assets/manifest.json';

describe('production asset contracts', () => {
  it('distinguishes authored spacecraft and fits their adapters to the shared collision contract', () => {
    const { assets } = assetManifest.parse(manifest);
    const fighter = assets.find(({ id }) => id === 'meridian-peregrine');
    const courier = assets.find(({ id }) => id === 'foundry-mule');
    expect(fighter?.collision).toEqual([
      { shape: 'sphere', center: [0, 0, 0], radius: PLAYER_SHIP.radius },
    ]);
    expect(courier?.dimensions).not.toEqual(fighter?.dimensions);
    for (const ship of [fighter, courier]) {
      expect(ship?.attachments.filter(({ kind }) => kind === 'engine')).toHaveLength(2);
      expect(
        ship?.attachments
          .filter(({ kind }) => kind === 'engine')
          .every((point) => point.translation[2] > 0),
      ).toBe(true);
      expect(ship?.animations.map(({ name }) => name)).toContain('LandingGear');
      expect(ship?.lods).toHaveLength(3);
    }
    expect(new Set(assets.map(({ category }) => category)).size).toBe(7);
    const capitals = assets.filter((a) => a.category === 'capital');
    expect(capitals).toHaveLength(2);
    for (const a of capitals) {
      expect(a.lods).toHaveLength(3);
      expect(a.dimensions[2]).toBeGreaterThan(130);
      const type = Object.values(capitalTypes).find((type) => type.asset === a.id);
      if (!type) throw new Error('Unregistered capital');
      expect(a.attachments.filter((s) => s.kind === 'turret').map((s) => s.translation)).toEqual([
        [-type.span, type.height, -18],
        [type.span, type.height, -18],
      ]);
      expect(a.attachments.filter((s) => s.name.startsWith('AP_dock_recovery'))).toHaveLength(
        type.bays,
      );
    }
  });

  it('rejects duplicate IDs, mis-scaled attachments and unsafe runtime file names', () => {
    const first = manifest.assets[0];
    const ship = manifest.assets.find(({ category }) => category === 'spacecraft');
    if (!first || !ship) throw new Error('Production catalogue is incomplete');
    expect(assetManifest.safeParse({ ...manifest, assets: [first, first] }).success).toBe(false);
    expect(
      assetManifest.safeParse({ ...manifest, assets: [{ ...first, file: '../model.glb' }] })
        .success,
    ).toBe(false);
    expect(
      assetManifest.safeParse({
        ...manifest,
        assets: [{ ...ship, attachments: [{ ...ship.attachments[0], rotation: [2, 0, 0, 0] }] }],
      }).success,
    ).toBe(false);
  });

  it('selects adjacent complementary representations from approach through departure', () => {
    const cuts = new Float32Array(6);
    assetLodCuts(100, 3, cuts);
    expect([...cuts.slice(0, 4)]).toEqual([0, 1, 1, 1]);
    assetLodCuts(48, 3, cuts);
    expect([...cuts.slice(0, 4)]).toEqual([0, 0.5, 1, 1]);
    assetLodCuts(16, 3, cuts);
    expect([...cuts.slice(0, 4)]).toEqual([0, 0, 0.5, 1]);
    assetLodCuts(2, 3, cuts);
    expect([...cuts.slice(0, 4)]).toEqual([0, 0, 0, 1]);
    assetLodCuts(100, 3, cuts);
    expect([...cuts.slice(0, 4)]).toEqual([0, 1, 1, 1]);
  });
});
