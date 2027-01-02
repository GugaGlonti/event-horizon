import { SHIP_MODELS } from '../../definitions';
import { chapterId, starts } from './chapterStarts';

export { chapterId, sequences, starts } from './chapterStarts';

export const draft = 6;
export const roles = {
  player: 'crew-whiteout',
  traitor: 'crew-latch',
  digger: 'crew-gravel',
  survivor: 'crew-pewter',
  pilot: 'kl-9',
  leader: 'hood',
  marksman: 'rifle',
  guard: 'patrol',
} as const;
export const vehicles = {
  shuttle: SHIP_MODELS.tern.asset,
  fighter: 'aster-finch',
  capital: 'meridian-daybreak',
} as const;
export const snow = {
  kind: 'surface',
  body: 'rime',
  latitude: 0.88,
  longitude: 1.08,
  altitude: 30,
} as const;
export const wreck = {
  kind: 'surface',
  body: 'pelagos',
  latitude: 1.05,
  longitude: 1.08,
  altitude: 30,
} as const;
export const moon = 'lyra';
export const scenarios = starts.map(({ id, name, panel }) => ({
  id: `${chapterId}-${id}`,
  name: `Chapter I · ${name}`,
  systemId: panel >= 91 ? 'solara' : 'vesper',
  time: 30,
  fleetModel: 'tern' as const,
  location: panel <= 48 ? snow : panel >= 105 ? wreck : { kind: 'arrival' as const },
}));
