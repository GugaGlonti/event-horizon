import { type NavigationContact, navigationContacts } from '@/engine/navigation/contacts';
import { stationForTarget } from '@/engine/stations/stationTypes';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';

export function bodyLabel(body: Pick<NavigationContact, 'kind' | 'stationType'>) {
  if (body.kind === 'capital') return 'Capital';
  if (body.kind === 'city') return 'Regional city';
  if (body.kind === 'outpost') return 'Outpost';
  if (body.kind === 'station') {
    if (!body.stationType) return 'Station';
    return {
      orbital: 'Orbital gateway',
      industrial: 'Industrial station',
      research: 'Research station',
      trading: 'Trading outpost',
      surface: 'Spaceport',
    }[body.stationType];
  }
  if (body.kind === 'landing-zone') return 'Landing zone';
  if (body.kind === 'surface-poi') return 'Surface landmark';
  return body.kind === 'gas-giant'
    ? 'Gas giant'
    : body.kind === 'rocky'
      ? 'Planet'
      : body.kind === 'star'
        ? 'Star'
        : 'Moon';
}

export interface MapDestination {
  systemId: string;
  contactId: string | null;
}

interface SearchEntry extends MapDestination {
  name: string;
  capital: boolean;
  label: string;
  path: string;
}

export function mapDestinations(
  systems: readonly StarSystemDefinition[],
  current: StarSystemDefinition,
  galaxy: boolean,
) {
  const entries: SearchEntry[] = [];
  for (const system of galaxy ? systems : [current]) {
    const systemId = system.id;
    if (galaxy) {
      entries.push({
        systemId,
        contactId: null,
        name: system.name,
        capital: false,
        label: 'System',
        path: systemId === current.id ? 'Current system' : 'Galaxy',
      });
    }
    for (const contact of navigationContacts(system)) {
      // A distant star has no arrival approach. The system itself is the jump destination.
      if (contact.kind === 'star' && systemId !== current.id) continue;
      // Surface ports use the same settlement selection as the planetary chart.
      if (contact.surface && contact.kind === 'station') continue;
      const parent = system.bodies.find((body) => body.id === contact.parentId);
      const port = contact.surface && stationForTarget(system.stations, contact.id);
      entries.push({
        systemId,
        contactId: contact.id,
        name: contact.name,
        capital: contact.kind === 'capital',
        label: port ? `${bodyLabel(contact)} / Spaceport` : bodyLabel(contact),
        path: parent && parent.kind !== 'star' ? `${system.name} → ${parent.name}` : system.name,
      });
    }
  }
  return entries;
}

// With at most two edits, only branch at a mismatch. A swapped pair counts as one edit.
function wordDistance(a: string, b: string, limit: number): number {
  if (a === b) return 0;
  if (!limit || Math.abs(a.length - b.length) > limit) return Infinity;
  if (!a.length || !b.length) return a.length + b.length;
  if (a[0] === b[0]) return wordDistance(a.slice(1), b.slice(1), limit);
  const swap = a[0] === b[1] && a[1] === b[0];
  return (
    1 +
    Math.min(
      wordDistance(a.slice(1), b, limit - 1),
      wordDistance(a, b.slice(1), limit - 1),
      wordDistance(a.slice(1), b.slice(1), limit - 1),
      swap ? wordDistance(a.slice(2), b.slice(2), limit - 1) : Infinity,
    )
  );
}

function matchRank(entry: SearchEntry, text: string, terms: string[]) {
  const name = entry.name.toLowerCase();
  if (name === text) return 0;
  if (name.startsWith(text)) return 1;
  if (name.includes(text)) return 2;

  const context = `${entry.path} ${entry.label}`.toLowerCase();
  let edits = 0;
  let matchedContext = false;
  for (const term of terms) {
    if (name.includes(term)) continue;
    if (context.includes(term)) {
      matchedContext = true;
      continue;
    }
    const limit = term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0;
    if (!limit) return Infinity;
    const distance = (word: string) => wordDistance(term, word, limit);
    const direct = Math.min(...name.split(' ').map(distance));
    const nearby = Math.min(...context.split(' ').map(distance));
    if (nearby < direct) matchedContext = true;
    const best = Math.min(direct, nearby);
    if (!Number.isFinite(best)) return Infinity;
    edits += best;
  }
  return 3 + edits * 2 + Number(matchedContext);
}

export function searchDestinations(entries: readonly SearchEntry[], query: string) {
  const text = query.toLowerCase().trim().replace(/\s+/g, ' ');
  if (!text) return [];
  const terms = text.split(' ');
  return entries
    .map((entry) => ({ entry, rank: matchRank(entry, text, terms) }))
    .filter(({ rank }) => Number.isFinite(rank))
    .sort((a, b) => a.rank - b.rank || a.entry.name.localeCompare(b.entry.name))
    .map(({ entry }) => entry);
}
