import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAIN_REALM_ID, REALMS } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { rememberCamera, resetCamera } from '@/features/assets/inspectionCamera';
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
        const selection = { realmId: id, scenarioId: scenario.id };
        const fields = testFields(selection);
        if (!fields) throw Error('Missing test link');
        expect(readTestLink(testUrl(base, fields).searchParams)).toEqual(selection);
      }
    }
    expect(testFields({ realmId: MAIN_REALM_ID })).toBeUndefined();
    for (const realm of [MAIN_REALM_ID, 'unknown', ''])
      expect(readTestLink(new URLSearchParams({ realm, scenario: 'inspection' }))).toBeUndefined();
    expect(
      readTestLink(
        new URLSearchParams('realm=fleet-lab&resumeVisit=true&online=true&systemId=vesper'),
      ),
    ).toEqual({ realmId: 'fleet-lab' });
  });

  it('keeps bounded settings including zero and removes obsolete fields on navigation', () => {
    const link = testUrl(base, { realm: 'sandbox', scenario: 'field', time: 0, asteroids: 0 });
    expect(readTestLink(link.searchParams)?.setup).toEqual({ time: 0, asteroids: 0 });
    const invalid = new URLSearchParams(
      'realm=sandbox&scenario=field&time=NaN&altitude=-1&heading=181&asteroids=2.3',
    );
    expect(readTestLink(invalid)?.setup).toBeUndefined();
    const next = testUrl(link, {
      realm: 'assets',
      tab: 'architecture',
      category: 'Furniture & Props',
      asset: '01',
      part: 'A + B',
    });
    expect(next.searchParams.get('part')).toBe('A + B');
    expect(next.searchParams.has('scenario')).toBe(false);
    expect(readTestLink(next.searchParams)).toEqual({ realmId: 'structure-lab' });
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
