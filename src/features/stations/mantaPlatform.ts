import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { mantaBay, type mantaPads } from '@/engine/stations/mantaHangar';
import { discRadius, discSegments, platformEdge } from '@/engine/stations/mantaPlatform';
import { component, type PortBatch } from './terminalGeometry';

const bone = '#f4ddba',
  brass = '#bf814b',
  shadow = '#332e32',
  pale = '#ffe2a3';

export function landingDisc(m: PortBatch, l: PortBatch, pad: (typeof mantaPads)[number]) {
  component(`mantaBay/Boarding disc#${pad.id}`, m, l);
  const [x, y, z] = pad.position;
  const top = y + surveyDeckY;
  const r = discRadius;
  const ring = (paint: string, bottom: number, end: number, lower: number, upper = lower) =>
    m.drum(paint, x, z, top + bottom, top + end, lower, upper, discSegments);
  ring(shadow, mantaBay.deck - top, -0.5, r + 0.15, r - 1.1);
  ring(brass, -4, -3.55, r + 0.05, r - 0.18);
  ring(bone, -3.5, -1.47, r - 0.16, r - 0.68);
  ring(brass, -1.32, -1.18, r - 0.67, r - 0.67);
  ring(bone, -0.96, -0.26, r - 0.69, r);
  ring(shadow, -0.26, -0.03, r);
  ring('#98908a', -0.03, 0, r);
  // A low open terrace flows directly into the disc. Taper the underside
  // to match the skirt and keep the runway clear of overhead enclosures.
  m.box(shadow, x + 14, top - 2.4, z - 5, 15, 4.4, 9.3);
  m.box(bone, x + 14, top - 2.49, z - 5, 15.2, 1.96, 9.45);
  m.box(brass, x + 14, top - 1.23, z - 5, 15.32, 0.16, 9.57);
  m.box(bone, x + 14, top - 0.64, z - 5, 15.8, 0.68, 9.79);
  m.box('#a69a8b', x + 14, top - 0.13, z - 5, 16, 0.25, 10);
  // Flywheel bands frame the touchdown target. The ship origin and its
  // landing gear use the same height as the walkable surface.
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32;
    const stripe = (batch: PortBatch, c: string, r: number, w: number, d: number, h: number) =>
      batch.yawBox(c, [x + r * Math.sin(a), top + h, z + r * Math.cos(a)], w, 0.012, d, a);
    stripe(m, shadow, 8.85, 1.73, 0.58, 0.016);
    stripe(l, i % 4 === 0 ? pale : '#ffae55', 8.85, 1.48, 0.2, 0.034);
    if (i % 4 === 0) stripe(m, bone, 7.8, 0.34, 1.12, 0.016);
  }
  for (const dz of [-5.47, -3.73]) m.box(bone, x + 13, top + 0.04, z + dz, 11, 0.017, 0.09);
  for (const [a, b, c, d] of platformEdge) {
    const len = Math.hypot(c - a, d - b);
    for (let i = 0; i < Math.ceil(len / 3.2); i++) {
      const t = i / Math.ceil(len / 3.2);
      m.box(brass, x + a + (c - a) * t, top + 0.49, z + b + (d - b) * t, 0.084, 1, 0.084);
    }
    for (const h of [0.07, 0.49, 0.96]) {
      m.beam(
        h === 0.96 ? brass : shadow,
        [x + a, top + h, z + b],
        [x + c, top + h, z + d],
        h === 0.07 ? 0.16 : 0.065,
      );
    }
    l.beam(pale, [x + a, top - 0.18, z + b], [x + c, top - 0.18, z + d], 0.07);
  }
}
