import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { readTestLink, testFields, validSetup } from '@/features/realms/testLinks';
import { compareInventories } from '../scripts/realmComparison';

describe('16.1 compatibility baseline', () => {
  it('detects equal-count substitutions, moved placements and reordered bookmarks by key', () => {
    const before = {
      usage: { old: {}, model: { count: 1, site: 'rime' }, same: { count: 2, site: 'haven' } },
      sites: { orbital: ['Above', 'Front'] },
    };
    const after = {
      sites: { orbital: ['Front', 'Above'] },
      usage: { same: { site: 'haven', count: 2 }, model: { count: 1, site: 'helios' }, new: {} },
    };
    expect(compareInventories(before, after)).toEqual([
      { section: 'sites', key: 'orbital', change: 'changed' },
      { section: 'usage', key: 'model', change: 'changed' },
      { section: 'usage', key: 'new', change: 'added' },
      { section: 'usage', key: 'old', change: 'removed' },
    ]);
  });

  it('resolves every pre-migration scenario link even when the current catalogue grows', () => {
    const inventory: { scenarios: Record<string, { link: string; id: string; systemId: string }> } =
      JSON.parse(
        gunzipSync(readFileSync('docs/verification/milestone-16/inventory.json.gz')).toString(),
      );
    expect(Object.keys(inventory.scenarios)).toHaveLength(229);
    for (const [key, record] of Object.entries(inventory.scenarios)) {
      const selection = readTestLink(new URLSearchParams(record.link));
      if (!selection) throw Error(record.link);
      expect(selection.kind, key).toBe(
        key.startsWith('story-lab/mission-01-') ? 'chapter' : 'scenario',
      );
      const fields = testFields(selection);
      expect(`${fields?.realm}/${fields?.scenario}`, record.link).toBe(key);
      const realm = resolveRealm(String(fields?.realm), true);
      expect(realm?.scenarios.find((s) => s.id === record.id)?.systemId, key).toBe(record.systemId);
      expect(resolveRealm(String(fields?.realm), false), key).toBeUndefined();
    }
  });

  it.each([
    ['time', 0, 1_000_000],
    ['heading', -180, 180],
    ['altitude', 30, 500_000],
    ['asteroids', 0, 8],
  ] as const)(
    'keeps %s setup edges and rejects out-of-range controls and links',
    (key, min, max) => {
      for (const value of [min - 1, min, max, max + 1, NaN, Infinity, min + 0.5]) {
        const allowed =
          value >= min && value <= max && (key !== 'asteroids' || Number.isInteger(value));
        const params = new URLSearchParams({
          realm: 'sandbox',
          scenario: 'field',
          [key]: String(value),
        });
        expect(validSetup({ [key]: value })).toBe(allowed);
        const destination = readTestLink(params);
        if (destination?.kind !== 'scenario') throw Error(params.toString());
        expect(destination.setup?.[key]).toBe(allowed ? value : undefined);
      }
    },
  );
});
