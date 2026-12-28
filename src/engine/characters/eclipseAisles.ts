import { eclipseDeck, listeningDome, structuralPod } from '@/engine/stations/eclipse';
import {
  archiveFittings,
  domeFittings,
  type Fitting,
  structuralFittings,
} from '@/engine/stations/eclipseInterior';
import { toBerth } from './eclipseApron';

type Point = { x: number; z: number };
type Block = Pick<Fitting, 'x' | 'z' | 'width' | 'depth'>;
type Turn = Point & { cost: number; next?: Turn };

// Test a centreline against the padded footprints. A dog standing against a
// cabinet can leave its margin, but cannot take a shortcut through it.
function crosses(a: Point, b: Point, box: Block) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const u = box.x - a.x,
    v = box.z - a.z;
  const w = box.width / 2 + 0.52,
    h = box.depth / 2 + 0.52;
  if (Math.abs(u) <= w + 1e-6 && Math.abs(v) <= h + 1e-6) {
    if (w - Math.abs(u) < h - Math.abs(v) ? u * dx <= 0 : v * dz <= 0) return false;
  }
  if (Math.abs(2 * u - dx) > 2 * w + Math.abs(dx) || Math.abs(2 * v - dz) > 2 * h + Math.abs(dz))
    return false;
  return Math.abs(dx * v - dz * u) <= Math.abs(dx) * h + Math.abs(dz) * w;
}

// Author a few bends from the exit outwards. Link them once, then only
// choose the shortest visible connection when a visitor asks for directions.
function aisle(blocks: Block[], exit: Point, bends: [number, number][]) {
  const turns: Turn[] = [{ ...exit, cost: 0 }];
  function connect(from: Point) {
    let best: Turn | undefined;
    let cost = Infinity;
    for (const node of turns) {
      const score = node.cost + Math.hypot(node.x - from.x, node.z - from.z);
      if (score >= cost || blocks.some((box) => crosses(from, node, box))) continue;
      best = node;
      cost = score;
      if (node === turns[0]) break;
    }
    return { best, cost };
  }
  for (const [x, z] of bends) {
    const { best, cost } = connect({ x, z });
    if (best) turns.push({ x, z, cost, next: best });
  }
  return (from: Point) => connect(from).best;
}

const { roomZ } = eclipseDeck;
const dome = listeningDome;
const gallery = aisle(structuralFittings, { x: 0, z: 7.5 }, [
  [-8, 6],
  [8, 6],
  [-29, 7.5],
  [31, 7.5],
  [-10, -5.7],
  [7.16, 5],
  [7.16, -5.8],
  [-29, -5.7],
  [31, -5.7],
  [-19, -5.5],
  [14, -5.8],
  [23, -5.8],
  [-33, 0],
  [-5, -2],
  [5, -2],
  [-15, 5],
  [-15, -5],
  [15, 3],
  [23, 3],
  [-27, 2.7],
  [-31, -9],
  [31, -9],
  [-22, -9],
  [24, -9],
  [-9, -9],
  [8, -9],
  [-36, 7.5],
]);
const archive = aisle(archiveFittings, { x: 0, z: roomZ }, [
  [-32, roomZ],
  [-37.6, roomZ + 0.24],
  [-32, roomZ + 4.2],
  [-31, roomZ - 4],
  [-28.7, roomZ - 1.6],
  [-24, roomZ - 1.6],
  [-15.6, roomZ - 1.4],
  [-11.3, roomZ - 1.6],
  [-37.6, roomZ - 4.35],
  [-33.64, roomZ - 4.35],
  [-18.7, roomZ - 2],
  [-15.35, roomZ - 2.4],
  [-9.9, roomZ - 2],
  [-3.6, roomZ - 2],
]);
const exit = dome.x + dome.radius - 1;
const listening = aisle(
  [...domeFittings, { x: dome.x, z: 0, width: 2 * dome.plotter, depth: 2 * dome.plotter }],
  { x: exit, z: 0 },
  [
    [8, 7],
    [8, -7],
    [-8, 7],
    [-8, -7],
    [0, 9],
    [0, -9],
    [-12, 0],
    [-19, 0],
    [-19, -7],
    [-18, 14],
    [-16.3, 18.3],
    [-15.3, 18.9],
    [8, -21],
    [-8, -21],
    [18, 13],
    [22, 5],
    [-6, 19.8],
    [-11, 19.8],
    [-14, 19],
  ].map(([x = 0, z = 0]): [number, number] => [x + dome.x, z]),
);

export function eclipseAisle(pad: string, from: Point) {
  const points: (Point & { label: string })[] = [];
  const add = (p: Point, label: string) => points.push({ ...toBerth(pad, p.x, p.z), label });
  function follow(turn: Turn | undefined, label: string) {
    for (let p = turn; p; p = p.next) add(p, label);
  }
  if (from.z > roomZ - 6) follow(archive(from), 'Orrery aisle');
  else if (from.x < -structuralPod.end) {
    if (
      from.x < exit - 0.4 ||
      (Math.abs(from.z) > dome.passage - 0.6 && from.x < dome.x + dome.radius)
    )
      follow(listening(from), 'Listening dome');
    const door = { x: -structuralPod.end + 1, z: 0 };
    add(door, 'Receiver passage');
    follow(gallery(door), 'Structural pod');
  } else follow(gallery(from), 'Structural pod');
  return points;
}
