import { isDeepStrictEqual } from 'node:util';

type Inventory = Record<string, Record<string, unknown>>;

// Ignore object insertion order. Arrays such as lineup pages and bookmark order are meaningful.
export function compareInventories(before: Inventory, after: Inventory) {
  const changes: { section: string; key: string; change: 'removed' | 'added' | 'changed' }[] = [];
  for (const section of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
    const left = before[section] ?? {};
    const right = after[section] ?? {};
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    for (const key of [...keys].sort()) {
      if (!Object.hasOwn(right, key)) changes.push({ section, key, change: 'removed' });
      else if (!Object.hasOwn(left, key)) changes.push({ section, key, change: 'added' });
      else if (!isDeepStrictEqual(left[key], right[key]))
        changes.push({ section, key, change: 'changed' });
    }
  }
  return changes;
}
