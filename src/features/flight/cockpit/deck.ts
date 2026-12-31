import type { ShipModel } from '@/engine/fleet/definitions';

const meridian = { ink: '#69ffe9', shade: '#0a3841' };
const foundry = { ink: '#ffc762', shade: '#412407' };
const cinder = { ink: '#ff866e', shade: '#43161b' };
const aster = { ink: '#98e5ff', shade: '#123054' };

export const decks = {
  'meridian-peregrine': meridian,
  'meridian-osprey': meridian,
  'meridian-swift': meridian,
  'foundry-mule': foundry,
  'foundry-gantry': foundry,
  'foundry-nomad': foundry,
  'cinder-harrow': cinder,
  'cinder-bastion': cinder,
  'cinder-rampart': cinder,
  'aster-wayfarer': aster,
  'aster-parallax': aster,
  'aster-finch': aster,
};

export type Deck = keyof typeof decks;
export function flightDeck(model: Pick<ShipModel, 'asset'> | null) {
  const id = model?.asset;
  return id && Object.hasOwn(decks, id) ? (id as Deck) : null;
}

// Unitless fractions on the auto-ranging speed instruments.
export function velocityScale(speed: number, maximum: number) {
  const limit = speed <= 200 ? 200 : speed <= 2000 ? 2000 : maximum;
  return { limit, fraction: Math.min(1, speed / limit) };
}

// Safe inner outlines in the authored 1600 × 900 cockpit gate. Keep a margin
// inside the coaming even while the camera responds to a nearby impact.
export const windshield = {
  'meridian-osprey': [657, 588, 224, 446, 360, 103],
  'meridian-swift': [626, 495, 208, 329, 369, 139],
  'foundry-gantry': [538, 528, 253, 450, 303, 95],
  'foundry-nomad': [498, 478, 212, 360, 306, 97],
  'cinder-bastion': [479, 461, 157, 326, 279, 76],
  'cinder-rampart': [544, 526, 210, 423, 278, 98],
  'aster-parallax': [678, 650, 252, 521, 369, 88],
  'aster-finch': [655, 619, 214, 468, 370, 125],
  'meridian-peregrine': [655, 625, 210, 448, 364, 130],
  'foundry-mule': [506, 494, 271, 425, 327, 117],
  'cinder-harrow': [540, 456, 154, 301, 317, 93],
  'aster-wayfarer': [700, 654, 218, 516, 370, 119],
} as const satisfies Record<Deck, readonly [number, number, number, number, number, number]>;
