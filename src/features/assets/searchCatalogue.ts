import { landingSites } from '@/engine/realms/landingLab';
import { sites } from '@/engine/realms/structureSites';
import {
  assemblyKey,
  kitKey,
  padKey,
  siteKey,
  structureMetadata,
} from '@/features/structures/structureUsage';
import { productionAsset } from './assetCatalogue';
import { crewMetadata } from './crewMetadata';
import { modelGroup, productionMetadata } from './productionUsage';
import {
  type AssetIdentity,
  type AssetTarget,
  actorKey,
  type Category,
  categories,
  familyId,
  type Installation,
  inspection,
  matches,
  modelKey,
  registerAsset,
  type Usage,
  type UsageIndex,
  type UsageKind,
  uses,
} from './usage';

const groups = {
  Spacecraft: ['Single-seat', 'Multi-seat', 'Capital'],
  'Weapons & Equipment': ['Equipment', 'Wardrobe', 'Suits'],
  Architecture: ['Buildings', 'Kits', 'Variants', 'Parts', 'Assemblies', 'Sources'],
  'Stations & Facilities': ['Stations', 'Space Stations', 'Environments', 'Landing Spots', 'Areas'],
  'Nature & Environment': ['Environment'],
  'Characters & Interiors': [
    'Characters',
    'Families',
    'Rigs',
    'Wardrobe',
    'Suits',
    'Animations',
    'Walking Scenarios',
  ],
} satisfies Record<string, UsageKind[]>;

export type CatalogueFilter = Category | keyof typeof groups | 'All assets';
export const catalogueFilters: CatalogueFilter[] = [
  'All assets',
  'Production models',
  'Spacecraft',
  'Characters & Interiors',
  'Weapons & Equipment',
  'Architecture',
  'Interiors',
  'Furniture & Props',
  'Stations & Facilities',
  'Nature & Environment',
  ...categories,
];

function isGroup(filter: CatalogueFilter): filter is keyof typeof groups {
  return Object.hasOwn(groups, filter);
}

function inFilter(item: AssetIdentity, filter: CatalogueFilter) {
  if (filter === 'All assets') return true;
  if (filter === 'Animations' && item.kind === 'Model clips') return true;
  if (isGroup(filter)) {
    const kinds: readonly UsageKind[] = groups[filter];
    return kinds.includes(item.kind);
  }
  return matches(item, filter);
}

export type AssetRecord = AssetIdentity & {
  aliases: string[];
  parent: string | undefined;
  related: Set<string>;
  targets: AssetTarget[];
  usage: Usage | undefined;
};

export type InstalledAsset = {
  source: string;
  location: Installation;
};
export const installationKey = (place: Pick<Installation, 'site' | 'id'>) =>
  `installed/${place.site}/${place.id}`;

export function catalogueMetadata() {
  const identities = new Map<string, AssetIdentity>();
  const add = registerAsset(identities, (identity) => identity);
  crewMetadata(add);
  productionMetadata(add);
  structureMetadata(add);
  return identities;
}

function record(item: AssetIdentity, usage?: Usage): AssetRecord {
  const { key, kind, label, kit, production, scenario } = item;
  const target = inspection(item);
  const stage = target?.type === 'stage' ? target : item.stage;
  const aliases = new Set([key, kind, label]);
  const targets: AssetTarget[] = [];
  let parent: string | undefined;
  for (const filter of catalogueFilters)
    if (filter !== 'All assets' && inFilter(item, filter)) aliases.add(filter);

  if (scenario) {
    targets.push(scenario.target);
    aliases.add('Characters & Walking');
  } else {
    if (production) {
      targets.push(production);
      const model = productionAsset(production.id);
      if (production.clip) parent = modelKey(model);
      else {
        aliases.add('3D Models');
        aliases.add('Asset Lab');
        aliases.add('asset-lab');
        aliases.add(model.role);
        aliases.add(modelGroup(model).detail);
        if (kind === 'Capital') aliases.add('Capital Ships');
      }
    }
    if (target && target !== production) targets.push(target);
  }
  if (stage || scenario) aliases.add('character-lab');
  if (stage) {
    aliases.add(stage.family);
    if (kind === 'Characters') parent = familyId(stage.family);
    if (kind === 'Rigs' || stage.fitting || stage.suit) parent = actorKey(stage.actor);
  }
  if (kit || item.assembly || key.startsWith('site/') || key.startsWith('pad/')) {
    aliases.add('Structure Lab');
    aliases.add('structure-lab');
  }
  if (kit) {
    aliases.add(`Kit ${kit.id}`);
    if (kind === 'Variants') parent = kitKey(kit.id);
    if (kit.part) parent = kitKey(kit.id, kit.variant);
  }
  if (key.startsWith('pad/') || key.startsWith('site/')) {
    const [scope, id, port] = key.split('/');
    const site = landingSites.find((s) => s.id === id);
    if (!site) throw Error(`Unknown location ${key}`);
    aliases.add(site.system.name);
    aliases.add(site.station.id);
    if (site.station.parentId) aliases.add(site.station.parentId);
    if (scope === 'pad') {
      const spot = port || site.station.ports[0]?.id;
      if (spot) targets.push({ type: 'pad', site, port: spot });
      if (port) parent = padKey(site.id);
      else if (sites.some((s) => s.id === id)) parent = siteKey(site.id);
    } else {
      if (kind === 'Areas') parent = siteKey(site.id);
      targets.push({ type: 'site', site, scope: key.slice(siteKey(site.id, '').length) });
    }
  }
  for (const name of usage?.assignments ?? []) aliases.add(name);
  for (const role of usage?.scenario?.roles ?? []) aliases.add(role.name);
  return {
    ...item,
    ...(stage && { stage }),
    parent,
    aliases: [...aliases],
    related: new Set(),
    targets,
    usage,
  };
}

