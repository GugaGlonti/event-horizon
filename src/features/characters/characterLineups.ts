import type { AssetEntry } from '@/engine/assets/assetManifest';
import {
  bearIds,
  characterIds,
  dogLineupIds,
  productionAsset,
  productionAssets,
} from '@/features/assets/assetCatalogue';

export const crewIds = dogLineupIds[0];
export const crew = crewIds.map(productionAsset);

// Only offer finished models. A portrait can arrive before its rig.
function groups(ids: string[]) {
  const ready = ids.filter((id) => productionAssets.some((asset) => asset.id === id));
  const pages: AssetEntry[][] = [];
  for (let i = 0; i < ready.length; i += 4) {
    pages.push(ready.slice(i, i + 4).map(productionAsset));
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
  return actors.map((actor) =>
    actor.animations.some((clip) => clip.name === name) ? name : 'Idle',
  );
}
