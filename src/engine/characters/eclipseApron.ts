import {
  armEdge,
  armYaw,
  eclipseDirectory,
  eclipseLevel,
  eclipseMaintenance,
  eclipsePads,
  keel,
  liftGallery,
  liftHalf,
  orreryEndX,
  orreryMidX,
  orrerySide,
} from '@/engine/stations/eclipse';
import { box } from './boardingLayout';
import type { NativeApron } from './nativeApron';
import { surveyDeckY } from './surveyWorkshop';

type Point = { x: number; z: number };
const { berth, lobby, roomZ } = keel;
const step = Math.PI / 18;

// The common room and residents are fixed to the station. A visitor's
// collision and guidance stay relative to the leased, radially facing ship.
export function toBerth(pad: string, x: number, z: number) {
  const a = armYaw(pad),
    c = Math.cos(a),
    s = Math.sin(a);
  return { x: c * x - s * z, z: s * x + c * z - berth };
}
export function toHub(pad: string, p: Point) {
  const a = armYaw(pad),
    c = Math.cos(a),
    s = Math.sin(a);
  return { x: c * p.x + s * (p.z + berth), z: c * (p.z + berth) - s * p.x };
}
export function eclipseApron(pad: string): NativeApron {
  const walls: NativeApron['walls'] = [],
    floor: NativeApron['floor'] = [];
  const point = (x: number, z: number) => toBerth(pad, x, z);
  function wall(a: Point, b: Point, h: number) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      width = Math.hypot(dx, dz);
    walls.push({
      ...box((a.x + b.x) / 2, surveyDeckY + h / 2, (a.z + b.z) / 2, width + 0.045, h, 0.16),
      axis: { x: dx / width, z: dz / width },
    });
  }
  // The deck repeats every 120°. Scan its outline in the ship frame,
  // pairing crossings independently so the gaps never acquire a floor.
  const outline: Point[] = [];
  for (const id of [eclipsePads[1], eclipsePads[0], eclipsePads[2]]) {
    const a = armYaw(id),
      c = Math.cos(a),
      s = Math.sin(a);
    for (const d of [-1, 1]) {
      const edge = d === -1 ? armEdge : [...armEdge].reverse();
      for (const [z, w] of edge) outline.push({ x: c * d * w + s * z, z: c * z - s * d * w });
    }
  }
  for (let row = -Math.ceil(keel.tip / 2) - 5; row < keel.tip; ) {
    const depth = row >= 27 && row < keel.shoulder ? 1 : 0.5;
    const z = row + depth / 2;
    const hits: number[] = [];
    for (const [i, a] of outline.entries()) {
      const b = outline[(i + 1) % outline.length];
      if (!b || z < Math.min(a.z, b.z) || z >= Math.max(a.z, b.z)) continue;
      hits.push(a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z));
    }
    hits.sort((a, b) => a - b);
    for (let i = 1; i < hits.length; i += 2) {
      const l = hits[i - 1],
        r = hits[i];
      if (l !== undefined && r !== undefined)
        floor.push({
          x: (l + r) / 2,
          z: z - berth,
          width: r - l,
          depth,
          height: surveyDeckY,
          grade: 0,
        });
    }
    row += depth;
  }
  for (const id of eclipsePads) {
    const angle = armYaw(id) - armYaw(pad),
      c = Math.cos(angle),
      s = Math.sin(angle);
    const at = (x: number, z: number) => ({ x: c * x + s * z, z: c * z - s * x - berth });
    for (let i = 1; i < armEdge.length; i++) {
      const a = armEdge[i - 1],
        b = armEdge[i];
      if (!a || !b) continue;
      const [z, w] = a,
        [end, r] = b;
      for (const d of [-1, 1]) wall(at(d * (w - 0.38), z), at(d * (r - 0.38), end), 1.04);
    }
    if (id === 'berth-1' && id !== pad)
      for (const [x, z] of [eclipseDirectory, eclipseMaintenance]) {
        const p = at(x, berth + z);
        walls.push({
          ...box(p.x, surveyDeckY + 0.72, p.z, 1.48, 1.44, 0.86),
          axis: { x: c, z: -s },
        });
      }
  }
  const p = (a: number) => point(lobby * Math.sin(a), lobby * Math.cos(a));
  for (let i = -18; i < 18; i++)
    if (i !== -1 && i !== 0) wall(p(i * step), p((i + 1) * step), 10.2);
  const yaw = armYaw(pad);
  const axis = { x: Math.cos(yaw), z: Math.sin(yaw) };
  const fixture = (x: number, z: number, w: number, d: number, h = 10, level = eclipseLevel) => {
    const a = point(x, z);
    walls.push({ ...box(a.x, level + h / 2, a.z, w, h, d), axis });
  };
  for (const d of [-1, 1]) {
    fixture(d * 2.85, 14.2, 0.23, 2.3, 5.1, surveyDeckY);
    const start = liftGallery.side;
    fixture(d * 2.72, (start + roomZ - 6) / 2, 0.24, roomZ - 6 - start, 5);
  }
  // Ship, lift and bridge share a horizontal footprint on the first arm.
  // Choose the elevated surface only for paws already on the upper level.
  const slab = (x: number, z: number, width: number, depth: number) => {
    floor.push({
      ...point(x, z),
      axis,
      width,
      depth,
      grade: 0,
      height: eclipseLevel,
      overhead: true,
    });
  };
  const { end, side, core } = liftGallery;
  slab(0, (side + roomZ) / 2, 5.6, roomZ - side + 0.001);
  slab(0, (liftHalf + side) / 2, 2 * end, side - liftHalf + 0.001);
  for (const d of [-1, 1]) {
    slab((d * (end + core)) / 2, (liftHalf - side) / 2, end - core, side + liftHalf);
    fixture(d * (end + 0.1), 0, 0.2, 2 * side);
    fixture((d * (end + 2.6)) / 2, side, end - 2.6, 0.2);
    fixture(d * core, (liftHalf - side) / 2, 0.2, side + liftHalf);
  }
  fixture(0, -side, 2 * end, 0.2);
  fixture(0, -(side + liftHalf) / 2, 2 * core, side - liftHalf);

  const length = 2 * (19.9 - orreryMidX);
  slab(orreryMidX, roomZ, length, 12.4);
  fixture(orreryMidX, roomZ + 6.12, length, 0.26);
  for (const aft of [false, true]) {
    const end = orreryEndX(19.95, aft);
    const jamb = aft ? -3 : 3;
    fixture((end + jamb) / 2, roomZ - 6.12, Math.abs(end - jamb), 0.26);
    fixture(orreryEndX(18.6, aft), roomZ, 0.24, 12.4);
    fixture(orreryEndX(18.4, aft), roomZ, 3.2, 11.8, 0.4);
  }
  for (const d of [-1, 1]) fixture(-21, roomZ + d * orrerySide, 36, 0.32);
  fixture(10, roomZ + 0.92, 4.7, 3.25, 1.05);
  fixture(10, roomZ - 4.86, 12, 1.35, 1.45);
  fixture(11, roomZ + 5, 16, 1.7, 4.5);
  return {
    floor,
    walls,
    ...(pad === 'berth-1'
      ? {
          directory: [...eclipseDirectory],
          maintenance: [...eclipseMaintenance],
          porter: [-8, -10, 7],
          courier: [-7, 10, 7, 10],
        }
      : {}),
  };
}

// Keep each chord outside the pressure shell, even when rejoining the
// route from a different landing arm. Use the shorter arc around the lobby.
export function lobbyArc(pad: string, start: number, end: number) {
  const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  const count = Math.ceil(Math.abs(delta) / (Math.PI / 12));
  const points = [];
  for (let i = 0; i <= count; i++) {
    const a = start + (delta * i) / Math.max(1, count);
    points.push({
      ...toBerth(pad, 18.7 * Math.sin(a), 18.7 * Math.cos(a)),
      label: 'Elevator lobby',
    });
  }
  return points;
}

export function eclipsePath(pad: string) {
  const path = [
    { x: 4.9, z: -12, label: 'Boarding lane' },
    { x: 2, z: -25, label: 'Radial deck' },
    ...lobbyArc(pad, armYaw(pad), 0),
  ];
  path.push(
    { ...toBerth(pad, 0, 12), label: 'Boarding gallery' },
    { ...toBerth(pad, 0, 5), label: 'Lift entrance' },
    { ...toBerth(pad, 0, 0), label: 'Lift to observatory' },
  );
  return path;
}
