import { promenadeY } from './mantaPromenade';

// Gate 01 on the east gallery, in station coordinates.
export const mantaOrigin = [130, promenadeY, -60] as const;
export const mantaBoard = {
  at: [0, 4, -6] as const,
  yaw: 0,
  width: 5.2,
  height: 2.86,
};
