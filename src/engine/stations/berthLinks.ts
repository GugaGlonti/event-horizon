import type { StationBox } from './stationTypes';
import { gallery } from './terminalApron';

// Station metres. A spur from each private reception meets the same public
// gallery. Place the intersection between ribs, clear of the approach axis.
export const spanBays = 9;
export const junctionBay = (station: string) =>
  station === 'nivalis-orbital' ? 4 : station === 'solara-orbital' ? 8 : 7;
export const junctionZ = (station: string) =>
  -54 + ((junctionBay(station) + 0.5) * (gallery.mouth + 54)) / spanBays;
export const passageHalf = 1.8;

export function berthLink(station: string, east: boolean) {
  const manta = station === 'solara-orbital';
  const side = east ? 1 : -1;
  const offset = side * (manta ? 290 : 140);
  const dz = manta ? 10 : 0;
  const rise = manta ? 34 : 0;
  const z = junctionZ(station);
  const start = gallery.gate + side * 2.85;
  const end = offset + gallery.gate - side * passageHalf;
  // Kharon's east link crosses above the freight train and dives under F1.
  const profile =
    station === 'kharon-orbital' && east
      ? ([
          [start, 0],
          [37.5, 0],
          [55.6, -9.6],
          [116.5, -9.6],
          [141, 0],
          [end, 0],
        ] as const)
      : manta
        ? ([
            [start, 0],
            [side * 52, 0],
            [end, rise],
          ] as const)
        : ([
            [start, 0],
            [end, rise],
          ] as const);
  const spans = profile.slice(1).map(([x, y], i) => {
    const previous = profile[i];
    if (!previous) throw Error('Missing start of pressure link');
    const [u, h] = previous;
    return { x: (x + u) / 2, y: (y + h) / 2, width: Math.abs(x - u), grade: (y - h) / (x - u) };
  });
  return { offset, dz, rise, z, side, spans };
}

export function receptionSolids(x: number, y: number, z: number, section?: string): StationBox[] {
  const base = { access: true, role: 'arm' as const, ...(section ? { section } : {}) };
  return [
    { ...base, center: [x + 17.5, y - 0.1, z - 4.6], size: [9.2, 3.8, 9.4] },
    { ...base, center: [x + 10.95, y - 0.1, z - 4.6], size: [4.1, 3.8, 3.4] },
  ];
}
export function linkSolids(station: string, centerY: number, centerZ: number) {
  const section =
    station === 'solara-orbital' ? 'pier' : station === 'kharon-orbital' ? 'dock' : 'berths';
  const parts: StationBox[] = [];
  if (!['solara-orbital', 'nivalis-orbital', 'kharon-orbital'].includes(station)) {
    const front = junctionZ(station) - 13;
    parts.push(...receptionSolids(0, centerY, centerZ, section), {
      section,
      access: true,
      role: 'arm',
      center: [gallery.gate, centerY + 0.1, centerZ + (front + gallery.mouth) / 2],
      size: [5.9, 3.7, gallery.mouth - front],
    });
  }
  for (const east of [false, true]) {
    const { spans, z, offset, dz, rise } = berthLink(station, east);

    parts.push(...receptionSolids(offset, centerY + rise, centerZ + dz, section));
    for (const span of spans) {
      const tilt = Math.atan(span.grade);
      parts.push({
        section,
        access: true,
        role: 'arm',
        center: [span.x, centerY + span.y + 0.1, centerZ + z],
        size: [span.width * Math.hypot(1, span.grade), 3.7, 3.8],
        orientation: [0, 0, Math.sin(tilt / 2), Math.cos(tilt / 2)],
      });
    }
    const end = gallery.mouth + dz;
    parts.push({
      section,
      access: true,
      role: 'arm',
      center: [offset + gallery.gate, centerY + rise + 0.1, centerZ + (z - passageHalf + end) / 2],
      size: [3.8, 3.7, end - z + passageHalf],
    });
  }
  return parts;
}
