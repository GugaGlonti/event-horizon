import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordBalance, visit } from '@/engine/fleet/commerce';
import { createFleet } from '@/engine/fleet/fleetOperations';
import {
  type FleetCommand,
  type FleetProfile,
  fleetProfileSchema,
  MAX_CREDITS,
} from '@/engine/fleet/fleetTypes';
import { activeShip, fitFor, fitStats } from '@/engine/fleet/shipFit';
import { availablePort, consequences, contacts, monograms } from '@/engine/fleet/story/discovery';
import { discoverySchedule, labSchedule } from '@/engine/fleet/story/labSchedule';
import { productions } from '@/engine/fleet/story/productions';
import {
  type Action,
  currentNode,
  eligible,
  emptyStory,
  entitled,
  type Observation,
  objectiveAt,
  type Progress,
  readProgress,
  responses,
  transition,
} from '@/engine/fleet/story/progress';
import { compileSchedule, routeReport, type Schedule } from '@/engine/fleet/story/schedule';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { SYSTEMS } from '@/engine/world/systems';
import { offlineFleetKey, PilotFleet, storyLabKey } from '@/features/fleet/PilotFleet';
import { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const missions = compileSchedule(labSchedule, SYSTEMS);
function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing fixture');
  return value;
}
const m = required(missions[0]);
const site = { systemId: 'solara', stationId: 'solara-orbital' };
const dock = { site, clearance: [16, 8, 16], trade: 'orbital' } as const;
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

