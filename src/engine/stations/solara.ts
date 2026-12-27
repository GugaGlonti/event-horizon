import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { StationBox } from './stationTypes';
import { gallery } from './terminalApron';

export const solaraId = 'solara-orbital';
export const surveyBerth = [0, -34, 70] as const;
export const habitat = { z: -116, radius: 300, halfDepth: 22, y: 106, halfHeight: 19 } as const;
export const solarWing = { x: 227, y: 145, z: -228, span: 256, depth: 86, pitch: 0.41 } as const;
// Incline the wheel toward arriving traffic, keeping the berths and their
// existing flight frames level. Both the solids and meshes use this transform.
const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.32);
const anchor = new Vector3(0, habitat.y, habitat.z + habitat.radius);
const shift = anchor.clone().sub(anchor.clone().applyQuaternion(tilt));
export const habitatFrame = { position: shift.toArray(), quaternion: tilt.toArray() };
// The walking plan is relative to the locked ship. The shell uses the station frame.
export const surveyHall = {
  ...gallery,
  site: 'orbital',
  name: 'Solara Orbital',
  padX: [0],
  front: -54,
  back: -78,
  halfWidth: 52,
  waitingRows: [-42, -29, 0, 29, 42],
  waitingZ: -73,
} as const;
export const lobbyZ = surveyBerth[2] + surveyHall.front;

export function solaraSolids() {
  const boxes: StationBox[] = [];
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
      ...(orientation ? { orientation } : {}),
    });
  }
  function upperDeck(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    role: StationBox['role'],
    rotation?: StationBox['orientation'],
  ) {
    const center = new Vector3(x, y, z).applyQuaternion(tilt).add(shift);
    const q = rotation ? tilt.clone().multiply(new Quaternion().fromArray(rotation)) : tilt;
    part(...center.toArray(), w, h, d, role, q.toArray());
  }
  const { z, radius, halfDepth, y, halfHeight } = habitat;
  // Tangent boxes overlap at the outer edge, leaving the space between spokes open.
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    upperDeck(
      radius * Math.cos(a),
      y,
      z + radius * Math.sin(a),
      halfDepth * 2,
      halfHeight * 2,
      2 * (radius + halfDepth) * Math.tan(Math.PI / 48),
      'hull',
      [0, -Math.sin(a / 2), 0, Math.cos(a / 2)],
    );
  }
  for (const s of [-1, 1]) {
    upperDeck(s * 182, 105, z, 210, 21, 28, 'arm');
    upperDeck(0, 105, z + s * 182, 28, 21, 210, 'arm');
    const p = solarWing;
    upperDeck(s * p.x, p.y, p.z, p.span, 5, p.depth, 'arm', [
      Math.sin(p.pitch / 2),
      0,
      0,
      Math.cos(p.pitch / 2),
    ]);
    upperDeck(s * 93, 141, -166, 14, 12, 126, 'arm');
    part(s * 245, 67, 62, 18, 150, 20, 'arm');
    part(s * 180, -12, 56, 158, 22, 24, 'arm');
    part(s * 290, -18, 83, 74, 18, 80);
    part(s * 290, 1, 44, 52, 22, 18, 'arm');
    part(s * 95, 6, 70, 20, 92, 340);
    part(s * 71, 35, 70, 36, 6, 340, 'hangar', [
      0,
      0,
      -s * Math.sin(Math.PI / 8),
      Math.cos(Math.PI / 8),
    ]);
    part(s * 74, -9, 48, 22, 60, 55);
    for (const k of [-1, 1]) part(s * 290 + k * 32, 0, 59, 8, 24, 17, 'arm');
    part(s * 55, -38, 76, 1, 4, 24);
    part(s * 81, -3, 132, 6, 74, 216);
    part(s * 64, 41, 125, 6, 10, 224);
    part(s * 90, 14, 243, 20, 118, 6);
    // The window pods project beyond the cylindrical part of the ring.
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        r = radius + s * (halfDepth + 4);
      upperDeck(r * Math.cos(a), y, z + r * Math.sin(a), 12, 28, 24, 'hull', [
        0,
        -Math.sin(a / 2),
        0,
        Math.cos(a / 2),
      ]);
    }
  }
  for (const [base, top, r] of [
    [85, 129, 93],
    [129, 151, 72],
    [151, 169, 49],
    [169, 184, 30],
  ] as const) {
    for (let i = -5; i < 5; i++) {
      const dz = ((i + 0.5) * r) / 5;
      upperDeck(
        0,
        (base + top) / 2,
        z + dz,
        2 * Math.sqrt(r * r - dz * dz),
        top - base,
        r / 5,
        'hull',
      );
    }
  }
  upperDeck(0, 212, z, 7, 60, 7, 'hull');
  part(0, 126, -100, 121, 99, 108, 'hull');
  part(0, 13, -66, 170, 146, 164, 'hull');
  part(0, -48, 70, 180, 16, 340);
  part(0, 69, 70, 210, 34, 340);
  part(0, 49, 241, 140, 8, 5);
  part(0, 28, 44, 124, 3.3, 6);
  part(0, 44, 78, 144, 16, 12);
  // Only the two flank service aisles rise above the flight deck. The landing
  // platform and lift are below the ship's normal flight collision envelope.
  part(-59, 10, 59, 18, 30, 6);
  part(70, 4, 57, 26, 22, 44);
  for (const s of [-1, 1]) part(s * 49, -35, 51, 7, 10, 12);
  part(-67, -24, 58, 18, 31, 58);
  part(70, -32, 96, 18, 16, 55);
  part(60, -22, 49, 7, 4.2, 56, 'hangar', [-Math.sin(0.616 / 2), 0, 0, Math.cos(0.616 / 2)]);
  part(17.5, -35.7, 65.4, 9, 7.8, 9.4);
  part(surveyHall.gate, -35.7, (lobbyZ + 61) / 2, 6, 7.8, 61 - lobbyZ);
  return boxes;
}
