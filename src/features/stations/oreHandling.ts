import { type BufferGeometry, Group, type Material, Mesh } from 'three';
import { craneRails, excavators, freightTrack, oreFeed } from '@/engine/stations/foundry';
import type { foundryHoist } from '@/engine/stations/orbitalTraffic';
import { type Point, PortBatch } from './terminalGeometry';

const yellow = '#ffad16',
  rubber = '#242327',
  metal = '#5c4e3e',
  white = '#ffedb9';
// The portal, end trucks and operator cabin all ride the same two floor rails.
function travellingFrame(m: PortBatch, lights: PortBatch) {
  const { left, right, y } = craneRails;
  const span = right - left,
    mid = (left + right) / 2;
  const ochre = '#ce7b0b',
    iron = '#393231',
    glass = '#1d282c';
  const sides = [-1, 1];
  for (const x of [left, right]) {
    const sign = x === left ? -1 : 1;
    const rise = x === left ? 0 : craneRails.eastRise;
    for (const s of sides) {
      // Splayed welded plate legs. The legs widen at the knee.
      const foot = s * 13.5;
      const ring = (height: number, z: number, w: number, d: number): Point[] => [
        [x - w, height, z - d],
        [x - w, height, z + d],
        [x + w, height, z + d],
        [x + w, height, z - d],
      ];
      const base = ring(rise + 1, foot, 2.95, 3.8),
        top = ring(y - 6, s * 4, 4.7, 3.8);
      for (const [j, p] of base.entries()) {
        const k = (j + 1) % 4;
        const q = base[k],
          u = top[k],
          v = top[j];
        if (!q || !u || !v) throw Error('Missing crane taper');
        m.face(j % 2 ? ochre : yellow, p, q, u, v);
        m.beam(ochre, p, v, 0.32);
      }
      m.box(iron, x, rise - 5.3, foot, 7.3, 2.7, 10.4);
      for (const d of sides) {
        m.box(rubber, x, rise - 5.7, foot + d * 3.1, 7.6, 2.1, 2.4);
        m.box(metal, x + sign * 3.86, rise - 5.5, foot + d * 3.1, 0.38, 1.35, 1.42);
      }
      m.box(yellow, x, rise - 1.38, foot, 8, 5.3, 10);
      m.box(ochre, x, rise + 1.5, foot, 7, 1.42, 8.5);
      for (let j = 0; j < 4; j++) {
        m.beam(
          rubber,
          [x - 3.7 + j * 2, rise - 3.8, foot + s * 5.04],
          [x - 2 + j * 2, rise + 0.91, foot + s * 5.04],
          0.93,
          0.32,
        );
        m.beam(
          iron,
          [x + sign * 4.05, rise - 3.7, foot - 4.1 + j * 2.1],
          [x + sign * 4.05, rise + 0.72, foot - 2.4 + j * 2.1],
          0.91,
          0.37,
        );
      }
      m.box(iron, x, rise + 6.6, foot - s * 4.63, 3.4, 4, 0.65);
      lights.box(white, x, rise + 6.7, foot - s * 5, 2.2, 2, 0.22);
      m.box(iron, x, y - 5.8, s * 4, 10, 1, 9.3);
    }
    m.box(ochre, x, y - 2, 0, 12, 8, 19);
    m.box(iron, x, y + 1, 0, 15, 2, 21);
    m.box(yellow, x, y + 4.4, 0, 14, 6, 20);
    m.box(iron, x, y + 8, 0, 14.2, 1.2, 21);
    m.box(yellow, x, y + 10, 0, 10, 3.5, 12);
    for (let i = 0; i < 5; i++) m.box(iron, x, y + 10, -4 + i * 2, 10.2, 1.72, 0.87);
    for (const s of sides) {
      lights.box(white, x, y + 4.4, s * 10.1, 4.2, 1.2, 0.35);
      m.box(iron, x, y + 7, s * 10, 13, 0.44, 1);
    }
  }
  for (const s of sides) {
    const z = s * 5;
    m.box(yellow, mid, y + 3.4, z, span, 6.7, 3.5);
    for (const h of [0, 6.9]) m.box(ochre, mid, y + h, z, span, 0.53, 4);
    m.box(iron, mid, y - 0.38, z, span, 0.36, 3.2);
    m.box(iron, mid, y + 7.25, z, span, 0.39, 3.6);
    for (let i = 1; i < 16; i++) {
      const x = left + (i * span) / 16;
      m.box(ochre, x, y + 3.4, z + s * 1.78, 0.42, 6.6, 0.33);
      m.box(metal, x, y + 8.65, z + s * 1.39, 0.23, 2.7, 0.22);
      if (i % 3 === 0) lights.box(white, x, y - 0.63, z, 3.6, 0.24, 1.17);
    }
    for (const h of [8.6, 9.93]) m.box(yellow, mid, y + h, z + s * 1.39, span, 0.21, 0.23);
    m.box(iron, mid, y + 3.7, z + s * 1.88, 12, 2.6, 0.5);
    for (let i = -3; i <= 3; i++)
      lights.box(i % 2 ? white : '#ffb33a', mid + 1.4 * i, y + 3.7, z + s * 2.17, 0.82, 1.24, 0.2);
  }
  const cab = left - 6;
  m.box(ochre, cab, y + 2, 1, 8, 8, 12);
  m.box(glass, cab, y + 3.2, 1, 8.3, 3.45, 12.25);
  for (const z of [-5, -2, 1, 4, 7]) m.box(yellow, cab - 4.2, y + 3.13, z, 0.44, 4, 0.4);
  m.box(yellow, cab, y + 5.6, 1, 9, 1, 13);
  lights.box('#ffcc7c', cab - 4.2, y + 2.7, 2.6, 0.16, 1.3, 2.32);
  for (const x of [left + 14, right - 12]) {
    m.box(metal, x, y + 7, 0, 5, 2.3, 10);
    m.box(iron, x, y + 9.4, 0, 4, 3.5, 6);
    m.box('#c3b9a2', x, y + 11.3, 0, 4.42, 0.61, 6.21);
  }
}

