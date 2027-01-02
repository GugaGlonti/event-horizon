import { blankStation, landingSites } from '@/engine/realms/landingLab';
import { sites } from '@/engine/realms/structureSites';
import type { AssetRecord, buildCatalogue } from '@/features/assets/searchCatalogue';
import { matches } from '@/features/assets/usage';
import { kits } from './registry';
import { padKey, siteKey } from './structureUsage';

// Builders and authored starts stay with their owners. Lists use the same keys and
// aliases as search, without building any variant plans or loading thumbnails.
export function structureResults(records: ReadonlyMap<string, AssetRecord>) {
  const rows = [...records.values()];
  const specs = new Map(kits.map((spec) => [spec.id, spec]));
  function subset(category: 'Interiors' | 'Furniture & Props') {
    return rows.flatMap((row) => {
      if (!row.kit || !matches(row, category)) return [];
      const { id, variant, part } = row.kit;
      const spec = specs.get(id);
      const name = spec?.variants[variant];
      if (!spec || !name) throw Error(`Missing kit variant ${row.key}`);
      return [
        {
          id: row.key,
          usage: row.key,
          aliases: row.aliases,
          name: part ?? name,
          detail: part ? `${id} · ${name}` : spec.name,
          previewId: id,
          kit: id,
          variant,
          part,
        },
      ];
    });
  }
  function entry(key: string) {
    const row = records.get(key);
    if (!row) throw Error(`Missing architecture record ${key}`);
    return { usage: key, aliases: row.aliases };
  }
  return {
    kits: kits.map(({ id, name, variants }) => ({
      ...entry(id),
      id,
      name,
      detail: `Kit ${id} · ${variants.length} variants`,
    })),
    assemblies: rows.flatMap(({ assembly, label, key, aliases }) =>
      assembly ? [{ id: assembly, name: label, usage: key, aliases }] : [],
    ),
    Interiors: subset('Interiors'),
    'Furniture & Props': subset('Furniture & Props'),
    sites: sites.map((site) => ({
      ...entry(siteKey(site.id)),
      id: site.id,
      name: site.name,
      detail: site.system.name,
      site,
    })),
    hosts: landingSites.map((site) => {
      // The empty grid is a local workbench with no Main usage counter.
      const studio = site.station === blankStation;
      return {
        ...(!studio && entry(padKey(site.id))),
        site,
        id: site.id,
        name: site.name,
        detail: studio ? 'Lab' : `${site.category} · ${site.system.name}`,
        spots: site.station.ports.map((port) => ({
          ...(!studio && entry(padKey(site.id, port.id))),
          id: port.id,
          name: port.name,
          port,
        })),
      };
    }),
  };
}

export function siteHighlight(
  catalogue: ReturnType<typeof buildCatalogue>,
  site: string,
  key: string,
) {
  const installed = catalogue.installations.get(key);
  if (installed) {
    const { location, source } = installed;
    if (location.site !== site) return;
    return {
      label: catalogue.records.get(source)?.label ?? location.label,
      ids: [location.id],
    };
  }
  const row = catalogue.records.get(key);
  const ids = row?.usage?.placements.filter((p) => p.site === site).map((p) => p.id);
  if (row && ids?.length) return { label: row.label, ids };
}
