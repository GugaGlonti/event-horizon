import { z } from 'zod';
import { heliosCrew } from '@/engine/stations/helios';
import { recordBalance } from '../commerce';
import type { FleetContext } from '../fleetOperations';
import { type FleetProfile, MAX_CREDITS } from '../fleetTypes';
import { activeShip, fitFor, fitStats } from '../shipFit';
import { dialogue, lineId, transcript } from './dialogue';
import { key, type Mission, type Site, siteSchema } from './schedule';

const binding = z.strictObject({
  transcript: z.array(z.string().min(1).max(240)).max(180).optional(),
  beat: key,
  mission: key,
  revision: z.int().positive(),
  schedule: z.int().positive(),
  attempt: z.int().positive(),
});
const run = binding.extend({
  site: siteSchema,
  step: key,
  ship: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
  system: key,
  tonnes: z.int().min(0).max(100),
});
const receipt = binding.extend({
  title: z.string().min(1).max(64),
  outcome: key,
  debrief: z.string().min(1).max(160),
  facts: z.array(key).max(32),
  entitlements: z.array(key).max(32),
  credits: z.int().nonnegative().max(MAX_CREDITS),
});
const schema = z.strictObject({
  version: z.literal(1),
  pending: z
    .strictObject({
      beat: key,
      node: lineId,
      revision: z.int().positive(),
      history: z.array(z.string().min(1).max(240)).max(48),
    })
    .optional(),
  attempts: z.int().nonnegative(),
  met: z.array(key).max(1024).optional(),
  active: run.nullable(),
  receipts: z.array(receipt).max(1024),
});
export type Progress = z.infer<typeof schema>;
export function emptyStory(): Progress {
  return { version: 1, attempts: 0, active: null, receipts: [] };
}

export function cargoError(profile: FleetProfile, story: Progress) {
  const active = story.active;
  if (!active) return null;
  const ship = activeShip(profile);
  if (profile.career.contract) return 'Finish the current job first.';
  if (ship.id !== active.ship || ship.status !== 'deployed')
    return 'Keep the mission ship deployed.';
  if (
    (ship.site && ship.site.systemId !== active.system) ||
    (profile.career.freightSystem && profile.career.freightSystem !== active.system)
  )
    return 'Invalid mission freight location.';
  return fitStats(fitFor(profile, ship, active.tonnes)).error;
}

export function readProgress(value: unknown, profile: FleetProfile, missions: readonly Mission[]) {
  if (value === undefined) return emptyStory();
  const story = schema.parse(value);
  const seen = new Set<string>();
  const attempts = new Set<number>();
  for (const item of [...story.receipts, ...(story.active ? [story.active] : [])]) {
    if (seen.has(item.beat) || attempts.has(item.attempt) || item.attempt > story.attempts)
      throw new Error('Duplicate or invalid story record.');
    attempts.add(item.attempt);
    seen.add(item.beat);
  }
  const active = story.active;
  if (active) {
    const mission = missions.find((m) => m.beat === active.beat);
    if (
      !mission ||
      !matches(mission, active) ||
      (mission.entry?.kind === 'chapter' &&
        mission.entry.vessel &&
        mission.entry.vessel !== activeShip(profile).model) ||
      active.attempt !== story.attempts ||
      !mission.card.steps.some((s) => s.id === active.step) ||
      cargoError(profile, story)
    )
      throw new Error('Invalid story checkpoint.');
  }
  const pending = story.pending;
  if (pending) {
    const m = missions.find((m) => m.beat === pending.beat);
    const root = m && conversationRoot(m, story);
    if (
      !m ||
      !root ||
      pending.revision !== m.card.revision ||
      (active &&
        (m.beat !== active.beat ||
          !m.card.steps.some((s) => s.id === active.step && s.kind === 'choose'))) ||
      (!active && !eligible(m, story)) ||
      !dialogue
        .route(root, active ? m.card.outcomes.map((o) => o.id) : ['accept'], undefined, (fact) =>
          hasFact(story, fact),
        )
        .has(pending.node)
    )
      throw Error('Invalid pending dialogue.');
  }
  return story;
}

function matches(m: Mission, a: NonNullable<Progress['active']>) {
  return (
    m.beat === a.beat &&
    m.schedule === a.schedule &&
    m.card.id === a.mission &&
    m.card.revision === a.revision &&
    m.site.system === a.site.system &&
    m.site.station === a.site.station &&
    m.site.port === a.site.port &&
    m.site.alternatives?.join(',') === a.site.alternatives?.join(',') &&
    m.card.tonnes === a.tonnes
  );
}

export function hasFact(story: Progress, fact: string) {
  return story.receipts.some((r) => r.facts.includes(fact));
}

export function entitled(story: Progress, id: string) {
  return story.receipts.some((r) => r.entitlements.includes(id));
}

// A contact can help on the strength of a previous decision. No mutable affinity
// score, ship id, current callsign or market standing enters this calculation.
export function supportSource(m: Mission, story: Progress) {
  const help = m.support;
  if (!help || (help.entitlement && !entitled(story, help.entitlement))) return;
  return story.receipts.find((r) => r.beat !== m.beat && r.facts.includes(help.fact));
}

