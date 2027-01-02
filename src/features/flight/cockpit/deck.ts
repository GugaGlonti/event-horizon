import type { ShipModel } from '@/engine/fleet/definitions';

const meridian = { ink: '#71ffbf', paint: '#172e2c' };
const foundry = { ink: '#ffb754', paint: '#382a1e' };
const cinder = { ink: '#ff9276', paint: '#382324' };
const aster = { ink: '#80ebff', paint: '#25363c' };

export const decks = {
  'meridian-peregrine': meridian,
  'meridian-osprey': meridian,
  'meridian-swift': meridian,
  'foundry-tern': foundry,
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

// The lateral gate is narrower beside wide instruments. These are mechanical
// stops for the cockpit animation only, measured at the paw in metres.
export function stickLimits(lever: number, deck: Deck) {
  const wideGate =
    deck === 'meridian-peregrine' ||
    deck === 'meridian-swift' ||
    deck === 'foundry-gantry' ||
    deck === 'aster-finch';
  return { pitch: 0.046 / lever, roll: (wideGate ? 0.035 : 0.023) / lever };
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
  'foundry-tern': [506, 494, 271, 425, 327, 117],
  'foundry-mule': [506, 494, 271, 425, 327, 117],
  'cinder-harrow': [540, 456, 154, 301, 317, 93],
  'aster-wayfarer': [700, 654, 218, 516, 370, 119],
} as const satisfies Record<Deck, readonly [number, number, number, number, number, number]>;

/** Safe projection width at the top of the side instruments, in the same gate as the deck. */
export function glassLayout(deck: Deck) {
  const [, side, mid, upper, top, sill] = windshield[deck];
  const edge = side + (upper - side) * Math.max(0, (192 - mid) / (top - mid)) - 10;
  return {
    '--glass-edge': `min(${edge / 16}vw, ${edge / 9}vh)`,
    '--glass-sill': `${sill / 9}vh`,
    '--glass-top': `${50 - top / 9}vh`,
  };
}
