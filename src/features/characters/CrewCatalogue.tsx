import type { AssetEntry } from '@/engine/assets/assetManifest';
import { type Appearance, options } from '@/engine/characters/appearance';
import { type SuitId, suitIds, suits } from '@/engine/characters/surfacePilot';
import { characterStarts } from '@/engine/realms/characterLab';
import { movingCourse, sealedChamber, walkingCourse } from '@/engine/realms/walkingCourse';
import { ProductionPreview } from '@/features/assets/AssetPreview';
import {
  actorKey,
  clipKey,
  type Fitting,
  fittingKey,
  type StageTarget,
  scenarioKey,
  suitKey,
} from '@/features/assets/usage';
import { CatalogueList } from '@/features/structures/LabCatalogue';
import { families, lineups } from './characterLineups';
import { originalMotion, stageMotions } from './motionStudy';

export const crewTabs = [
  'Characters',
  'Animations',
  'Wardrobe',
  'Equipment',
  'Walking Scenarios',
] as const;
export type CrewTab = (typeof crewTabs)[number];
const roster = families.flatMap((family) =>
  lineups[family].pages.flat().map((model) => ({
    id: model.id,
    name: model.name,
    detail: lineups[family].label,
    usage: actorKey(model.id),
    family,
    marker: <ProductionPreview id={model.id} />,
  })),
);
const gear = suitIds.map((id) => ({
  id: suitKey(id),
  suit: id,
  name: suits[id].name,
  detail: 'Surface gear',
  usage: suitKey(id),
}));
const fittings = (Object.keys(options) as Fitting[]).flatMap((field) =>
  options[field].map((value) => ({
    id: fittingKey(field, value),
    name: value,
    detail: field,
    usage: fittingKey(field, value),
    field,
    value,
  })),
);
const scenarios = [
  { id: walkingCourse.id, name: 'Collision course' },
  { id: movingCourse.id, name: 'Moving station' },
  { id: sealedChamber.id, name: 'Sealed chamber' },
  ...characterStarts,
].map(({ id, name }) => ({ id, name, usage: scenarioKey(id), detail: 'Start' }));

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
  const common = { label: tab, search: `Search ${tab.toLowerCase()}`, pictures: true };
  if (tab === 'Characters')
    return (
      <CatalogueList
        {...common}
        entries={roster}
        value={actor.id}
        select={(id) => {
          const member = roster.find((m) => m.id === id);
          if (member) inspect({ type: 'stage', family: member.family, actor: id });
        }}
      />
    );
  if (tab === 'Animations')
    return (
      <CatalogueList
        {...common}
        entries={stageMotions(actor).map((name) => ({
          id: name,
          name,
          detail: actor.name,
          usage: clipKey(actor.id, originalMotion(name)),
        }))}
        value={clip}
        select={selectClip}
      />
    );
  if (tab === 'Walking Scenarios')
    return <CatalogueList {...common} entries={scenarios} value="" select={start} />;
  if (tab === 'Wardrobe')
    return (
      <CatalogueList
        {...common}
        entries={[
          ...fittings.map((f) => ({
            ...f,
            detail: f.field + (look[f.field] === f.value ? ' · fitted' : ''),
          })),
        ]}
        value=""
        select={(key) => {
          const fitting = fittings.find((f) => f.id === key);
          const pilot = { type: 'stage', family: 'dogs', actor: 'crew-pilot' } as const;

          if (fitting) inspect({ ...pilot, fitting });
        }}
      />
    );
  return (
    <CatalogueList
      {...common}
      entries={gear}
      value={suitKey(suit)}
      select={(key) => {
        const item = gear.find((g) => g.id === key);
        if (item) inspect({ type: 'stage', family: 'dogs', actor: 'crew-pilot', suit: item.suit });
      }}
    />
  );
}
