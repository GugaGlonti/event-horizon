export type CockpitPoint = readonly [number, number, number];

export const COCKPIT_CANOPY = {
  sill: [1.35, -1, -1.55],
  shoulder: [1.25, 0.5, -1.95],
  brow: [0.83, 1.02, -2.1],
  crown: [0, 1.15, -2.15],
} as const;

export function canopySide([x, y, z]: CockpitPoint, side: number): CockpitPoint {
  return [x * side, y, z];
}

// Keep the overlay above the deck and side instruments, inside the projected canopy ribs.
const lowerGlass = [COCKPIT_CANOPY.sill[0], -0.81, COCKPIT_CANOPY.sill[2]] as const;
export const COCKPIT_HUD_GLASS = [
  canopySide(lowerGlass, -1),
  canopySide(COCKPIT_CANOPY.shoulder, -1),
  canopySide(COCKPIT_CANOPY.brow, -1),
  COCKPIT_CANOPY.crown,
  COCKPIT_CANOPY.brow,
  COCKPIT_CANOPY.shoulder,
  lowerGlass,
] as const;

export const COCKPIT_COLLISION_READOUT = [0, -0.61, -1.72] as const;
