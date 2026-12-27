import { apronSolids, gallery, padSpacing } from './terminalApron';

export const havenCity = 'pelagos-regional-2';
export const havenStation = `${havenCity}-spaceport`;
export const haven = {
  ...gallery,
  site: 'haven',
  name: 'Pelagos Haven',
  halfWidth: 84,
  padX: [-padSpacing / 2, padSpacing / 2],
  clinic: -115,
  supply: 115,
  vault: { centre: -104, spring: 26, width: 156, radius: 25, rise: 34 },
  trees: [-61, -20, 21, 59],
  treeZ: -112,
  garden: [
    [-155, -53],
    [-136, -38],
    [-154, -21],
    [-136, -4],
    [-154, 13],
    [-136, 30],
    [-155, 46],
  ],
  waitingRows: [-72, -48, -32, -6, 9, 37, 48, 72],
  waitingZ: -121,
  shuttleX: -96,
  shuttleZ: -12,
} as const;

export function havenSolids(apronZ: number) {
  const { front, back, halfWidth, clinic, supply, vault, garden, shuttleX, shuttleZ } = haven;
  const { parts, solid } = apronSolids(apronZ, haven.padX, haven.site);
  solid(0, 0, (front + back) / 2, halfWidth * 2, vault.spring, front - back);
  solid(0, 21, front + 4, 169, 26, 8);
  // Follow the curved roof with bands along the span. Keep low passes
  // beside the greenhouse clear of a full-height rectangular collider.
  const band = vault.radius / 5;
  for (let i = -5; i < 5; i++) {
    const nearest = Math.min(Math.abs(i), Math.abs(i + 1)) / 5;
    solid(
      0,
      25,
      vault.centre + (i + 0.5) * band,
      vault.width + 1,
      vault.spring + vault.rise * Math.sqrt(1 - nearest ** 2) + 0.55,
      band,
    );
  }
  solid(clinic, 0, -94, 62, 26, 64);
  solid(clinic, 10, -57, 46, 13, 10);
  solid(clinic, 0, -48, 5, 4.8, 11);
  solid(supply, 0, -94, 62, 22, 64);
  solid(supply, 13, -57, 62, 22, 10);
  for (const side of [-1, 1]) {
    solid(supply + 30 * side, 0, -56, 2.4, 21, 9);
    solid(side * 68, 20, -72, 23, 29, 12);
  }
  solid(supply, 22, -83, 25, 37, 21);
  solid(supply, 37, -83, 4, 44, 4);
  solid(supply + 10, 0, -34, 24, 7, 12);
  solid(supply + 2, 0, 2, 6, 4.5, 17);
  for (const [x, z] of garden) solid(x, 0, z, 12, 12, 12);
  solid(shuttleX, 2, shuttleZ, 15, 10, 22);
  return parts;
}
