import { foundryId, foundrySides } from './foundry';
import type { StationBox } from './stationTypes';
import { gallery } from './terminalApron';

// Station metres. A spur from each private reception meets the same public
// gallery. Place the intersection between ribs, clear of the approach axis.
export const spanBays = 9;
export const junctionBay = (station: string) => (station === 'nivalis-orbital' ? 1 : 7);
export const junctionZ = (station: string) =>
  -54 + ((junctionBay(station) + 0.5) * (gallery.mouth + 54)) / spanBays;
export const passageHalf = 1.8;

export function sideOffsets(station: string): readonly [number, number] {
  if (station === foundryId) return foundrySides;
  return [-140, 140];
}

export function berthLink(station: string, east: boolean) {
  const side = east ? 1 : -1;
  const offset = sideOffsets(station)[east ? 1 : 0];
  const dz = 0;
  const rise = 0;
  const z = junctionZ(station);
  const start = gallery.gate + side * 2.85;
  const end = offset + gallery.gate - side * passageHalf;
  // Kharon's east link crosses above the freight train and dives under F1.
  const profile =
    station === foundryId && east
      ? ([
          [start, 0],
          [37.5, 0],
          [55.6, -9.6],
          [125, -9.6],
          [145, 0],
          [end, 0],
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

export function linkSolids(station: string, centerY: number, centerZ: number, centerX = 0) {
  const section = station === foundryId ? 'dock' : 'berths';
  const parts: StationBox[] = [];
  if (station !== foundryId) {
    const front = junctionZ(station) - 13;
    parts.push({
      section,
      access: true,
      role: 'arm',
      center: [centerX + gallery.gate, centerY + 0.1, centerZ + (front + gallery.mouth) / 2],
      size: [5.9, 3.7, gallery.mouth - front],
    });
  }
  for (const east of [false, true]) {
    const { spans, z, offset, dz, rise } = berthLink(station, east);

    for (const span of spans) {
      const tilt = Math.atan(span.grade);
      parts.push({
        section,
        access: true,
        role: 'arm',
        center: [centerX + span.x, centerY + span.y + 0.1, centerZ + z],
        size: [span.width * Math.hypot(1, span.grade), 3.7, 3.8],
        orientation: [0, 0, Math.sin(tilt / 2), Math.cos(tilt / 2)],
      });
    }
    const end = gallery.mouth + dz;
    parts.push({
      section,
      access: true,
      role: 'arm',
      center: [
        centerX + offset + gallery.gate,
        centerY + rise + 0.1,
        centerZ + (z - passageHalf + end) / 2,
      ],
      size: [3.8, 3.7, end - z + passageHalf],
    });
  }
  return parts;
}
