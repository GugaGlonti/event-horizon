import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Matrix4,
  Uint8BufferAttribute,
  Vector3,
} from 'three';
import type { CurveStrip } from '@/engine/rendering/curveDetail';
import type { FixtureBank } from '@/engine/rendering/fixtureLighting';
import type { PelagosTerminal } from '@/engine/stations/pelagosTerminals';
import { gallery as dimensions } from '@/engine/stations/terminalApron';

const ivory = '#e6e5d9',
  slate = '#354557',
  steel = '#7f99a9',
  dark = '#1c2736';
const brass = '#bd713b',
  warm = '#ffbe64',
  ice = '#a4faff',
  blue = '#538599';
const cube = new BoxGeometry();
const axis = new Vector3(1, 0, 0);

// Bake repeated architectural parts into indexed draws. Positions remain in
// apron metres even when the city rotates or the floating origin changes.
export class PortBatch {
  readonly fixtures?: FixtureBank;
  private curves?: CurveStrip[];
  private previous?: { x: number; z: number; top: number };
  private readonly closed?: { start: number; depth: number }[];
  constructor(fixtures?: FixtureBank, detail?: 'drums' | 'drums-and-boxes') {
    if (detail === 'drums-and-boxes') this.closed = [];
    if (detail) this.curves = [];
    if (fixtures) this.fixtures = fixtures;
  }
  // The lab can inspect contiguous components without splitting production draws.
  private sections?: { id: string; start: number }[];
  section(id: string) {
    if (import.meta.env.DEV) {
      this.sections ??= [];
      this.sections.push({ id, start: this.indices.length });
    }
  }
  private sources?: { id: string; start: number }[];
  source(id: string) {
    if (import.meta.env.DEV) {
      this.sources ??= [];
      this.sources.push({ id, start: this.indices.length });
    }
  }
  private xyz: number[] = [];
  private rgb: number[] = [];
  private indices: number[] = [];
  private color = new Color();
  private matrix = new Matrix4();
  private tilt = new Matrix4();
  private point = new Vector3();
  private size = new Vector3();

