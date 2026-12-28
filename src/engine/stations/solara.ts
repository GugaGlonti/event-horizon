import { gallery } from './terminalApron';

export const solaraId = 'solara-orbital';
export const mantaSpan = 420;
// Two gate pairs between the lift banks. Each pair uses its nearer mouth.
export const mantaGates = [-30, 30].flatMap((z) =>
  [1, -1].map((side) => ({ side, z, x: side * 62 })),
);
export const upperDeck = { edge: 49, wall: 84, halfLength: 21, height: -6.01 } as const;

// Shared kit dimensions used by Eclipse and Foundry.
export const solarWing = { span: 256, depth: 86, pitch: 0.41 } as const;
export const surveyHall = {
  gate: gallery.gate,
  mouth: gallery.mouth,
  padX: [0],
  front: -54,
} as const;
