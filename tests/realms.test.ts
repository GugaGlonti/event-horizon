import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Texture,
  type WebGLRenderer,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { MAIN_REALM_ID, REALMS } from '@/engine/realms/realmDirectory';
import {
  MAIN_REALM,
  resolveRealm,
  validateRealm,
  withScenarioAsteroids,
} from '@/engine/realms/realmWorlds';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { FrameCapture } from '@/engine/rendering/FrameCapture';
import { trackPhysicalLightingLookup } from '@/engine/rendering/physicalLightingLookup';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import {
  computerVoice,
  lastMainSystem,
  pauseWhenUnfocused,
  recentRealms,
  rememberComputerVoice,
  rememberPauseWhenUnfocused,
  rememberRealm,
  rememberSystem,
} from '@/features/realms/realmStorage';
import { serverConfig } from '../server/config';

afterEach(() => vi.unstubAllGlobals());

describe('realm catalogue', () => {
  it('keeps realm names paired with their saved and linked IDs', () => {
    expect(Object.fromEntries(REALMS.map(({ id, name }) => [id, name]))).toEqual({
      'event-horizon': 'Main Universe',
      'structure-lab': 'Asset Library',
      'character-lab': 'Characters & Interiors',
      'story-lab': 'Story & Missions',
      'flight-range': 'Flight Range',
      'fleet-lab': 'Shipyard & Fleet',
      'planetary-lab': 'Planets & Terrain',
      'capital-lab': 'Cities & Weather',
      'docking-lab': 'Landing & Docking',
      'combat-arena': 'Combat Arena',
      'ground-combat': 'Ground Combat',
      'transition-range': 'Hyperspace & Multiplayer',
      sandbox: 'Sandbox',
    });
  });

  it('keeps the existing galaxy and hides test worlds unless explicitly enabled', () => {
    expect(resolveRealm(MAIN_REALM_ID)?.systems).toBe(SYSTEMS);
    expect(SYSTEMS).toHaveLength(10);
    expect(resolveRealm('unknown-realm', true)).toBeUndefined();
    for (const metadata of REALMS.filter((entry) => entry.category === 'TEST')) {
      expect(resolveRealm(metadata.id)).toBeUndefined();
      expect(resolveRealm(metadata.id, true)?.metadata.persistence).toBe('DISPOSABLE');
    }
    expect(serverConfig({}).testRealms).toBe(false);
    expect(() => serverConfig({ SERVER_HOST: '0.0.0.0', SERVER_TEST_REALMS: 'true' })).toThrow(
      /loopback/,
    );
  });

  it('resolves every authored starting pose deterministically and keeps isolated scopes', () => {
    for (const metadata of REALMS) {
      const realm = resolveRealm(metadata.id, true);
      if (!realm) throw new Error('Unregistered realm');
      expect(() => validateRealm(realm)).not.toThrow();
      for (const scenario of realm.scenarios) {
        const definition = realm.systems.find((system) => system.id === scenario.systemId);
        if (!definition) throw new Error('Missing scenario system');
        const setup = () =>
          scenarioPose(new SystemRuntime(definition, scenario.time), scenario.location);
        const pose = setup();
        expect(setup()).toEqual(pose);
        expect(
          [...pose.position, ...pose.velocity, ...pose.orientation].every(Number.isFinite),
        ).toBe(true);
        expect(Math.hypot(...pose.orientation)).toBeCloseTo(1);
      }
    }
    const transition = resolveRealm('transition-range', true);
    if (!transition) throw new Error('Missing Hyperspace & Multiplayer');
    expect(transition.systems.map((system) => system.id)).toEqual(['solara', 'vesper', 'aether']);
    expect(transition.systems[1]?.galacticPosition).not.toEqual(
      SYSTEMS.find((system) => system.id === 'vesper')?.galacticPosition,
    );
    const authority = new MultiplayerWorld('solara', 'test-room', 30, transition, 'alpha');
    authority.addPlayer('pilot', 'Pilot');
    expect(authority.canTravel('pilot', 'meridian')).toBe(false);
    expect(() => new MultiplayerWorld('meridian', 'test-room', 30, transition)).toThrow();
  });

  it('rejects invalid starts, duplicate scenario IDs, and unauthorized capability changes', () => {
    const lab = resolveRealm('flight-range', true);
    if (!lab) throw new Error('Missing Flight Range');
    expect(() => validateRealm({ ...lab, startSystemId: 'missing-system' })).toThrow(
      /starting system/,
    );
    expect(() =>
      validateRealm({ ...lab, scenarios: [...lab.scenarios, ...lab.scenarios] }),
    ).toThrow(/scenario identity/);
    expect(() =>
      validateRealm({
        ...lab,
        metadata: { ...MAIN_REALM.metadata, id: lab.metadata.id },
      } as typeof lab),
    ).toThrow(/capability policy/);
  });

  it('rejects unsafe patrols and oversized waves before launching the arena', () => {
    const arena = resolveRealm('combat-arena', true);
    const start = arena?.scenarios[0];
    if (!arena || !start) throw Error('Missing arena');
    expect(() =>
      validateRealm({
        ...arena,
        scenarios: [
          {
            ...start,
            encounter: {
              kind: 'zones',
              zones: [{ id: 'near', name: 'Near', position: [0, 0, -2000], count: 2 }],
            },
          },
        ],
      }),
    ).toThrow(/unsafe arrival/);
    expect(() =>
      validateRealm({
        ...arena,
        scenarios: [{ ...start, encounter: { kind: 'waves', sizes: [1, 11] } }],
      }),
    ).toThrow(/waves/);
  });

  it('creates a disposable copy for a bounded sandbox field and leaves the catalogue intact', () => {
    const sandbox = resolveRealm('sandbox', true);
    if (!sandbox) throw new Error('Missing sandbox');
    const preset = sandbox.scenarios.find((scenario) => scenario.configurableAsteroids);
    const disposable = withScenarioAsteroids(sandbox, preset, { asteroids: 2 });
    expect(disposable.systems[0]?.fixedAsteroids).toHaveLength(2);
    expect(sandbox.systems[0]?.fixedAsteroids?.length).toBeGreaterThan(2);
    expect(() => withScenarioAsteroids(sandbox, preset, { asteroids: 100 })).toThrow(
      /debris count/,
    );
    expect(() => withScenarioAsteroids(MAIN_REALM, preset, { asteroids: 2 })).toThrow(
      /debris count/,
    );
  });
});

