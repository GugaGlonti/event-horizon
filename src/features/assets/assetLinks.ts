import {
  createContext,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { SuitId } from '@/engine/characters/surfacePilot';
import type { ShipModelId } from '@/engine/fleet/definitions';
import type { View } from '@/features/characters/CharacterStage';
import type { CrewTab } from '@/features/characters/CrewCatalogue';
import type { AssetTab } from '@/features/realms/launchDestinations';
import { type LinkFields, testParams } from '@/features/realms/testLinks';
import type { Category as Architecture } from '@/features/structures/LabTabs';
import {
  assemblyKey,
  kitKey,
  padKey,
  siteKey,
  type UsageTarget,
} from '@/features/structures/structureUsage';
import type { Ranking } from './assetStatistics';
import {
  type CatalogueFilter,
  type CatalogueOrder,
  catalogueFilters,
  catalogueOrders,
} from './searchCatalogue';
import {
  type AssetIdentity,
  actorKey,
  type Category,
  clipKey,
  rigKey,
  scenarioKey,
  suitKey,
} from './usage';

export type BrowserSelection = {
  key: string;
  kind: CatalogueFilter;
  order: CatalogueOrder;
  query: string;
  unused: boolean;
};

export type ResultPosition = { scroll: number; focus: boolean };
export type Inspector = Exclude<AssetTab, 'all'>;
type Optional<T> = { [K in keyof T]?: T[K] | undefined };
type ToolOptions = {
  characters: { actor: string | undefined; mode: View | 'compare' } & Optional<{
    clip: string;
    course: string;
    category: CrewTab;
    lineup: 'all';
    suit: SuitId;
    light: string;
  }>;
  models: { asset: string; mode: 'Showroom' | 'Materials' | 'Stress' | 'LOD' } & Optional<{
    clip: string;
    light: string;
    material: string;
    lod: number;
    count: number;
  }>;
  architecture: { category: Architecture; asset: string } & Optional<{
    variant: number;
    part: string | null;
    section: number;
    style: string;
    mode: string;
    scope: string;
    highlight: string;
    light: string;
    visibility: string;
    layer: string;
    bookmark: string | number;
    port: string;
    hull: ShipModelId;
  }>;
  statistics: { section: string; category: Category; order: Ranking } & Optional<{
    statsQuery: string;
    bySystem: 1;
  }>;
};
export type Inspection = {
  [K in Inspector]: { tab: K; options: ToolOptions[K] };
}[Inspector];

export function option<T extends string>(choices: readonly T[], value: string | null) {
  return choices.find((item) => item === value);
}

export function indexIn(items: readonly unknown[], raw: string | null) {
  const index = Number(raw);
  return Number.isInteger(index) && index >= 0 && index < items.length ? index : 0;
}

export function readBrowser(
  params: URLSearchParams,
  key: string,
  kind: CatalogueFilter = 'All assets',
): BrowserSelection {
  const filter = option(catalogueFilters, params.get('assetFilter')) ?? kind;
  const order = option(catalogueOrders, params.get('assetOrder')) ?? 'Name';
  return {
    key,
    kind: filter,
    order: filter === 'Assemblies' && order === 'Lab uses' ? 'Name' : order,
    query: params.get('assetQuery') ?? '',
    unused: params.get('assetUnused') === '1',
  };
}

export function libraryFields(
  view: Inspection | null,
  home: BrowserSelection,
  modal: BrowserSelection | null,
): LinkFields {
  const selection = modal ?? (!view ? home : null);
  return {
    realm: 'assets',
    ...(view ? { tab: view.tab, ...view.options } : { item: home.key }),
    usage: modal?.key,
    assetQuery: selection?.query,
    assetFilter: selection && selection.kind !== 'All assets' ? selection.kind : undefined,
    assetOrder: selection && selection.order !== 'Name' ? selection.order : undefined,
    assetUnused: selection?.unused ? 1 : undefined,
  };
}

// Only copy owned fields into in-memory return links. Never copy diagnostics or session state.
export function assetParams(fields: LinkFields) {
  return testParams(fields);
}

export function correction(params: URLSearchParams, canonical: URLSearchParams) {
  for (const [field, input] of params) {
    if (!input || input === canonical.get(field)) continue;
    if (
      [
        'asset',
        'actor',
        'clip',
        'course',
        'port',
        'scope',
        'highlight',
        'bookmark',
        'part',
        'category',
        'variant',
        'mode',
        'layer',
        'hull',
        'section',
        'order',
        'assetFilter',
        'assetOrder',
      ].includes(field)
    ) {
      if (field === 'category' && ['Spacecraft', 'Capital Ships'].includes(input)) continue;
      return `Unavailable ${field} “${input}”. Showing a supported selection.`;
    }
    if (
      ['count', 'lod', 'light', 'style', 'visibility', 'suit', 'material', 'lineup'].includes(
        field,
      ) &&
      !['Day', 'Daylight', 'Studio', 'Hangar', 'Signature', 'In Context', 'flight', 'pbr'].includes(
        input,
      )
    )
      return `Unavailable ${field} “${input}”. Using the default.`;
  }
  return '';
}

export function inspectionKey(view: Inspection, metadata: ReadonlyMap<string, AssetIdentity>) {
  const { tab, options: o } = view;
  if (tab === 'statistics') return '';
  if (tab === 'architecture') return o.highlight ?? owner(view) ?? '';
  if (tab === 'characters' && o.course) return scenarioKey(o.course);
  if (tab === 'characters' && o.category === 'Rigs' && o.actor) return rigKey(o.actor);
  if (tab === 'characters' && o.category === 'Equipment') return suitKey(o.suit ?? 'flight');
  const id = tab === 'characters' ? (o.actor ?? '') : o.asset;
  if (o.clip && metadata.has(clipKey(id, o.clip))) return clipKey(id, o.clip);
  return metadata.has(actorKey(id)) ? actorKey(id) : `model/${id}`;
}

export function owner(view: Inspection) {
  switch (view.tab) {
    case 'characters':
      return view.options.actor;
    case 'models':
      return view.options.asset;
    case 'architecture': {
      const o = view.options;
      if (o.category === 'Landing Spots') return padKey(o.asset, o.port);
      if (o.category === 'Cities' || o.category === 'Space Stations')
        return siteKey(o.asset, o.scope);
      if (o.category === 'Assemblies') return assemblyKey(o.asset);
      return kitKey(o.asset, o.variant, o.part ?? undefined);
    }
    case 'statistics':
      return undefined;
  }
}

export function structureOwner(target: UsageTarget) {
  switch (target.type) {
    case 'kit':
      return kitKey(target.id, target.variant, target.part);
    case 'assembly':
      return assemblyKey(target.id);
    case 'site':
      return siteKey(target.site.id, target.scope);
    case 'pad':
      return padKey(target.site.id, target.port);
  }
}

// Resolve an explicit action before mounting a scene. Only resume settings from
// the same variant, part, area or berth. A usage highlight has its own framing.
export function structureOptions(
  target: UsageTarget,
  last?: Inspection,
): ToolOptions['architecture'] {
  const saved =
    last?.tab === 'architecture' && owner(last) === structureOwner(target)
      ? last.options
      : undefined;
  switch (target.type) {
    case 'kit':
      return {
        category: target.catalogue ?? 'Kits',
        asset: target.id,
        variant: target.variant,
        part: target.part,
        mode: target.walk ? 'Walkthrough' : saved?.mode === 'Assembled' ? 'Assembled' : 'Exploded',
        style: saved?.style,
        light: saved?.light,
      };
    case 'assembly':
      return {
        ...saved,
        category: 'Assemblies',
        asset: target.id,
        mode: 'Layout',
        section: target.section,
      };
    case 'pad':
      return {
        ...saved,
        category: 'Landing Spots',
        asset: target.site.id,
        port: target.port,
        mode: 'Inspect',
      };
    case 'site':
      return {
        ...(!target.highlight && !saved?.highlight && !saved?.layer ? saved : undefined),
        category: target.site.category,
        asset: target.site.id,
        scope: target.scope ?? 'all',
        highlight: target.highlight,
      };
  }
}

// A stage action can be procedural. Never project it onto an unrelated embedded clip.
export function switchActor(
  view: Inspection,
  tab: Inspector,
  saved: Inspection | undefined,
  metadata: ReadonlyMap<string, AssetIdentity>,
) {
  const id = owner(view);
  if (
    !id ||
    !metadata.get(actorKey(id))?.stage ||
    (tab !== 'characters' && tab !== 'models') ||
    view.tab === tab
  )
    return;
  const from = view.tab === 'characters' || view.tab === 'models' ? view.options.clip : undefined;
  const clip = from && metadata.has(clipKey(id, from)) ? from : undefined;
  const fields: LinkFields = tab === 'models' ? { asset: id } : { actor: id, mode: 'Profile' };
  if (saved && saved.tab === tab && owner(saved) === id) {
    Object.assign(fields, saved.options);
    delete fields.course;
    if (fields.category === 'Walking Scenarios') delete fields.category;
  }
  if (clip || tab === 'models') fields.clip = clip;
  return { params: assetParams({ tab, ...fields }), missing: !!from && !clip };
}

export const LibraryContext = createContext<{
  params: URLSearchParams;
  publish: (view: Inspection) => void;
  escape: RefObject<(() => void) | null>;
  spotDirty: RefObject<boolean>;
  structure: (target: UsageTarget) => ToolOptions['architecture'];
} | null>(null);

export function useAssetParams(tab: Inspector, category?: string) {
  const context = useContext(LibraryContext);
  const [params] = useState(() => {
    const query = context?.params ?? new URLSearchParams();
    return query.get('tab') === tab && (!category || category === query.get('category'))
      ? query
      : new URLSearchParams();
  });
  return params;
}

export function useLibraryEscape(handler: (() => void) | null) {
  const library = useContext(LibraryContext);
  useLayoutEffect(() => {
    if (!library || !handler) return;
    library.escape.current = handler;
    return () => {
      if (library.escape.current === handler) library.escape.current = null;
    };
  }, [library, handler]);
}

// Inspectors resolve options against their live owner (e.g. the selected site's bookmarks).
// Only the active, settled view reports to the shell. No inspector writes browser history.
export function useAssetLink<K extends Inspector>(tab: K, options: ToolOptions[K] | null) {
  const library = useContext(LibraryContext);
  const last = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!library || !options) {
      last.current = null;
      return;
    }
    const signature = JSON.stringify(options);
    if (last.current === signature) return;
    // A first mount can redirect in another layout effect. Subsequent control changes
    // must reach history synchronously, including a reload immediately after a click.
    if (last.current !== null) {
      last.current = signature;
      library.publish({ tab, options } as Inspection);
      return;
    }
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      last.current = signature;
      library.publish({ tab, options } as Inspection);
    });
    return () => {
      active = false;
    };
  }, [options, library, tab]);
}
