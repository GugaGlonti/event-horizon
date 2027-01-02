import { chapterId } from '@/engine/fleet/story/chapterOne/chapterStarts';
import { courseIds } from '@/engine/realms/courseIds';
import { CHARACTER_LAB_ID, realmMetadata, STORY_LAB_ID } from '@/engine/realms/realmDirectory';
import type { ScenarioSetup } from '@/engine/realms/realmTypes';
import {
  type AssetDestination,
  type AssetTab,
  assetTabs,
  type LaunchDestination,
  scenarioDestination,
} from './launchDestinations';

const setupBounds = {
  time: [0, 1000000],
  altitude: [30, 500000],
  heading: [-180, 180],
  asteroids: [0, 8],
} as const;
type NumericSetup = keyof typeof setupBounds;
const setupKeys = Object.keys(setupBounds) as NumericSetup[];

function inRange(key: NumericSetup, value: number) {
  const [min, max] = setupBounds[key];
  return (
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (key !== 'asteroids' || Number.isInteger(value))
  );
}

export function validSetup(setup: ScenarioSetup | undefined) {
  return setupKeys.every((key) => setup?.[key] === undefined || inRange(key, setup[key]));
}

// Only own these fields. Preserve diagnostics, unrelated query parameters and the fragment.
const fields = [
  'realm',
  'scenario',
  'tab',
  'usage',
  'item',
  'assetQuery',
  'assetFilter',
  'assetOrder',
  'assetUnused',
  'statsQuery',
  'bySystem',
  'category',
  'asset',
  'variant',
  'part',
  'mode',
  'section',
  'style',
  'light',
  'scope',
  'highlight',
  'bookmark',
  'visibility',
  'layer',
  'port',
  'hull',
  'trialShip',
  'opponentShip',
  'actor',
  'clip',
  'lineup',
  'course',
  'suit',
  'material',
  'lod',
  'count',
  'order',
  'trajectory',
  'perfReport',
  'perfSide',
  'perfMetric',
  'perfSample',
] as const;
export type LinkFields = ScenarioSetup &
  Partial<Record<(typeof fields)[number], string | number | undefined | null>>;

function readLibraryLink(params: URLSearchParams, fallback: AssetTab): AssetDestination {
  const tab = assetTabs.find((value) => value === params.get('tab')) ?? fallback;
  const courseId = Object.values(courseIds).find((id) => id === params.get('course'));
  const category = params.get('category');
  if (tab === 'characters') {
    if (courseId) return { kind: 'course', courseId };
    if (params.get('mode') === 'compare') return { kind: 'library', tab, mode: 'compare' };
    if (category === 'Walking Scenarios' || category === 'Wardrobe')
      return { kind: 'library', tab, category };
  }
  if (tab === 'architecture' && (category === 'Landing Spots' || category === 'Interiors'))
    return { kind: 'library', tab, category };
  if (tab === 'statistics' && params.get('section') === 'Reuse Opportunities')
    return { kind: 'library', tab, section: 'Reuse Opportunities' };
  return { kind: 'library', tab };
}

export function readTestLink(params: URLSearchParams): LaunchDestination | undefined {
  const name = params.get('realm');
  if (name === 'performance') return { kind: 'performance' };
  const scenarioId = params.get('scenario');
  // Resolve library bookmarks here. The old studio links pass a scenario
  // field, but have no flight start. Explicit inspector tabs still take priority.
  if (name === 'assets') return readLibraryLink(params, scenarioId ? 'architecture' : 'all');
  const realm = realmMetadata(name ?? '');
  if (realm?.category !== 'TEST') return;
  const realmId = realm.id;
  if (realmId === 'structure-lab') return readLibraryLink(params, 'architecture');
  if (!scenarioId)
    return realmId === CHARACTER_LAB_ID
      ? readLibraryLink(params, 'characters')
      : { kind: 'scenario', realmId };
  const setup: Partial<Record<NumericSetup, number>> & {
    trialShip?: string;
    opponentShip?: string;
  } = {};
  const model = params.get('trialShip');
  const opponent = params.get('opponentShip');
  if (realmId === 'combat-arena' && opponent) setup.opponentShip = opponent;
  if ((realmId === 'flight-range' || realmId === 'combat-arena') && model) setup.trialShip = model;
  for (const key of setupKeys) {
    const raw = params.get(key);
    if (!raw?.trim()) continue;
    const value = Number(raw);
    if (inRange(key, value)) setup[key] = value;
  }
  return scenarioDestination(realmId, scenarioId, Object.keys(setup).length ? setup : undefined);
}

export function testFields(destination: LaunchDestination): LinkFields | undefined {
  switch (destination.kind) {
    case 'main':
      return;
    case 'chapter':
      if (destination.start === 'credits') return;
      return { realm: STORY_LAB_ID, scenario: `${chapterId}-${destination.start}` };
    case 'performance':
      return { realm: 'performance' };
    case 'library': {
      if (destination.tab === 'all') return { realm: 'assets' };
      const { kind: _, ...fields } = destination;
      if ('category' in fields && fields.category === 'Wardrobe')
        return { realm: 'assets', ...fields, actor: 'crew-pilot', mode: 'Profile' };
      return { realm: 'assets', ...fields };
    }
    case 'course':
      return { realm: 'assets', tab: 'characters', course: destination.courseId };
    case 'scenario':
      return { realm: destination.realmId, scenario: destination.scenarioId, ...destination.setup };
  }
}

export function testParams(next: LinkFields, params = new URLSearchParams()) {
  for (const key of [...fields, ...setupKeys]) {
    const value = next[key];
    if (value == null || (value === '' && key !== 'usage')) params.delete(key);
    else params.set(key, String(value));
  }
  return params;
}

export function testUrl(url: URL, next: LinkFields) {
  const result = new URL(url);
  testParams(next, result.searchParams);
  return result;
}

export function writeTestLink(next: LinkFields, replace = false, state: object | null = null) {
  if (!import.meta.env.DEV) return;
  const url = testUrl(new URL(location.href), next);
  if (url.href === location.href) return;
  if (replace) history.replaceState(history.state, '', url);
  else history.pushState(state, '', url);
}
