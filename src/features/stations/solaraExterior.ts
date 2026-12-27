import { mantaOrigin } from '@/engine/stations/mantaLounge';
import { mantaAerials, mantaArray, mantaGates } from '@/engine/stations/solara';
import { CabinLights, mantaWing } from './mantaShell';
import { placeSolaraArray } from './solaraFrames';
import { component, type Point, PortBatch } from './terminalGeometry';

const bone = '#fff1df',
  silver = '#a7a3a0',
  ink = '#292427',
  teal = '#424144',
  gold = '#c28e52',
  amber = '#ffc36b';

function command(m: PortBatch, l: CabinLights) {
  const z = 30;
  m.drum(bone, 0, z, 116, 132, 48, 27, 48);
  m.drum(ink, 0, z, 132, 133, 27, 28, 48);
  m.drum(teal, 0, z, 133, 149, 25, 30, 48);
  m.drum(ink, 0, z, 149, 151, 31, 33, 48);
  m.drum(bone, 0, z, 151, 154, 33, 23, 48);
  m.drum(silver, 0, z, 154, 156, 23, 13, 48);
  for (let i = 0; i < 32; i++) {
    const at = (k: number, r: number, y: number): Point => [
      Math.sin((k * Math.PI) / 16) * r,
      y,
      z + Math.cos((k * Math.PI) / 16) * r,
    ];
    l.glazing(
      at(i, 26, 134),
      at(i + 1, 26, 134),
      at(i + 1, 31.4, 149),
      at(i, 31.4, 149),
      i,
      i + 1,
      0,
      2,
    );
    m.beam(i % 4 ? gold : bone, at(i, 26.4, 133), at(i, 31.9, 150), i % 4 ? 0.63 : 1.55);
  }
  for (const { x, top } of mantaAerials) {
    m.drum(teal, x, z, 154, 158, 1.8, 1.4, 8);
    m.drum(silver, x, z, 158, top, 0.64, 0.34, 8);
    l.box('#ff5927', x, top, z, 0.88, 0.88, 0.88);
  }
}

