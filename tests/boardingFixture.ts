import { peregrine } from '@/engine/characters/boardingLayout';
import { mantaApron } from '@/engine/characters/mantaApron';

const preview = mantaApron('hangar-1');
export const deckFixtures = preview.walls;
export const serviceDeck = {
  layout: peregrine,
  id: 'solara-orbital/hangar-1',
  floor: preview.floor,
  obstacles: [...peregrine.hull, ...deckFixtures],
};
