import { mantaGates, mantaSpan, upperDeck } from './solara';
import type { DockingPortDefinition, StationBox } from './stationTypes';

export const mantaBay = {
  deck: -48,
  rear: -98,
  throat: 98,
  lip: 124,
  sill: -68,
  aperture: 81,
  radius: 91,
} as const;

// A section normal to the wing span. The round central body and long taper
// share one continuous superellipse, right down to the rolled wing tips.
export function mantaProfile(x: number) {
  const u = Math.min(1, Math.abs(x) / mantaSpan);
  const end = Math.sqrt(1 - u ** 96);
  const core = Math.exp(-((x / 142) ** 2));
  return {
    height: (8 + 22 * (1 - u ** 1.5) + 88 * core) * end,
    depth: (10 + 32 * (1 - u ** 1.5) + 107 * core) * end,
  };
}

export function mantaDepth(x: number, y: number) {
  const { height, depth } = mantaProfile(x);
  return height ? depth * Math.max(0, 1 - (Math.abs(y) / height) ** 2.6) ** (1 / 2.6) : 0;
}

export const mantaPadIds = [
  'hangar-1',
  'port-east',
  'port-west',
  'hangar-4',
  'hangar-5',
  'hangar-6',
] as const;
export const mantaPads: readonly DockingPortDefinition[] = mantaPadIds.map((id, i) => {
  const x = i % 2 ? 41 : -41;
  const y = mantaBay.deck + 6;
  return {
    id,
    name: i === 0 ? 'Survey Hangar 1' : `Manta Pad 0${i + 1}`,
    kind: 'hangar',
    position: [x, y, (Math.floor(i / 2) - 1) * 60],
    orientation: [0, 0, 0, 1],
    // Climb and converge toward the centreline. A straight, level departure
    // from either aft row would pass through the ships nearer the opening.
    // Reserve the Pelagos-facing approach for pilots. Offset the staging
    // points so nearest-port selection is unique even with all pads free.
    approach: [i === 0 ? 0 : Math.sign(x) * 15, 55, 310 - 10 * i],
  };
});

export function mantaSolids() {
  const boxes: StationBox[] = [];
  const { radius, deck, rear, lip, throat, aperture } = mantaBay;
  // Bound each shoulder in vertical bands. Front and back are symmetric
  // outside the aperture. Keep the barrel open at both ends.
  for (const sign of [-1, 1]) {
    for (let x = 0; x < mantaSpan; ) {
      const end = Math.min(mantaSpan, x < 100 ? x + 10 : x + 16);
      const { height } = mantaProfile(x);
      const center = (sign * (x + end)) / 2;
      const cut = Math.sqrt(Math.max(0, radius ** 2 - end ** 2));
      for (let j = 0; j < 3; j++) {
        const a = cut + ((height - cut) * j) / 3;
        const b = cut + ((height - cut) * (j + 1)) / 3;
        const depth = mantaDepth(x, a);
        for (const up of [-1, 1]) {
          boxes.push({
            section: 'ring',
            role: 'hull',
            center: [center, (up * (a + b)) / 2, 0],
            size: [end - x, b - a, 2 * depth],
          });
        }
      }
      x = end;
    }
  }
  // Tangential boxes follow the inset ribs and the smaller rolled entry.
  const sides = 32;
  for (const [r, z0, z1] of [
    [radius - 4, rear, throat],
    [aperture, throat, lip],
    [aperture, -lip, -throat],
  ] as const) {
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides;
      boxes.push({
        section: 'hangar',
        role: 'hangar',
        center: [(r + 4) * Math.cos(a), (r + 4) * Math.sin(a), (z1 + z0) / 2],
        size: [8, 2 * (r + 8) * Math.tan(Math.PI / sides), z1 - z0],
        orientation: [0, 0, Math.sin(a / 2), Math.cos(a / 2)],
      });
    }
  }
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    boxes.push({ section: 'hangar', role: 'hangar', center: [x, y, z], size: [w, h, d] });
  };
  solid(0, deck - 4, (rear + throat) / 2, 156, 8, throat - rear);

  for (const s of [-1, 1]) {
    // Curved lining and the three pairs of recessed lift shafts.
    for (let i = 0; i < 5; i++) solid(s * (77 + i * 2.35), deck + 5 + i * 10, 0, 7, 10, 192);
    for (const z of [-60, 0, 60])
      boxes.push({
        section: 'promenade',
        role: 'hangar',
        center: [s * 77.5, -21, z],
        size: [8.5, 54, 17],
      });
    boxes.push({ section: 'promenade', role: 'hangar', center: [s * 85, 2, 0], size: [2, 8, 178] });
  }
  for (const {
    id,
    position: [x, y, z],
  } of mantaPads) {
    // The flight sphere settles above the structural deck. Keep the
    // service spur and its consoles outside the clear landing cylinder.
    solid(x + 16, y - 3.7, z - 5, 12, 4.6, 10);
    if (id === 'hangar-1') solid(x + 16.5, y - 0.65, z - 8.6, 8, 1.5, 1.2);
    solid(x + 18, y - 4, z + 6, 3.4, 4, 12);
  }
  for (const { side, z } of mantaGates) {
    // Broad shelf with a rounded nose and a tapering, recessed corbel.
    const { edge, wall, halfLength, height } = upperDeck;
    const band = (x: number, top: number, bottom: number, depth: number) =>
      solid((side * (wall + x)) / 2, (top + bottom) / 2, z, wall - x, top - bottom, depth);
    band(edge, height, height - 3, 2 * halfLength - 6);
    band(edge + 3, height, height - 3, 2 * halfLength);
    band(56, height - 3, -14, 33);
    band(69, -14, -32, 23);
  }
  for (const s of [-1, 1]) solid(0, deck + 0.5, s * 92, 146, 1, 0.12);
  // The bevel below the runway meets the inner edge of the torus.
  const drop = deck - mantaBay.sill,
    run = lip - 2 - throat;
  const tilt = Math.atan2(drop, run);
  for (const side of [-1, 1]) {
    boxes.push({
      section: 'hangar',
      role: 'hangar',
      center: [
        0,
        deck - drop / 2 - 2 * Math.cos(tilt),
        side * (throat + run / 2 - 2 * Math.sin(tilt)),
      ],
      size: [132, 4, Math.hypot(run, drop)],
      orientation: [side * Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2)],
    });
    solid(0, -74, side * 121, 88, 13, 3);
  }

  return boxes;
}