function solar(m: PortBatch, s: number) {
  const p = mantaArray;
  if (import.meta.env.DEV) m.source(`solaraExterior/Array mount#${s}`);
  m.box(ink, p.x * s, 116, p.z, p.span, 4, 8);
  m.box(silver, p.x * s, 118, p.z, p.span, 1, 7);
  for (let i = 0; i < 4; i++) {
    const x = s * (p.x + ((i - 1.5) * p.span) / 4);
    m.box(teal, x, 99, p.z, 5, 42, 6);
    for (const k of [-1, 1]) {
      m.beam(silver, [x, 95, p.z], [x + k * 15, 115, p.z], 1.2);
      m.beam(gold, [x + k * 15, 116, p.z], [x + k * 15, 148, p.z - 4], 1.1);
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = s * (p.x + ((i - 1.5) * p.span) / 4);
    placeSolaraArray(m, [x, p.y, p.z], `${s}-${i}`, p);
  }
}

function gate(m: PortBatch, l: PortBatch, s: number, outer: boolean) {
  const { start, end, z } = mantaGates[outer ? 1 : 0];
  const x = (s * (end + start)) / 2,
    w = end - start;
  if (import.meta.env.DEV)
    component(`solaraExterior/Passenger coupler#${s === 1 ? 1 : 2}${outer ? 'B' : 'A'}`, m, l);
  m.box(ink, x, -30, z, w, 10, 9);
  for (const k of [-1, 1]) {
    m.box(bone, x, -30 + k * 4, z, w, 2, 10);
    m.box(teal, x, -30 + k * 3, z, w, 0.6, 10.2);
    for (let i = start; i < end - 5; i += 5) {
      const u = (i + 2.5) * s;
      l.pane(i % 3 ? '#e79240' : '#ffc470', u, -30, z + 4.55 * k, 4.52, 4.1, k);
      m.box(teal, u, -30, z + 4.6 * k, 4.67, 0.27, 0.25);
      m.box(ink, u, -30, z + 4.6 * k, 0.32, 4.5, 0.23);
    }
  }
  for (let u = start + 8; u < end; u += 10) {
    m.box(silver, u * s, -30, z, 0.75, 10.3, 10.45);
    l.box(amber, u * s, -35.28, z, 0.55, 0.44, 7);
  }
  m.box(ink, s * (end - 4), -30, z, 8, 13, 13);
  m.box(bone, s * (end - 5), -30, z, 4.6, 13.4, 13.5);
  for (const k of [-1, 1]) {
    l.box(amber, s * (end - 1.7), -30, z + 6.6 * k, 0.6, 8, 0.35);
    m.box(gold, s * (end - 5), -30, z + 6.8 * k, 1.6, 12, 0.45);
  }
  if (!outer && s > 0) {
    const mid = (z + 5 - 60) / 2,
      length = -65 - z;
    for (const k of [-1, 1]) {
      m.box(bone, mantaOrigin[0], -30 + k * 4, mid, 10, 2, length);
      m.box(teal, mantaOrigin[0] + k * 4.8, -30, mid, 0.35, 6, length);
      for (let j = z + 7.5; j < -62; j += 5) {
        l.box(j % 3 ? '#ffc070' : '#ed8c46', mantaOrigin[0] + k * 5, -30, j, 0.27, 4.4, 4.4);
        m.box(gold, mantaOrigin[0] + k * 5.16, -30, j, 0.23, 0.27, 4.5);
      }
    }
  }
  if (outer) {
    m.box(teal, start * s, 33, z, 9, 138, 11);
    for (const k of [-1, 1]) {
      m.box(bone, s * start, 33, z + k * 5, 7, 138, 1.5);
      l.box(amber, s * start, 30, z + k * 6, 0.9, 121, 0.58);
      m.beam(silver, [s * start, 54, z], [s * (start + k * 17), 99, z], 4, 6);
    }
    for (let i = -26; i < 89; i += 14) m.box(ink, s * start, i, z, 12, 2, 12);
  }
}

// The elevated transfer gallery links the inner passenger gates with each
// outboard lift. Its sunshade is visible from both the lounge and the apron.
function transfer(m: PortBatch, l: PortBatch, s: number) {
  const z = mantaGates[0].z;
  const outer = mantaGates[1];
  if (import.meta.env.DEV) component(`solaraExterior/Transfer gallery#${s}`, m, l);
  const pier = 94 * s;
  m.box(ink, pier, 5, z, 10, 57, 9);
  for (const k of [-1, 1]) {
    m.box(bone, pier + k * 4, 5, z, 2, 57, 11);
    l.box(amber, pier + k * 2, 5, z + 4.62, 0.45, 53, 0.28);
  }
  m.box(teal, pier, 33, (outer.z + z) / 2, 11, 11, outer.z - z);
  for (const k of [-1, 1]) {
    m.box(bone, pier, 33 + k * 5, (outer.z + z) / 2, 12, 2, outer.z - z);
    for (let i = 0; i < 11; i++) {
      l.box(i % 3 ? '#eda450' : '#ffce87', pier + k * 5.6, 33, z + 4 + i * 7, 0.38, 4, 6);
    }
  }
  const span = outer.start - 94,
    x = (s * (outer.start + 94)) / 2;
  m.box(ink, x, 33, outer.z, span, 13, 12);
  for (const k of [-1, 1]) {
    m.box(bone, x, 33 + k * 5.7, outer.z, span, 2.1, 13);
    m.box(gold, x, 33 + k * 4.4, outer.z, span, 0.52, 12.6);
    for (let i = 0; i < 29; i++) {
      const u = s * (97 + i * 5);
      l.pane(i % 3 ? '#eda450' : '#ffce87', u, 33, outer.z + 6.04 * k, 4.5, 5, k);
    }
    m.box(teal, x, 33, outer.z + 6.1 * k, span, 0.45, 0.28);
  }
  for (const u of [94, 133, 208]) {
    m.box(teal, s * u, 35, outer.z, 15, 20, 16);
    m.box(bone, s * u, 36, outer.z, 12, 20, 17);
    m.box(ink, s * u, 36, outer.z, 9, 16, 17.4);
    l.box(amber, s * u, 34, outer.z, 1.3, 11, 18);
    m.box(ink, s * u, 56, outer.z, 8, 35, 8);
    m.box(bone, s * u, 56, outer.z, 6, 36, 9);
  }

  // A double skin folds over the passenger bridge. No transparent sorting
  // or individual light sources are required for its recessed soffit.
  const at = (u: number, t: number, lower: boolean): Point => {
    const f = (Math.abs(u) - 42) / 210;
    const rise = Math.sin(f * Math.PI);
    const y = 3 + 3 * rise + Math.sin(Math.PI * t) * rise * 6;
    return [u, y - (lower ? 2.2 : 0), z + (16 + 6 * rise) * (1 - 2 * t)];
  };
  for (let i = 42; i < 252; i += 5) {
    const a = s > 0 ? i : -i - 5,
      b = a + 5;
    for (let j = 0; j < 6; j++) {
      const t = j / 6,
        u = (j + 1) / 6;
      m.face(bone, at(a, t, false), at(b, t, false), at(b, u, false), at(a, u, false));
      m.face('#645249', at(a, u, true), at(b, u, true), at(b, t, true), at(a, t, true));
    }
    m.face('#da381d', at(a, 0, true), at(b, 0, true), at(b, 0, false), at(a, 0, false));
    m.face(gold, at(a, 1, false), at(b, 1, false), at(b, 1, true), at(a, 1, true));
    m.beam(bone, at(a, 0, false), at(b, 0, false), 0.9);
    l.beam(amber, at(a, 0.06, true), at(b, 0.06, true), 0.46);
  }
  for (const u of [42, 252]) {
    const a = u * s;
    const b = u === 42 ? 1 : 0,
      c = 1 - b;
    const f = s > 0 ? b : c,
      g = s > 0 ? c : b;
    m.face(bone, at(a, f, true), at(a, g, true), at(a, g, false), at(a, f, false));
  }
  for (const u of [53, 139]) {
    const top = at(u, 0, true)[1];
    const x = u * s;
    m.box(teal, x, (top - 25) / 2, z, 4, top + 25, 6);
    for (const k of [-1, 1]) {
      m.box(bone, x + 1.6 * k, (top - 25) / 2, z, 1.5, top + 25, 7);
      m.beam(silver, [x, top - 12, z], [x + k * 9, top + 2, z], 1, 2);
    }
    l.box(amber, x, (top - 24) / 2, z + 3.1, 0.64, top + 18, 0.3);
  }
}

export function pier(m: PortBatch, l: PortBatch, s: number) {
  const x = s * 290;
  m.box(ink, x, -19, 83, 74, 16, 80);
  m.box(bone, x, -13, 83, 75, 5, 81);
  m.box('#455569', x, -10, 83, 73, 2, 79);
  m.box(silver, x, 1, 44, 52, 22, 18);
  m.box(teal, x, 1, 53, 45, 17, 1);
  m.box(ink, x, -2, 54, 23, 14, 1.5);
  l.pane(amber, x, 6.6, 54, 39, 1.4);
  for (const side of [-1, 1]) {
    m.box(bone, x + side * 32, -3, 59, 8, 12, 17);
    m.box(teal, x + side * 32, 7, 59, 1.5, 10, 1.5);
    l.box('#ff4836', x + side * 32, 13, 59, 2, 2, 2);
    l.box('#ffd487', x + side * 31, -15, 123.6, 9, 1, 1);
    for (let i = 0; i < 6; i++) {
      m.box(gold, x + side * 35, -8.4, 70 + i * 9, 2, 1, 4);
      l.box(amber, x + side * 34, -7.8, 70 + i * 9, 1, 0.4, 3);
    }
  }
  // Suspend each existing landing apron from the wing, leaving the forward
  // sightline through to the working passenger bridges clear.
  m.box(teal, x, 58, 44, 12, 94, 13);
  for (const k of [-1, 1]) {
    m.box(bone, x + k * 5, 58, 44, 3, 94, 14);
    m.box(gold, x, 58, 44 + 6.6 * k, 6, 92, 0.4);
    l.box(amber, x, 58, 44 + 6.98 * k, 1.3, 92, 0.42);
    m.beam(silver, [x, 65, 44], [x + k * 17, 105, 44], 4, 6);
    m.box(silver, x + k * 30, -17, 123.5, 12, 10, 2);
    l.box(amber, x + k * 30, -17, 125, 8, 2, 1.3);
    m.box(teal, x + k * 30, -17, 125, 1.3, 6, 1.5);
    for (let i = 0; i < 4; i++) {
      m.box(silver, x + k * (4 + i * 6), -18, 123, 4, 8, 2);
      l.box(amber, x + k * (4 + i * 6), -18, 124.4, 2, 1, 1);
    }
  }

  for (let j = 0; j < 4; j++) m.box(ink, x, 20 + j * 18, 44, 15, 2, 16);
  gate(m, l, s, false);
  gate(m, l, s, true);
  transfer(m, l, s);
}
export function solaraExterior() {
  const m = new PortBatch(),
    l = new CabinLights();
  m.section('ring');
  l.section('ring');
  for (const s of [-1, 1]) mantaWing(m, l, s);
  m.section('command');
  l.section('command');
  if (import.meta.env.DEV) component('solaraExterior/Control tower', m, l);
  command(m, l);
  m.section('solar');
  l.section('solar');
  for (const s of [-1, 1]) {
    solar(m, s);
  }
  return { hull: m.build(true), windows: l.finish() };
}
