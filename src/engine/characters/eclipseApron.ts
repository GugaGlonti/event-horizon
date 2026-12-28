import {
  armEdge,
  armPlan,
  armSide,
  armYaw,
  arrivals,
  eclipseDeck,
  eclipsePads,
  listeningDome,
  orreryEndX,
  orreryMidX,
  orrerySide,
  structuralPod,
} from '@/engine/stations/eclipse';
import {
  archiveFittings,
  domeFittings,
  structuralFittings,
} from '@/engine/stations/eclipseInterior';
import { box } from './boardingLayout';
import { surveyDeckY } from './deck';
import type { NativeApron } from './nativeApron';
import type { DeckAnchor } from './peregrineBoarding';

type Point = { x: number; z: number };
const { roomZ } = eclipseDeck;

// Each lease has its own origin and rotation. All three see the same rooms.
export function toBerth(pad: string, x: number, z: number) {
  const origin = armPlan(pad, 0, arrivals.landing);
  const a = armYaw(pad),
    c = Math.cos(a),
    s = Math.sin(a);
  const dx = x - origin.x,
    dz = z - origin.z;
  return { x: c * dx - s * dz, z: s * dx + c * dz };
}
export function toHub(pad: string, p: Point) {
  const origin = armPlan(pad, 0, arrivals.landing);
  const a = armYaw(pad),
    c = Math.cos(a),
    s = Math.sin(a);
  return { x: origin.x + c * p.x + s * p.z, z: origin.z - s * p.x + c * p.z };
}
// Old parked saves recorded the upper deck at +88 m in a radial ship frame.
// Recover the station position before applying the new berth rotation. New
// one-level saves have no walkingY and keep their original local anchor.
export function eclipseAnchor(pad: string, anchor: DeckAnchor, walkingY?: number) {
  if (walkingY === undefined || Math.abs(walkingY - 88) > 0.01) return anchor;
  const old = (armSide(pad) * 2 * Math.PI) / 3;
  const c = Math.cos(old),
    s = Math.sin(old),
    z = anchor.z + 86;
  const p = toBerth(pad, c * anchor.x + s * z, c * z - s * anchor.x);
  const delta = old - armYaw(pad);
  return { ...anchor, ...p, yaw: anchor.yaw + delta, orbit: anchor.orbit + delta };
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
  const yaw = armYaw(pad);
  const axis = { x: Math.cos(yaw), z: Math.sin(yaw) };
  const fixture = (x: number, z: number, w: number, d: number, h = 10) => {
    const a = point(x, z);
    walls.push({ ...box(a.x, surveyDeckY + h / 2, a.z, w, h, d), axis });
  };
  const slab = (x: number, z: number, width: number, depth: number) => {
    floor.push({ ...point(x, z), axis, width, depth, grade: 0, height: surveyDeckY });
  };
  const { front, rear, gates, halfWidth, halfDoor } = arrivals;
  // Scan each arm separately in the station frame. A slice never spans
  // open space, even for a visitor standing on a neighbouring arm.
  for (const id of eclipsePads) {
    const outline: Point[] = [];
    for (const d of [-1, 1]) {
      const edge = d === -1 ? armEdge : [...armEdge].reverse();
      for (const [reach, w] of edge) outline.push(armPlan(id, d * w, reach));
      for (let i = 1; i < armEdge.length; i++) {
        const a = armEdge[i - 1],
          b = armEdge[i];
        if (!a || !b) continue;
        const at = ([t, w]: readonly [number, number]) => {
          const p = armPlan(id, d * Math.max(0.06, w - 0.18), t);
          return point(p.x, p.z);
        };
        wall(at(a), at(b), 1.04);
      }
    }
    const tip = Math.min(...outline.map((p) => p.z));
    for (let near: number = front; near > tip; ) {
      const far = Math.max(tip, near - (near < front - 46 ? 0.33 : 0.72));
      const z = (near + far) / 2;
      let l = Infinity,
        r = -Infinity;
      for (const [i, a] of outline.entries()) {
        const b = outline[(i + 1) % outline.length];
        if (!b || z < Math.min(a.z, b.z) || z >= Math.max(a.z, b.z)) continue;
        const x = a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z);
        l = Math.min(l, x);
        r = Math.max(r, x);
      }
      if (r > l) slab((r + l) / 2, z, r - l, near - far + 0.001);
      near = far;
    }
  }
  const { end, side } = structuralPod;
  slab(0, (front + rear) / 2, halfWidth * 2, rear - front);
  for (const d of [-1, 1]) fixture(d * halfWidth, (front + rear) / 2, 0.2, rear - front);
  let edge = -halfWidth,
    liner = -end;
  for (const x of gates) {
    for (const z of [front, rear]) fixture((edge + x - halfDoor) / 2, z, x - halfDoor - edge, 0.18);
    fixture((liner + x - halfDoor) / 2, -side, x - halfDoor - liner, 0.18);
    edge = liner = x + halfDoor;
    slab(x, (rear - side) / 2, halfDoor * 2, -side - rear + 0.002);
    for (const d of [-1, 1]) fixture(x + d * halfDoor, (rear - side) / 2, 0.16, -side - rear);
  }
  for (const z of [front, rear]) fixture((edge + halfWidth) / 2, z, halfWidth - edge, 0.18);
  fixture((liner + end) / 2, -side, end - liner, 0.18);
  slab(0, 0, 2 * end, 2 * side);
  slab(0, (side + roomZ) / 2, 5.6, roomZ - side + 0.001);
  for (const d of [-1, 1]) {
    fixture(d * 2.72, (side + roomZ - 6) / 2, 0.24, roomZ - 6 - side, 5);
    fixture(
      -end - 0.1,
      (d * (side + listeningDome.passage)) / 2,
      0.2,
      side - listeningDome.passage,
    );
    fixture((d * (end + 2.6)) / 2, side, end - 2.6, 0.2);
  }
  fixture(end + 0.1, 0, 0.2, 2 * side);
  const dome = listeningDome;
  const mouth = dome.x + dome.radius * Math.cos(Math.PI / dome.panes);
  const neckLength = -end - mouth;
  slab(mouth + neckLength / 2, 0, neckLength + 0.02, dome.passage * 2);
  for (const s of [-1, 1]) fixture(mouth + neckLength / 2, dome.passage * s, neckLength, 0.3);
  // Fill the regular polygon with overlapping inscribed rectangles. The
  // pressure frames are the actual stopping surface at each window.
  const halfAngle = Math.PI / dome.panes;
  for (let i = 0; i < dome.panes / 2; i++) {
    const a = yaw + 2 * halfAngle * i;
    floor.push({
      ...point(dome.x, 0),
      height: surveyDeckY,
      grade: 0,
      width: 2 * dome.radius * Math.cos(halfAngle),
      depth: 2 * dome.radius * Math.sin(halfAngle),
      axis: { x: Math.cos(a), z: Math.sin(a) },
    });
  }
  for (let i = 0; i < dome.panes; i++) {
    const a = 2 * halfAngle * i;
    const edge = (r: number, h: number) => {
      const p = point(dome.x + r * Math.cos(a), r * Math.sin(a));
      const angle = yaw + a;
      walls.push({
        ...box(p.x, surveyDeckY + h / 2, p.z, 0.25, h, 2 * r * Math.tan(halfAngle) + 0.06),
        axis: { x: Math.cos(angle), z: Math.sin(angle) },
      });
    };
    if (i) edge(dome.radius * Math.cos(halfAngle) - 0.07, 8);
    edge(dome.plotter - 0.12, 1.24);
  }
  fixture(dome.x, 0, 6.6, 6.6, 1.24);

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
  for (const furniture of [structuralFittings, archiveFittings, domeFittings]) {
    for (const { x, z, width, depth, height } of furniture) fixture(x, z, width, depth, height);
  }
  fixture(10, roomZ + 0.92, 4.7, 3.25, 1.05);
  fixture(10, roomZ - 4.86, 12, 1.35, 1.45);
  fixture(11, roomZ + 5, 16, 1.7, 4.5);
  return {
    floor,
    walls,
    ...(pad === 'berth-1'
      ? {
          porter: [-4.9, -4, 7],
          courier: [-3.6, 12, 3.6, 12],
        }
      : {}),
  };
}
