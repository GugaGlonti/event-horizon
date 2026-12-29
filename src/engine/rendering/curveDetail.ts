import { Box3, type BufferGeometry, type Matrix4, type TypedArray, Vector3 } from 'three';
import type { ViewBounds } from './viewBounds';

// Serializable descriptions travel with the original indexed draw, including
// city batches sent by the terrain worker. No extra GPU buffer or draw.
export type CurveStrip =
  | { kind: 'shell'; start: number; vertex: number; steps: number }
  | { kind: 'drum'; start: number; steps: number; radius: number; rings: number };

export interface CurveStats {
  fullShell: number;
  coarseShell: number;
  fullDrum: number;
  coarseDrum: number;
  shellSavings: number;
  drumSavings: number;
}

// Stagger neighbouring strips across a reversible band. Keep a dead zone
// between both directions, including after a sudden change in projection.
export function coarseCurve(pixels: number, phase: number, previous: boolean) {
  return pixels < 0.18 + phase * 0.14 + (previous ? 0.07 : 0);
}

function shellStrip(g: BufferGeometry, strip: Extract<CurveStrip, { kind: 'shell' }>) {
  const { start, steps, vertex } = strip;
  const stride = steps + 1;
  const p = g.getAttribute('position');
  const middle = vertex + stride;
  const last = middle + stride;
  const t = (p.getX(middle) - p.getX(vertex)) / (p.getX(last) - p.getX(vertex));
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const prevA = new Vector3(),
    prevB = new Vector3();
  const point = new Vector3();
  let error = 0;
  // Compare the two piecewise-linear surfaces in the same grid domain.
  // Max displacement is attained at a removed vertex or an intersection
  // of the old and new diagonals. The first rim cell has a reversed fan.
  for (let j = 0; j <= steps; j++) {
    a.fromBufferAttribute(p, vertex + j);
    b.fromBufferAttribute(p, middle + j);
    c.fromBufferAttribute(p, last + j);
    if (j && j < steps) {
      error = Math.max(error, point.lerpVectors(a, c, t).distanceToSquared(b));
    }
    if (j === 1) {
      point.subVectors(prevA, prevB).add(b).sub(a);
      error = Math.max(error, point.lengthSq() * 0.25);
    } else if (j > 1) {
      point
        .subVectors(prevA, prevB)
        .multiplyScalar(1 - t)
        .addScaledVector(c, t)
        .addScaledVector(b, -t);
      error = Math.max(error, point.lengthSq());
    }
    prevA.copy(a);
    prevB.copy(b);
  }
  // Pin both end vertices. Adjacent pairs retain the exact same edge,
  // even when one side is fully detailed and the other is coarse.
  const index = g.index;
  const reduced: number[] = [];
  if (!index) throw new Error('Shell requires indexed geometry');
  const map = (i: number) => (i > middle && i < middle + steps ? i - stride : i);
  for (let i = start; i < start + steps * 12; i += 3) {
    const x = map(index.getX(i)),
      y = map(index.getX(i + 1)),
      z = map(index.getX(i + 2));
    if (x !== y && y !== z && z !== x) reduced.push(x, y, z);
  }
  return { error: Math.sqrt(error), indices: new Uint32Array(reduced), count: steps * 12 };
}

function drumStrip(g: BufferGeometry, strip: Extract<CurveStrip, { kind: 'drum' }>) {
  const count = strip.rings * strip.steps * 9;
  const index = g.index;
  if (!index) throw new Error('Drums require indexed geometry');
  const indices = new Uint32Array(count / 2);
  // Two side quads and their cap wedges become one quad and one wedge.
  // The maximum radial displacement is the sagitta of the longer chord.
  const corners = [0, 1, 11, 0, 11, 14, 6, 7, 17];
  for (let i = 0; i < count; i += 18) {
    for (let j = 0; j < 9; j++)
      indices[i / 2 + j] = index.getX(strip.start + i + (corners[j] ?? 0));
  }
  return { error: strip.radius * (1 - Math.cos((2 * Math.PI) / strip.steps)), indices, count };
}

