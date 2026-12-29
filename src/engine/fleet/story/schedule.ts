import { z } from 'zod';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { face } from '../career';
import { SHIP_MODELS, type ShipModelId } from '../definitions';
import { MAX_CREDITS } from '../fleetTypes';
import { dialogue, lineId, type Routes, routes } from './dialogue';

export const key = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const line = z.string().trim().min(1).max(160);
const list = z
  .array(key)
  .max(32)
  .refine((ids) => new Set(ids).size === ids.length, 'Duplicate key');
const revision = z.int().positive();
export const siteSchema = z.strictObject({
  system: key,
  station: key,
  port: key,
  alternatives: list.optional(),
});
const drive = z.strictObject({
  kind: z.literal('drive'),
  id: key,
  instruction: line,
  speed: z.number().positive(),
  throttle: z.number().positive().max(1),
});
const support = z.strictObject({
  fact: key,
  entitlement: key.optional(),
  briefing: lineId,
  note: line,
  departure: drive,
});
const objective = z.discriminatedUnion('kind', [
  drive,
  z.strictObject({ kind: z.literal('choose'), id: key, instruction: line }),
]);
const card = z.strictObject({
  id: key,
  revision,
  title: line.max(64),
  pitch: line,
  minutes: z.number().positive(),
  tonnes: z.int().min(0).max(100),
  credits: z.int().nonnegative().max(MAX_CREDITS),
  steps: z.array(objective).min(2).max(64),
  outcomes: z
    .array(
      z.strictObject({
        id: key,
        label: line,
        debrief: line,
        facts: list,
        entitlements: list,
      }),
    )
    .min(1)
    .max(8),
});
const entry = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('activity'),
    hail: lineId,
    range: z.number().positive().max(100_000),
    replay: z.literal('once'),
  }),
  z.strictObject({
    kind: z.literal('chapter'),
    recovery: key,
    cast: z.array(face).min(1).max(16),
    vessel: z.enum(Object.keys(SHIP_MODELS) as ShipModelId[]).optional(),
  }),
  z.strictObject({
    kind: z.literal('contact'),
    actor: z.enum(['pip', 'socket', 'juniper']),
    category: z.enum(['story', 'favor', 'activity']),
    unknown: z.boolean().optional(),
  }),
]);
// An optional camera track on a real flight from the mission site.
// This is deliberately separate from dialogue and the completion rules.
const crossing = z.strictObject({ destination: key, camera: z.literal('cinematic') });
const schedule = z.strictObject({
  chapter: key,
  revision,
  ending: list.min(1),
  sites: z.record(key, siteSchema),
  cards: z.array(card).min(1).max(128),
  rows: z
    .array(
      z.strictObject({
        beat: key,
        entry: entry.optional(),
        dialogue: routes.optional(),
        support: support.optional(),
        crossing: crossing.optional(),
        mission: key,
        site: key,
        requires: list,
        grants: list.min(1),
      }),
    )
    .min(1)
    .max(128),
});
export type Schedule = z.infer<typeof schedule>;
export type Site = z.infer<typeof siteSchema>;
export interface Mission {
  beat: string;
  schedule: number;
  card: z.infer<typeof card>;
  site: Site;
  entry?: z.infer<typeof entry> | undefined;
  recovery: Site;
  dialogue?: Routes | undefined;
  support?: z.infer<typeof support> | undefined;
  crossing?: z.infer<typeof crossing> | undefined;
  requires: string[];
}

function unique(entries: { id: string }[], field: string) {
  const ids = new Set<string>();
  for (const { id } of entries) {
    if (ids.has(id)) throw new Error(`${field}: duplicate ${id}`);
    ids.add(id);
  }
}

