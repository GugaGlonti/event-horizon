import { mantaLifts } from './mantaLiftLayout';
import { mantaPlatform, padOffset, padSlots, padX } from './mantaPlatform';
import { mantaGates, mantaSpan, upperDeck } from './solara';
import type { DockingPortDefinition, StationBox } from './stationTypes';

export const mantaBay = {
  deck: -48,
  pressureLine: 92,
  rear: -98,
  throat: 98,
  lip: 124,
  collar: 104,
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

export const mantaPadIds = padSlots.map(([id]) => id);

export const mantaPads = padSlots.map(([id, number], i) => {
  const lift = mantaLifts[number - 1];
  if (!lift) throw Error('Missing Manta lift');
  const x = lift.side * padX;
  const z = lift.bank + lift.direction * padOffset;
  const y = mantaBay.deck + 6;
  const depth = Math.abs(z);
  const numberText = String(number).padStart(2, '0');
  return {
    id,
    number: numberText,
    lift,
    name: `Manta Pad ${numberText}`,
    kind: 'hangar',
    position: [x, y, z],
    orientation: [0, 0, 0, 1],
    clearance: [16, 8, 16],
    // Arrivals use the Pelagos-facing approach. Departures climb through
    // the nearer opening, above any occupied pads in front of them.
    approach: [i === 0 ? 0 : lift.side * (10 + i * 1.3), 55, 310 - i * 4],
    departure: [
      lift.side * (depth > 20 ? 34 : 18),
      y + (190 - depth) * (depth > 20 ? 1.06 : 0.91),
      Math.sign(z) * 190,
    ],
  } as const satisfies DockingPortDefinition & { number: string; lift: typeof lift };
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
      // Lining below the solid deck is enclosed by the two end walls.
      const halfSpan = (r + 8) * Math.tan(Math.PI / sides);
      if (z0 === rear && r * Math.sin(a) + halfSpan * Math.abs(Math.cos(a)) < deck - 8) continue;
      boxes.push({
        section: 'hangar',
        role: 'hangar',
        center: [(r + 4) * Math.cos(a), (r + 4) * Math.sin(a), (z1 + z0) / 2],
        size: [8, 2 * halfSpan, z1 - z0],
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
    const { stair, run } = mantaPlatform(id);
    // Keep the five metre flight sphere clear above the apron. The
    // raised support and rails are resolved by the walking deck.
    const mid = stair(0.5);
    solid(x + mid.x, y - 4.4, z + mid.z, run, 3.2, 2 * Math.abs(mid.z) + 6.3);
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
  // Both bulkheads are flush with the end of the flight deck. Narrow
  // the lower bands to stay inside the hull as the aperture closes.
  const top = -deck + 8;
  for (const side of [-1, 1]) {
    const depth = 4;
    for (let i = 0; i < 4; i++) {
      const height = (aperture - top) / 4;
      const y = top + height * i;
      const halfWidth = Math.sqrt(aperture ** 2 - y ** 2);
      solid(0, -y - height / 2, side * (throat - depth / 2), 2 * halfWidth, height, depth);
    }
  }

  return boxes;
}
