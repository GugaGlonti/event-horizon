import type { Box } from '@/engine/physics/capsule';
import { apronDirectory, padSpacing } from '@/engine/stations/terminalApron';
import type { Tread } from './deck';
import { surveyDeckY } from './surveyWorkshop';
import type { PortSite } from './walkingPorts';

/** Optional station facilities in a walkway's local frame. */
export interface NativeApron {
  floor: Tread[];
  walls: Box[];
  directory?: [x: number, z: number];
  maintenance?: [x: number, z: number];
  porter?: [x: number, fromZ: number, toZ: number];
  courier?: [x: number, z: number, toX: number, toZ: number];
}

export function deckSurface(x: number, z: number, width: number, depth: number): Tread {
  return { x, z, width, depth, height: surveyDeckY, grade: 0 };
}

// Each section of the continuous city apron reaches the adjoining section.
// The notch in the front edge leaves the descending street ramp clear.
export function cityFloor() {
  const edge = padSpacing / 2;
  return [
    deckSurface(0, -4.625, padSpacing, 9.25),
    deckSurface((16.1 - edge) / 2, 8, edge + 16.1, 16),
    deckSurface((19.9 + edge) / 2, 8, edge - 19.9, 16),
  ];
}

export function pierFloor() {
  return [deckSurface(0, 4.375, 62, 27.25)];
}

export function terminalApron(site: PortSite, staffed: boolean): NativeApron {
  return {
    floor: cityFloor(),
    walls: [],
    directory: apronDirectory(site === 'haven'),
    ...(staffed
      ? {
          porter: site === 'rime' ? [11.92, -4.6, -5.7] : [21, -3.6, -1.2],
          courier: [-7, 12.5, 7, 12.5],
        }
      : {}),
  };
}
