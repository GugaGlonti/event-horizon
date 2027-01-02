import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAIN_REALM_ID, REALMS } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { rememberCamera, resetCamera } from '@/features/assets/inspectionCamera';
import { scenarioDestination } from '@/features/realms/launchDestinations';
import {
  chapterAction,
  launcherCards,
  launcherGroup,
  searchLauncher,
} from '@/features/realms/launcherCards';
import { readTestLink, testFields, testUrl } from '@/features/realms/testLinks';

const base = new URL('http://localhost/?renderDebug&verifyDpr=1.5#lab');
afterEach(() => vi.unstubAllGlobals());

describe('development links', () => {
  it('round-trips every authored start without admitting Main or a network intention', () => {
    for (const { id, category } of REALMS) {
      if (category !== 'TEST') continue;
      const realm = resolveRealm(id, true);
      if (!realm) throw Error('Missing test realm');
      for (const scenario of realm.scenarios) {
        if (id === 'structure-lab') throw Error('Library has no flight starts');
        const selection = scenarioDestination(id, scenario.id);
        const fields = testFields(selection);
        if (!fields) throw Error('Missing test link');
        expect(readTestLink(testUrl(base, fields).searchParams)).toEqual(selection);
      }
    }
    expect(testFields({ kind: 'main' })).toBeUndefined();
    for (const realm of [MAIN_REALM_ID, 'unknown', ''])
      expect(readTestLink(new URLSearchParams({ realm, scenario: 'inspection' }))).toBeUndefined();
    expect(
      readTestLink(
        new URLSearchParams('realm=fleet-lab&resumeVisit=true&online=true&systemId=vesper'),
      ),
    ).toEqual({ kind: 'scenario', realmId: 'fleet-lab' });
  });

  it('keeps Main and chapter credits public and separates development tools from flight', () => {
    expect(launcherCards(false, 'vesper').map((entry) => entry.destination)).toEqual([
      { kind: 'main', systemId: 'vesper' },
      chapterAction,
    ]);
    expect(launcherGroup(chapterAction)).toBe('Play');
    expect(testFields(chapterAction)).toBeUndefined();
    const entries = launcherCards(true);
    expect(
      entries.flatMap((e) => (e.realmId && e.realmId !== 'performance' ? [e.realmId] : [])).sort(),
    ).toEqual(REALMS.map((realm) => realm.id).sort());
    expect(
      entries
        .filter((e) => launcherGroup(e.destination) === 'Development Tools')
        .map((e) => e.destination),
    ).toEqual([{ kind: 'library', tab: 'all' }, { kind: 'performance' }]);
    expect(entries.filter((e) => launcherGroup(e.destination) === 'Test Realms')).toHaveLength(11);
    for (const { destination, id, name } of entries) {
      expect(searchLauncher(entries, name).map((e) => e.id)).toContain(id);
      if (id === 'character-lab')
        expect(destination).toEqual({
          kind: 'library',
          tab: 'characters',
          category: 'Walking Scenarios',
        });
      else if (launcherGroup(destination) === 'Test Realms')
        expect(destination).toEqual({ kind: 'scenario', realmId: id });
      const fields = testFields(destination);
      if (fields) expect(readTestLink(testUrl(base, fields).searchParams)).toEqual(destination);
    }
  });

  it.each([
    ['  Wardrobe  ', ['wardrobe']],
    ['walking', ['character-lab']],
    ['compare   motion', ['motion']],
    ['interiors', ['interiors']],
    ['Landing Spots', ['landing']],
    ['reuse', ['reuse']],
    ['characters & interiors', ['character-lab', 'characters']],
    ['characters', ['character-lab', 'characters']],
    ['landing', ['docking-lab', 'landing']],
    ['3D Models', ['models']],
    ['asset-lab', ['models']],
    ['Asset Library', ['structure-lab']],
    ['Character Lab', ['characters']],
    ['Usage & Statistics', ['usage']],
    ['structure lab', ['structure-lab']],
    ['character-lab', ['character-lab']],
    ['missing realm', []],
  ] as const)('routes %s to specific development actions only', (query, expected) => {
    const matches = searchLauncher(launcherCards(true), query);
    expect(matches.map((e) => e.id)).toEqual(expected);
    expect(searchLauncher(launcherCards(false), query)).toEqual([]);
    for (const { destination } of matches) {
      const fields = testFields(destination);
      if (!fields) throw Error(query);
      expect(readTestLink(testUrl(base, fields).searchParams)).toEqual(destination);
    }
  });

  it.each([
    ['assets', { kind: 'library', tab: 'all' }],
    ['assets&tab=bad', { kind: 'library', tab: 'all' }],
    [
      'character-lab&scenario=landed-p8&tab=models',
      { kind: 'scenario', realmId: 'character-lab', scenarioId: 'landed-p8' },
    ],
    [
      'structure-lab&tab=characters&course=rotating-deck',
      { kind: 'course', courseId: 'rotating-deck' },
    ],
    ['structure-lab', { kind: 'library', tab: 'architecture' }],
    ['assets&scenario=studio&online=1', { kind: 'library', tab: 'architecture' }],
    ['structure-lab&tab=models&scenario=bad', { kind: 'library', tab: 'models' }],
    ['character-lab', { kind: 'library', tab: 'characters' }],
    ['character-lab&tab=statistics', { kind: 'library', tab: 'statistics' }],
    ['assets&tab=characters&course=bad', { kind: 'library', tab: 'characters' }],
    ['assets&tab=models&course=sealed-chamber', { kind: 'library', tab: 'models' }],
    ['performance&scenario=studio&time=30', { kind: 'performance' }],
    ['story-lab&scenario=mission-01-aft', { kind: 'chapter', start: 'aft' }],
    [
      'character-lab&scenario=landed-p8&resumeVisit=true',
      { kind: 'scenario', realmId: 'character-lab', scenarioId: 'landed-p8' },
    ],
  ])('normalizes %s without importing unrelated intentions', (query, expected) => {
    expect(readTestLink(new URLSearchParams(`realm=${query}`))).toEqual(expected);
  });

  it.each(['survey-course', 'rotating-deck', 'sealed-chamber'] as const)(
    'round-trips the local %s course',
    (courseId) => {
      const destination = { kind: 'course', courseId } as const;
      const url = testUrl(base, testFields(destination) ?? {});
      expect(url.searchParams.get('tab')).toBe('characters');
      expect(readTestLink(url.searchParams)).toEqual(destination);
    },
  );

  it('keeps bounded settings including zero and removes obsolete fields on navigation', () => {
    const link = testUrl(base, { realm: 'sandbox', scenario: 'field', time: 0, asteroids: 0 });
    expect(readTestLink(link.searchParams)).toMatchObject({
      kind: 'scenario',
      setup: { time: 0, asteroids: 0 },
    });
    const invalid = new URLSearchParams(
      'realm=sandbox&scenario=field&time=NaN&altitude=-1&heading=181&asteroids=2.3',
    );
    expect(readTestLink(invalid)).toEqual({
      kind: 'scenario',
      realmId: 'sandbox',
      scenarioId: 'field',
    });
    const next = testUrl(link, {
      realm: 'assets',
      tab: 'architecture',
      category: 'Furniture & Props',
      asset: '01',
      part: 'A + B',
    });
    expect(next.searchParams.get('part')).toBe('A + B');
    expect(next.searchParams.has('scenario')).toBe(false);
    expect(readTestLink(next.searchParams)).toEqual({ kind: 'library', tab: 'architecture' });
    expect(testUrl(next, {}).href).toBe(testUrl(base, {}).href);
  });
});