// Survey-only districts and sources arrive with the worker. Keep each installation
// once, even though its placement is also counted in several aggregate rows.
export function buildCatalogue(metadata: ReadonlyMap<string, AssetIdentity>, index?: UsageIndex) {
  const records = new Map<string, AssetRecord>();
  const installations = new Map<string, InstalledAsset>();
  for (const [key, identity] of metadata) records.set(key, record(identity, index?.get(key)));
  if (index)
    for (const [key, row] of index) if (!records.has(key)) records.set(key, record(row, row));

  function relate(item: AssetRecord, key: string) {
    const other = records.get(key);
    if (!other || item === other) return;
    item.related.add(key);
    other.related.add(item.key);
  }
  for (const item of records.values()) {
    if (item.parent) {
      relate(item, item.parent);
      const parent = records.get(item.parent);
      if (parent) item.aliases.push(parent.label);
    }
    const row = item.usage;
    if (!row) continue;
    for (const ref of row.references) relate(item, assemblyKey(ref.assembly));
    for (const role of row.scenario?.roles ?? []) relate(item, role.key);
    const locations = new Set<string>();
    for (const place of row.placements) {
      locations.add(place.site);
      if (item.kind !== 'Parts' && item.kind !== 'Sources') continue;
      const key = installationKey(place);
      if (installations.has(key)) throw Error(`Duplicate installation ${key}`);
      installations.set(key, { source: item.key, location: place });
      item.aliases.push(place.id);
      if (place.modelId) relate(item, modelKey(productionAsset(place.modelId)));
    }
    for (const id of locations) {
      const site = records.get(siteKey(id));
      if (!site) continue;
      item.aliases.push(site.label, id);
      relate(item, site.key);
    }
  }
  return { records, installations };
}

export const catalogueOrders = [
  'Name',
  'Most used',
  'Least used',
  'Locations',
  'Lab uses',
] as const;
export type CatalogueOrder = (typeof catalogueOrders)[number];

const byName = new Intl.Collator('en', { numeric: true });
export function matchesAliases(terms: readonly string[], aliases: readonly string[]) {
  return terms.every((term) => aliases.some((s) => s.toLowerCase().includes(term)));
}

export function searchCatalogue(
  records: ReadonlyMap<string, AssetRecord>,
  filter: CatalogueFilter,
  query: string,
  order: CatalogueOrder = 'Name',
  unused = false,
) {
  const text = query.toLowerCase().trim();
  const kit = /\bkit\s*#?(\d{1,2})\b/.exec(text);
  const number = kit?.[1]?.padStart(2, '0');
  const terms = (kit ? text.replace(kit[0], '') : text).split(/\s+/).filter(Boolean);
  const all = [...records.values()].filter((item) => inFilter(item, filter));
  const rows = all.filter((item) => {
    if (number && item.kit?.id !== number) return false;
    if (unused && (!item.usage || uses(item.usage))) return false;
    return matchesAliases(terms, item.aliases);
  });
  rows.sort((a, b) => {
    const x = a.usage,
      y = b.usage;
    if (order !== 'Name' && (!x || !y) && x !== y) return x ? -1 : 1;
    if (x && y && order !== 'Name') {
      const delta =
        order === 'Lab uses'
          ? y.indirect - x.indirect
          : order === 'Locations'
            ? y.locations - x.locations
            : order === 'Least used'
              ? uses(x) - uses(y)
              : uses(y) - uses(x);
      if (delta) return delta;
    }
    return byName.compare(a.label, b.label) || byName.compare(a.key, b.key);
  });
  return { all, rows };
}
