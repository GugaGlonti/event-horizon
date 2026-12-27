import { berthLink, passageHalf as half, junctionZ } from '@/engine/stations/berthLinks';
import { gallery } from '@/engine/stations/terminalApron';
import { box } from './boardingLayout';
import type { Tread } from './deck';
import { type OrbitalHall, orbitalDeck } from './orbitalWalk';
import { surveyDeckY } from './surveyWorkshop';

const { gate, mouth } = gallery;
export function berthAccess(station: string, pad: string, hall: OrbitalHall | null) {
  const east = pad === 'port-east';
  const side = east || pad === 'port-west';
  const link = side ? berthLink(station, east) : null;
  const dx = link?.offset ?? 0,
    dy = link?.rise ?? 0,
    dz = link?.dz ?? 0;
  const turn = junctionZ(station);
  const level = surveyDeckY - dy;
  const floor: Tread[] = [];
  const walls = [];
  const hub = gate - dx;
  const junction = turn - dz;
  const core = hall ? orbitalDeck(hall, link?.side) : null;
  if (core) {
    for (const slab of core.floorPlan)
      floor.push({ ...slab, x: slab.x - dx, height: slab.height - dy, z: slab.z - dz });
    for (const body of core.walls) {
      const { center: p } = body;
      walls.push({ ...body, center: { x: p.x - dx, y: p.y - dy, z: p.z - dz } });
    }
  } else {
    // Compact public exchange for the smaller orbital stations.
    const back = turn - 13;
    floor.push({
      x: hub,
      z: (back + mouth) / 2,
      width: 5.7,
      depth: mouth - back,
      height: level,
      grade: 0,
    });
    walls.push(box(hub, level + 1.5, back, 5.7, 3, 0.2));
    for (const s of [-1, 1]) {
      const x = hub + s * 2.85;
      for (const [a, b] of [
        [back, turn - half],
        [turn + half, mouth],
      ] as const)
        walls.push(box(x, level + 1.5, (a + b) / 2, 0.2, 3, b - a));
      if (s !== link?.side) walls.push(box(x, level + 1.5, turn, 0.2, 3, 2 * half));
    }
  }
  if (link) {
    // The central berth and opposite spur are secure returns for their own lease.
    walls.push(box(hub, level + 1.5, mouth - dz, 5.7, 3, 0.16));
    const tail = junction - half;
    floor.push({
      x: gate,
      z: (mouth + tail) / 2,
      width: half * 2,
      depth: mouth - tail,
      height: surveyDeckY,
      grade: 0,
    });
    walls.push(box(gate, surveyDeckY + 1.5, tail, half * 2, 3, 0.18));
    for (const s of [-1, 1]) {
      const edge = s === link.side ? tail : junction + half;
      walls.push(
        box(gate + s * half, surveyDeckY + 1.5, (edge + mouth) / 2, 0.18, 3, mouth - edge),
      );
    }
    for (const span of link.spans) {
      floor.push({
        x: span.x - dx,
        z: junction,
        width: span.width + 0.002,
        depth: half * 2,
        height: level + span.y,
        grade: 0,
        crossGrade: span.grade,
      });
      for (const s of [-1, 1])
        walls.push(
          box(
            span.x - dx,
            level + span.y + 1.5,
            junction + s * half,
            span.width,
            3 + span.width * Math.abs(span.grade),
            0.18,
          ),
        );
    }
  }
  return { floor, walls, dx, dy, dz, hub, junction, link };
}
