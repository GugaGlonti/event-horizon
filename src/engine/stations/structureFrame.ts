import type { Box } from '@/engine/physics/capsule';
import type { Point } from './structureKit';

export interface Placement {
  x: number;
  y: number;
  z: number;
  turn?: number;
}
export function rotate([x, y, z]: Point, turn = 0): Point {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return [c * x + s * z, y, c * z - s * x];
}
export function place(p: Point, frame: Placement): Point {
  const [x, y, z] = rotate(p, frame.turn);
  return [x + frame.x, y + frame.y, z + frame.z];
}
export function orientedBox(b: Box, f: Placement): Box {
  const [x, y, z] = place([b.center.x, b.center.y, b.center.z], f);
  const [ax, , az] = rotate([b.axis?.x ?? 1, 0, b.axis?.z ?? 0], f.turn);
  return { center: { x, y, z }, half: b.half, axis: { x: ax, z: az } };
}
export function localX(dx: number, dz: number, turn = 0) {
  return dx * Math.cos(turn) - dz * Math.sin(turn);
}
export function localZ(dx: number, dz: number, turn = 0) {
  return dz * Math.cos(turn) + dx * Math.sin(turn);
}
