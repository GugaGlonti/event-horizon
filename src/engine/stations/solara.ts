import { mantaOrigin } from './mantaLounge';
import type { StationBox } from './stationTypes';
import { gallery } from './terminalApron';

export const solaraId = 'solara-orbital';
export const surveyBerth = [0, -34, 70] as const;
// The station and its berths share one level frame. Each wing section runs
// from the glazed leading edge (t = 0) to the thin trailing edge (t = 1).
export const mantaSpan = 420;
// Positions, bridge anchors and static arms all use the same pier layout.
// The inner pair sit farther aft for a broadside view through the lounge.
export const mantaGates = [
  { start: 0, end: 156, z: -146 },
  { start: 245, end: 327, z: -65 },
] as const;
export const mantaReach = 42;
export const mantaAerials = [-21, -16, -11, 0, 7, 13, 18].map((x) => ({
  x,
  top: x === 0 ? 183 : 160 + 11 * Math.cos(1.7 * x) ** 2,
}));
export const solarWing = { span: 256, depth: 86, pitch: 0.41 } as const;
export const mantaArray = { x: 149, y: 138, z: -49, span: 156, depth: 86, pitch: 1.17 } as const;

function ease(v: number) {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

export function mantaSection(x: number) {
  const r = Math.abs(x) / mantaSpan;
  const tip = Math.sqrt(Math.max(0, 1 - r ** 28));
  const lead = 241 - 265 * r ** 2.45 - 12 * (1 - tip);
  const trail = -88 + 35 * r ** 5 + 17 * (1 - tip);
  const rim = 78 + 79 * ease((Math.abs(x) - 114) / 336) - 3 * (1 - tip);
  const sash = rim - tip * (39 - 29 * r ** 2);
  return { lead, trail, rim, sash, tip };
}

export function mantaSurface(x: number, t: number, central = Math.abs(x) < 100) {
  const a = Math.abs(x);
  const { lead, trail, rim, sash, tip } = mantaSection(a);
  const camber = Math.max(0, 4 * t * (1 - t)) ** 0.6;
  const crest = 18 * (1 - a / mantaSpan) + 35 * Math.exp(-((a / 105) ** 2));
  const z = lead + (trail - lead) * t;
  const top = rim + camber * crest;
  // The keel sweeps up behind the hangar, above the glazed lounge and all
  // four passenger approaches. The hangar itself occupies the central cutout.
  const belly = 80 * (1 - ease((a - 83) / 99)) + 9 * (1 - a / mantaSpan);
  const underside = sash - belly * (0.08 + 0.92 * ease(t / 0.16)) * (1 - ease((t - 0.22) / 0.53));
  const bottom =
    (central ? 54 : underside) * (1 - ease((t - 0.72) / 0.28)) +
    (rim - tip * 4) * ease((t - 0.72) / 0.28);
  return { z, top, bottom };
}
// The walking plan is relative to the locked ship. The shell uses the station frame.
export const surveyHall = {
  gate: gallery.gate,
  mouth: gallery.mouth,
  padX: [0],
  front: -54,
} as const;
export const lobbyZ = surveyBerth[2] + surveyHall.front;

export function solaraSolids() {
  const boxes: StationBox[] = [];
  let section = 'ring';
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    role: StationBox['role'] = 'hangar',
    orientation?: StationBox['orientation'],
  ) {
    boxes.push({
      center: [x, y, z],
      size: [w, h, d],
      role,
      section,
      ...(orientation ? { orientation } : {}),
    });
  }
  // Conservative chord slices. The extra slice at x=100 keeps wing roots
  // out of the bay even where their underside dips below the flight deck.
  for (const s of [-1, 1]) {
    section = 'ring';
    const chords = [0, 0.08, 0.16, 0.34, 0.49, 0.62, 0.75, 0.9, 1];
    for (let x = 0; x < mantaSpan; x += 20) {
      for (let i = 1; i < chords.length; i++) {
        const a = chords[i - 1] ?? 0,
          b = chords[i] ?? 1;
        let min = Infinity,
          max = -Infinity;
        for (const u of [x, x + 10, x + 20]) {
          for (const t of [a, (a + b) / 2, b]) {
            const p = mantaSurface(u, t, x < 100);
            min = Math.min(min, p.bottom);
            max = Math.max(max, p.top);
          }
        }
        const front = Math.max(mantaSurface(x, a).z, mantaSurface(x + 20, a).z);
        const back = Math.min(mantaSurface(x, b).z, mantaSurface(x + 20, b).z);
        part(
          s * (x + 10),
          (min + max) / 2,
          (front + back) / 2,
          20,
          max - min,
          front - back,
          'hull',
        );
      }
    }
    part(s * 389, 154, -18, 28, 10, 34, 'hull');
    section = 'solar';
    const p = mantaArray;
    part(s * p.x, p.y, p.z, p.span, 4, p.depth / 2, 'arm', [
      Math.sin(p.pitch / 2),
      0,
      0,
      Math.cos(p.pitch / 2),
    ]);
    part(s * p.x, 116, p.z, p.span, 4, 17, 'arm');
    for (const u of [-1.5, -0.5, 0.5, 1.5]) {
      part(s * p.x + (u * p.span) / 4, 99, p.z, 7, 42, 9, 'arm');
    }
    section = 'pier';
    // Suspended customs gates stop at the couplers. The retractable
    // extensions and the arriving ships are not part of this static shell.
    for (const { start, end, z } of mantaGates) {
      part((s * (start + end)) / 2, -30, z, end - start, 10, 10, 'arm');
      part(s * (end - 4), -30, z, 8, 13.4, 13.5, 'arm');
    }
    const outer = mantaGates[1];
    part(s * outer.start, 33, outer.z, 12, 138, 12, 'arm');
    const inner = mantaGates[0];
    part(s * 94, 5, inner.z, 10, 57, 11, 'arm');
    part(s * 94, 33, (inner.z + outer.z) / 2, 12, 12, outer.z - inner.z, 'arm');
    part((s * (94 + outer.start)) / 2, 33, outer.z, outer.start - 94, 14, 13, 'arm');
    for (const x of [94, 133, 208]) part(s * x, 50, outer.z, 12, 50, 15, 'arm');
    for (const x of [53, 139]) part(s * x, -8, inner.z, 5, 36, 7, 'arm');
    for (let x = 57; x < 252; x += 30) {
      const rise = Math.sin(((x - 42) * Math.PI) / 210);
      part(s * x, 3 + rise * 6, inner.z, 30, 10, 32 + rise * 12, 'arm');
    }
    part(s * 290, 58, 44, 13, 94, 14, 'arm');
    for (const k of [-1, 1]) {
      const tilt = -k * Math.atan2(17, 40);
      part(s * 290 + k * 8.5, 85, 44, 4, 44, 6, 'arm', [
        0,
        0,
        Math.sin(tilt / 2),
        Math.cos(tilt / 2),
      ]);
    }
    part(s * 290, -18, 84, 74, 18, 82);
    part(s * 290, 1, 44, 52, 22, 18, 'arm');
    for (const k of [-1, 1]) part(s * 290 + k * 32, 0, 59, 8, 24, 17, 'arm');
    section = 'hangar';
    part(s * 95, 0.5, 128, 20, 103, 224);
    part(s * 71, 35, 128, 36, 6, 224, 'hangar', [
      0,
      0,
      -s * Math.sin(Math.PI / 8),
      Math.cos(Math.PI / 8),
    ]);
    part(s * 74, -9, 48, 22, 60, 55);
    part(s * 55, -38, 76, 1, 4, 24);
    part(s * 81, -3, 132, 6, 74, 216);
    part(s * 64, 41, 125, 6, 10, 224);
    part(s * 95, 10, 243, 30, 124, 9);
  }
  section = 'pier';
  const link = mantaGates[0].z + 5;
  part(mantaOrigin[0], -30, (link - 60) / 2, 10, 10, -60 - link, 'arm');
  section = 'command';
  for (let i = -4; i < 4; i++) {
    const z = (i + 0.5) * 8;
    part(0, 139, 30 + z, 2 * Math.sqrt(32 ** 2 - z ** 2), 36, 8, 'hull');
  }
  for (const { x, top } of mantaAerials) part(x, (156 + top) / 2, 30, 1.8, top - 156, 1.8, 'hull');
  section = 'hangar';
  part(0, -46.4, 131, 180, 12.8, 230);
  part(0, 61, 128, 210, 18, 224);
  part(0, 49, 128, 130, 7, 217);
  part(0, 6, 15, 170, 94, 2);
  section = 'hall';
  part(mantaOrigin[0], mantaOrigin[1] + 4.5, mantaOrigin[2], 26, 12, 48);
  part(mantaOrigin[0], -32, -46, 10.4, 8, 28);
  section = 'hangar';
  part(0, 64, 243, 176, 27, 8);
  part(0, 48, 241, 152, 12, 8);
  part(0, 28, 44, 124, 3.3, 6);
  part(0, 44, 78, 144, 16, 12);
  // Only the two flank service aisles rise above the flight deck. The landing
  // platform and lift are below the ship's normal flight collision envelope.
  part(-59, 10, 59, 18, 30, 6);
  part(70, 4, 57, 26, 22, 44);
  for (const s of [-1, 1]) part(s * 49, -35, 51, 7, 10, 12);
  part(-67, -21, 58, 18, 38, 58);
  part(-74, -19, 52, 16, 42, 62);
  part(70, -32, 96, 18, 16, 55);
  part(60, -22, 49, 7, 4.2, 56, 'hangar', [-Math.sin(0.616 / 2), 0, 0, Math.cos(0.616 / 2)]);
  section = 'hall';
  part(17.5, -35.7, 65.4, 9, 7.8, 9.4);
  part(surveyHall.gate, -35.7, (lobbyZ + 61) / 2, 6, 7.8, 61 - lobbyZ);
  return boxes;
}
