import { describe, expect, it } from 'vitest';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { nearbyActivity } from '@/engine/fleet/story/activities';
import { discoverySchedule } from '@/engine/fleet/story/labSchedule';
import {
  type Action,
  eligible,
  emptyStory,
  type Observation,
  type Progress,
  readProgress,
  transition,
} from '@/engine/fleet/story/progress';
import { compileSchedule } from '@/engine/fleet/story/schedule';
import { SYSTEMS } from '@/engine/world/systems';

function need<T>(value: T | undefined | null) {
  if (value == null) throw Error('Missing fixture');
  return value;
}
const missions = compileSchedule(discoverySchedule, SYSTEMS);
const job = need(missions.find((m) => m.entry?.kind === 'activity'));
const chapter = need(missions.find((m) => m.entry?.kind === 'chapter'));
const start = () => {
  let seq = 0;
  const profile = createFleet(() => `ship-${++seq}`);
  const story: Progress = { ...emptyStory(), met: [job.beat] };
  return { profile, story };
};
type State = ReturnType<typeof start>;
const take = { kind: 'accept' } as const;
const fly = { kind: 'drive', speed: 40, throttle: 0.18 } as const;
const send = { kind: 'dialogue', node: 'socket.trace', command: { confirm: 'send' } } as const;
function act({ profile, story }: State, action: Action, overrides: Partial<Observation> = {}) {
  return transition(
    job,
    profile,
    story,
    {
      beat: job.beat,
      revision: profile.revision,
      attempt: story.attempts,
      step: story.active?.step ?? null,
      action,
    },
    {
      system: 'solara',
      port: null,
      dock: null,
      flying: true,
      ship: profile.activeId,
      activityDistance: 30000,
      terminal: true,
      ...overrides,
    },
  );
}
function ok(s: State, action: Action) {
  const next = act(s, action);
  if (!next.ok) throw Error(next.message);
  return next;
}

describe('optional signals', () => {
  it('only considers reachable local offers, breaking distance ties in schedule order', () => {
    const { profile, story } = start();
    const other = { ...job, beat: 'other', site: { ...job.site, station: 'other-site' } };
    const pick = (system: string, distance: number, progress = story) =>
      nearbyActivity([job, other], profile, progress, system, (station) =>
        station === job.site.station ? distance : 14000,
      );
    expect(pick('solara', 14000)).toBe(job);
    expect(pick('solara', 15000)).toBe(other);
    expect(pick('solara', NaN)).toBe(other);
    expect(pick('vesper', 0)).toBeNull();
    expect(
      pick('solara', 0, {
        ...story,
        pending: { beat: 'pip-check', revision: 1, history: [], node: 'pip.wind' },
      }),
    ).toBeNull();
    expect(pick('solara', 0, ok({ profile, story }, take).story)).toBeNull();
    profile.career.contract = { job: 'survey', destination: 'vesper', progress: 0 };
    expect(pick('solara', 0)).toBeNull();
    expect(act({ profile, story }, take).ok).toBe(false);
  });
  it('cannot make an optional result mandatory or collect cargo by radio', () => {
    const data = structuredClone(discoverySchedule);
    data.ending = ['trace-sent'];
    expect(() => compileSchedule(data, SYSTEMS)).toThrow(/unreachable/);
    const bad = structuredClone(discoverySchedule);
    need(bad.cards.find((c) => c.id === job.card.id)).tonnes = 1;
    expect(() => compileSchedule(bad, SYSTEMS)).toThrow(/pickup/);
    const row = need(bad.rows.find((m) => m.beat === job.beat));
    expect(() =>
      compileSchedule(
        { ...discoverySchedule, rows: [{ ...row, entry: { ...row.entry, replay: 'farm' } }] },
        SYSTEMS,
      ),
    ).toThrow();
  });
  it('requires an observed live offer in range, an actual flight sample and confirmed delivery', () => {
    const s = start();
    expect(act({ ...s, story: emptyStory() }, take).ok).toBe(false);
    for (const override of [
      { activityDistance: undefined },
      { activityDistance: 30001 },
      { activityDistance: NaN },
      { activityDistance: -1 },
      { flying: false },
      { system: 'vesper' },
      { port: 'hangar-1' },
      { ship: 'wrong' },
    ])
      expect(act(s, take, override).ok).toBe(false);
    const first = ok(s, take);
    expect(eligible(chapter, first.story)).toBe(false);
    expect(act(first, send).ok).toBe(false);
    expect(act(first, { ...fly, speed: 39 }).ok).toBe(false);
    expect(act(first, { ...fly, throttle: 0.17 }).ok).toBe(false);
    const quit = ok(ok(first, fly), { kind: 'abandon' });
    expect(quit.profile.credits).toBe(s.profile.credits);
    expect(eligible(chapter, quit.story)).toBe(true);
    const retry = ok(quit, take);
    expect(retry.story.active).toMatchObject({ attempt: 2, step: 'sample', tonnes: 0 });
    const ready = ok(retry, fly);
    ready.story = readProgress(JSON.parse(JSON.stringify(ready.story)), ready.profile, missions);
    expect(act(ready, send, { terminal: false }).ok).toBe(false);
    expect(act(ready, { kind: 'choose', outcome: 'delivered' }).ok).toBe(false);
    const paid = ok(ready, send);
    expect(paid.profile.credits).toBe(s.profile.credits + 260);
    expect(paid.story.receipts[0]).toMatchObject({
      beat: job.beat,
      facts: ['trace-sent'],
      attempt: 2,
    });
    expect(act(paid, send).ok).toBe(false);
    expect(act(paid, take).ok).toBe(false);
    expect(eligible(chapter, paid.story)).toBe(true);
    expect(nearbyActivity(missions, paid.profile, paid.story, 'solara', () => 0)).toBeNull();
  });
});
