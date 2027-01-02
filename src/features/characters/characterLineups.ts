import type { AssetEntry } from '@/engine/assets/assetManifest';
import {
  bearIds,
  characterIds,
  dogLineupIds,
  productionAsset,
  productionAssets,
} from '@/features/assets/assetCatalogue';
import { stageMotions } from './motionStudy';

export const crewIds = dogLineupIds[0];
export const crew = crewIds.map(productionAsset);

// Only offer finished models. A portrait can arrive before its rig.
function groups(ids: string[]) {
  const ready = ids.filter((id) => productionAssets.some((asset) => asset.id === id));
  const pages: AssetEntry[][] = [];
  // Spread the remainder in roster order so the last model has companions to compare.
  for (let remaining = Math.ceil(ready.length / 4); remaining > 0; remaining--) {
    const count = Math.ceil(ready.length / remaining);
    pages.push(ready.splice(0, count).map(productionAsset));
  }
  return pages;
}

export const lineups = {
  dogs: {
    label: 'Dog',
    pages: [crew, ...dogLineupIds.slice(1).map((ids) => ids.map(productionAsset))],
  },
  bears: { label: 'Bear', pages: groups(bearIds) },
  felines: { label: 'Feline', pages: groups(characterIds('felines')) },
  primates: { label: 'Primate', pages: groups(characterIds('primates')) },
  birds: { label: 'Bird', pages: groups(characterIds('birds')) },
  reptiles: { label: 'Reptile', pages: groups(characterIds('reptiles')) },
};

export type Family = keyof typeof lineups;
export const families = (Object.keys(lineups) as Family[]).filter(
  (key) => lineups[key].pages.length,
);

// Mixed lineups include flightless birds and snakes. Never assign a missing clip.
export function groupClips(actors: AssetEntry[], name: string) {
  return actors.map((actor) => (stageMotions(actor).includes(name) ? name : 'Idle'));
}

// Keep both rows centred, including the extra flight pilot in the dog lineup.
export function wholeLineupLayout(roster: AssetEntry[], spacing: number) {
  const columns = Math.ceil(roster.length / 2);
  const height = Math.max(...roster.map((actor) => actor.dimensions[1]));
  const length = Math.max(...roster.map((actor) => actor.dimensions[2]));
  const gap = Math.max(height * 2, length * 1.5, spacing * 1.6);
  return {
    height,
    width: columns * spacing,
    depth: gap + length,
    positions: roster.map((_, i): [number, number, number] => {
      const back = i < columns;
      const count = back ? columns : roster.length - columns;
      return [((count - 1) / 2 - (i % columns)) * spacing, 0, (back ? gap : -gap) / 2];
    }),
  };
}
