import { blankStation, landingSites } from '@/engine/realms/landingLab';
import { areasFor, selectedAreas } from '@/engine/realms/structureAreas';
import { type Site, sites } from '@/engine/realms/structureSites';
import {
  type Installation,
  type RegisterAsset,
  registerUsage,
  tallyUsage,
  type UsageIndex,
} from '@/features/assets/usage';
import { guidanceParts } from '@/features/stations/landingPaint';
import type { Source } from './architectureMetrics';
import { assemblies } from './assemblies';
import { variantParts } from './portVariants';
import { kits } from './registry';
import { frontage } from './urbanSamples';

export const kitKey = (id: string, variant?: number, part?: string) =>
  [id, variant, part].filter((v) => v !== undefined).join('/');
export const siteKey = (site: string, area = 'all') => `site/${site}/${area}`;
export const padKey = (site: string, port = '') => `pad/${site}/${port}`;
export const assemblyKey = (id: string) => `assembly/${id}`;
export const familyKey = (s: Source) => `source/${s.file}/${s.family}`;

// Adapted installations retain the builder's exact label in the location list.
function partFor(source: Source) {
  if (source.file === 'urbanBuildings.ts') return frontage(source.family.split(' · ')[0] ?? '');
  if (source.file === 'kits/infrastructure.ts') return 'Foundation';
  if (source.file === 'kits/streets.ts') return 'Boulevard';
  if (source.family === 'Platform plates') return 'Platform';
  return source.family;
}
export function sourceKey(source: Source) {
  const { kit } = source;
  return kit ? kitKey(kit.id, kit.variant, partFor(source)) : familyKey(source);
}

const guideModels = new Set<string>(Object.values(guidanceParts));
export function structureMetadata(add: RegisterAsset, signatures?: Map<string, number>) {
  for (const spec of kits) {
    const { id } = spec;
    add({ key: id, kind: 'Kits', label: `${id} · ${spec.name}`, kit: { id, variant: 0 } });
    for (const [variant, name] of spec.variants.entries()) {
      const plan = spec.plan(variant);
      const label = `${id} · ${name}`;
      add({ key: kitKey(id, variant), kind: 'Variants', label, kit: { id, variant } });
      for (const part of variantParts(spec, plan)) {
        add({
          key: kitKey(id, variant, part),
          kind: 'Parts',
          label: `${label} / ${part}`,
          kit: { id, variant, part },
        });
      }
      if (!signatures) continue;
      const signature = id + JSON.stringify(plan.pieces);
      if (!signatures.has(signature)) signatures.set(signature, variant);
    }
  }

  for (const site of landingSites) {
    if (site.station === blankStation) continue;
    add({ key: padKey(site.id), kind: 'Environments', label: site.name });
    for (const port of site.station.ports)
      add({
        key: padKey(site.id, port.id),
        kind: 'Landing Spots',
        label: `${site.name} / ${port.name}`,
      });
  }
  for (const site of sites) add({ key: siteKey(site.id), kind: site.category, label: site.name });
  for (const example of assemblies)
    add({
      key: assemblyKey(example.id),
      kind: 'Assemblies',
      label: example.name,
      assembly: example.id,
    });
}

export function buildUsage(surveys: ReadonlyMap<string, readonly Source[]>) {
  const index: UsageIndex = new Map();
  const add = registerUsage(index);
  const signatures = new Map<string, number>();
  structureMetadata(add, signatures);
  function get(key: string) {
    const row = index.get(key);
    if (!row) throw Error(`Missing structure ${key}`);
    return row;
  }
  for (const site of sites) {
    const sources = surveys.get(site.id);
    if (!sources) throw Error(`Missing inventory for ${site.name}`);
    const areas = areasFor(site);
    for (const area of areas)
      if (area.id !== 'all')
        add({
          key: siteKey(site.id, area.id),
          kind: 'Areas',
          label: `${site.name} / ${area.name}`,
        });
    const scopes = areas.map((area) => ({
      row: get(siteKey(site.id, area.id)),
      members: selectedAreas(areas, area.id),
    }));
    const seen = new Set<string>();
    for (const source of sources) {
      const { id, kit, family } = source;
      if (seen.has(id)) continue;
      seen.add(id);
      const port = kit?.id === '08' && guideModels.has(family) ? id.split('#')[1] : undefined;
      const place: Installation = {
        site: site.id,
        id,
        label: family,
        ...(source.modelId ? { modelId: source.modelId } : {}),
        ...(port ? { port } : {}),
        count: source.instances ?? 1,
      };
      for (const { row, members } of scopes)
        if (members.has(source.area)) row.placements.push(place);
      if (port) {
        index.get(padKey(site.id))?.placements.push(place);
        index.get(padKey(site.id, port))?.placements.push(place);
      }
      if (kit) {
        const part = index.get(sourceKey(source));
        if (part?.kind !== 'Parts') throw Error(`Unknown kit part ${sourceKey(source)} for ${id}`);
        part.placements.push(place);
        index.get(kit.id)?.placements.push(place);
        index.get(kitKey(kit.id, kit.variant))?.placements.push(place);
      } else {
        const key = familyKey(source);
        if (!index.has(key)) add({ key, kind: 'Sources', label: `${family} · ${source.file}` });
        get(key).placements.push(place);
      }
    }
  }

  // Through routes are lab layouts. Keep their references out of Main and
  // report the union of matching installed parts once, even in a repeated sector.
  for (const example of assemblies) {
    const row = get(assemblyKey(example.id));
    const shared = new Set<Installation>();
    for (const [section, { plan }] of example.build().sections.entries()) {
      const spec = kits.find((k) => k.id === plan.id);
      if (!spec) continue; // transfer halls and junctions are assembly-only
      const named = spec.variants.indexOf(plan.name);
      // Gallery bay choices alter the piece list of the Promenade.
      const variant =
        named >= 0
          ? named
          : plan.id === '01'
            ? 0
            : signatures.get(plan.id + JSON.stringify(plan.pieces));
      if (variant === undefined)
        throw Error(`Unregistered assembly variant ${example.id} / ${plan.name}`);
      const reference = { assembly: example.id, section, count: 1 };
      index.get(plan.id)?.references.push(reference);
      index.get(kitKey(plan.id, variant))?.references.push(reference);
      const counts = new Map<string, number>();
      for (const { model } of plan.pieces) counts.set(model, (counts.get(model) ?? 0) + 1);
      for (const [model, count] of counts) {
        const part = index.get(kitKey(plan.id, variant, model));
        if (!part) continue;
        part.references.push({ ...reference, count });
        for (const place of part.placements) shared.add(place);
      }
    }
    row.placements = [...shared];
  }
  // The rehearsal borrows the port kit without adding permanent station placements.
  for (const item of index.values()) {
    const kit = item.kit;
    if (kit?.id === '13' && kit.part === 'Parts case') {
      item.examples = [
        'Relay perch',
        'Occupied briefing point',
        'Dead Air · Test cell',
        'Last Contact · Recorder',
      ].map((name) => ({
        name: `Story & Missions · ${name}`,
        target: { type: 'kit', ...kit },
      }));
    }
  }
  for (const row of index.values()) tallyUsage(row);
  return index;
}

export type UsageTarget =
  | {
      type: 'kit';
      id: string;
      variant: number;
      part?: string;
      walk?: boolean;
      catalogue?: 'Interiors' | 'Furniture & Props';
    }
  | { type: 'assembly'; id: string; section: number }
  | { type: 'site'; site: Site; scope?: string; highlight?: string }
  | { type: 'pad'; site: Site; port: string };
