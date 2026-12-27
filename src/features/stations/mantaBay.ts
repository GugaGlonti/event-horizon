import { mantaBay, mantaDepth, mantaPads } from '@/engine/stations/mantaHangar';
import { mantaGates } from '@/engine/stations/solara';
import { radial } from './mantaHull';
import { landingDisc } from './mantaPlatform';
import { component, PortBatch } from './terminalGeometry';

const bone = '#e7d3b9',
  bronze = '#ac7240',
  iron = '#353137',
  ink = '#1a1920',
  gold = '#ffad48',
  light = '#ffe9b2';
const { rear, throat, deck, radius, aperture } = mantaBay;

// An axial strip, with inward-facing lining, joins two circular sections.
function wall(
  m: PortBatch,
  c: string,
  r: number,
  z: number,
  R: number,
  Z: number,
  a = 0,
  b = 2 * Math.PI,
) {
  // The mezzanine passes through both barrel walls. Leave the openings
  // clear through the lining, frames, inset lamps and trim.
  if (b - a > 6 && Math.min(z, Z) < throat && Math.max(z, Z) > rear) {
    wall(m, c, r, z, R, Z, -1.49, 1.49);
    return;
  }
  const n = Math.ceil(((b - a) * 96) / (2 * Math.PI));
  for (let i = 0; i < n; i++) {
    const u = a + ((b - a) * i) / n,
      v = a + ((b - a) * (i + 1)) / n;
    m.face(c, radial(r, u, z), radial(r, v, z), radial(R, v, Z), radial(R, u, Z));
  }
}

export function mantaInterior() {
  const m = new PortBatch(),
    l = new PortBatch();
  for (const { end, z } of mantaGates)
    for (const side of [-1, 1]) {
      component(`mantaBay/Passenger gate#${side * end}`, m, l);
      const start = -mantaDepth(end, 0) + 1;
      const x = side * end;
      m.box(bone, x, 0, (start + z) / 2, 8, 7, start - z + 5);
      m.box(iron, x, 0, (start + z) / 2, 8.1, 3, start - z + 5.1);
      l.box(light, x, 1, (start + z) / 2, 8.2, 0.18, start - z + 5.2);
    }
  component('mantaBay/Pressure walls', m, l);
  wall(m, iron, radius, rear, radius, throat);
  wall(m, bronze, radius, throat, aperture, 104);
  wall(m, iron, aperture, 104, aperture, 111);
  wall(m, bronze, aperture, -104, radius, rear);
  wall(m, iron, aperture, -111, aperture, -104);
  for (const z of [-106, -90, -70, -50, -30, -10, 10, 30, 50, 70, 90, 106]) {
    component(`mantaBay/Frame#${z}`, m, l);
    const r = Math.abs(z) > throat ? aperture : radius;
    const inset = r - (Math.abs(z) > throat ? 0 : 3.6);
    wall(m, ink, r, z - 2.7, inset, z - 1.6);
    wall(m, bronze, inset, z - 1.6, inset, z - 1.1);
    wall(m, bone, inset, z - 1.1, inset, z + 1.1);
    wall(m, bronze, inset, z + 1.1, inset, z + 1.6);
    wall(m, iron, inset, z + 1.6, r, z + 2.7);
    for (const angle of [0, -0.8, 0.8]) {
      const half = angle === 0 ? 0.12 : 0.062;
      wall(
        m,
        ink,
        inset - 0.15,
        z - 1.6,
        inset - 0.15,
        z + 1.6,
        angle - half - 0.023,
        angle + half + 0.023,
      );
      wall(l, gold, inset - 0.28, z - 1.15, inset - 0.28, z + 1.15, angle - half, angle + half);
      wall(
        l,
        light,
        inset - 0.36,
        z - 0.58,
        inset - 0.36,
        z + 0.58,
        angle - half + 0.01,
        angle + half - 0.01,
      );
    }
    if (z > 70 || z < rear) continue;
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const a = s * (0.22 + j * 0.294);
        wall(
          m,
          j % 2 ? '#76685c' : '#897564',
          radius - 0.35,
          z + 3,
          radius - 0.35,
          z + 17,
          a - 0.143,
          a + 0.143,
        );
        wall(m, iron, radius - 0.49, z + 4, radius - 0.49, z + 16, a - 0.119, a - 0.095);
        for (let k = 0; k < 6; k++)
          wall(
            m,
            ink,
            radius - 0.6,
            z + 5 + k * 1.7,
            radius - 0.6,
            z + 5.65 + k * 1.7,
            a + 0.06,
            a + 0.123,
          );
      }
    }
  }
  component('mantaBay/Taxiway', m, l);
  m.box('#6d6560', 0, deck - 2, 0, 155, 4, 196);
  // The ribbed entrance slopes away from the flight deck. Follow the
  // circular rim at each height instead of clipping the corner lights.
  for (const end of [-1, 1]) {
    const bevel = (x: number, t: number): [number, number, number] => {
      const y = deck + (mantaBay.sill - deck) * t;
      return [end * x * Math.sqrt(aperture ** 2 - y * y), y, end * (throat + 24 * t)];
    };
    for (let i = 0; i < 24; i++) {
      const u = i / 24,
        v = (i + 1) / 24;
      m.face('#625956', bevel(-1, u), bevel(-1, v), bevel(1, v), bevel(1, u));
      for (const s of [-1, 1]) {
        m.beam(bronze, bevel(s * 0.88, u), bevel(s * 0.88, v), 0.58);
        m.beam(iron, bevel(s * 0.84, u), bevel(s * 0.84, v), 1.42);
        if (i % 4 !== 0) l.beam(gold, bevel(s * 0.84, u), bevel(s * 0.84, v), 1.57);
      }
    }
    for (const x of [-14, 14])
      l.beam(light, [x, deck, end * throat], [x, mantaBay.sill, end * 122], 0.5);
    for (const t of [0, 0.5]) l.beam(gold, bevel(0, t), bevel(0, t + 0.25), 0.67);
  }
  for (const s of [-1, 1]) {
    for (const x of [13, 15]) {
      m.box('#e5b979', s * x, deck + 0.022, 4, 0.37, 0.036, 187);
    }
    for (let i = 0; i < 23; i++) {
      const z = i * 8 - 85;
      m.box(ink, s * 14, deck + 0.04, z, 1.18, 0.06, 7.8);
      l.box(light, s * 14, deck + 0.09, z, 0.52, 0.06, 4.7);
      l.box(gold, s * 64, deck + 0.08, z, 0.54, 0.07, 2.4);
    }
  }
  for (let i = 0; i < 16; i++) l.box('#ffbc52', 0, deck + 0.07, -88 + i * 12, 0.79, 0.06, 6);
  for (const pad of mantaPads) {
    landingDisc(m, l, pad);
    component(`mantaBay/Landing platform#${pad.id}`, m, l);
    const [x, , z] = pad.position;
    m.drum('#494448', x, z, deck, deck + 0.08, 25.9, 25.9, 96);
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16;
      const at = (d: number, h: number): [number, number, number] => [
        x + Math.sin(a) * d,
        deck + h,
        z + Math.cos(a) * d,
      ];
      m.yawBox(bronze, at(23.6, 0.11), 0.47, 0.034, j % 8 === 0 ? 3.8 : 1.45, a);
      if (j % 8 === 0) l.yawBox(light, at(24, 0.14), 0.32, 0.036, 2.4, a);
    }
  }
  return { bay: m.build(true), lamps: l.build() };
}
