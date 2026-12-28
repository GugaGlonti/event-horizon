import { promenadeY } from './mantaPromenade';

// Gate 01 on the east gallery, in station coordinates.
export const mantaOrigin = [130, promenadeY, -60] as const;
// Station coordinates, shared by every berth and the room authority.
export const gateFreight = {
  case: [134, -65],
  staff: [
    { id: 'porter', name: 'Bram', x: 132, z: -64 },
    { id: 'courier', name: 'Clover', x: 136, z: -64 },
  ],
  // The character laboratory can stage its dialogue pair beside the case.
  pair: [126, -65],
} as const;
export const mantaBoard = {
  at: [0, 4, -6] as const,
  yaw: 0,
  width: 5.2,
  height: 2.86,
};