export function oreHandling(bin: BufferGeometry, paint: Material, lit: Material) {
  const group = new Group();
  const parts: BufferGeometry[] = [];
  function part(m: PortBatch, material = paint) {
    const geometry = m.build(material === paint);
    parts.push(geometry);
    const object = new Mesh(geometry, material);
    group.add(object);
    return object;
  }
  const lintel = new PortBatch(),
    gantry = new PortBatch(),
    wire = new PortBatch(),
    feed = new PortBatch();
  const fixtures = new PortBatch();
  travellingFrame(lintel, fixtures);
  const bridge = part(lintel),
    workLights = part(fixtures, lit);
  for (const side of [-1, 1]) {
    gantry.box(rubber, side * 4, 8.4, 0, 2.5, 2.3, 14);
    gantry.box(yellow, side * 4, 10, 0, 3.4, 2.9, 8);
    for (const k of [-1, 1]) {
      wire.box(metal, side * 3, 0.5, k * 1.1, 0.36, 1, 0.36);
      feed.box(metal, 6 * side, 5, k * 9.36, 0.74, 26, 0.7);
    }
    for (let i = 0; i < 4; i++) {
      feed.beam(yellow, [-6, -7 + i * 5, side * 9.6], [6, -2 + i * 5, side * 9.6], 0.61);
      feed.beam(yellow, [6, -7 + i * 5, side * 9.6], [-6, -2 + i * 5, side * 9.6], 0.61);
    }
  }
  gantry.box(metal, 0, 8.5, 0, 12, 2, 11);
  gantry.box(yellow, 0, 5, 0, 11, 6, 5.5);
  feed.box(rubber, 0, 16, 0, 14, 2, 19);
  feed.box(yellow, 0, -2, 0, 14, 10, 19);
  part(feed).position.set(oreFeed.x, 0, oreFeed.z);
  const carriage = part(gantry),
    cables = part(wire);
  const hook = new PortBatch();
  for (const x of [-3, 3]) {
    hook.box(yellow, x, 1.95, 0, 2.9, 2.64, 2.81);
    hook.box(rubber, x, 2, 0, 1.43, 1.43, 2.91);
    hook.beam(metal, [x, 1.1, 0], [x - 0.5, 0.16, 0], 0.49);
    hook.beam(metal, [x - 0.5, 0.16, 0], [x + 0.8, 0.16, 0], 0.45);
    hook.beam(metal, [x + 0.8, 0.16, 0], [x + 1, 0.78, 0], 0.41);
  }
  const head = part(hook),
    suspended = new Mesh(bin, paint),
    shuttle = new Mesh(bin, paint);
  group.add(suspended, shuttle);
  suspended.scale.set(14, 10, 19);
  shuttle.scale.copy(suspended.scale);
  const train = new PortBatch(),
    lamps = new PortBatch();
  for (let i = -2; i <= 2; i++) {
    const z = i * 14;
    train.box(rubber, 0, 0.88, z, 7.55, 1.6, 14);
    train.box(yellow, 0, 3.4, z, 7.42, 4.7, 13.4);
    train.box(rubber, 0, 4.6, z, 7.6, 2.1, 13.64);
    train.box(metal, 0, 6.1, z, 6.5, 0.9, 11.8);
    for (const side of [-1, 1]) {
      lamps.box(white, side * 3.1, 2.5, z + side * 6.79, 0.88, 0.92, 0.17);
      lamps.box(white, side * 3.74, 2.85, z, 0.12, 0.19, 13.3);
      for (let j = -2; j <= 2; j++) {
        lamps.box('#ffb842', side * 3.82, 4.5, z + j * 2.35, 0.072, 1.17, 1.89);
        train.box(metal, side * 3.7, 1.15, z + j * 2.35, 0.4, 1.16, 0.89);
      }
    }
  }
  // The mining drones work down the exposed face of each digger. Their
  // whole path is inside the existing machine keep-out envelope, clear of its jib.
  const miner = new PortBatch(),
    sensor = new PortBatch();
  miner.drum(yellow, 0, 0, -0.8, 1, 1.81, 1.21, 10);
  miner.box(rubber, 0, 0.1, 1.4, 2.1, 1, 0.75);
  sensor.box(white, 0, 0.1, 1.85, 1.4, 0.4, 0.15);
  for (const s of [-1, 1]) {
    miner.box(metal, s * 2.08, 0.12, 0, 1.42, 0.84, 0.97);
    miner.drum(rubber, s * 2.57, 0, -0.88, 0.75, 0.66, 0.72, 8);
    sensor.drum('#78eaff', s * 2.57, 0, -1.47, -0.82, 0.12, 0.48, 8);
    miner.beam(yellow, [s * 1.1, -0.38, 0], [s * 1.11, -1.7, 0.3], 0.24);
    miner.beam(metal, [s * 1.11, -1.7, 0.3], [s * 0.52, -2.14, 0.36], 0.2);
  }
  const drones = excavators.map(([x, y, z], i) => {
    const drone = new Group();
    drone.position.set(x + 10.5, y + 5, z + 1);
    drone.add(part(miner), part(sensor, lit));
    group.add(drone);
    return { drone, base: y, offset: i * 2.4 };
  });
  const cars = part(train),
    windows = part(lamps, lit);
  return {
    group,
    dispose: () => {
      for (const g of parts) g.dispose();
    },
    update: (time: number, h: ReturnType<typeof foundryHoist>) => {
      for (const { drone, base, offset } of drones) {
        const t = time * 0.43 + offset;
        drone.position.y = base + 9.75 + 5.9 * Math.sin(t);
        drone.rotation.y = Math.sin(t * 0.53) * 0.39;
        drone.rotation.z = 0.074 * Math.cos(t);
      }
      const x = h?.x ?? oreFeed.x,
        y = h?.y ?? 40,
        z = h?.z ?? oreFeed.z;
      bridge.position.z = workLights.position.z = z;
      carriage.position.set(x, craneRails.y, z);
      cables.scale.y = craneRails.y - y - 4;
      cables.position.set(x, y + 5, z);
      head.position.copy(cables.position);
      suspended.position.set(x, y, z);
      suspended.visible = !!h?.carrying;
      shuttle.position.set(oreFeed.x, oreFeed.y, oreFeed.z);
      shuttle.visible = !h?.carrying && h?.loaded !== 8;
      // The ore shuttle reverses within the two end buffers. Stop its clock on a yard hold.
      const length = freightTrack.end - freightTrack.start;
      cars.position.set(
        freightTrack.x,
        freightTrack.y,
        freightTrack.start + length * 0.5 + (length * 0.5 - 36) * Math.cos((time * Math.PI) / 19),
      );
      windows.position.copy(cars.position);
    },
  };
}
