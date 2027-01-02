import { Vector3, type VectorLike } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection } from './coordinates';
import { seededRandom } from './seededRandom';
import { range } from './surfaceNoise';

// One birth per interval. Even the latest birth dies before its slot is reused.
export const MAX_STORMS = 4;
export const STORM_CORE = 0.86;
export const STORM_FADE = 0.6;

function track(body: CelestialDefinition, index: number, interval: number) {
  const seed = body.terrain?.seed ?? body.surface.seed;
  const random = seededRandom(seed ^ Math.imul(index, 0x9e3779b1) || 1);
  const born = (index + random() * 0.25) * interval;
  const duration = (2.5 + 1.2 * random()) * interval;
  const longitude = random() * 2 * Math.PI;
  const start = surfaceDirection(Math.asin(2 * random() - 1), longitude);
  const east = new Vector3(-Math.sin(longitude), 0, Math.cos(longitude));
  const heading = random() * 2 * Math.PI;
  const tangent = new Vector3()
    .crossVectors(start, east)
    .multiplyScalar(Math.sin(heading))
    .addScaledVector(east, Math.cos(heading));
  const ceiling = body.archetype === 'frozen' ? 4500 : body.archetype === 'desert' ? 3400 : 8500;
  return {
    // At time zero three cells may already have formed.
    id: `${body.id}-${String(index + MAX_STORMS).padStart(3, '0')}`,
    index,
    born,
    peak: born + duration * (0.25 + 0.19 * random()),
    decay: born + duration * (0.55 + 0.2 * random()),
    end: born + duration,
    start,
    tangent,
    speed: (0.45 + random() * 1.15) / duration,
    radius: 0.32 + random() * 0.24,
    height: Math.min(ceiling, body.atmosphere?.height ?? ceiling) * (0.68 + 0.32 * random()),
    power: 0.68 + random() * 0.32,
  };
}

class Cell {
  readonly center = new Vector3();
  stage: 'growing' | 'peak' | 'fading' = 'growing';
  power = 0;
  height = 0;
  inverseWidth = 0;
  path: ReturnType<typeof track>;

  constructor(path: ReturnType<typeof track>) {
    this.path = path;
  }

  sample(time: number) {
    const path = this.path;
    const angle = (time - path.born) * path.speed;
    this.center
      .copy(path.start)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(path.tangent, Math.sin(angle));
    const life = range(path.born, path.peak, time) * range(path.end, path.decay, time);
    this.stage = time < path.peak ? 'growing' : time < path.decay ? 'peak' : 'fading';
    this.power = life * path.power;
    this.height = path.height * (0.65 + 0.35 * life);
    // Chord distance squared is twice (1 - dot). No inverse trig at each query.
    this.inverseWidth = 1 / (1 - Math.cos(path.radius * (0.5 + 0.5 * life)));
  }
}

export type StormCell = Readonly<Pick<Cell, 'power' | 'stage' | 'height' | 'inverseWidth'>> & {
  readonly center: VectorLike;
  readonly path: Readonly<ReturnType<typeof track>>;
};

// A single scratch frame per immutable catalogue body. Rewinding, jumping or previewing a
// forecast always evaluates the requested time directly. No history or per-tick entities.
const frames = new WeakMap<CelestialDefinition, { time: number; slots: Cell[]; active: Cell[] }>();
const empty: readonly StormCell[] = [];

/** Borrowed until the next sample of this body. Copy values retained across times. */
export function stormCellsAt(body: CelestialDefinition, time: number): readonly StormCell[] {
  const climate = body.climate;
  if (!body.atmosphere || !climate?.weather.some((kind) => kind !== 'clear')) return empty;
  let frame = frames.get(body);
  if (!frame) {
    frame = { time: NaN, slots: [], active: [] };
    frames.set(body, frame);
  }
  if (frame.time !== time) {
    frame.time = time;
    const interval = climate.period * 0.6;
    const latest = Math.floor(time / interval);
    frame.active.length = 0;
    for (let i = 0; i < MAX_STORMS; i++) {
      const index = latest - i;
      const slot = ((index % MAX_STORMS) + MAX_STORMS) % MAX_STORMS;
      let cell = frame.slots[slot];
      if (cell?.path.index !== index) {
        cell = new Cell(track(body, index, interval));
        frame.slots[slot] = cell;
      }
      cell.sample(time);
      if (cell.power > 0) frame.active.push(cell);
    }
  }
  return frame.active;
}

export function stormWeight(cell: StormCell, p: VectorLike, altitude: number) {
  if (cell.power === 0 || altitude >= cell.height) return 0;
  const c = cell.center;
  const radial = 1 - (1 - c.x * p.x - c.y * p.y - c.z * p.z) * cell.inverseWidth;
  if (radial <= 0) return 0;
  return (
    cell.power *
    range(0, STORM_CORE, radial) *
    range(cell.height, cell.height * STORM_FADE, altitude)
  );
}
