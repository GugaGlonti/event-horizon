import type { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { mantaBay, mantaPads } from '@/engine/stations/mantaHangar';
import { mantaPlatform } from '@/engine/stations/mantaPlatform';
import { mantaGates, upperDeck } from '@/engine/stations/solara';
import { boardingSteps, pairedAprons } from './mantaAprons';
import { mantaBulkheads } from './mantaBulkhead';
import { upperPlatforms } from './mantaGates';
import { radial, vaultAngle } from './mantaHull';
import { landingDisc } from './mantaPlatform';
import { component, PortBatch } from './terminalGeometry';

const bone = '#e7d3b9',
  bronze = '#ac7240',
  iron = '#353137',
  ink = '#1a1920',
  gold = '#ffad48',
  light = '#ffe9b2';
const { rear, throat, deck, radius, aperture, collar } = mantaBay;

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
    wall(m, c, r, z, R, Z, -vaultAngle, vaultAngle);
    return;
  }
  // Match the rolled portal at the shared circular seam.
  const portal = r === aperture || R === aperture || (r === radius && R === radius);
  const n = Math.ceil(((b - a) * (portal ? 256 : 96)) / (2 * Math.PI));
  for (let i = 0; i < n; i++) {
    const u = a + ((b - a) * i) / n,
      v = a + ((b - a) * (i + 1)) / n;
    m.face(c, radial(r, u, z), radial(r, v, z), radial(R, v, Z), radial(R, u, Z));
  }
}

// The lining, upper gates, pressure ribs and floor form one opaque depth batch.
// Omit the thousands of decorative strips, floor inlays and landing disc trims.
export function mantaBayShadow() {
  const m = new PortBatch();
  wall(m, iron, radius, rear, radius, throat);
  wall(m, iron, radius, throat, aperture, collar);
  wall(m, iron, aperture, -collar, radius, rear);
  for (let z = -90; z <= 90; z += 20) {
    wall(m, iron, radius - 3.6, z - 2.7, radius - 3.6, z + 2.7, -vaultAngle, vaultAngle);
  }
  const { edge, wall: outer, halfLength, height } = upperDeck;
  for (const { side, z } of mantaGates)
    m.box(iron, (side * (edge + outer)) / 2, height - 0.55, z, outer - edge, 1.1, 2 * halfLength);
  m.box(iron, 0, deck - 2, 0, 155, 4, 196);
  const geometry = m.build();
  geometry.deleteAttribute('color');
  return geometry;
}

export function mantaInterior(fixtures?: FixtureBank) {
  const m = new PortBatch(),
    l = new PortBatch(fixtures);
  upperPlatforms(m, l);
  component('mantaBay/Pressure walls', m, l);
  wall(m, iron, radius, rear, radius, throat);
  wall(m, bronze, radius, throat, aperture, collar);
  wall(m, bronze, aperture, -collar, radius, rear);
  const vaultLight = {
    aim: [0, -1, 0],
    range: 105,
    bounds: [
      [-86, deck, -114],
      [86, radius, 114],
    ],
  } as const;
  for (const z of [-106, -90, -70, -50, -30, -10, 10, 30, 50, 70, 90, 106]) {
    component(`mantaBay/Frame#${z}`, m, l);
    const r = Math.abs(z) > throat ? aperture : radius;
    const inset = r - (Math.abs(z) > throat ? 0 : 3.6);
    // The end frames are flush with the barrel. Use them as the liner
    // between collar and lip so competing faces cannot shimmer.
    const start = z < rear ? -111 : z > throat ? collar : z - 2.7;
    const finish = z < rear ? -collar : z > throat ? 111 : z + 2.7;
    wall(m, ink, r, start, inset, z - 1.6);
    wall(m, bronze, inset, z - 1.6, inset, z - 1.1);
    wall(m, bone, inset, z - 1.1, inset, z + 1.1);
    wall(m, bronze, inset, z + 1.1, inset, z + 1.6);
    wall(m, iron, inset, z + 1.6, r, finish);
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
    l.fixtures?.add({
      id: `vault/${z}`,
      at: [0, inset - 1, z],
      ...vaultLight,
      paint: light,
      output: 1.4,
    });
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
  // Mark the pressure boundary in the floor, clear of the approach lights.
  for (const end of [-1, 1]) {
    const z = end * mantaBay.pressureLine;
    for (const sign of [-1, 1]) {
      l.box(gold, sign * 44.25, deck + 0.035, z, 57.5, 0.035, 0.17);
      l.box(gold, sign * 6.25, deck + 0.035, z, 12.5, 0.035, 0.17);
    }
  }
  // Terminate both channels at the edge of the flight deck.
  for (const s of [-1, 1]) {
    l.fixtures?.add({
      id: `taxi/${s}`,
      at: [s * 14, deck + 0.48, 0],
      strip: 94,
      paint: light,
      output: 1.65,
      range: 8,
      circuit: -1,
    });
    for (const x of [13, 15]) {
      m.box('#e5b979', s * x, deck + 0.022, 0, 0.37, 0.036, 2 * throat);
    }
    for (let i = -11; i <= 11; i++) {
      const z = i * 8;
      m.box(ink, s * 14, deck + 0.04, z, 1.18, 0.06, 7.8);
      l.box(light, s * 14, deck + 0.09, z, 0.52, 0.06, 4.7);
    }
    for (const end of [-1, 1]) {
      m.box(ink, s * 14, deck + 0.04, end * 95, 1.66, 0.06, 6);
      l.box(light, s * 14, deck + 0.09, end * 95, 0.76, 0.06, 6);
    }
  }
  for (let i = -7; i <= 7; i++) l.box('#ffbc52', 0, deck + 0.07, i * 12, 0.79, 0.06, 6);
  pairedAprons(m, l);
  for (const pad of mantaPads) {
    boardingSteps(m, l, pad);
    landingDisc(m, l, pad);
    component(`mantaBay/Landing platform#${pad.id}`, m, l);
    const [x, , z] = pad.position;
    const ring = mantaPlatform(pad.id).radius + 0.64;
    m.drum('#494448', x, z, deck, deck + 0.08, ring, ring, 48);
  }
  return { bay: m.build(true), lamps: l.build(), thresholds: mantaBulkheads() };
}
