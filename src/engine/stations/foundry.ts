import type { StationBox } from './stationTypes';

export const foundryId = 'kharon-orbital';
export const freightTrack = { x: 33, y: -10, start: -60, end: 156, width: 10 } as const;
export const cranePiers = [-34, 72, 133] as const;
export const craneRails = { left: 42, right: 126, start: -46, end: 142, y: 52, width: 3 } as const;
export const foundryRoom = { x: 19.8, y: -1.397, z: 44 } as const;
export const foundryLocks = [86, 288, -272] as const;

export const excavators = [
  [109, 135, 19],
  [229, 119, 23],
  [316, 102, -7],
  [27, 194, -43],
  [-305, 111, -11],
] as const;

export const chimneys = [
  [-198, 247, -86],
  [-76, 228, -122],
  [125, 181, -53],
  [-303, 147, -80],
] as const;

// A section of the ore body in the local XY plane. The front is quarried in
// 26 m cuts with a deeper, flat-bottomed excavation behind the transfer berths.
export function oreProfile(angle: number) {
  const scale =
    1 +
    0.046 * Math.cos(5 * angle + 0.7) +
    0.035 * Math.sin(9 * angle) +
    0.017 * Math.cos(15 * angle);
  const x = 502 * scale * Math.cos(angle);
  const y = 248 * scale * Math.sin(angle) - 0.112 * x + 11;
  return { x: x - 19, y };
}
export function oreDepth(x: number, y: number, r: number) {
  const shoulder = Math.sqrt(Math.max(0, 1 - r * r));
  const rough = Math.cos(x * 0.023 + y * 0.013) * 15 + Math.sin(y * 0.049 - x * 0.071) * 6;
  const edge = -181 + rough;
  const lip = edge + shoulder * 287 + rough;
  const height = y + 0.102 * x + Math.sin(x * 0.019) * 9;
  const benches = 66 - 23 * Math.floor(Math.max(0, height - 85) / 26) + Math.sin(x * 0.042) * 3;
  const works = x < -31 && x > -276 && y < 191;
  const cut = y <= -34 ? 74 : y >= 83 && !works ? benches : -77;
  const outer = Math.min(lip, cut + Math.max(0, Math.abs(x) - 333) * 1.6);
  return { front: outer, back: edge - shoulder * 279 + rough };
}

export function foundrySolids(): StationBox[] {
  const boxes: StationBox[] = [];
  let section = 'exterior';
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    role: StationBox['role'] = 'hull',
  ) {
    boxes.push({ section, center: [x, y, z], size: [w, h, d], role });
  }
  // Bound the lobes in overlapping vertical slices. Keep the central carved
  // face well behind both passenger and cargo final approaches.
  const cells = new Map<string, { x: number; y: number; front: number; back: number }>();
  for (let i = 0; i < 160; i++) {
    const p = oreProfile((i * Math.PI) / 80);
    for (let j = 0; j <= 60; j++) {
      const r = j / 60,
        x = -19 + (p.x + 19) * r,
        y = 11 + (p.y - 11) * r;
      const a = Math.round(x / 49) * 49 || 0,
        b =
          y < -32
            ? -52 - Math.floor((-32 - y) / 40) * 40
            : y >= 88
              ? 108 + Math.floor((y - 88) / 40) * 40
              : -12 + Math.floor((y + 32) / 40) * 40;
      const { front, back } = oreDepth(x, y, r),
        id = `${a}/${b}`;
      const cell = cells.get(id);
      if (!cell) cells.set(id, { x: a, y: b, front, back });
      else {
        cell.front = Math.max(cell.front, front);
        cell.back = Math.min(cell.back, back);
      }
    }
  }
  for (const { x, y, front, back } of cells.values()) {
    const z = y >= -12 && y <= 68 && Math.abs(x) < 354 ? Math.min(-66, front + 4) : front + 5;
    if (z > back) part(x, y, (back + z) * 0.5, 50, 41, z - back);
  }
  section = 'dock';
  for (const x of [-140, 0, 140])
    part(x === 0 ? -2 : x, -18, 45, x === 0 ? 59 : 63, 18, 200, 'hangar');
  section = 'hall';
  part(19.8, -1.7, 79, 6.6, 8.5, 46, 'arm');
  part(17.5, -1.7, 105.4, 9.3, 8.5, 9.2, 'arm');
  part(19.25, 1.3, 26, 12.5, 16.5, 61, 'hangar');
  section = 'exterior';
  part(0, 30, -49, 421, 108, 32);
  part(-11, 27, 3, 49, 88, 97);
  part(81, 80, -13, 189, 25, 120, 'hangar');
  part(-58, 57, 14, 140, 68, 72);
  part(156, 30, 1, 47, 86, 85);
  part(-192, 38, -5, 98, 91, 106);
  part(-182, 8, 58, 87, 36, 21);
  part(-89, 105, 14, 109, 48, 90);
  part(50, 109, -10, 86, 24, 122);
  part(189, 38, -21, 68, 84, 108);
  for (const [x, y, z] of excavators) {
    part(x, y - 2, z - 48, 34, 4, 126);
    part(x - 5, y + 9, z, 40, 18, 9);
  }
  for (const [x, y, z] of chimneys) part(x, y - 34, z, 10.2, 91, 10.2);
  part(-184, 131, -13, 118, 108, 126);
  part(-108, 143, -64, 118, 111, 85);
  section = 'hangar';
  for (const x of [-272, 288]) part(x, 24, -62, 78, 79, 18);
  for (const x of foundryLocks) part(x, -18, 40, x === 86 ? 86 : 79, 20, 236, 'hangar');
  const { x, y, width, start, end } = freightTrack;
  const mid = (end + start) / 2;
  part(x, y - 4.5, mid, width, 9, end - start, 'arm');
  part(x, y + 3.5, mid, 8, 7, end - start, 'arm');
  for (const x of [craneRails.left, craneRails.right]) {
    part(x, 50, 48, 3.8, 4, 188, 'arm');
    for (const z of cranePiers) part(x, 20, z, 5.6, 58, 18, 'arm');
  }
  part(86, 24, -31, 82, 65, 5);
  part(48, 9.5, 6, 14, 35, 19, 'arm');
  part(84, 55.5, 48, 87, 7, 188, 'arm');
  return boxes;
}
