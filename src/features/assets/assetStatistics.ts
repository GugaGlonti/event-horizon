import type { Site } from '@/engine/realms/structureSites';
import { type Category, matches, matchesSearch, type Usage, type UsageIndex, uses } from './usage';

export const rankings = [
  'Most used',
  'Least used',
  'Never used',
  'Used only once',
  'Most widespread',
  'Most concentrated',
  'Lab only',
  'Variant coverage',
  'Name',
] as const;
export type Ranking = (typeof rankings)[number];
export type RankingPosition = {
  view: string;
  key: string;
  action: string;
  top: number;
  left: number;
  limit: number;
};

export const percent = (n: number, d: number) => (d ? `${Math.round((n * 100) / d)}%` : '—');

export function coverage(row: Usage, index: UsageIndex) {
  const children =
    row.kind === 'Kits'
      ? [...index.values()].filter((r) => r.kind === 'Variants' && r.kit?.id === row.key)
      : (row.members ?? []).flatMap((key) => {
          const r = index.get(key);
          return r && r.kind !== 'Rigs' ? [r] : [];
        });
  return { count: children.length, used: children.filter((r) => uses(r) > 0).length };
}

export function summarize(rows: Usage[]) {
  const used = rows.filter((r) => uses(r) > 0).length;
  const reused = rows.filter((r) => r.locations > 1).length;
  return {
    used,
    reused,
    unused: rows.length - used,
    once: rows.filter((r) => uses(r) === 1).length,
    utilization: percent(used, rows.length),
    reuse: percent(reused, used),
  };
}

export function metrics(row: Usage, index: UsageIndex) {
  const locations = new Map<string, number>();
  for (const p of row.placements) locations.set(p.site, (locations.get(p.site) ?? 0) + p.count);
  const peak = Math.max(0, ...locations.values());
  const concentration = row.direct ? peak / row.direct : 0;
  const variants = coverage(row, index);
  return { row, locations, concentration, peak, variants };
}
export type Metric = ReturnType<typeof metrics>;

export type DistributionColumn = {
  id: string;
  label: string;
  site?: Site;
  count: (metric: Metric) => number;
};

// Group by stable IDs, so similarly named facilities don't share a highlight.
// Configuration assignments have no physical address.
export function distributionColumns(
  sites: readonly Site[],
  bySystem: boolean,
  assignments: boolean,
) {
  const columns: DistributionColumn[] = [];
  if (assignments)
    columns.push({
      id: 'assignments',
      label: 'Assignments',
      count: ({ row }) => row.assignments?.length ?? 0,
    });
  if (bySystem) {
    const systems = new Map(sites.map((site) => [site.system.id, site.system.name]));
    for (const [id, label] of systems) {
      const members = sites.filter((site) => site.system.id === id);
      columns.push({
        id,
        label,
        count: ({ locations }) => members.reduce((n, site) => n + (locations.get(site.id) ?? 0), 0),
      });
    }
  } else {
    for (const site of sites)
      columns.push({
        id: site.id,
        label: site.name,
        site,
        count: ({ locations }) => locations.get(site.id) ?? 0,
      });
  }
  return columns;
}

export function ranking(index: UsageIndex, category: Category, order: Ranking, query: string) {
  const term = query.trim().toLowerCase();
  const result: Metric[] = [];
  for (const row of index.values()) {
    if (!matches(row, category) || !matchesSearch(row, term)) continue;
    const count = uses(row);
    if (
      (order === 'Least used' && !count) ||
      (order === 'Never used' && count) ||
      (order === 'Used only once' && count !== 1) ||
      (order === 'Lab only' && (count || !row.indirect)) ||
      (order === 'Most concentrated' && row.direct < 2) ||
      (order === 'Most widespread' && !row.locations)
    )
      continue;
    result.push(metrics(row, index));
  }
  function score(m: Metric) {
    if (order === 'Variant coverage') return -m.variants.used / Math.max(1, m.variants.count);
    if (order === 'Most concentrated') return m.concentration;
    if (order === 'Most widespread') return m.row.locations;
    if (order === 'Least used') return -uses(m.row);
    if (order === 'Name') return 0;
    if (order === 'Lab only') return m.row.indirect;
    return uses(m.row);
  }
  return result.sort(
    (a, b) =>
      score(b) - score(a) ||
      (order === 'Name' ? 0 : b.peak - a.peak) ||
      a.row.label.localeCompare(b.row.label),
  );
}

export function opportunity(
  { row, variants, locations }: Metric,
  siteName: (id: string) => string,
) {
  if (row.assembly)
    return 'Try this example layout in a new destination. Counts show shared parts.';
  if (!uses(row)) {
    if (row.indirect) return 'Try this lab example in a Main destination.';
    if (row.kind === 'Buildings') return 'Consider this building for a new settlement.';
    if (row.kind === 'Equipment') return 'Review this model for an equipment upgrade.';
    if (row.kind === 'Stations') return 'Try this station model in an orbital layout.';
    if (row.kind === 'Environment') return 'Review this model for an existing terrain palette.';
    if (row.kind === 'Model clips') return 'Preview this unassigned mechanism on its model.';
    if (row.kind === 'Animations') return 'Preview this unassigned clip on its own rig.';
    if (row.kind === 'Characters') return 'Consider this finished model for a new NPC role.';
    if (row.kind === 'Rigs') return 'Review this rig before building a new character.';
    if (row.kind === 'Families') return 'Browse this family for the next crew assignment.';
    return 'Inspect this unused asset before building a new one.';
  }
  if (variants.used < variants.count) {
    const type =
      row.kind === 'Characters' ? 'clips' : row.kind === 'Families' ? 'models' : 'variants';
    return (
      'Explore ' +
      (variants.count - variants.used) +
      ' unused ' +
      type +
      ' in this ' +
      (row.kind === 'Characters' ? 'rig' : row.kind === 'Families' ? 'family' : 'kit') +
      '.'
    );
  }
  const first = locations.keys().next().value;
  if (first && locations.size === 1)
    return `Only at ${siteName(first)}. Consider a second destination.`;
  if (uses(row) === 1) return 'One assignment. Check the existing configuration for reuse.';
  return '';
}