export function objectiveAt(m: Mission, story: Progress, id: string | undefined) {
  if (m.support && id === m.support.departure.id && supportSource(m, story))
    return m.support.departure;
  return m.card.steps.find((step) => step.id === id);
}

function conversationRoot(m: Mission, story: Progress) {
  if (story.active) return m.dialogue?.terminal;
  return m.support && supportSource(m, story) ? m.support.briefing : m.dialogue?.briefing;
}

export function eligible(m: Mission, story: Progress) {
  return (
    !story.active &&
    !story.receipts.some((r) => r.beat === m.beat) &&
    m.requires.every((f) => hasFact(story, f))
  );
}

export function currentNode(m: Mission, story: Progress) {
  const first = conversationRoot(m, story);
  if (!first) return null;
  return dialogue.get(story.pending?.beat === m.beat ? story.pending.node : first);
}

export function responses(m: Mission, story: Progress) {
  return currentNode(m, story)?.choices?.filter((c) => !c.fact || hasFact(story, c.fact)) ?? [];
}
export type DialogueAction = {
  kind: 'dialogue';
  node: string;
  command: 'advance' | 'skip' | { confirm: string };
};
export type Action =
  | DialogueAction
  | { kind: 'accept' }
  | { kind: 'drive'; speed: number; throttle: number }
  | { kind: 'choose'; outcome: string }
  | { kind: 'abandon' };

export interface StoryRequest {
  revision: number;
  attempt: number;
  step: string | null;
  beat: string;
  action: Action;
}
export interface Observation {
  system: string;
  port: string | null;
  dock: FleetContext['dock'];
  terminal?: boolean;
  // Only supplied by the session for a live offer in safe manual flight.
  activityDistance?: number | undefined;
  actor?: keyof typeof heliosCrew | undefined;
  flying: boolean;
  ship: string;
}

export function atSite(site: Site, at: Pick<Observation, 'system' | 'port' | 'dock'>) {
  return (
    at.system === site.system &&
    at.dock?.site.systemId === site.system &&
    at.dock.site.stationId === site.station &&
    at.port !== null &&
    (at.port === site.port || !!site.alternatives?.includes(at.port))
  );
}

export function offerBlocker(m: Mission, profile: FleetProfile, story: Progress) {
  const ship = activeShip(profile);
  if (!eligible(m, story) || story.receipts.length >= 1024) return 'Mission unavailable.';
  if (profile.career.contract) return 'Finish the current job first.';
  if (ship.status !== 'deployed') return 'Deploy a ship first.';
  if (m.entry?.kind === 'chapter' && m.entry.vessel && ship.model !== m.entry.vessel)
    return 'Return with the chapter ship.';
  return fitStats(fitFor(profile, ship, m.card.tonnes)).error;
}

