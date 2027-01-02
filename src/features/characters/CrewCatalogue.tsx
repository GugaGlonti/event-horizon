import type { AssetEntry } from '@/engine/assets/assetManifest';
import type { Appearance } from '@/engine/characters/appearance';
import type { SuitId } from '@/engine/characters/surfacePilot';
import { ProductionPreview } from '@/features/assets/AssetPreview';
import { courses } from '@/features/assets/crewMetadata';
import { useUsage } from '@/features/assets/UsagePanel';
import { type StageTarget, suitKey } from '@/features/assets/usage';
import { CatalogueList } from '@/features/structures/LabCatalogue';
import { crew } from './characterLineups';
import { combatAction, stageOptions } from './combatPlayback';
import { originalMotion } from './motionStudy';

export const crewTabs = [
  'Characters',
  'Rigs',
  'Animations',
  'Wardrobe',
  'Equipment',
  'Walking Scenarios',
] as const;
export type CrewTab = (typeof crewTabs)[number];

export function CrewCatalogue({
  tab,
  actor,
  clip,
  selectClip,
  inspect,
  start,
  look,
  suit,
}: {
  tab: CrewTab;
  actor: AssetEntry;
  clip: string;
  selectClip: (name: string) => void;
  inspect: (target: StageTarget) => void;
  start: (id: string) => void;
  look: Appearance;
  suit: SuitId;
}) {
  const { results, searches } = useUsage();
  const common = {
    label: tab,
    search: `Search ${tab.toLowerCase()}`,
    pictures: true,
    memory: searches,
  };
  if (tab === 'Animations') {
    // Stage-only actions have no production clip. Procedural gaits use their source's counter.
    const clips = results.clips.get(actor.id);
    const entries = stageOptions(actor).map((name) => {
      const combat = combatAction(actor.id, name);
      const source = !combat && clips?.find((c) => c.name === originalMotion(name));
      return {
        id: name,
        name,
        detail: combat ? `Combat · ${actor.name}` : actor.name,
        ...(source && { usage: source.usage, aliases: source.aliases }),
      };
    });
    return <CatalogueList {...common} entries={entries} value={clip} select={selectClip} />;
  }
  if (tab === 'Walking Scenarios')
    return (
      <CatalogueList
        {...common}
        entries={results.scenarios.filter(
          (row) => crew.includes(actor) || !courses.some((course) => course.id === row.id),
        )}
        value=""
        select={start}
      />
    );
  const entries =
    tab === 'Wardrobe'
      ? results.fittings.map((row) => ({
          ...row,
          detail: row.detail + (look[row.fitting.field] === row.fitting.value ? ' · fitted' : ''),
        }))
      : tab === 'Equipment'
        ? results.suits
        : (tab === 'Rigs' ? results.rigs : results.actors).map((row) => ({
            ...row,
            marker: <ProductionPreview id={row.id} />,
          }));
  return (
    <CatalogueList
      {...common}
      entries={entries}
      value={tab === 'Wardrobe' ? '' : tab === 'Equipment' ? suitKey(suit) : actor.id}
      select={(id) => {
        const row = entries.find((item) => item.id === id);
        if (row) inspect(row.stage);
      }}
    />
  );
}
