import { isRealmId, MAIN_REALM_ID, type RealmId } from '@/engine/realms/realmDirectory';
import {
  type ComputerVoice,
  computerVoices,
  defaultComputerVoice,
} from '@/features/characters/computerVoice';

const mainKey = `event-horizon:realm:${MAIN_REALM_ID}:profile:v1`;
const recentKey = 'event-horizon:realm-picker:recent:v1';

function readJson(key: string): unknown {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null') as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Browsers may disable storage. Realm entry still works.
  }
}

export function lastMainSystem() {
  const value = readJson(mainKey);
  return value &&
    typeof value === 'object' &&
    'systemId' in value &&
    typeof value.systemId === 'string' &&
    /^[a-z][a-z0-9-]{0,79}$/.test(value.systemId)
    ? value.systemId
    : undefined;
}

export function rememberSystem(realmId: RealmId, systemId: string) {
  if (realmId === MAIN_REALM_ID) writeJson(mainKey, { systemId });
}

export function pauseWhenUnfocused(id: RealmId) {
  return readJson(`event-horizon:realm:${id}:pause-unfocused:v1`) === true;
}

export function rememberPauseWhenUnfocused(id: RealmId, enabled: boolean) {
  writeJson(`event-horizon:realm:${id}:pause-unfocused:v1`, enabled);
}

export function computerVoice(id: RealmId) {
  const saved = readJson(`event-horizon:realm:${id}:computer-voice:v1`);
  return computerVoices.find((voice) => voice === saved) ?? defaultComputerVoice;
}

export function rememberComputerVoice(id: RealmId, voice: ComputerVoice) {
  writeJson(`event-horizon:realm:${id}:computer-voice:v1`, voice);
}

export function recentRealms(): RealmId[] {
  const value = readJson(recentKey);
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((id): id is RealmId => typeof id === 'string' && isRealmId(id))),
  ].slice(0, 4);
}

export function rememberRealm(id: RealmId) {
  writeJson(recentKey, [id, ...recentRealms().filter((old) => old !== id)].slice(0, 4));
}
