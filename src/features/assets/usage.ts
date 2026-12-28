import type { AssetEntry } from '@/engine/assets/assetManifest';
import type { options } from '@/engine/characters/appearance';
import type { SuitId } from '@/engine/characters/surfacePilot';
import type { Family } from '@/features/characters/characterLineups';
import type { UsageTarget } from '@/features/structures/structureUsage';

export const characterKinds = [
  'Characters',
  'Families',
  'Rigs',
  'Animations',
  'Wardrobe',
  'Suits',
] as const;
export type Fitting = keyof typeof options;
export type StageTarget = {
  type: 'stage';
  family: Family;
  actor: string;
  clip?: string;
  course?: string;
  view?: 'Cockpit';
  fitting?: { field: Fitting; value: string };
  suit?: SuitId;
};
export const productionCategories = {
  spacecraft: 'Spacecraft',
  capital: 'Capital Ships',
  equipment: 'Equipment',
  building: 'Buildings',
  station: 'Stations',
  environment: 'Environment',
  character: 'Characters',
} as const satisfies Record<AssetEntry['category'], string>;
export const productionKinds = [
  'Spacecraft',
  'Capital Ships',
  'Equipment',
  'Buildings',
  'Stations',
  'Environment',
  'Model clips',
] as const;
export type ProductionTarget = { type: 'production'; id: string; clip?: string };
export type AssetTarget =
  | ProductionTarget
  | UsageTarget
  | StageTarget
  | { type: 'visit'; id: string };
export type UsageKind =
  | (typeof characterKinds)[number]
  | (typeof productionKinds)[number]
  | 'Walking Scenarios'
  | 'Kits'
  | 'Variants'
  | 'Parts'
  | 'Assemblies'
  | 'Cities'
  | 'Space Stations'
  | 'Areas'
  | 'Environments'
  | 'Landing Spots'
  | 'Sources';
export type Installation = {
  site: string;
  id: string;
  label: string;
  port?: string;
  modelId?: string;
  count: number;
};
export type Reference = { assembly: string; section: number; count: number };
export type Usage = {
  key: string;
  kind: UsageKind;
  label: string;
  kit?: { id: string; variant: number; part?: string };
  assembly?: string;
  stage?: StageTarget;
  production?: ProductionTarget;
  assignments?: string[];
  examples?: { name: string; target: AssetTarget }[];
  scenario?: { target: AssetTarget; roles: { key: string; name: string }[] };
  members?: string[];
  direct: number;
  locations: number;
  indirect: number;
  placements: Installation[];
  references: Reference[];
};
export type UsageIndex = Map<string, Usage>;
export const total = (rows: readonly { count: number }[]) => rows.reduce((n, r) => n + r.count, 0);

export const scenarioKey = (id: string) => `scenario/${id}`;
export const actorKey = (id: string) => `actor/${id}`;
export const modelKey = ({ id, category }: Pick<AssetEntry, 'id' | 'category'>) =>
  category === 'character' ? actorKey(id) : `model/${id}`;
export const rigKey = (id: string) => `rig/${id}`;
export const familyId = (id: string) => `family/${id}`;
export const clipKey = (id: string, clip: string) => `clip/${id}/${clip}`;
export const fittingKey = (field: Fitting, value: string) => `look/${field}/${value}`;
export const suitKey = (id: SuitId) => `suit/${id}`;
export const uses = (r: Usage) => r.direct + (r.assignments?.length ?? 0);
export const unit = (r: Usage) =>
  r.assembly ? 'shared placements' : r.stage || r.production ? 'uses' : 'placements';
export const interiorKits = ['01', '02', '03', '05', '06', '07', '11', '12', '14', '17', '24'];
export const propKits = [...interiorKits, '13', '15', '25'];
export const categories = [
  'Kits',
  'Variants',
  'Parts',
  'Assemblies',
  'Cities',
  'Space Stations',
  'Areas',
  'Environments',
  'Landing Spots',
  'Sources',
  ...characterKinds,
  ...productionKinds,
  'Walking Scenarios',
] as const satisfies readonly UsageKind[];
export type Category = UsageKind | 'Production models' | 'Interiors' | 'Furniture & Props';
export function matchesSearch(row: Usage, term: string) {
  return (
    !term ||
    row.label.toLowerCase().includes(term) ||
    !!row.production?.id.toLowerCase().includes(term)
  );
}
export function matches(row: Usage, kind: Category) {
  if (kind === 'Production models') return !!row.production && !row.production.clip;
  if (kind === 'Interiors')
    return row.kind === 'Variants' && !!row.kit && interiorKits.includes(row.kit.id);
  if (kind === 'Furniture & Props')
    return row.kind === 'Parts' && !!row.kit && propKits.includes(row.kit.id);
  return row.kind === kind;
}

export function inspection(row: Usage, category?: Category): AssetTarget | undefined {
  if (category === 'Production models') return row.production;
  if (row.kit && (category === 'Interiors' || category === 'Furniture & Props'))
    return { type: 'kit', ...row.kit, catalogue: category };
  if (row.stage) return row.stage;
  if (row.production) return row.production;
  if (row.kit) return { type: 'kit', ...row.kit };
  if (row.assembly) return { type: 'assembly', id: row.assembly, section: 0 };
  return undefined;
}