  private vertex(x: number, y: number, z: number) {
    this.xyz.push(x, y, z);
    this.rgb.push(
      Math.round(this.color.r * 255),
      Math.round(this.color.g * 255),
      Math.round(this.color.b * 255),
    );
  }
  face(paint: string, a: Point, b: Point, c: Point, d?: Point) {
    const i = this.xyz.length / 3;
    this.color.set(paint);
    this.vertex(...a);
    this.vertex(...b);
    this.vertex(...c);
    this.indices.push(i, i + 1, i + 2);
    if (d) {
      this.vertex(...d);
      this.indices.push(i, i + 2, i + 3);
    }
  }
  pane(paint: string, x: number, y: number, z: number, w: number, h: number, side = 1) {
    const l = x - w * 0.5 * side,
      r = x + w * 0.5 * side,
      t = y + h * 0.5,
      b = y - h * 0.5;
    this.face(paint, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  }
  private block(paint: string, w: number, h: number, d: number) {
    const start = this.xyz.length / 3;
    this.color.set(paint);
    // A solid box can hide its own back faces once its full diagonal
    // clears the near plane. Keep sheets, open drums and large spans at 0.
    if (this.closed && w > 0 && h > 0 && d > 0) {
      const bound = Math.ceil(Math.hypot(w, h, d)) + 1;
      if (bound <= 255) this.closed.push({ start, depth: bound });
    }
    const p = cube.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const v = this.point.fromBufferAttribute(p, i).applyMatrix4(this.matrix);
      this.vertex(v.x, v.y, v.z);
    }
    const idx = cube.index;
    if (idx) for (let i = 0; i < idx.count; i++) this.indices.push(start + idx.getX(i));
  }
  box(paint: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.matrix.makeScale(w, h, d).setPosition(x, y, z);
    this.block(paint, w, h, d);
  }
  yawBox(paint: string, center: Point, w: number, h: number, d: number, angle: number) {
    this.matrix
      .makeRotationY(angle)
      .scale(this.size.set(w, h, d))
      .setPosition(...center);
    this.block(paint, w, h, d);
  }
  beam(paint: string, a: Point, b: Point, h: number, d = h) {
    const direction = this.point.set(...b).sub(this.size.set(...a));
    const length = direction.length();
    const rot = this.matrix.makeRotationAxis(axis, Math.atan2(direction.z, direction.y));
    rot.multiply(this.tilt.makeRotationZ(Math.acos(direction.x / length)));
    rot
      .scale(this.size.set(length, h, d))
      .setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.block(paint, length, h, d);
  }
  drum(paint: string, x: number, z: number, y: number, top: number, r: number, upper = r, n = 16) {
    if (this.curves && n >= 12 && n % 2 === 0) {
      // Keep consecutive rings of a fixture on the same angular grid.
      const last = this.curves.at(-1),
        prev = this.previous;
      if (
        last?.kind === 'drum' &&
        last.steps === n &&
        prev?.x === x &&
        prev.z === z &&
        prev.top === y &&
        last.start + last.rings * n * 9 === this.indices.length
      ) {
        last.rings++;
        last.radius = Math.max(last.radius, r, upper);
      } else
        this.curves.push({
          kind: 'drum',
          start: this.indices.length,
          steps: n,
          radius: Math.max(r, upper),
          rings: 1,
        });
      this.previous = { x, z, top };
    }
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        b = ((i + 1) * 2 * Math.PI) / n;
      const at = (t: number, radius: number, height: number): Point => [
        x + radius * Math.cos(t),
        height,
        z + radius * Math.sin(t),
      ];
      this.face(paint, at(a, r, y), at(a, upper, top), at(b, upper, top), at(b, r, y));
      this.face(paint, at(a, upper, top), [x, top, z], at(b, upper, top));
    }
  }
  build(normals = false) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('color', new Uint8BufferAttribute(this.rgb, 3, true));
    geometry.setIndex(this.indices);
    if (this.closed) {
      const depths = new Uint8BufferAttribute(this.xyz.length / 3, 1);
      const vertices = cube.getAttribute('position').count;
      for (const { start, depth } of this.closed) depths.array.fill(depth, start, start + vertices);
      geometry.setAttribute('boxDepth', depths);
    }
    if (this.curves?.length) geometry.userData.curves = this.curves;
    if (this.sources) geometry.userData.sources = this.sources;
    if (this.sections) geometry.userData.sections = this.sections;
    if (normals) {
      geometry.computeVertexNormals();
      const values = geometry.getAttribute('normal').array;
      geometry.setAttribute(
        'normal',
        new Int8BufferAttribute(
          Int8Array.from(values, (v) => Math.round(v * 127)),
          3,
          true,
        ),
      );
    }
    geometry.computeBoundingSphere();
    return geometry;
  }
}
export type Point = [number, number, number];

export function component(id: string, ...batches: PortBatch[]) {
  if (import.meta.env.DEV) for (const b of batches) b.source(id);
}

