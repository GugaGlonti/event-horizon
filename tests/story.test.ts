import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordBalance } from '@/engine/fleet/commerce';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { type FleetProfile, fleetProfileSchema, MAX_CREDITS } from '@/engine/fleet/fleetTypes';
import { activeShip, fitFor, fitStats } from '@/engine/fleet/shipFit';
import { labSchedule } from '@/engine/fleet/story/labSchedule';
import {
  type Action,
  eligible,
  emptyStory,
  type Observation,
  type Progress,
  readProgress,
  transition,
} from '@/engine/fleet/story/progress';
import { compileSchedule, routeReport, type Schedule } from '@/engine/fleet/story/schedule';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { SYSTEMS } from '@/engine/world/systems';
import { offlineFleetKey, PilotFleet, storyLabKey } from '@/features/fleet/PilotFleet';

const missions = compileSchedule(labSchedule, SYSTEMS);
function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing fixture');
  return value;
}
const m = required(missions[0]);
const site = { systemId: 'solara', stationId: 'solara-orbital' };
const dock = { site, port: 'hangar', trade: 'orbital' } as const;
const drive = { kind: 'drive', speed: 22, throttle: 0.15 } as const;
function initial() {
  let i = 0;
  const profile = createFleet(() => `trial-${++i}`);
  activeShip(profile).site = site;
  return { profile, story: emptyStory() };
}
type State = { profile: FleetProfile; story: Progress };
function request({ profile, story }: State, action: Action) {
  return {
    beat: m.beat,
    revision: profile.revision,
    attempt: story.attempts,
    step: story.active?.step ?? null,
    action,
  };
}
function at(state: State, landed = false): Observation {
  return {
    system: 'solara',
    ship: state.profile.activeId,
    dock: landed ? dock : null,
    port: landed ? 'hangar-1' : null,
    flying: !landed,
  };
}
function advance(state: State, action: Action) {
  const result = transition(
    m,
    state.profile,
    state.story,
    request(state, action),
    at(state, action.kind === 'accept'),
  );
  if (!result.ok) throw new Error(result.message);
  return result;
}
function start() {
  return advance(initial(), { kind: 'accept' });
}
describe('mission schedule', () => {
  it('resolves a valid opening and reports route and balance from data', () => {
    expect(routeReport(missions)).toContain(
      'solara/solara-orbital/hangar-1 | departure → release | public / private | 1 t · 2 min · 350 CR',
    );
    const data: Schedule = structuredClone(labSchedule);
    data.rows.unshift({
      ...required(data.rows[0]),
      beat: 'follow-up',
      requires: ['probe-released'],
    });
    const [later] = compileSchedule(data, SYSTEMS);
    expect(eligible(required(later), emptyStory())).toBe(false);
    const settled = advance(advance(start(), drive), { kind: 'choose', outcome: 'private' });
    expect(eligible(required(later), settled.story)).toBe(true);
    expect(eligible(m, settled.story)).toBe(false);
  });
  it('rejects duplicate IDs, unsafe bindings, impossible ordering and incomplete branches', () => {
    const check = (edit: (s: Schedule) => void) => {
      const s: Schedule = structuredClone(labSchedule);
      edit(s);
      expect(() => compileSchedule(s, SYSTEMS)).toThrow();
    };
    check((s) => s.rows.push(required(s.rows[0])));
    check((s) => s.cards.push(required(s.cards[0])));
    check((s) => required(s.cards[0]).steps.reverse());
    check((s) => (required(required(s.cards[0]).outcomes[0]).facts = []));
    check((s) => (required(s.rows[0]).requires = ['probe-released']));
    check((s) => (required(s.rows[0]).site = 'unknown'));
    check((s) => (required(s.sites.launch).port = 'unknown'));
    check((s) => (s.ending = ['private-data']));
    check((s) => (required(s.rows[0]).mission = 'unknown'));
  });
});
describe('mission transitions', () => {
  it.each(['public', 'private'])(
    'settles %s once across a checkpoint, lost ledger and replay',
    (outcome) => {
      const a = start();
      const b = advance(a, drive);
      const snapshot = JSON.parse(JSON.stringify(b.story));
      const saved = { story: readProgress(snapshot, b.profile, missions), profile: b.profile };
      const choice = { kind: 'choose', outcome } as const;
      const c = advance(saved, choice);
      expect(a.story.active?.step).toBe('departure');
      expect(c.story.active).toBeNull();
      expect(c.profile.credits).toBe(a.profile.credits + 350);
      expect(c.story.receipts).toEqual([
        expect.objectContaining({
          outcome,
          credits: 350,
          facts: ['probe-released', `${outcome}-data`],
          entitlements: outcome === 'public' ? ['survey-feed'] : [],
        }),
      ]);
      expect(c.profile.career.ledger[0]?.delta).toBe(350);
      for (let i = 0; i < 20; i++) recordBalance(c.profile, 1, 'test');
      expect(c.profile.career.ledger.some((item) => item.label === m.card.title)).toBe(false);
      expect(transition(m, c.profile, c.story, request(saved, choice), at(c)).ok).toBe(false);
      expect(() => advance(c, { kind: 'accept' })).toThrow();
      expect(readProgress(c.story, c.profile, [])).toEqual(c.story);
      expect(fleetProfileSchema.safeParse(c.profile).success).toBe(true);
    },
  );
  it('checks live berth, attempt, step, hull, objective, destination and credit cap', () => {
    const first = initial();
    expect(
      transition(m, first.profile, first.story, request(first, { kind: 'accept' }), {
        ...at(first, true),
        port: 'hangar-2',
      }).ok,
    ).toBe(false);
    const a = start();
    const abandoned = advance(a, { kind: 'abandon' });
    const restart = advance(abandoned, { kind: 'accept' });
    expect(restart.story.attempts).toBe(2);
    for (const invalid of [{ attempt: 1 }, { step: 'release' }, { beat: 'other' }, { revision: 0 }])
      expect(
        transition(
          m,
          restart.profile,
          restart.story,
          { ...request(restart, drive), ...invalid },
          at(restart),
        ).ok,
      ).toBe(false);
    for (const invalid of [{ system: 'vesper' }, { ship: 'other' }, { flying: false }])
      expect(
        transition(m, a.profile, a.story, request(a, drive), { ...at(a), ...invalid }).ok,
      ).toBe(false);
    expect(() => advance(a, { ...drive, speed: 19 })).toThrow();
    expect(() => advance(a, { ...drive, throttle: 0 })).toThrow();
    expect(() => advance(a, { kind: 'choose', outcome: 'public' })).toThrow();
    const b = advance(a, drive);
    expect(() => advance(b, { kind: 'choose', outcome: 'other' })).toThrow();
    b.profile.credits = MAX_CREDITS;
    expect(() => advance(b, { kind: 'choose', outcome: 'private' })).toThrow(/Spend/);
    expect(b.story.active?.step).toBe('release');
  });
  it('produces identical receipts with different render rates and a paused clock', () => {
    const run = (fps: number) => {
      let state: State = start();
      const loop = new FixedStepLoop(1 / 120, 0.1, 12);
      let ticks = 0;
      for (let frame = 0; frame < fps * 3; frame++) {
        if (frame >= fps && frame < fps * 2) continue;
        loop.advance(1 / fps, () => {
          if (++ticks === 128) state = advance(state, drive);
          if (ticks === 150) state = advance(state, { kind: 'choose', outcome: 'private' });
        });
      }
      expect(ticks).toBe(240);
      return state.story;
    };
    expect(run(30)).toEqual(run(144));
  });
});
function mockStorage() {
  const data = new Map<string, string>();
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  vi.stubGlobal('localStorage', store);
  return data;
}
afterEach(() => vi.unstubAllGlobals());
describe('local mission storage and freight', () => {
  it('upgrades a legacy fleet, preserves bad or newer saves and detects concurrent writes', () => {
    const data = mockStorage();
    data.set(offlineFleetKey, JSON.stringify(initial().profile));
    const first = new PilotFleet(true, true);
    const saved = () => JSON.parse(required(data.get(offlineFleetKey)));
    expect(saved().story).toEqual(emptyStory());
    const stale = new PilotFleet(true, true);
    first.checkpoint((p) => (p.credits = 222));
    stale.checkpoint((p) => (p.credits = 999));
    expect(stale.storageAvailable).toBe(false);
    expect(saved().credits).toBe(222);
    for (const broken of ['bad', JSON.stringify({ ...initial().profile, story: { version: 2 } })]) {
      data.set(offlineFleetKey, broken);
      const next = new PilotFleet(true, true);
      next.checkpoint((p) => (p.credits = 0));
      expect(next.storageAvailable).toBe(false);
      expect(data.get(offlineFleetKey)).toBe(broken);
    }
  });
  it('rejects malformed or mismatched checkpoints', () => {
    const a = start();
    for (const invalid of [
      { ship: 'wrong' },
      { tonnes: 0 },
      { attempt: 0 },
      { system: 'vesper' },
      { revision: 2 },
      { step: 'foo' },
    ])
      expect(() =>
        readProgress(
          { ...a.story, active: { ...a.story.active, ...invalid } },
          a.profile,
          missions,
        ),
      ).toThrow();
  });
  it('resumes real local data, suspends online and moves cargo only on commit', () => {
    const data = mockStorage();
    const a = start();
    data.set(offlineFleetKey, JSON.stringify({ ...a.profile, story: a.story }));
    const fleet = new PilotFleet(true, true, undefined, undefined, { missions });
    expect(fleet.storyTonnes).toBe(1);
    fleet.connect(false);
    expect(fleet.story).toBeNull();
    expect(fleet.storyCommand(request(a, drive), at(a))).toBe(false);
    fleet.disconnect();
    expect(fleet.story).toEqual(a.story);
    fleet.checkpoint((p) => (activeShip(p).site = null), 0, 'vesper');
    expect(fleet.story?.active?.system).toBe('vesper');
    expect(fleet.storyCommand(request(a, drive), at(a))).toBe(false);
    fleet.checkpoint(() => {}, 0, 'solara');
    expect(fleet.storyCommand(request(a, drive), at(a))).toBe(true);
    const restored = new PilotFleet(true, true, undefined, undefined, { missions });
    expect(restored.story?.active?.step).toBe('release');
    expect(
      restored.storyCommand(
        request(advance(a, drive), { kind: 'choose', outcome: 'public' }),
        at(a),
      ),
    ).toBe(true);
    expect(
      new PilotFleet(true, true, undefined, undefined, { missions }).story?.receipts,
    ).toHaveLength(1);
  });
  it('restores a rehearsal only for the disposable lab and clears it on a fresh chapter', () => {
    const data = mockStorage();
    vi.stubGlobal('sessionStorage', localStorage);
    const open = (lab: 'fresh' | 'resume', castStart?: 'pip') =>
      new PilotFleet(true, false, undefined, undefined, { missions, lab, castStart });
    expect(open('fresh', 'pip').labCast).toBe('pip');
    expect(open('resume').labCast).toBe('pip');
    const record = JSON.parse(data.get(storyLabKey) ?? '{}');
    data.set(storyLabKey, JSON.stringify({ ...record, labCast: 'unknown' }));
    expect(open('resume').labCast).toBeUndefined();
    open('fresh', 'pip');
    open('fresh');
    expect(open('resume').labCast).toBeUndefined();
    expect(data.has(offlineFleetKey)).toBe(false);
  });

  it('enforces combined load, preserves ordinary goods, clears on loss and isolates the lab', () => {
    const data = mockStorage();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
    });
    const full = initial();
    activeShip(full.profile).cargo = 2;
    expect(() => advance(full, { kind: 'accept' })).toThrow(/capacity/);
    const a = start();
    const ship = activeShip(a.profile);
    expect(fitStats(fitFor(a.profile, ship, 1)).mass).toBeCloseTo(
      fitStats(fitFor(a.profile, ship)).mass + 1,
    );
    data.set(storyLabKey, JSON.stringify({ ...a.profile, story: a.story }));
    const fleet = new PilotFleet(true, false, undefined, undefined, { missions, lab: 'resume' });
    const ctx = { dock, systemId: 'solara' };
    expect(fleet.command({ kind: 'cargo', ship: ship.id, tonnes: 2 }, ctx, vi.fn())).toBe(false);
    expect(fleet.command({ kind: 'trade', side: 'buy', good: 'ore', units: 2 }, ctx, vi.fn())).toBe(
      false,
    );
    expect(fleet.command({ kind: 'contract', job: 'courier' }, ctx, vi.fn())).toBe(false);
    expect(fleet.command({ kind: 'cargo', ship: ship.id, tonnes: 1 }, ctx, vi.fn())).toBe(true);
    expect(fleet.storyTonnes).toBe(1);
    fleet.checkpoint((p) => {
      const loaded = activeShip(p);
      loaded.status = 'destroyed';
      loaded.hull = 0;
    });
    expect(fleet.storyTonnes).toBe(0);
    expect(fleet.story?.receipts).toHaveLength(0);
    expect(data.has(offlineFleetKey)).toBe(false);
  });
});
