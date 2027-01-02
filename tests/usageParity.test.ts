import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { sites } from '@/engine/realms/structureSites';
import {
  distributionColumns,
  metrics,
  ranking,
  rankings,
  summarize,
} from '@/features/assets/assetStatistics';
import {
  type Category,
  categories,
  matches,
  tallyUsage,
  type Usage,
  uses,
} from '@/features/assets/usage';

// Exercise today's calculation and UI projections on the frozen inputs. The
// browser benchmark independently compares live bindings with these same rows.
const baseline: {
  usage: Record<string, Usage>;
  totals: Record<string, unknown>;
  rankings: Record<string, string[]>;
} = JSON.parse(
  gunzipSync(readFileSync('docs/verification/milestone-16/inventory.json.gz')).toString(),
);
const rows = Object.values(baseline.usage);
const index = new Map(Object.entries(baseline.usage));

describe('16.1 usage parity', () => {
  it('reconciles all counts, physical breadth, peak share and coverage by key', () => {
    const variants = rows.filter((row) => row.kind === 'Variants');
    for (const row of rows) {
      const current = { ...row, direct: 0, locations: 0, indirect: 0 };
      tallyUsage(current);
      const m = metrics(current, index);
      const counts = new Map<string, number>();
      for (const p of row.placements) counts.set(p.site, (counts.get(p.site) ?? 0) + p.count);
      const children =
        row.kind === 'Kits'
          ? variants.filter((v) => v.kit?.id === row.key)
          : (row.members ?? [])
              .map((id) => baseline.usage[id])
              .filter((r) => r && r.kind !== 'Rigs');
      expect(
        [current.direct, current.locations, current.indirect, m.concentration, m.variants],
        row.key,
      ).toEqual([
        row.direct,
        row.locations,
        row.indirect,
        row.direct ? Math.max(...counts.values()) / row.direct : 0,
        {
          count: children.length,
          used: children.filter((child) => child && uses(child) > 0).length,
        },
      ]);
    }
  });
  it('accounts for every Main use exactly once by site and by system', () => {
    for (const grouped of [false, true]) {
      const columns = distributionColumns(sites, grouped, true);
      for (const row of rows) {
        const m = metrics(row, index);
        const counts = columns.map((col) => col.count(m));
        expect(counts[0], row.key).toBe(row.assignments?.length ?? 0);
        expect(
          counts.reduce((sum, n) => sum + n, 0),
          row.key,
        ).toBe(uses(row));
        if (grouped)
          for (const col of columns.slice(1)) {
            const expected = row.placements
              .filter((p) => sites.find((s) => s.id === p.site)?.system.id === col.id)
              .reduce((n, p) => n + p.count, 0);
            if (col.count(m) !== expected) throw Error(`${row.key} / ${col.id}`);
          }
      }
    }
  });
  const groups: Category[] = [...categories, 'Production models', 'Interiors', 'Furniture & Props'];
  it.each(groups)('preserves independent totals and every order for %s', (category) => {
    const entries = rows.filter((r) => matches(r, category));
    expect({
      entries: entries.length,
      ...summarize(entries),
      main: entries.reduce((n, r) => n + uses(r), 0),
      lab: entries.reduce((n, r) => n + r.indirect, 0),
    }).toEqual(baseline.totals[category]);
    for (const order of rankings) {
      const keys = ranking(index, category, order, '').map((m) => m.row.key);
      expect(keys, order).toEqual(baseline.rankings[`${category}/${order}`]);
    }
  });
});