// Dispatch only from the active solo session. Observations come from simulation,
// never from the browser controls. An accepted transition replaces both records.
export function transition(
  m: Mission,
  profile: FleetProfile,
  story: Progress,
  request: StoryRequest,
  at: Observation,
) {
  const fail = (message: string) => ({ ok: false as const, message });
  const current = story.active;
  const ship = activeShip(profile);
  if (
    profile.revision !== request.revision ||
    m.beat !== request.beat ||
    request.attempt !== story.attempts ||
    request.step !== (current?.step ?? null) ||
    ship.id !== at.ship ||
    ship.status !== 'deployed'
  )
    return fail('Stale mission request.');
  let action = request.action;
  const next = structuredClone(story);
  const updated = structuredClone(profile);
  updated.revision++;
  const done = (message: string) => ({ ok: true as const, story: next, profile: updated, message });
  const { card, site } = m;
  const pilot = profile.career.name;
  let history: string[] = [];
  if (action.kind === 'dialogue') {
    const node = currentNode(m, story);
    if (!node || node.id !== action.node) return fail('Stale dialogue.');
    if (current) {
      if (
        !matches(m, current) ||
        cargoError(profile, story) ||
        !at.terminal ||
        !at.flying ||
        at.dock ||
        at.system !== site.system ||
        current.system !== at.system ||
        !card.steps.some((s) => s.id === current.step && s.kind === 'choose')
      )
        return fail('Transmitter unavailable.');
    } else if (
      m.entry?.kind !== 'contact' ||
      at.actor !== m.entry.actor ||
      !atSite(site, at) ||
      at.flying ||
      ship.site?.systemId !== site.system ||
      ship.site.stationId !== site.station ||
      offerBlocker(m, profile, story)
    ) {
      return fail('Return to the contact.');
    }
    history = [
      ...(story.pending?.beat === m.beat ? story.pending.history : []),
      transcript(node, pilot),
    ];
    const { command } = action;
    let target = node.next;
    if (typeof command === 'object') {
      const reply = responses(m, story).find((c) => c.id === command.confirm);
      if (!reply) return fail('Reply unavailable.');
      history.push(`${pilot} / ${reply.label}`);
      target = reply.next;
      if (reply.result)
        action = current ? { kind: 'choose', outcome: reply.result } : { kind: 'accept' };
    } else {
      if (!target || (command !== 'advance' && command !== 'skip')) return fail('Choose a reply.');
      while (command === 'skip' && target) {
        const line = dialogue.get(target);
        if (!line.next) break;
        history.push(transcript(line, pilot));
        target = line.next;
      }
    }
    if (history.length > 48) return fail('Conversation too long.');
    if (target) {
      next.pending = { beat: m.beat, node: target, revision: card.revision, history };
      return done('Conversation saved.');
    }
    delete next.pending;
  } else if (
    (action.kind === 'accept' && m.dialogue?.briefing) ||
    (action.kind === 'choose' && m.dialogue)
  ) {
    return fail('Confirm a reply in the conversation.');
  }
  if (action.kind === 'accept') {
    delete next.pending;
    const blocker = offerBlocker(m, profile, story);
    if (blocker) return fail(blocker);
    if (m.entry?.kind === 'contact' && at.actor !== m.entry.actor)
      return fail('Speak to the contact in person.');
    if (m.entry?.kind === 'activity') {
      const distance = at.activityDistance;
      if (
        story.pending ||
        !story.met?.includes(m.beat) ||
        !at.flying ||
        at.dock ||
        at.port !== null ||
        at.system !== site.system ||
        distance === undefined ||
        !Number.isFinite(distance) ||
        distance < 0 ||
        distance > m.entry.range
      )
        return fail('Signal unavailable. Return to the area in manual flight.');
      history.push(transcript(dialogue.radio(m.entry.hail), pilot));
    } else if (
      !atSite(site, at) ||
      ship.site?.systemId !== site.system ||
      ship.site.stationId !== site.station ||
      at.flying
    )
      return fail('Return to the launch berth.');
    const first = objectiveAt(m, story, card.steps[0]?.id);
    if (!first || story.receipts.length >= 1024) return fail('Mission unavailable.');
    next.active = {
      beat: m.beat,
      mission: card.id,
      revision: card.revision,
      schedule: m.schedule,
      attempt: ++next.attempts,
      site: structuredClone(site),
      transcript: [
        ...history,
        m.entry?.kind === 'contact'
          ? `${heliosCrew[m.entry.actor].name} / ${card.pitch}`
          : card.pitch,
        first.instruction,
      ],
      step: first.id,
      ship: ship.id,
      system: at.system,
      tonnes: card.tonnes,
    };
    const error = cargoError(updated, next);
    return error ? fail(error) : done('Mission accepted.');
  }
  if (!current || !matches(m, current) || current.ship !== at.ship || cargoError(profile, story))
    return fail('No matching mission in progress.');
  if (action.kind === 'abandon') {
    next.active = null;
    delete next.pending;
    return done('Mission abandoned.');
  }
  if (at.system !== current.system || at.system !== site.system || !at.flying || at.dock)
    return fail('Return to flight in the mission system.');
  const index = card.steps.findIndex((s) => s.id === current.step);
  const step = objectiveAt(m, story, current.step);
  if (action.kind === 'drive' && step?.kind === 'drive') {
    if (
      !Number.isFinite(action.speed) ||
      !Number.isFinite(action.throttle) ||
      action.throttle < step.throttle ||
      action.throttle > 1 ||
      action.speed < step.speed
    )
      return fail('Flight target not reached.');
    const following = card.steps[index + 1];
    if (!following) return fail('Missing next objective.');
    next.active = {
      ...current,
      step: following.id,
      transcript: [
        ...(current.transcript ?? []),
        following.instruction,
        ...(following.kind === 'choose' && m.dialogue
          ? m.dialogue.hail
              .map(dialogue.radio)
              .filter((l) => l.priority === 'story')
              .map((l) => transcript(l, pilot))
          : []),
      ],
    };
    return done('Flight target reached.');
  }
  if (action.kind !== 'choose' || step?.kind !== 'choose') return fail('Wrong mission step.');
  const outcome = card.outcomes.find((o) => o.id === action.outcome);
  if (!outcome || story.receipts.some((r) => r.beat === m.beat)) return fail('Invalid outcome.');
  if (profile.credits + card.credits > MAX_CREDITS)
    return fail('Spend credits before collecting this reward.');
  updated.credits += card.credits;
  recordBalance(updated, card.credits, card.title);
  next.active = null;
  next.receipts.push({
    beat: m.beat,
    mission: card.id,
    revision: card.revision,
    schedule: m.schedule,
    attempt: current.attempt,
    transcript: [...(current.transcript ?? []), ...history, outcome.label, outcome.debrief],
    title: card.title,
    outcome: outcome.id,
    debrief: outcome.debrief,
    facts: [...outcome.facts],
    entitlements: outcome.entitlements.filter((id) => !entitled(story, id)),
    credits: card.credits,
  });
  return done(outcome.debrief);
}
