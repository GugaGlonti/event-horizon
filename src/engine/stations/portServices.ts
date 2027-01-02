import { box } from '@/engine/characters/boardingLayout';
import { surveyDeckY } from '@/engine/characters/deck';
import type { OrbitalSite, PortSite } from '@/engine/characters/walkingPorts';
import { haven } from './haven';
import { antennaNotesStand, roomFront, workshopReceiver } from './rimeRooms';

export type SurfaceSite = Exclude<PortSite, OrbitalSite>;
export const apronY = -5.76;
export const serviceAisle = -94;
export const serviceDepth = 11;
export const serviceWidth = 14;
// Station coordinates. Translate once for each pilot, never duplicate the rooms per berth.
export function serviceLocations(site: SurfaceSite, padX = 0) {
  const rime = site === 'rime';
  const x = (site === 'haven' ? haven.clinic : rime ? workshopReceiver.x : -104) - padX;
  const z = rime ? roomFront : -99;
  const sideX = (site === 'haven' ? haven.supply : rime ? antennaNotesStand.x : 125) - padX;
  return {
    x,
    z,
    sideX,
    shopX: x + 17,
    frontZ: rime ? workshopReceiver.z : z - 8,
    sideZ: rime ? antennaNotesStand.z : z - 8,
  };
}

export function serviceWalls(x: number, z: number, opening = 3.2) {
  const width = serviceWidth,
    depth = serviceDepth;
  const center = z - depth / 2;
  const wall = (px: number, pz: number, w: number, d: number) =>
    box(px, surveyDeckY + 2, pz, w, 4, d);
  const walls = [wall(x, z - depth, width, 0.22)];
  for (const s of [-1, 1]) {
    walls.push(
      wall(x + (s * width) / 2, center, 0.22, depth),
      wall(x + (s * (width + opening)) / 4, z, (width - opening) / 2, 0.22),
    );
  }
  return walls;
}