// Only unconditional grants can unlock a required beat. Choices can also publish
// additional facts for later optional content. Row order is a display preference.
export function compileSchedule(input: unknown, systems: readonly StarSystemDefinition[]) {
  const data = schedule.parse(input);
  unique(data.cards, 'cards');
  unique(
    data.rows.map((row) => ({ id: row.beat })),
    'beats',
  );
  for (const item of data.cards) {
    unique(item.steps, `${item.id}.steps`);
    unique(item.outcomes, `${item.id}.outcomes`);
    for (const [index, step] of item.steps.entries()) {
      if ((step.kind === 'choose') !== (index === item.steps.length - 1))
        throw new Error(`${item.id}.${step.id}: expected drive steps followed by one choice`);
    }
  }
  for (const [id, site] of Object.entries(data.sites)) {
    const facility = systems
      .find((s) => s.id === site.system)
      ?.stations?.find((s) => s.id === site.station);
    const ports = [site.port, ...(site.alternatives ?? [])];
    if (
      new Set(ports).size !== ports.length ||
      ports.some((id) => !facility?.ports.some((p) => p.id === id))
    )
      throw new Error(`Invalid berth for site ${id}`);
  }
  const facts = new Set(data.cards.flatMap((c) => c.outcomes.flatMap((o) => o.facts)));
  const missions: Mission[] = data.rows.map((row) => {
    const item = data.cards.find((c) => c.id === row.mission);
    if (!item) throw new Error(`${row.beat}.mission: missing ${row.mission}`);
    const site = data.sites[row.site];
    const recovery = row.entry?.kind === 'chapter' ? data.sites[row.entry.recovery] : site;
    if (!site || !recovery) throw new Error(`${row.beat}.site: invalid berth or recovery`);
    if (
      row.crossing &&
      (row.crossing.destination === site.system ||
        !systems.some((s) => s.id === row.crossing?.destination))
    )
      throw new Error(`${row.beat}.crossing: invalid destination`);
    if (row.entry?.kind === 'contact') {
      // The named Arrivals crew share one public hall across all three Helios pads.
      const hall = walkingPorts.helios;
      if (
        site.system !== hall.system ||
        site.station !== hall.station ||
        [site.port, ...(site.alternatives ?? [])].some((id) => !hall.ports.some((p) => p === id))
      )
        throw new Error(`${row.beat}.site: no walking route to ${row.entry.actor}`);
    }
    if (row.entry?.kind === 'activity') {
      if (
        !row.dialogue ||
        item.tonnes !== 0 ||
        dialogue.radio(row.entry.hail).priority !== 'banter'
      )
        throw Error(
          `${row.beat}.activity: expected a low-priority hail, transmitter and no pickup`,
        );
    }
    const help = row.support;
    if (help) {
      // Support adds a personal introduction and changes only the first target.
      // Keep every original checkpoint and the ordinary briefing reachable.
      if (
        row.entry?.kind !== 'contact' ||
        !row.dialogue?.briefing ||
        help.departure.id !== item.steps[0]?.id ||
        dialogue.get(help.briefing).next !== row.dialogue.briefing
      )
        throw Error(`${row.beat}.support: invalid contact, briefing or departure`);
      const sources = data.cards.filter((card) =>
        data.rows.some((other) => other.beat !== row.beat && other.mission === card.id),
      );
      if (
        !sources.some((c) =>
          c.outcomes.some(
            (o) =>
              o.facts.includes(help.fact) &&
              (!help.entitlement || o.entitlements.includes(help.entitlement)),
          ),
        )
      )
        throw Error(`${row.beat}.support: missing source for ${help.fact}`);
    }
    if (row.dialogue)
      dialogue.validate(
        help ? { ...row.dialogue, briefing: help.briefing } : row.dialogue,
        item.outcomes.map((o) => o.id),
        row.entry?.kind === 'contact' ? row.entry.actor : undefined,
        facts,
      );
    for (const outcome of item.outcomes) {
      for (const fact of row.grants)
        if (!outcome.facts.includes(fact))
          throw new Error(`${row.beat}.${outcome.id}: missing fact ${fact}`);
    }
    return {
      beat: row.beat,
      schedule: data.revision,
      card: item,
      site,
      recovery,
      entry: row.entry,
      dialogue: row.dialogue,
      support: row.support,
      crossing: row.crossing,
      requires: row.requires,
    };
  });
  const pending = new Set(data.rows);
  const known = new Set<string>();
  while (pending.size) {
    const before = pending.size;
    for (const row of pending) {
      if (!row.requires.every((f) => known.has(f))) continue;
      pending.delete(row);
      // A pilot can ignore every unsolicited offer and still finish the chapter.
      if (row.entry?.kind !== 'activity') {
        for (const fact of row.grants) known.add(fact);
      }
    }
    if (pending.size === before)
      throw new Error(
        [...pending]
          .map(
            (row) =>
              `${row.beat}.requires: cyclic or missing ${row.requires.filter((f) => !known.has(f)).join(', ')}`,
          )
          .join('\n'),
      );
  }
  for (const fact of data.ending)
    if (!known.has(fact)) throw new Error(`${data.chapter}.ending: unreachable ${fact}`);
  return missions;
}

export function routeReport(missions: readonly Mission[]) {
  return missions
    .map(({ beat, card, site, requires }) =>
      [
        beat,
        requires.join(', ') || 'opening',
        [site.system, site.station, site.port].join('/'),
        card.steps.map((s) => s.id).join(' → '),
        card.outcomes.map((o) => o.id).join(' / '),
        `${card.tonnes} t · ${card.minutes} min · ${card.credits} CR`,
      ].join(' | '),
    )
    .join('\n');
}
