import { describe, expect, it } from 'vitest';
import { characterStarts } from '@/engine/realms/characterLab';
import { productionAssets } from '@/features/assets/assetCatalogue';
import { courses } from '@/features/assets/crewMetadata';
import { inspectorResults } from '@/features/assets/inspectorResults';
import { modelGroup } from '@/features/assets/productionUsage';
import {
  buildCatalogue,
  catalogueMetadata,
  matchesAliases,
} from '@/features/assets/searchCatalogue';
import { actorKey, clipKey, modelKey, rigKey } from '@/features/assets/usage';
import { lineups } from '@/features/characters/characterLineups';
import { stageOptions } from '@/features/characters/combatPlayback';
import { motionActors, originalMotion, studyMotions } from '@/features/characters/motionStudy';

const { records } = buildCatalogue(catalogueMetadata());
const results = inspectorResults(records);
describe('Shared inspector results', () => {
  it('uses the joined owner and category for every model and embedded clip', () => {
    expect(results.models).toHaveLength(productionAssets.length);
    expect(results.groups.flatMap((group) => group.items.map((item) => item.id)).sort()).toEqual(
      productionAssets.map((entry) => entry.id).sort(),
    );
    for (const entry of productionAssets) {
      const group = results.groups.find((g) => g.category === modelGroup(entry).category);
      const model = group?.items.find((item) => item.id === entry.id);
      expect(model?.usage).toBe(modelKey(entry));
      expect(model?.aliases).toBe(records.get(modelKey(entry))?.aliases);
      const clips = results.clips.get(entry.id) ?? [];
      expect(clips.map((c) => c.name)).toEqual(entry.animations.map((c) => c.name));
      for (const clip of clips) {
        expect(clip.usage).toBe(clipKey(entry.id, clip.name));
        expect(records.get(clip.usage)?.parent).toBe(modelKey(entry));
        if (entry.category === 'character') {
          expect(clip.stage?.actor).toBe(entry.id);
          expect(clip.stage?.clip).toBe(clip.name);
        } else expect(clip.stage).toBeUndefined();
      }
    }
    expect(results.groups.find((g) => g.category === 'multi-seat')?.items.map((r) => r.id)).toEqual(
      ['foundry-tern'],
    );
  });
  it('keeps lineup order and binds every rig and motion to its own actor', () => {
    const roster = Object.values(lineups).flatMap((f) => f.pages.flat());
    const ids = roster.map((actor) => actor.id);
    expect(results.actors.map((a) => a.id)).toEqual(ids);
    expect(results.rigs.map((r) => r.id)).toEqual(ids);
    expect(results.review.map((a) => a.id).sort()).toEqual([...motionActors].sort());
    expect(results.review.filter((a) => a.id === 'crew-pilot')).toHaveLength(1);
    expect(results.review.filter((a) => a.id !== 'crew-pilot')).toHaveLength(98);
    for (const id of motionActors) {
      const rig = results.rigs.find((r) => r.id === id);
      expect(rig?.usage).toBe(rigKey(id));
      expect(rig?.stage).toMatchObject({ actor: id, rig: true });
      expect(records.get(rigKey(id))?.parent).toBe(actorKey(id));
      const actor = roster.find((m) => m.id === id);
      if (!actor) throw Error(id);
      const available = stageOptions(actor);
      for (const name of studyMotions(id)) {
        expect(available).toContain(name);
        expect(records.get(clipKey(id, originalMotion(name)))?.stage?.actor).toBe(id);
      }
    }
  });
  it('shares search terms and keeps fitting, suit and course targets distinct', () => {
    for (const list of [results.actors, results.models]) {
      expect(
        list
          .filter((item) => matchesAliases(['crew-pip', 'dog'], item.aliases))
          .map((item) => item.id),
      ).toEqual(['crew-pip']);
    }
    expect(results.scenarios.map((s) => s.id)).toEqual(
      [...courses, ...characterStarts].map((s) => s.id),
    );
    for (const row of results.fittings)
      expect(row.stage).toMatchObject({ actor: 'crew-pilot', fitting: row.fitting });
    for (const row of results.suits) expect(row.stage.actor).toBe('crew-pilot');
  });
});