describe('mission discovery', () => {
  it('resumes an in-flight detour in the manifest system without touching a Main job', () => {
    const data = mockStorage();
    vi.stubGlobal('sessionStorage', localStorage);
    const main = initial().profile;
    data.set(offlineFleetKey, JSON.stringify(main));
    const fleet = new PilotFleet(true, true);
    expect(
      fleet.command(
        { kind: 'contract', job: 'courier' },
        { dock, systemId: site.systemId },
        vi.fn(),
      ),
    ).toBe(true);
    const original = data.get(offlineFleetKey);
    const a = start();
    activeShip(a.profile).site = null;
    const run = required(a.story.active ?? undefined);
    run.system = 'vesper';
    data.set(storyLabKey, JSON.stringify({ ...a.profile, story: a.story }));
    const lab = required(resolveRealm('story-lab', true));
    const checkpoint = required(lab.scenarios.find((s) => s.id === 'resume'));
    const session = new FlightSession(lab, checkpoint, undefined, undefined, true);
    expect(session.exploration.world.definition.id).toBe('vesper');
    expect(session.fleet.story?.active?.ship).toBe(run.ship);
    expect(session.fleet.storyTonnes).toBe(1);
    expect(data.get(offlineFleetKey)).toBe(original);
  });

  const catalogue = compileSchedule(discoverySchedule, SYSTEMS);
  const contact = required(
    catalogue.find((m) => m.entry?.kind === 'contact' && m.entry.actor === 'socket'),
  );
  const berth = { systemId: contact.site.system, stationId: contact.site.station };
  function meet() {
    const state = initial();
    activeShip(state.profile).site = berth;
    const here: Observation = {
      ...at(state, true),
      actor: 'socket',
      dock: { ...dock, site: berth },
      port: 'pad-2',
    };
    const begin = {
      ...request(state, { kind: 'dialogue', node: 'socket.relay', command: 'advance' }),
      beat: contact.beat,
    };
    const pending = transition(contact, state.profile, state.story, begin, here);
    if (!pending.ok) throw Error(pending.message);
    const accept = {
      ...request(pending, { kind: 'dialogue', node: 'socket.test', command: { confirm: 'take' } }),
      beat: contact.beat,
    };
    return { state: pending, here, accept };
  }
  it('holds a mission crossing under cover until travel admits the destination and releases its camera', async () => {
    const data = mockStorage();
    vi.stubGlobal('sessionStorage', localStorage);
    const { state, here, accept } = meet();
    const run = transition(contact, state.profile, state.story, accept, here);
    if (!run.ok) throw Error(run.message);
    activeShip(run.profile).site = null;
    data.set(storyLabKey, JSON.stringify({ ...run.profile, story: run.story }));
    const lab = required(resolveRealm('story-lab', true));
    const s = new FlightSession(
      lab,
      required(lab.scenarios.find((c) => c.id === 'resume')),
      undefined,
      undefined,
      true,
    );
    const travel = s.exploration;
    useExplorationStore.setState({ soundEnabled: false });
    try {
      travel.mount(s.position);
      travel.selectDestination('vesper');
      expect(s.travelView).toBeUndefined();
      expect(travel.beginJump()).toBe(true);
      expect(s.travelView).toBe('cinematic');
      await new Promise((resolve) => setTimeout(resolve, 0));
      for (let i = 0; i < 1200 && travel.world.definition.id === 'solara'; i++) s.advance(0.1);
      expect(travel.world.definition.id).toBe('vesper');
      expect(travel.jump.coverage).toBe(1);
      expect(s.travelView).toBe('cinematic');
      travel.markArrivalReady('vesper');
      for (let i = 0; i < 1200 && travel.jump.busy; i++) s.advance(0.1);
      expect(travel.jump.busy).toBe(false);
      expect(s.travelView).toBeUndefined();
      expect(s.fleet.story?.active?.system).toBe('vesper');
      expect(s.fleet.story?.receipts).toHaveLength(0);
    } finally {
      travel.dispose();
      useExplorationStore.setState(useExplorationStore.getInitialState(), true);
      useFlightStore.setState(useFlightStore.getInitialState(), true);
    }
  });
  it('saves a pending question without accepting or letting stale replies change it', () => {
    const { state, here, accept } = meet();
    const speak = (action: Action) =>
      transition(contact, state.profile, state.story, { ...accept, action }, here);
    expect(speak({ kind: 'accept' }).ok).toBe(false);
    expect(speak({ kind: 'dialogue', node: 'socket.test', command: 'skip' }).ok).toBe(false);
    const question = speak({
      kind: 'dialogue',
      node: 'socket.test',
      command: { confirm: 'details' },
    });
    if (!question.ok) throw Error(question.message);
    const saved = readProgress(
      JSON.parse(JSON.stringify(question.story)),
      question.profile,
      catalogue,
    );
    expect(saved.active).toBeNull();
    expect(saved.pending?.node).toBe('socket.report');
    expect(saved.pending?.history.join(' ')).toContain('Has anyone reported');
    expect(transition(contact, question.profile, saved, accept, here).ok).toBe(false);
    expect(() =>
      readProgress(
        { ...saved, pending: { ...saved.pending, node: 'pip.wind' } },
        question.profile,
        catalogue,
      ),
    ).toThrow();
  });
  it('logs missed instructions, gates questions and confirms each terminal result once', () => {
    const chapter = required(catalogue[0]);
    const state = initial();
    const run = (s: State, action: Action, terminal = true) =>
      transition(chapter, s.profile, s.story, request(s, action), {
        ...at(s, action.kind === 'accept'),
        terminal,
      });
    const accepted = run(state, { kind: 'accept' });
    if (!accepted.ok) throw Error(accepted.message);
    const ready = run(accepted, drive);
    if (!ready.ok) throw Error(ready.message);
    expect(ready.story.active?.transcript?.join(' ')).toContain('Open the transmitter');
    expect(run(ready, { kind: 'choose', outcome: 'public' }).ok).toBe(false);
    const skip = { kind: 'dialogue', node: 'socket.packet', command: 'skip' } as const;
    expect(run(ready, skip, false).ok).toBe(false);
    const pending = run(ready, skip);
    if (!pending.ok) throw Error(pending.message);
    expect(readProgress(pending.story, pending.profile, catalogue).pending?.node).toBe(
      'pip.channel',
    );
    expect(() =>
      readProgress(
        { ...pending.story, pending: { ...pending.story.pending, node: 'pip.follow-up' } },
        pending.profile,
        catalogue,
      ),
    ).toThrow(/pending dialogue/);
    expect(run(pending, skip).ok).toBe(false);
    expect(run(pending, { ...skip, node: 'pip.channel' }).ok).toBe(false);
    const choose = { ...skip, node: 'pip.channel', command: { confirm: 'public' } };
    expect(run(pending, { ...choose, command: { confirm: 'repeat' } }).ok).toBe(false);
    const done = run(pending, choose);
    if (!done.ok) throw Error(done.message);
    expect(done.story.pending).toBeUndefined();
    expect(run(done, choose).ok).toBe(false);
    const log = done.story.receipts[0]?.transcript?.join(' ');
    expect(log).toContain('Open broadcast');
    expect(log).toContain('transmitter');
    expect(
      responses(chapter, { ...pending.story, receipts: done.story.receipts }).some(
        (r) => r.id === 'repeat',
      ),
    ).toBe(true);
  });
  it('hides future and unidentified people, disambiguates emblems and prioritizes the active objective', () => {
    const { state, here, accept } = meet();
    const future = { ...contact, beat: 'future', requires: ['not-yet'] };
    const leads = contacts(
      [...catalogue, future],
      SYSTEMS,
      state.profile,
      state.story,
      () => false,
    );
    expect(leads).toHaveLength(3);
    expect(leads.filter((c) => c.face).map((c) => c.name)).toEqual(['Pip', 'Socket']);
    expect(leads[2]).toMatchObject({
      name: 'Unknown signal',
      face: null,
      emblem: '?',
      pay: null,
      load: null,
    });
    expect(monograms(['Ada', 'Adam', 'Ada Bell', 'Amal Bee'])).toEqual(['A', 'A2', 'AB', 'AB2']);
    const result = transition(contact, state.profile, state.story, accept, here);
    if (!result.ok) throw new Error(result.message);
    const after = contacts(catalogue, SYSTEMS, result.profile, result.story, () => false);
    expect(after[0]).toMatchObject({ active: true, name: 'Socket', blocker: null });
    expect(after[1]?.blocker).toMatch(/active mission/);
    expect(result.story.active?.transcript?.[0]).toContain('Socket');
    expect(readProgress(result.story, result.profile, catalogue)).toEqual(result.story);
  });
  it('rejects remote, wrong actor and mismatched port requests and admits a walk-in from a compatible pad', () => {
    const { state, here, accept } = meet();
    const before = structuredClone(state.story);
    for (const override of [
      { actor: undefined },
      { actor: 'pip' as const },
      { port: 'pad-4' },
      { dock },
      { dock: null },
      { flying: true },
      { system: 'vesper' },
    ]) {
      expect(
        transition(contact, state.profile, state.story, accept, { ...here, ...override }).ok,
      ).toBe(false);
    }
    expect(
      transition(contact, state.profile, state.story, accept, { ...here, port: 'pad-3' }).ok,
    ).toBe(true);
    expect(state.story).toEqual(before);
  });
  it('allows the current lease and alternate berths and reports a completely occupied port', () => {
    const { state } = meet();
    const taken = new Map<string, string>();
    const port = () => availablePort(contact.site, taken, 'pilot');
    taken.set(`${contact.site.station}/pad-2`, 'other');
    expect(port()).toBe('pad-1');
    for (const pad of ['pad-1', 'pad-3']) taken.set(`${contact.site.station}/${pad}`, 'other');
    expect(port()).toBeUndefined();
    expect(
      contacts(catalogue, SYSTEMS, state.profile, state.story, () => !port())[0]?.blocker,
    ).toMatch(/busy/);
    taken.set(`${contact.site.station}/pad-3`, 'pilot');
    expect(port()).toBe('pad-3');
  });
  it('validates recovery, compatible pads and physical presence during schedule compilation', () => {
    for (const site of [{ ...m.site }, { ...contact.site, alternatives: ['missing'] }]) {
      expect(() =>
        compileSchedule(
          { ...discoverySchedule, sites: { ...discoverySchedule.sites, arrivals: site } },
          SYSTEMS,
        ),
      ).toThrow();
    }
    const invalid = structuredClone(discoverySchedule);
    const entry = required(invalid.rows[0]).entry;
    if (entry?.kind !== 'chapter') throw new Error('Missing opening');
    entry.recovery = 'missing';
    expect(() => compileSchedule(invalid, SYSTEMS)).toThrow(/recovery/);
  });
});

