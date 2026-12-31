import { CHARACTER_LAB_ID, realmMetadata } from '@/engine/realms/realmDirectory';
import type { RealmSelection, ScenarioSetup } from '@/engine/realms/realmTypes';

// The archive is a launcher destination only. It has no world, pilot, or network ID.
export type LauncherSelection = Omit<RealmSelection, 'realmId'> & {
  realmId: RealmSelection['realmId'] | 'performance';
};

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
  'category',
  'asset',
  'variant',
  'part',
  'mode',
  'section',
  'style',
  'light',
  'scope',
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

export function readTestLink(params: URLSearchParams): LauncherSelection | undefined {
  const name = params.get('realm');
  if (name === 'performance') return { realmId: name };
  const realm = realmMetadata(name === 'assets' ? 'structure-lab' : (name ?? ''));
  if (realm?.category !== 'TEST') return;
  const realmId = realm.id;
  const scenarioId = params.get('scenario');
  if (realmId === 'structure-lab' || !scenarioId) return { realmId };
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
  return { realmId, scenarioId, ...(Object.keys(setup).length ? { setup } : {}) };
}

export function testFields({
  realmId,
  scenarioId,
  setup,
}: LauncherSelection): LinkFields | undefined {
  if (realmId === 'performance') return { realm: realmId };
  if (realmMetadata(realmId)?.category !== 'TEST') return;
  if (realmId === 'structure-lab' || (realmId === CHARACTER_LAB_ID && !scenarioId))
    return { realm: 'assets', tab: realmId === CHARACTER_LAB_ID ? 'characters' : 'architecture' };
  return { realm: realmId, scenario: scenarioId, ...setup };
}

export function testUrl(url: URL, next: LinkFields) {
  const result = new URL(url);
  for (const key of [...fields, ...setupKeys]) {
    const value = next[key];
    if (value == null || (value === '' && key !== 'usage')) result.searchParams.delete(key);
    else result.searchParams.set(key, String(value));
  }
  return result;
}

export function writeTestLink(next: LinkFields, replace = false) {
  if (!import.meta.env.DEV) return;
  const url = testUrl(new URL(location.href), next);
  if (url.href === location.href) return;
  if (replace) history.replaceState(history.state, '', url);
  else history.pushState(null, '', url);
}
