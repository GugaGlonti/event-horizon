import type { Box } from '@/engine/physics/capsule';
import { mantaBay, mantaPads } from '@/engine/stations/mantaHangar';
import { mantaPlatform } from '@/engine/stations/mantaPlatform';
import {
  apronGate,
  cabinHalf,
  galleryBays,
  galleryEdge,
  galleryTip,
  galleryTrees,
  galleryX,
  mantaLifts,
  promenadeY,
} from '@/engine/stations/mantaPromenade';
import { box } from './boardingLayout';
import type { Tread } from './deck';
import { surveyDeckY } from './deck';
import { originY } from './mantaLifts';

export function mantaWalk(pad: string, originX: number, originZ: number) {
  const floor: Tread[] = [],
    walls: Box[] = [];
  const base = mantaBay.deck,
    top = originY + surveyDeckY;
  const tread = (x: number, y: number, z: number, width: number, depth: number, grade = 0) => {
    floor.push({ x: x - originX, z: z - originZ, width, depth, height: y - originY, grade });
  };
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const part = box(x - originX, y - originY, z - originZ, w, h, d);
    walls.push(part);
    return part;
  };
  tread(0, base, 0, 147, 186);
  for (const s of [-1, 1]) {
    wall(0, base + 1, s * mantaBay.pressureLine, 148, 2.1, 0.2);
  }
  // The walking surface follows the same flared stair sections as the mesh.
  // Limit access to the resident berth, keeping other ships' stairs solid.
  for (const {
    id,
    lift,
    position: [x, , z],
  } of mantaPads) {
    const { radius, stair, run } = mantaPlatform(id);
    const count = id === pad ? 12 : 4;
    for (let i = 0; i < count; i++) {
      const a = stair(i / count),
        b = stair((i + 1) / count);
      const mid = stair((i + 0.5) / count);
      if (id === pad) {
        floor.push({
          x: x + mid.x - originX,
          z: z + mid.z - originZ,
          width: run / count + 0.002,
          depth: 2 * mid.half + 0.5,
          height: top - originY + ((base - top) * (i + 0.5)) / count,
          grade: 0,
          crossGrade: (lift.side * (base - top)) / run,
        });
        for (const s of [-1, 1]) {
          const u = a.z + s * a.half,
            v = b.z + s * b.half;
          const len = Math.hypot(b.x - a.x, v - u);
          walls.push({
            ...box(
              x + mid.x - originX,
              base + 3 - originY,
              z + (u + v) / 2 - originZ,
              len + 0.04,
              7,
              0.14,
            ),
            axis: { x: (b.x - a.x) / len, z: (v - u) / len },
          });
        }
      } else {
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        walls.push({
          ...box(
            x + mid.x - originX,
            base + 2 - originY,
            z + (a.z + b.z) / 2 - originZ,
            len + 1.6,
            5,
            2 * mid.half,
          ),
          axis: { x: (b.x - a.x) / len, z: (b.z - a.z) / len },
        });
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      const body = box(
        x - originX,
        base + 2 - originY,
        z - originZ,
        2 * radius * Math.cos(Math.PI / 8),
        4,
        2 * radius * Math.sin(Math.PI / 8),
      );
      walls.push({ ...body, axis: { x: Math.cos(a), z: Math.sin(a) } });
    }
  }
  for (const s of [-1, 1]) {
    // Leave openings only where there is an actual shaft and a supported landing.
    const lifts = mantaLifts.filter((l) => l.side === s).sort((a, b) => a.z - b.z);
    let at = -93;
    function segment(end: number) {
      wall(s * apronGate, base + 8, (at + end) / 2, 0.2, 17, end - at);
      wall(s * galleryX, 1, (at + end) / 2, 0.3, 9, end - at);
    }
    for (const lift of lifts) {
      segment(lift.z - cabinHalf);
      at = lift.z + cabinHalf;
    }
    segment(93);
    wall(s * galleryTip.x, 1, 0, 0.32, 6, 2 * galleryTip.z);
    for (let i = 112; i <= 384; i += 32) wall(s * i, 1, 0, 1.42, 6, 1.42);
    for (const bay of galleryBays)
      for (const end of [-1, 1]) {
        wall(s * bay.x, 1, end * bay.z, 1.08, 6, 1.08);
        for (const offset of [-2.4, 2.4])
          wall(s * bay.x + offset, promenadeY + 0.53, end * bay.z, 3.65, 1.12, 1.05);
      }
    for (const tree of galleryTrees)
      for (const end of [-1, 1]) wall(s * tree.x, promenadeY + 1.6, end * tree.z, 1.52, 3.2, 1.52);
    for (const edge of galleryEdge)
      for (const end of [-1, 1]) wall(s * edge.x, 1, end * edge.z, 0.31, 6, 0.35);
    for (let i = 1; i < galleryEdge.length; i++) {
      const a = galleryEdge[i - 1],
        b = galleryEdge[i];
      if (!a || !b) continue;
      const center = (s * (a.x + b.x)) / 2;
      tread(center, promenadeY, 0, b.x - a.x, 2 * Math.max(a.z, b.z));
      for (const end of [-1, 1]) {
        const dx = s * (b.x - a.x),
          dz = end * (b.z - a.z),
          length = Math.hypot(dx, dz);
        walls.push({
          ...box(
            center - originX,
            1 - originY,
            (end * (a.z + b.z)) / 2 - originZ,
            length + 0.1,
            6,
            0.32,
          ),
          axis: { x: dx / length, z: dz / length },
        });
      }
    }
  }
  return { floor, walls };
}
