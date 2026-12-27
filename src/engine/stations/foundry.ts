import type { StationBox } from './stationTypes';

export const foundryId = 'kharon-orbital';
// Inside edges of Bay 07, in station metres.
export const oreBay = { left: -16, right: 194, ceiling: 91, front: 57, back: -119 } as const;
// The three private decks open off the transverse cut behind the pier.
export const dockZ = 10;
export const foundrySides = [-109, 167] as const;
export const freightTrack = { x: 30, y: -10, start: -116, end: 55, width: 9 } as const;
export const craneRails = {
  left: 40.5,
  right: 133.5,
  start: 5,
  end: 161,
  y: 52,
  eastRise: 22,
} as const;
export const foundryRoom = { x: 19.8, y: -1.397, z: dockZ - 66 } as const;
// F1 is an open berth alongside the quay. Only a narrow runway carries the far leg.
export const loadingPier = { x: 50, width: 30, front: 220, deck: -8 } as const;
export const pierEdges = [
  loadingPier.x - loadingPier.width / 2,
  loadingPier.x + loadingPier.width / 2,
] as const;
export const pierTowers = [9, 87, 162] as const;
export const foundryLocks = [98, 300, -272] as const;
export const ironMeridian = {
  size: [52, 42, 254],
  z: 95,
  bed: 17,
  rows: [26, 49, 114, 137],
} as const;
export const oreFeed = { x: 53, y: 22, z: 31 } as const;

// Both the hoist and the clamps on the moving vessel use these station metres.
const sockets = ironMeridian.rows.flatMap((z) =>
  [-10, 10].map((dx) => ({ x: foundryLocks[0] + dx, y: ironMeridian.bed + 5, z })),
);
export function oreSocket(index: number) {
  const socket = sockets[index];
  if (!socket) throw Error('Invalid ore socket');
  return socket;
}

// The sill of each bench falls eastward with the ore seam.
export function quarrySill(level: number, x: number) {
  return { y: 144 - 0.112 * x + 26 * level, z: 69 - 38 * level };
}

export const benchLights = [
  { level: 0, start: 15, count: 9 },
  { level: 1, start: -12, count: 8 },
  { level: 2, start: -12, count: 6 },
] as const;

function digger(level: number, x: number) {
  const { y, z } = quarrySill(level, x);
  return [x, y + 2, z - 6] as const;
}

export const excavators = [
  digger(0, 112),
  digger(0, 224),
  digger(1, 157),
  digger(2, 27),
  [-305, 111, -11],
] as const;

export const chimneys = [
  [-198, 247, -86],
  [-76, 228, -122],
  [125, 181, -53],
  [-303, 147, -80],
] as const;

// Four rows per 26 m quarry bench. The front follows the grade of the
// mine instead of fanning out from the lock. The rear needs fewer samples.
export const oreGrid = { rows: 76, front: 144, rear: 56 } as const;

function jitter(seed: number) {
  const x = Math.sin(seed * 137.75) * 42346.53;
  return x - Math.floor(x) - 0.5;
}