export function gates(m: PortBatch, light: PortBatch, glass: PortBatch, port: PelagosTerminal) {
  const { front, waitingRows, waitingZ } = port;
  for (const px of port.padX) {
    if (import.meta.env.DEV) component(`terminalGeometry/Gate#${px}`, m, light);
    const x = px + port.gate;
    m.box('#26313c', x, 0.61, -66, 10, 0.05, 30);
    m.box('#26313c', x, 2.1, -28, 9, 0.07, 41);
    for (const s of [-1, 1]) {
      m.box(steel, x + s * 3.1, 3.45, -8, 1.25, 5.2, 4.6);
      m.box(brass, x + s * 3.1, 4.75, -8, 1.35, 0.86, 4.75);
    }
  }
  for (const px of port.padX) {
    if (import.meta.env.DEV) component(`terminalGeometry/Gate#${px}`, m, light);
    const x = px + port.gate;
    m.box(dark, x, 10.95, front, 9, 2.4, 0.85);
    light.box(warm, x, 9.78, front, 9, 0.14, 1);
    for (const s of [-1, 1]) {
      m.box(ivory, x + s * 3.35, 8.35, front, 0.7, 3.6, 0.72);
      light.box(ice, x + s * 3.01, 8.35, front, 0.11, 3.4, 0.82);
      m.box(brass, x + s * 1.35, 6.62, front - 3, 0.12, 0.02, 6);
    }
  }
  for (const x of waitingRows) {
    if (import.meta.env.DEV) component(`terminalGeometry/Waiting row#${x}`, m, light);
    m.box(steel, x, 10.5, waitingZ - 2, 1.35, 8, 1.35);
    light.box(warm, x, 10.5, waitingZ - 1.3, 0.22, 7.7, 0.09);
    for (const s of [-1, 1])
      m.beam(ivory, [x, 11, waitingZ - 2], [x + s * 3, 14, waitingZ - 2], 0.59);
  }

  for (const x of port.padX) {
    if (import.meta.env.DEV) component(`portFrames/Pelagos gallery#${x}`, m, light, glass);
    pelagosGallery(m, light, glass, x + port.gate);
  }
}
export function pelagosGallery(m: PortBatch, light: PortBatch, glass: PortBatch, x = 0) {
  const { front, mouth } = dimensions;
  const mid = (mouth + front) / 2,
    len = mouth - front;
  m.box(slate, x, 6.05, mid, 7, 1, len);
  m.box('#8798a3', x, 6.55, mid, 6, 0.1, len);
  for (let z = front + 6; z < mouth - 2; z += 13) m.box(steel, x, 3, z, 3.8, 6, 2);
  for (const s of [-1, 1]) {
    const side = x + s * 3;
    m.box(ivory, side, 7, mid, 0.6, 0.85, len);
    const bounds = [
      [x - 3.55, 6.45, front],
      [x + 3.55, 10.8, mouth],
    ] as const;
    light.fixtures?.add({
      id: `rail/${side}`,
      at: [side - s * 0.38, 10.05, mid],
      strip: len / 2,
      paint: warm,
      aim: [0, -1, 0],
      range: 7.5,
      output: 1.25,
      bounds,
    });
    light.fixtures?.add({
      id: `guide/${side}`,
      at: [x + s * 1.35, 6.8, mid],
      strip: len / 2,
      paint: ice,
      range: 2.6,
      output: 0.52,
      bounds,
      circuit: -1,
    });
    light.box(warm, side, 7.55, mid, 0.7, 0.14, len);
    light.box(ice, x + s * 1.35, 6.61, mid, 0.065, 0.016, len);
    glass.box(blue, side, 8.94, mid, 0.12, 2.95, len);
    m.box(slate, side, 10.35, mid, 0.52, 0.45, len);
    light.box(warm, side - s * 0.28, 10.21, mid, 0.18, 0.12, len);
  }
  // Continuous barrel vault and transverse hoops.
  for (let j = 0; j < 10; j++) {
    const at = (i: number, z: number): Point => [
      x - 3 * Math.cos((i * Math.PI) / 10),
      10.32 + 2.5 * Math.sin((i * Math.PI) / 10),
      z,
    ];
    glass.face('#74a7c3', at(j, front), at(j, mouth), at(j + 1, mouth), at(j + 1, front));
    for (let k = 0; k <= 14; k++) {
      const z = front + (k * len) / 14;
      m.beam(k % 3 === 0 ? ivory : steel, at(j, z), at(j + 1, z), 0.25, k % 3 === 0 ? 0.6 : 0.26);
      if (j === 0 || j === 9) m.box(steel, x + (j === 0 ? -3 : 3), 8.56, z, 0.27, 3.9, 0.32);
    }
  }
  for (let i = 0; i < 14; i++) {
    const z = front + ((i + 0.5) * len) / 14;
    m.box(slate, x, 6.607, z, 5.5, 0.008, 0.036);
    for (const side of [-1, 1]) {
      m.box(slate, x + side * 2.7, 6.84, z, 0.06, 0.37, 4.6);
      m.box(brass, x + side * 2.67, 7.25, z, 0.05, 0.22, 4.8);
    }
  }
  light.box(ice, x, 9.3, mouth + 1.12, 2.6, 0.1, 0.1);
  m.box(ivory, x, 10.93, mouth, 6.6, 2.9, 1);
  m.box(dark, x, 10.83, mouth - 0.54, 5.85, 1.7, 0.14);
  light.box(warm, x, 9.97, mouth - 0.54, 5.85, 0.085, 0.2);
  for (const s of [-1, 1]) {
    m.box(ivory, x + s * 3.1, 8.35, mouth, 0.48, 5, 1.3);
    light.box(warm, x + s * 3.1, 8.35, mouth + 0.69, 0.21, 4.8, 0.12);
    m.box(steel, x + s * 3.1, 6.12, mouth, 1.3, 0.5, 1.6);
  }
  m.box(dark, x, 10.85, mouth + 0.52, 5.9, 1.95, 0.25);
  for (const s of [-1, 1]) m.box(slate, x + s * 2.35, 8.1, mouth, 1.7, 3.6, 0.24);
}