it('keeps Main progress separate from disposable test activity and bounds recents', () => {
  const contents = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => contents.get(key) ?? null,
    setItem: (key: string, value: string) => contents.set(key, value),
  });
  rememberSystem(MAIN_REALM_ID, 'vesper');
  for (const { id } of REALMS) {
    rememberRealm(id);
    if (id !== MAIN_REALM_ID) rememberSystem(id, 'lab-only');
  }
  expect(lastMainSystem()).toBe('vesper');
  expect(contents.size).toBe(2);
  expect(computerVoice(MAIN_REALM_ID)).toBe('SERENA');
  rememberComputerVoice(MAIN_REALM_ID, 'ATLAS');
  rememberComputerVoice('flight-range', 'ECHO');
  expect(computerVoice(MAIN_REALM_ID)).toBe('ATLAS');
  expect(computerVoice('flight-range')).toBe('ECHO');
  expect(pauseWhenUnfocused(MAIN_REALM_ID)).toBe(false);
  rememberPauseWhenUnfocused('docking-lab', true);
  expect(pauseWhenUnfocused('docking-lab')).toBe(true);
  expect(pauseWhenUnfocused(MAIN_REALM_ID)).toBe(false);
  rememberPauseWhenUnfocused('docking-lab', false);
  expect(pauseWhenUnfocused('docking-lab')).toBe(false);
  expect(recentRealms()).toEqual(['sandbox', 'transition-range', 'ground-combat', 'combat-arena']);
});

it('serializes a complete foreground benchmark and tags captures interrupted by hidden frames', () => {
  const capture = new FrameCapture();
  capture.start();
  for (let i = 0; i < 3000; i++) capture.push(20);
  expect(JSON.parse(JSON.stringify(capture.report()))).toMatchObject({
    valid: true,
    complete: true,
    seconds: 60,
    frames: 3000,
    fps: 50,
    lowOnePercent: 50,
    p50: 20,
    p95: 20,
    p99: 20,
    longFrames: 0,
  });
  capture.start();
  capture.push(301, false);
  expect(capture.report()).toMatchObject({ valid: false, complete: false, longFrames: 1 });
});

it('releases the shared lighting lookup before disposing the last flight renderer', () => {
  const scene = new Scene();
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  scene.add(mesh);
  const camera = new PerspectiveCamera();
  const texture = new Texture();
  const disposed: string[] = [];
  texture.addEventListener('dispose', () => disposed.push('lookup'));
  const makeRenderer = (label: string) => {
    const render = vi.fn();
    const dispose = vi.fn(() => disposed.push(label));
    const properties = new Map([[mesh.material, { uniforms: { dfgLUT: { value: texture } } }]]);
    const renderer = { render, dispose, properties } as unknown as WebGLRenderer;
    trackPhysicalLightingLookup(renderer);
    renderer.render(scene, camera);
    expect(render).toHaveBeenCalledWith(scene, camera);
    return renderer;
  };
  const first = makeRenderer('first');
  const second = makeRenderer('second');
  first.dispose();
  expect(disposed).toEqual(['first']);
  second.dispose();
  expect(disposed).toEqual(['first', 'lookup', 'second']);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
