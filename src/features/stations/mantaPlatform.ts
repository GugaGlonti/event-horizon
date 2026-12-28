import { surveyDeckY } from '@/engine/characters/deck';
import { mantaBay, type mantaPads } from '@/engine/stations/mantaHangar';
import { discSegments, mantaPlatform } from '@/engine/stations/mantaPlatform';
import { component, type Point, type PortBatch } from './terminalGeometry';

const bone = '#f4ddba',
  brass = '#bf814b',
  shadow = '#332e32',
  pale = '#ffe2a3';

export function landingDisc(m: PortBatch, l: PortBatch, pad: (typeof mantaPads)[number]) {
  component(`mantaBay/Boarding disc#${pad.id}`, m, l);
  const [x, y, z] = pad.position;
  const top = y + surveyDeckY;
  const { radius: r, edges } = mantaPlatform(pad.id);
  const ring = (paint: string, bottom: number, end: number, lower: number, upper = lower) =>
    m.drum(paint, x, z, top + bottom, top + end, lower, upper, discSegments);
  ring(shadow, mantaBay.deck - top, -0.5, r + 0.15, r - 1.1);
  ring(brass, -4, -3.55, r + 0.05, r - 0.18);
  ring(bone, -3.5, -1.47, r - 0.16, r - 0.68);
  ring(brass, -1.32, -1.18, r - 0.67, r - 0.67);
  ring(bone, -0.96, -0.26, r - 0.69, r);
  ring(shadow, -0.26, -0.03, r);
  ring('#98908a', -0.03, 0, r);
  l.fixtures?.add({
    id: `hoop/${pad.id}`,
    at: [x, top + 0.67, z],
    paint: '#ffad55',
    range: 13,
    output: 1.15,
    strip: 1.1 - r,
    circuit: -1,
    bounds: [
      [x - 15, top - 1.6, z - 15],
      [x + 15, top + 9, z + 15],
    ],
  });
  // A continuous inset amber hoop surrounds the touchdown marks.
  const at = (i: number, offset: number): Point => {
    const a = (2 * Math.PI * i) / discSegments;
    return [x + (r - offset) * Math.sin(a), top + 0.024, z + (r - offset) * Math.cos(a)];
  };
  for (let i = 0; i < discSegments; i++) {
    const band = (batch: PortBatch, c: string, a: number, b: number) =>
      batch.face(c, at(i, a), at(i + 1, a), at(i + 1, b), at(i, b));
    band(m, shadow, 0.81, 0.98);
    band(l, '#ffb34e', 0.98, 1.23);
    band(m, shadow, 1.23, 1.4);
  }
  for (const s of [-1, 1]) {
    m.yawBox(bone, [x + s * 6.95, top + 0.018, z], 0.41, 0.03, 2.38, s * 0.68);
  }
  for (const [a, b, c, d] of edges) {
    const len = Math.hypot(c - a, d - b);
    for (let i = 0; i < Math.ceil(len / 3.2); i++) {
      const t = i / Math.ceil(len / 3.2);
      m.box(brass, x + a + (c - a) * t, top + 0.49, z + b + (d - b) * t, 0.084, 1, 0.084);
    }
    for (const h of [0.07, 0.96]) {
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