describe('inspection camera memory', () => {
  function storage() {
    const values = new Map<string, string>();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => values.get(key),
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    return values;
  }

  it('restores pan, orientation, distance and lens per view, even on pagehide before teardown', () => {
    const saved = storage();
    const camera = new PerspectiveCamera();
    const target = new Vector3(1, 2, -3);
    const release = rememberCamera('a', camera, target);
    camera.position.set(6, 7, 8);
    camera.lookAt(target);
    camera.zoom = 1.8;
    window.dispatchEvent(new Event('pagehide'));
    expect(saved.size).toBe(1);
    release();
    const next = new PerspectiveCamera();
    const pan = new Vector3();
    rememberCamera('b', next, pan)();
    expect(next.zoom).toBe(1);
    const done = rememberCamera('a', next, pan);
    expect(next.position).toEqual(camera.position);
    expect(next.quaternion.angleTo(camera.quaternion)).toBeCloseTo(0);
    expect(pan).toEqual(target);
    expect(next.zoom).toBe(1.8);
    resetCamera('a');
    done();
    expect(saved.size).toBe(1);
  });

  it('ignores malformed storage and late disposal from a replaced canvas', () => {
    const saved = storage();
    const a = new PerspectiveCamera();
    const stale = rememberCamera('kit', a);
    a.position.x = 5;
    const b = new PerspectiveCamera();
    const current = rememberCamera('kit', b);
    expect(b.position.x).toBe(5);
    b.position.x = 9;
    current();
    stale();
    const check = new PerspectiveCamera();
    rememberCamera('kit', check)();
    expect(check.position.x).toBe(9);
    for (const key of saved.keys()) saved.set(key, '{"zoom":-3}');
    const clean = new PerspectiveCamera();
    rememberCamera('kit', clean)();
    expect(clean.zoom).toBe(1);
    expect(clean.position.x).toBe(0);
  });
});