export function prepareCurves(g: BufferGeometry) {
  const strips: CurveStrip[] | undefined = g.userData.curves;
  const index = g.index;
  if (!strips?.length || !index) return;
  const p = g.getAttribute('position');
  const point = new Vector3();
  let previousEnd = 0;
  const runs = strips.map((strip, i) => {
    const { start, kind } = strip;
    const { count, indices, error } = kind === 'shell' ? shellStrip(g, strip) : drumStrip(g, strip);
    const box = new Box3();
    const end = start + count;
    if (start < previousEnd || end > index.count || count <= 0)
      throw new Error('Overlapping or invalid curve strips');
    previousEnd = end;
    for (let j = start; j < end; j++)
      box.expandByPoint(point.fromBufferAttribute(p, index.getX(j)));
    return {
      start,
      end,
      box,
      kind,
      indices,
      error: error + 0.0001,
      phase: (i * 0.61803398875) % 1,
      coarse: false,
    };
  });
  return { runs, changed: false, saved: 0 };
}

type Curves = NonNullable<ReturnType<typeof prepareCurves>>;
export function selectCurves(
  curves: Curves,
  view: ViewBounds,
  matrix: Matrix4,
  stats: CurveStats,
  reasons: readonly (string | null)[],
  chunk: number,
  first: number,
  last: number,
  compact: boolean,
) {
  let changed = false;
  let saved = 0;
  const scale = matrix.getMaxScaleOnAxis();
  for (const run of curves.runs) {
    const lo = Math.floor(run.start / chunk),
      hi = Math.ceil(run.end / chunk);
    let whole = lo >= first && hi <= last;
    if (whole && compact)
      for (let i = lo; i < hi; i++)
        if (reasons[i]) {
          whole = false;
          break;
        }
    const coarse =
      whole && coarseCurve(view.errorPixels(run.box, run.error, scale), run.phase, run.coarse);
    if (coarse !== run.coarse) changed = true;
    run.coarse = coarse;
    if (!whole) continue;
    const triangles = coarse ? (run.end - run.start - run.indices.length) / 3 : 0;
    saved += triangles;
    if (run.kind === 'shell') {
      if (coarse) stats.coarseShell++;
      else stats.fullShell++;
      stats.shellSavings += triangles;
    } else {
      if (coarse) stats.coarseDrum++;
      else stats.fullDrum++;
      stats.drumSavings += triangles;
    }
  }
  curves.changed = changed;
  curves.saved = saved;
}

// Runs are ordered and disjoint. Only replace a run when all its original
// blocks survived culling. Never bridge the gap left by a hidden block.
export function packCurves(
  curves: Curves,
  target: TypedArray,
  source: TypedArray,
  blocks: readonly TypedArray[],
  chunk: number,
  reasons: readonly (string | null)[],
  first: number,
  last: number,
  compact: boolean,
) {
  let n = 0,
    cursor = first * chunk,
    next = 0;
  const limit = Math.min(last * chunk, source.length);
  while (cursor < limit) {
    const block = Math.floor(cursor / chunk);
    const end = Math.min(limit, (block + 1) * chunk);
    if (compact && reasons[block]) {
      cursor = end;
      continue;
    }
    let run = curves.runs[next];
    while (run && !run.coarse) run = curves.runs[++next];
    if (run && run.start === cursor) {
      target.set(run.indices, n);
      n += run.indices.length;
      cursor = run.end;
      next++;
    } else {
      const stop = run ? Math.min(end, run.start) : end;
      // Reuse the pre-sliced visibility blocks. Only the fragments that
      // straddle a changed strip need an element-wise copy.
      const whole = blocks[block];
      if (whole && stop - cursor === whole.length) {
        target.set(whole, n);
        n += whole.length;
        cursor = stop;
      } else {
        while (cursor < stop) target[n++] = source[cursor++] ?? 0;
      }
    }
  }
  return n;
}
