import { gallery } from './terminalApron';

export const solaraId = 'solara-orbital';
export const mantaSpan = 420;
// Aft passenger connections, independent of the six hangar leases.
export const mantaGates = [
  { end: 156, z: -146 },
  { end: 327, z: -112 },
] as const;
export const mantaReach = 42;

// Shared kit dimensions used by Eclipse and Foundry.
export const solarWing = { span: 256, depth: 86, pitch: 0.41 } as const;
export const surveyHall = {
  gate: gallery.gate,
  mouth: gallery.mouth,
  padX: [0],
  front: -54,
} as const;
