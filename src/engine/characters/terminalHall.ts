import type { PelagosTerminal } from '@/engine/stations/pelagosTerminals';
import { serviceAisle } from '@/engine/stations/portServices';
import { box } from './boardingLayout';
import type { Tread } from './deck';
import { type OrbitalHall, orbitalDeck } from './orbitalWalk';
import { surveyDeckY as floor } from './surveyWorkshop';
import { type WalkablePad, walkingPorts } from './walkingPorts';

export function terminalPadX(port: PelagosTerminal | OrbitalHall, pad: WalkablePad) {
  const pads: readonly WalkablePad[] = walkingPorts[port.site].ports;
  const x = port.padX[pads.indexOf(pad)];
  if (x === undefined) throw new Error('Missing terminal pad');
  return x;
}

// Every pilot reaches the same hall in their own berth frame. Only their
// assigned gate gives access to a secure boarding corridor.
export function terminalHall(port: PelagosTerminal | OrbitalHall, pad: WalkablePad) {
  if ('roomZ' in port) return orbitalDeck(port);
  const { gate, mouth, front, back, halfWidth, waitingRows, waitingZ } = port;
  const x = -terminalPadX(port, pad);
  const mid = (front + back) / 2;
  const floorPlan: Tread[] = [
    { x: gate, z: (mouth + front) / 2, width: 6, depth: mouth - front, height: floor, grade: 0 },
    { x, z: mid, width: halfWidth * 2, depth: front - back, height: floor, grade: 0 },
  ];
  const wall = (cx: number, z: number, w: number, d: number) => box(cx, floor + 3, z, w, 6, d);
  const walls = [wall(x, back, halfWidth * 2, 0.3)];
  for (const sign of [-1, 1]) {
    const end = x + sign * halfWidth;
    const edge = gate + sign * 2.85;
    walls.push(
      ...(port.site === 'haven'
        ? [
            wall(end, (front + serviceAisle + 4) / 2, 0.3, front - serviceAisle - 4),
            wall(end, (back + serviceAisle - 4) / 2, 0.3, serviceAisle - 4 - back),
          ]
        : [wall(end, mid, 0.3, front - back)]),
      wall((edge + end) / 2, front, Math.abs(edge - end), 0.3),
      wall(edge, (front + mouth) / 2, 0.25, mouth - front),
      wall(gate + sign * 2.25, mouth, 1.5, 0.18),
    );
  }
  for (const seat of waitingRows) {
    walls.push(box(x + seat, floor + 0.49, waitingZ, 5.8, 0.98, 1.3));
    walls.push(wall(x + seat, waitingZ - 2, 1.5, 1.5));
  }
  if (port.site === 'haven') {
    for (const s of [-1, 1]) {
      const cx = x + s * 105;
      floorPlan.push({ x: cx, z: -101, width: 42, depth: 22, height: floor, grade: 0 });
      walls.push(
        wall(cx, -90, 42, 0.22),
        wall(cx, -112, 42, 0.22),
        wall(x + s * 126, -101, 0.22, 22),
      );
    }
    for (const tree of port.trees) walls.push(wall(x + tree, port.treeZ, 7, 7));
  }
  return { floorPlan, walls };
}
