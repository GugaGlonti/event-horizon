import { lineups } from '@/features/characters/characterLineups';
import { isActor } from '@/features/characters/motionStudy';
import { structureResults } from '@/features/structures/structureResults';
import { productionAsset } from './assetCatalogue';
import { modelGroup } from './productionUsage';
import type { AssetRecord } from './searchCatalogue';
import { productionCategories, type StageTarget } from './usage';

// Project the joined identities in authored order. Survey completion can add aliases and
// counts, but cannot supply another actor, change the lineup or redirect a clip.
export function inspectorResults(records: ReadonlyMap<string, AssetRecord>) {
  const rows = [...records.values()];
  const models = rows.flatMap(({ production, label, key, aliases }) => {
    if (!production || production.clip) return [];
    const { id } = production;
    return [{ id, name: label, usage: key, aliases, ...modelGroup(productionAsset(id)) }];
  });
  const groups = (Object.keys(productionCategories) as (keyof typeof productionCategories)[]).map(
    (category) => ({
      category,
      label: productionCategories[category],
      items: models.filter((item) => item.category === category),
    }),
  );
  function stageRows(kind: AssetRecord['kind']) {
    return rows.flatMap(({ kind: type, stage, key, label, aliases }) => {
      if (type !== kind || !stage) return [];
      const detail = lineups[stage.family].label;
      return [{ id: key, name: label, usage: key, aliases, detail, stage }];
    });
  }
  const members = (kind: 'Characters' | 'Rigs') =>
    stageRows(kind).map((row) => ({
      ...row,
      id: row.stage.actor,
      group: `${row.detail}s`,
    }));
  const actors = members('Characters');
  const scenarios = rows.flatMap(({ scenario, key, label, aliases }) => {
    if (!scenario) return [];
    const { target } = scenario;
    const id =
      target.type === 'visit' ? target.id : target.type === 'stage' ? target.course : undefined;
    return id ? [{ id, name: label, detail: 'Start', usage: key, aliases }] : [];
  });
  const clips = new Map<
    string,
    { name: string; usage: string; aliases: string[]; stage?: StageTarget }[]
  >();
  for (const { production, key, aliases, stage } of rows) {
    if (!production?.clip) continue;
    const list = clips.get(production.id) ?? [];
    list.push({ name: production.clip, usage: key, aliases, ...(stage && { stage }) });
    clips.set(production.id, list);
  }
  return {
    structures: structureResults(records),
    models,
    groups,
    actors,
    clips,
    scenarios,
    review: actors.filter((row) => isActor(row.id)),
    rigs: members('Rigs'),
    suits: stageRows('Suits').map((row) => ({ ...row, detail: 'Surface gear' })),
    fittings: stageRows('Wardrobe').flatMap((row) => {
      const fitting = row.stage.fitting;
      return fitting ? [{ ...row, name: fitting.value, detail: fitting.field, fitting }] : [];
    }),
  };
}