export function oreSample(i: number, j: number, columns: number) {
  const seed = i + 193 * j;
  const pole = j === 0 || j === oreGrid.rows;
  const rim = i === 0 || i === columns || pole;
  const u = (2 * (i + (rim ? 0 : 0.64 * jitter(seed)))) / columns - 1;
  const v = (2 * (j + (rim ? 0 : 0.62 * jitter(seed + 317)))) / oreGrid.rows - 1;
  const span = Math.sqrt(1 - v * v);
  const a = span * (0.65 * u + 0.35 * Math.sin((u * Math.PI) / 2));
  const r = Math.hypot(a, v);
  const angle = Math.atan2(v, a);
  const irregularity =
    0.046 * Math.cos(5 * angle + 0.7) +
    0.035 * Math.sin(9 * angle) +
    0.026 * Math.cos(15 * angle) +
    0.015 * Math.sin(31 * angle) +
    0.012 * Math.cos(67 * angle) +
    0.008 * Math.sin(97 * angle);
  const scale = 1 + irregularity * Math.max(0, (r - 0.72) / 0.28);
  const x = 502 * a * scale - 19;
  let y = 247 * v * scale - 0.112 * x + 11;
  const shoulder = Math.sqrt(Math.max(0, 1 - r * r));
  // Pull the two rows on either side of each tread close together. This
  // leaves a broad horizontal shelf and a nearly vertical blast face.
  const firstTread = 58;
  const bench = Math.floor((j - firstTread + 3) / 4);
  const treadRow = (j - firstTread) % 4;
  const quarried =
    x >= -47 &&
    x < 298 &&
    j >= firstTread &&
    j <= firstTread + 13 &&
    r < 0.88 &&
    columns === oreGrid.front;
  if (quarried && treadRow < 2) {
    const sill = quarrySill(treadRow === 0 ? bench : bench - 1, x);
    y = sill.y + (treadRow === 0 ? -1.75 : 1.75) + jitter(seed + 317);
  }
  const rough = Math.cos(x * 0.023 + y * 0.013) * 15 + Math.sin(y * 0.049 - x * 0.071) * 6;
  const edge = -181 + rough;
  const lip = edge + shoulder * 366 + rough;
  // Break the natural flanks along two oblique fault lines. Keep the
  // engineered treads and the faces behind the furnace blocks precise.
  const fault = Math.abs(Math.sin(0.063 * x + 0.046 * y) + 0.36 * Math.cos(0.142 * y - 0.072 * x));
  const relief = (fault - 0.62) * 19 + 7 * jitter(seed + 317);
  let cut = lip + relief;
  if (y < -30) {
    // The loading pier projects beyond the break in the western spur.
    cut = 134 + rough + relief - Math.min(156, Math.max(0, x + 64) * 1.65);
  } else if (y >= oreBay.ceiling + 19 || (y >= 68 && Math.abs(x) > 200)) {
    // The open pit steps down towards the east. Recess just the furnace
    // blocks and the control room into the risers, keeping rock between them.
    if (x >= -47 && x < 298) {
      cut = quarrySill(Math.max(0, bench), x).z + 0.16 * rough;
      if (y < 123 && x > 78) cut += 17;
    }
    // Join the excavator shelf to the silo cut along one continuous edge.
    if (x > -340 && x < -129) {
      if (x < -259 && y < 141) cut = -25 + rough;
      if (x >= -259 && y < 191) cut = -18 + rough;
    }
    if (x >= -129 && x < -47 && y < 210) cut = y < 139 ? 14 : -62;
    if (x >= -47 && x < -10 && y < 133) cut = 40;
    if (x >= -10 && x < 78 && y < 133) cut = 28 + rough * 0.18;
  } else if (x > -341 && x < foundryLocks[1] + 56) {
    // Separate the three freight cuts with intact ribs of ore. The east
    // wall wraps around 07, the west wall carries the refinery pipework.
    if (x > oreBay.right + 12 && x < 243) cut = 105 + rough + relief;
    else if (x > -227 && x < -143) cut = 27 + rough * 0.6;
    else if (x > -84 && x < -48 && y < -9) cut = 87 + rough * 0.55 + relief;
    else if (x >= -143 && x < 207) {
      // Cut through to the rear of the canteen and the transfer lock.
      cut = x < -80 && y > 56 ? 12 + rough * 0.58 : oreBay.back - 28;
    } else cut = -77;
  }
  const chip = jitter(seed + 731) * (quarried ? 5 : 13);
  const back = edge - shoulder * 279 + rough + chip;
  return { x, y, front: rim ? back : Math.max(back, Math.min(lip + relief, cut) + chip), back };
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
  // Use smaller cells at the working face to keep each lock clear without
  // dropping the rock between adjacent lanes from the flight collision mesh.
  const cells = new Map<
    string,
    { x: number; y: number; width: number; front: number; back: number }
  >();
  for (let i = 0; i <= oreGrid.front; i++) {
    for (let j = 0; j <= oreGrid.rows; j++) {
      const { x, y, front, back } = oreSample(i, j, oreGrid.front);
      const width = y >= -30 && y < 130 ? 24 : 48;
      const a = Math.round(x / width) * width || 0,
        b = -10 + Math.floor((y + 30) / 40) * 40;
      const id = `${a}/${b}`;
      const cell = cells.get(id);
      if (!cell) cells.set(id, { x: a, y: b, width, front, back });
      else {
        cell.front = Math.max(cell.front, front);
        cell.back = Math.min(cell.back, back);
      }
    }
  }
  for (const { x, y, width, front, back } of cells.values()) {
    const z = front + 7;
    if (z > back) part(x, y, (back + z) * 0.5, width + 1, 41, z - back);
  }
  section = 'dock';
  for (const x of [0, ...foundrySides]) part(x, -18, -12, x === 0 ? 51 : 56, 18, 108, 'hangar');
  for (const x of [0, ...foundrySides]) {
    // The flanks of the raised table and the service counters lie outside
    // the flying hull's central clearance channel.
    for (const sign of [-1, 1]) part(x + sign * 11, -4.7, dockZ + 0.75, 4, 9.2, 28.5, 'arm');
    part(x + 17.5, -4.7, dockZ - 2.125, 9, 9.2, 14.25, 'arm');
    if (x === 0) part(x + 13.8, -0.5, dockZ, 8.3, 1.9, 1.2, 'arm');
    part(x, 21, -38, 25, 60, 8);
    part(x, 55, -3, 46, 9, 90);
    for (const edge of x === 0 ? [x - 14] : [x - 14, x + 23])
      for (const z of [-32, 33]) part(edge, 21, z, 4.2, 63, 6, 'arm');
  }
  section = 'hall';
  part(19.8, -1.7, dockZ - 31, 6.6, 8.5, 46, 'arm');
  part(19.25, 1.3, dockZ - 74, 12.5, 16.5, 61, 'hangar');
  section = 'exterior';
  const { left: west, right: east, ceiling } = oreBay;
  part(0, 39, oreBay.back - 16, 421, 126, 32);
  part(west - 32, 32, -31, 64, 120, 176);
  part((east + west - 52) / 2, ceiling + 7, -31, east - west + 88, 24, 180, 'hangar');
  part(west + 2, 49, -31, 5, 81, 176, 'arm');
  part(east + 9, 39, -31, 19, 106, 176);
  part(-105, 65, 14, 78, 22, 84);
  part(-192, 38, -5, 98, 91, 106);
  part(-182, 8, 58, 89, 36, 23);
  part(-182, -22, 42, 88, 26, 58);
  part(-89, 105, 14, 109, 48, 92);
  part(-104, 58, 45, 79, 16, 56);
  part(-82, 79, 45, 37, 10, 31);
  part(-185, 65, 54, 90, 30, 11);
  part(34, ceiling + 30, -10, 78, 22, 126);
  for (const { level, start, count } of benchLights) {
    for (let i = 0; i < count; i++) {
      const x = start + 24 * i;
      const { y, z } = quarrySill(level, x);
      part(x + 10.5, y, z, 27, 13, 4, 'arm');
    }
  }
  for (const [x, y, z] of excavators) {
    part(x, y - 2, z - 48, 34, 4, 126);
    part(x - 5, y + 9, z, 40, 18, 9);
  }
  for (const [x, y, z] of chimneys) part(x, y - 34, z, 10.2, 91, 10.2);
  part(-184, 131, -13, 118, 108, 126);
  part(-108, 143, -64, 118, 111, 85);
  section = 'hangar';
  for (const x of foundryLocks.slice(1)) part(x, 24, -62, 78, 79, 18);
  for (const x of foundryLocks.slice(1)) part(x, -18, 8, 79, 20, 148, 'hangar');
  const pier = loadingPier;
  part(
    pier.x,
    pier.deck - 5,
    (oreBay.back + pier.front) / 2,
    pier.width,
    10,
    pier.front - oreBay.back,
    'hangar',
  );
  const { x, y, width, start, end } = freightTrack;
  const mid = (end + start) / 2;
  part(x, y - 4.5, mid, width, 9, end - start, 'arm');
  part(x, y + 3.5, mid, 8, 7, end - start, 'arm');
  // The travelling frame and its legs are swept by orbitalBoxes.
  for (const x of [craneRails.left, craneRails.right])
    part(
      x,
      -7.3 + (x === craneRails.right ? craneRails.eastRise : 0),
      (craneRails.start + craneRails.end) / 2,
      3,
      1.4,
      craneRails.end - craneRails.start,
      'arm',
    );
  for (const edge of pierEdges) part(edge, -5.5, pier.front - 120, 2, 6.8, 240, 'arm');
  for (const z of pierTowers) part(pierEdges[1] - 4, 4, z, 5, 25, 8, 'arm');
  part(pier.x, -29, 107, pier.width, 23, 156, 'arm');
  part(pier.x, -24, 202, pier.width, 14, 36, 'arm');
  part(craneRails.right, craneRails.eastRise - 14, 83, 8, 12, 158, 'arm');
  part(138, -2, 23, 6, 28, 38, 'arm');
  part(96, 67, -96, 158, 20, 18);
  part(foundryLocks[0], 24, -98, 82, 65, 5);
  part(oreFeed.x, 9.5, oreFeed.z, 14, 35, 19, 'arm');
  return boxes;
}
