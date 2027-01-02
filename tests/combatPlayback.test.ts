import { describe, expect, it } from 'vitest';
import { opponents } from '@/engine/characters/groundEnemy';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { families, lineups } from '@/features/characters/characterLineups';
import {
  combatAction,
  combatActions,
  combatPreview,
  combatProfile,
  stageOptions,
} from '@/features/characters/combatPlayback';

describe('Character stage combat playback', () => {
  it('only offers actions for supported rigs and keeps authored clips available', () => {
    const actors = families.flatMap((family) => lineups[family].pages.flat());
    const supported = actors.filter((actor) => combatProfile(actor.id)).map((actor) => actor.id);
    expect(supported.sort()).toEqual(
      ['crew-pilot', ...Object.values(opponents).map(({ rig }) => `crew-${rig}`)].sort(),
    );
    expect(combatAction('crew-pilot', 'Hit reaction')).toBeUndefined();
    expect(combatAction('crew-gravel', 'Charged bite')).toBeUndefined();
    expect(combatActions('crew-miso')).toHaveLength(0);
    for (const id of supported) {
      const actor = productionAsset(id);
      const names = stageOptions(actor);
      expect(new Set(names).size).toBe(names.length);
      expect(names).toEqual(expect.arrayContaining(actor.animations.map(({ name }) => name)));
    }
  });

  it.each([{ rig: 'pilot' as const, scale: 1 }, ...Object.values(opponents)])(
    'replays $rig after a backwards scrub without accumulating rounds or spending ammo twice',
    ({ rig, scale }) => {
      for (const slot of ['pistol', 'rifle'] as const) {
        const { gun, seek } = combatPreview(rig, scale, `Fire ${slot} · recoil`);
        seek(0.45);
        expect(gun.lastModel).toBe(slot);
        expect(gun.shots).toBe(1);
        expect(gun.time - gun.lastShot).toBeLessThan(0.07);
        const shot = gun.direction.clone();
        seek(1);
        seek(0.25);
        expect(gun.shots).toBe(0);
        expect(gun.rounds.some((round) => round.id)).toBe(false);
        seek(0.45);
        expect(gun.direction).toEqual(shot);
        expect(gun.loaded).toBe(gun.spec.capacity - 1);
        const draw = combatPreview(rig, scale, `Draw & holster ${slot}`);
        draw.seek(0.5);
        expect(draw.gun.gripWeight).toBe(1);
        draw.seek(1);
        expect(draw.gun.state).toBe('holstered');
        const reload = combatPreview(rig, scale, `Reload ${slot}`);
        reload.seek(0.5);
        expect(reload.gun.state).toBe('reloading');
        reload.seek(1);
        expect(reload.gun.loaded).toBe(reload.gun.spec.capacity);
        const aim = combatPreview(rig, scale, `Aim ${slot}`);
        aim.seek(0.25);
        expect(aim.pose.pitch).toBeLessThan(0);
        aim.seek(0.75);
        expect(aim.pose.pitch).toBeGreaterThan(0);
      }
      const grenade = combatPreview(rig, scale, 'Throw grenade');
      grenade.seek(0.25);
      expect(grenade.gun.throws.ready).toBe('he');
      grenade.seek(0.55);
      expect(grenade.gun.throws.live).toBe(true);
      grenade.seek(0.25);
      expect(grenade.gun.throws.live).toBe(false);
    },
  );

  it('uses the real melee combo, charge and opponent reaction timing', () => {
    const combo = combatPreview('pilot', 1, 'Bite & scratch');
    combo.seek(0.3);
    expect(combo.gun.attack).toBe('bite');
    combo.seek(0.7);
    expect(combo.gun.attack).toBe('scratch');
    combo.seek(0.3);
    expect(combo.gun.attack).toBe('bite');
    const charge = combatPreview('pilot', 1, 'Charged bite');
    charge.seek(0.5);
    expect(charge.gun.charge).toBeGreaterThan(0.4);
    charge.seek(0.7);
    expect(charge.gun.attack).toBe('charged');
    const hit = combatPreview('latch', 1.04, 'Hit reaction');
    expect(hit.seek(0.42)).toBeCloseTo(0.04, 2);
    expect(hit.seek(0.2)).toBeLessThan(0);
    const strike = combatPreview('latch', 1.04, 'Melee strike');
    strike.seek(0.4);
    expect(strike.gun.swings).toBe(1);
  });
});