describe('receipt-based contact support', () => {
  const catalogue = compileSchedule(discoverySchedule, SYSTEMS);
  const pip = required(catalogue.find((m) => m.beat === 'pip-check'));
  const socket = required(catalogue.find((m) => m.beat === 'socket-check'));
  const chapter = required(catalogue[0]);
  function settle(outcome: string) {
    const act = (s: State, action: Action) => {
      const result = transition(chapter, s.profile, s.story, request(s, action), {
        ...at(s, action.kind === 'accept'),
        terminal: true,
      });
      if (!result.ok) throw Error(result.message);
      return result;
    };
    const accepted = act(initial(), { kind: 'accept' });
    const data = act(accepted, drive);
    const ready = act(data, { kind: 'dialogue', node: 'socket.packet', command: 'skip' });
    return act(ready, { kind: 'dialogue', node: 'pip.channel', command: { confirm: outcome } });
  }
  it.each(['public', 'private'])(
    'keeps %s evidence after a new name, ship, contracts and two reloads',
    (outcome) => {
      const data = mockStorage();
      vi.stubGlobal('sessionStorage', localStorage);
      const paid = settle(outcome);
      data.set(storyLabKey, JSON.stringify({ ...paid.profile, story: paid.story }));
      const load = () =>
        new PilotFleet(true, false, undefined, undefined, {
          lab: 'resume',
          missions: catalogue,
        });
      const fleet = load();
      const profile = () => required(fleet.getSnapshot().profile ?? undefined);
      const command = (command: FleetCommand) => {
        expect(
          fleet.command(command, { dock }, () => {
            throw Error('Offline only');
          }),
          fleet.getSnapshot().message,
        ).toBe(true);
      };
      command({ kind: 'identity', name: 'Night Watch', face: 'fetch', affiliation: 'survey' });
      command({ kind: 'buy-ship', model: 'mule' });
      const mule = required(profile().ships.find((ship) => ship.model === 'mule'));
      command({ kind: 'retrieve', ship: mule.id });
      for (let i = 0; i < 17; i++) {
        command({ kind: 'contract', job: 'survey' });
        fleet.checkpoint((p) => visit(p.career, 'vesper'));
        command({ kind: 'settle' });
      }
      const restored = load();
      expect(restored.restored).toBe(true);
      const saved = required(restored.getSnapshot().profile ?? undefined);
      const story = required(restored.story ?? undefined);
      expect(saved.career.name).toBe('Night Watch');
      expect(saved.activeId).toBe(mule.id);
      expect(saved.career.history).toHaveLength(12);
      expect(saved.career.reputation.survey).toBe(17);
      expect(saved.career.ledger.some((line) => line.label === m.card.title)).toBe(false);
      expect(story).toEqual(paid.story);
      expect(story.receipts[0]?.transcript?.join(' ')).toContain('Rookie');
      expect(entitled(story, 'survey-feed')).toBe(outcome === 'public');
      const notes = consequences(catalogue, story);
      expect(notes.get(1)).toEqual([
        expect.stringContaining(outcome === 'public' ? 'Pip ·' : 'Socket ·'),
      ]);
      expect(currentNode(pip, story)?.id).toBe(outcome === 'public' ? 'pip.shared' : 'pip.wind');
      expect(currentNode(socket, story)?.id).toBe(
        outcome === 'private' ? 'socket.trusted' : 'socket.relay',
      );
      const recovery = required(
        compileSchedule(productions.recorder.schedule, SYSTEMS).find(
          (m) => m.beat === 'last-contact',
        ),
      );
      expect(currentNode(recovery, story)?.id).toBe(
        outcome === 'private' ? 'socket.trusted-fix' : 'socket.loop',
      );
      expect(eligible(chapter, story)).toBe(false);
      expect(load().getSnapshot().profile?.credits).toBe(profile().credits);
      expect(data.has(offlineFleetKey)).toBe(false);
    },
  );

  it.each([
    ['public', pip, 'pip.shared', 'pip.recorder', 10, 0.05],
    ['private', socket, 'socket.trusted', 'socket.test', 12, 0.06],
  ] as const)(
    'uses the %s introduction and assisted departure through the live transition',
    (outcome, job, intro, question, speed, throttle) => {
      const paid = settle(outcome);
      const berth = { systemId: job.site.system, stationId: job.site.station };
      activeShip(paid.profile).site = berth;
      const here: Observation = {
        ...at(paid, true),
        actor: job === pip ? 'pip' : 'socket',
        dock: { ...dock, site: berth },
        port: 'pad-2',
      };
      const act = (s: State, action: Action) =>
        transition(
          job,
          s.profile,
          s.story,
          { ...request(s, action), beat: job.beat },
          action.kind === 'drive' ? at(s) : here,
        );
      const ask: Action = { kind: 'dialogue', node: intro, command: 'skip' };
      expect(act({ ...paid, story: emptyStory() }, ask).ok).toBe(false);
      const offer = act(paid, ask);
      if (!offer.ok) throw Error(offer.message);
      const run = act(offer, { kind: 'dialogue', node: question, command: { confirm: 'take' } });
      if (!run.ok) throw Error(run.message);
      run.story = readProgress(JSON.parse(JSON.stringify(run.story)), run.profile, catalogue);
      const lead = contacts(catalogue, SYSTEMS, run.profile, run.story, () => false).find(
        (c) => c.active,
      );
      expect(lead?.objective).toContain(`${speed} m/s`);
      expect(run.story.active?.transcript).toContain(lead?.objective);
      const target = { kind: 'drive', speed, throttle } as const;
      expect(act(run, { ...target, speed: speed - 1 }).ok).toBe(false);
      expect(act(run, { ...target, throttle: throttle - 0.01 }).ok).toBe(false);
      expect(act(run, target).ok).toBe(true);
      expect(objectiveAt(job, emptyStory(), 'departure')).toMatchObject({
        speed: 20,
        throttle: 0.1,
      });
    },
  );

  it('does not reveal a hidden contact or grant a duplicate right from a second beat', () => {
    const paid = settle('public');
    if (pip.entry?.kind !== 'contact') throw Error('Missing fixture');
    const hidden = { ...pip, entry: { ...pip.entry, unknown: true } };
    expect(consequences([hidden], paid.story).size).toBe(0);
    expect(consequences([hidden], { ...paid.story, met: [pip.beat] }).size).toBe(1);
    const second = { ...m, beat: 'second-run' };
    const act = (s: State, action: Action) => {
      const res = transition(
        second,
        s.profile,
        s.story,
        { ...request(s, action), beat: second.beat },
        at(s, action.kind === 'accept'),
      );
      if (!res.ok) throw Error(res.message);
      return res;
    };
    const next = act(act(act(paid, { kind: 'accept' }), drive), {
      kind: 'choose',
      outcome: 'public',
    });
    expect(next.story.receipts.flatMap((r) => r.entitlements)).toEqual(['survey-feed']);
    expect(eligible(second, next.story)).toBe(false);
    expect(consequences(catalogue, next.story).size).toBe(1);
  });

  it('rejects unknown support evidence, wrong speakers and changed checkpoint keys', () => {
    for (const change of [
      { fact: 'missing' },
      { entitlement: 'missing' },
      { briefing: 'socket.trusted' },
      { departure: { ...pip.support?.departure, id: 'wrong' } },
    ]) {
      const data = structuredClone(discoverySchedule);
      Object.assign(required(data.rows.find((row) => row.beat === pip.beat)?.support), change);
      expect(() => compileSchedule(data, SYSTEMS)).toThrow(/support/);
    }
  });
});

