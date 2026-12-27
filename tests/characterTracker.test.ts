import { describe, expect, it } from 'vitest';
import { productionAssets } from '@/features/assets/assetCatalogue';
import { movementPlan } from '../scripts/characterCoverage';

describe('Character tracker movement coverage', () => {
  it('distinguishes the cassowary from flying birds and plans reptile movement by species', () => {
    expect(movementPlan('birds', 'spur')).not.toContain('Fly');
    expect(movementPlan('birds', 'juniper')).toContain('Fly');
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
