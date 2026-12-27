import type { Box } from '@/engine/physics/capsule';
import { mantaBay, mantaPads } from '@/engine/stations/mantaHangar';
import { discRadius } from '@/engine/stations/mantaPlatform';
import {
  apronGate,
  cabinHalf,
  galleryBays,
  galleryEdge,
  galleryTrees,
  galleryX,
  mantaLifts,
  promenadeY,
  rampRun,
  rampX,
  rampZ,
} from '@/engine/stations/mantaPromenade';
import { box } from './boardingLayout';
import type { Tread } from './deck';
import { originY } from './mantaLifts';
import { surveyDeckY } from './surveyWorkshop';

export function mantaWalk(originX: number, originZ: number) {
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
    wall(0, base + 1, s * 92, 148, 2.1, 0.2);
  }
  // The resident ship has the staffed upper terrace. Other ramps are
  // reserved for their own pilots and are closed at the bottom.
  tread(
    originX + rampX,
    (top + base) / 2,
    originZ + rampZ + rampRun / 2,
    3,
    rampRun,
    (top - base) / rampRun,
  );
  for (const s of [-1, 1])
    wall(originX + rampX + s * 1.5, base + 3, originZ + rampZ + rampRun / 2, 0.16, 7, rampRun);
  for (const {
    position: [x, , z],
  } of mantaPads) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      const body = box(
        x - originX,
        base + 2 - originY,
        z - originZ,
        2 * discRadius * Math.cos(Math.PI / 8),
        4,
        2 * discRadius * Math.sin(Math.PI / 8),
      );
      walls.push({ ...body, axis: { x: Math.cos(a), z: Math.sin(a) } });
    }
    wall(x + 14, base + 2, z - 5, 16, 4, 10);
    if (x !== originX || z !== originZ)
      wall(x + rampX, base + 2, z + rampZ + rampRun / 2, 3, 5, rampRun);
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
    wall(s * 412, 1, 0, 0.4, 6, 24);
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
