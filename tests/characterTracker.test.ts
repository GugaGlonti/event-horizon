import { describe, expect, it } from 'vitest';
import { faces, roster } from '@/engine/fleet/career';
import { productionAssets } from '@/features/assets/assetCatalogue';
import { movementPlan } from '../scripts/characterCoverage';

describe('Character catalogue', () => {
  it('offers 16 distinct named portraits per faction, separate from the flight pilot', () => {
    const factions = ['dogs', 'felines', 'primates', 'bears', 'birds', 'reptiles'];
    expect(faces).toHaveLength(16 * factions.length);
    expect(new Set(faces.map((id) => roster[id].name)).size).toBe(faces.length);
    for (const faction of factions) {
      const members = faces.filter((id) => roster[id].folder === `${faction}/${id}`);
      expect(members, faction).toHaveLength(16);
      expect(new Set(members.map((id) => roster[id].disposition))).toEqual(
        new Set(['friendly', 'serious', 'ruffian', 'villainous']),
      );
    }
    expect(faces).not.toContain('pilot');
  });
});

describe('Character tracker movement coverage', () => {
  it('distinguishes flightless birds and plans reptile movement by species', () => {
    expect(movementPlan('birds', 'spur')).not.toContain('Fly');
    expect(movementPlan('birds', 'sounder')).not.toContain('Fly');
    expect(movementPlan('birds', 'sounder')).toContain('Swim');
    expect(movementPlan('birds', 'plummet')).toEqual(expect.arrayContaining(['Fly', 'Dive']));
    expect(movementPlan('birds', 'juniper')).toContain('Fly');
    expect(movementPlan('reptiles', 'cowl')).not.toContain('Walk');
    expect(movementPlan('reptiles', 'torque')).toEqual(
      expect.arrayContaining(['Slither', 'Climb']),
    );
    expect(movementPlan('reptiles', 'knurl')).not.toContain('Swim');
    expect(movementPlan('reptiles', 'glint')).toContain('Climb');
    expect(movementPlan('reptiles', 'silt')).toContain('Swim');
    expect(movementPlan('reptiles', 'bastion')).not.toContain('Jump');
  });

  it('covers the shipped dog and bear sets without double-counting any clip', () => {
    for (const id of ['pilot', 'pip', 'socket', 'north', 'hearth']) {
      const asset = productionAssets.find((a) => a.id === `crew-${id}`);
      const plan = movementPlan(['hearth', 'north'].includes(id) ? 'bears' : 'dogs', id);
      expect(new Set(plan).size).toBe(plan.length);
      expect(plan).toEqual(
        expect.arrayContaining(asset?.animations.map((a) => a.name) ?? ['missing']),
      );
    }
  });
});
