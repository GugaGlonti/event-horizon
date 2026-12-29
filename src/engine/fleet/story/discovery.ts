import { heliosCrew } from '@/engine/stations/helios';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import type { FleetProfile } from '../fleetTypes';
import { hasFact, objectiveAt, offerBlocker, type Progress, supportSource } from './progress';
import type { Mission, Site } from './schedule';

export function availablePort(site: Site, occupied: ReadonlyMap<string, string>, pilot: string) {
  return [site.port, ...(site.alternatives ?? [])].find((port) => {
    const occupant = occupied.get(`${site.station}/${port}`);
    return !occupant || occupant === pilot;
  });
}

// Use catalogue order, independent of which people the pilot has discovered.
export function monograms(names: readonly string[]) {
  const count = new Map<string, number>();
  return names.map((name) => {
    const initial = name
      .split(/\s+/)
      .map((w) => w.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const n = (count.get(initial) ?? 0) + 1;
    count.set(initial, n);
    return n === 1 ? initial : initial + n;
  });
}
const actors = Object.keys(heliosCrew) as (keyof typeof heliosCrew)[];
const initials = monograms(actors.map((a) => heliosCrew[a].name));

// Only publish a relationship once the person is known. Associate the note
// with the decision that earned it, including after the assisted job is done.
export function consequences(missions: readonly Mission[], story: Progress) {
  const notes = new Map<number, string[]>();
  for (const m of missions) {
    if (!m.support || m.entry?.kind !== 'contact') continue;
    const source = supportSource(m, story);
    const settled = story.receipts.find((r) => r.beat === m.beat);
    if (!source || (settled && settled.attempt < source.attempt)) continue;
    if (
      m.entry.unknown &&
      !settled &&
      story.active?.beat !== m.beat &&
      !story.met?.includes(m.beat)
    )
      continue;
    const lines = notes.get(source.attempt) ?? [];
    lines.push(`${heliosCrew[m.entry.actor].name} · ${m.support.note}`);
    notes.set(source.attempt, lines);
  }
  return notes;
}

export function contacts(
  missions: readonly Mission[],
  systems: readonly StarSystemDefinition[],
  profile: FleetProfile,
  story: Progress,
  busy: (site: Site) => boolean,
  speaking?: keyof typeof heliosCrew,
) {
  const result = [];
  for (const mission of missions) {
    const { entry, site, beat, requires, card } = mission;
    if (
      entry?.kind !== 'contact' ||
      story.receipts.some((r) => r.beat === beat) ||
      !requires.every((f) => hasFact(story, f))
    )
      continue;
    const system = systems.find((s) => s.id === site.system);
    const station = system?.stations?.find((s) => s.id === site.station);
    if (!system || !station) continue;
    const body = system.bodies.find((b) => b.id === station.parentId);
    const active = story.active?.beat === beat;
    const unknown =
      entry.unknown && !active && !story.met?.includes(beat) && speaking !== entry.actor;
    const full = busy(site);
    const blocker = active
      ? null
      : full
        ? 'All compatible pads busy. Retry when one clears.'
        : story.active
          ? 'Finish or abandon the active mission first.'
          : offerBlocker(mission, profile, story);
    result.push({
      beat,
      site,
      active,
      blocker,
      full,
      body: station.parentId,
      location: [system.name, body?.name, station.name, 'Arrivals'].filter(Boolean).join(' / '),
      name: unknown ? 'Unknown signal' : heliosCrew[entry.actor].name,
      emblem: unknown ? '?' : initials[actors.indexOf(entry.actor)],
      face: unknown ? null : entry.actor,
      category: unknown ? ('unknown' as const) : entry.category,
      pitch: unknown ? 'Trace the signal in Arrivals.' : card.pitch,
      pay: unknown ? null : card.credits,
      load: unknown ? null : card.tonnes,
      objective: active ? objectiveAt(mission, story, story.active?.step)?.instruction : null,
    });
  }
  return result.sort((a, b) => Number(b.active) - Number(a.active));
}
export type Lead = ReturnType<typeof contacts>[number];