describe('Last Contact production', () => {
  const catalogue = compileSchedule(productions.recorder.schedule, SYSTEMS);
  const job = required(catalogue.find((c) => c.beat === productions.recorder.scene.beat));
  it.each(['public', 'private'])('requires live departure and confirms %s once', (outcome) => {
    const state = initial();
    const berth = { systemId: job.site.system, stationId: job.site.station };
    activeShip(state.profile).site = berth;
    const here: Observation = {
      ...at(state, true),
      actor: 'socket',
      dock: { ...dock, site: berth },
      port: 'pad-2',
    };
    const fly = { ...at(state), terminal: true };
    const act = (s: State, action: Action, where: Observation) =>
      transition(job, s.profile, s.story, { ...request(s, action), beat: job.beat }, where);
    const ok = (s: State, action: Action, where: Observation) => {
      const result = act(s, action, where);
      if (!result.ok) throw Error(result.message);
      return result;
    };
    const enter: Action = { kind: 'dialogue', node: 'socket.loop', command: 'advance' };
    expect(act(state, enter, { ...here, actor: 'pip' }).ok).toBe(false);
    expect(act(state, enter, { ...here, port: 'unknown' }).ok).toBe(false);
    const offer = ok(state, enter, here);
    const run = ok(
      offer,
      { kind: 'dialogue', node: 'socket.carry', command: { confirm: 'take' } },
      here,
    );
    const launch: Action = { kind: 'drive', speed: 30, throttle: 0.15 };
    expect(act(run, launch, here).ok).toBe(false);
    expect(act(run, { ...launch, speed: 29 }, fly).ok).toBe(false);
    expect(act(run, { ...launch, throttle: 0.14 }, fly).ok).toBe(false);
    const answer: Action = { kind: 'dialogue', node: 'socket.fix', command: { confirm: outcome } };
    expect(act(run, answer, fly).ok).toBe(false);
    const ready = ok(run, launch, fly);
    ready.story = readProgress(JSON.parse(JSON.stringify(ready.story)), ready.profile, catalogue);
    expect(act(ready, answer, { ...fly, terminal: false }).ok).toBe(false);
    const paid = ok(ready, answer, fly);
    expect(paid.story.receipts[0]).toMatchObject({
      outcome,
      credits: 420,
      facts: ['fix-delivered', outcome === 'public' ? 'fleet-alerted' : 'rescue-alerted'],
    });
    expect(paid.profile.credits).toBe(state.profile.credits + 420);
    expect(paid.story.active).toBeNull();
    expect(act(paid, answer, fly).ok).toBe(false);
  });
});
