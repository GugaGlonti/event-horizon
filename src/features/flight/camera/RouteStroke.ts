import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3 } from 'three';
import type { RouteDashes } from './RouteDashes';
import { MAX_ROUTE_SEGMENTS } from './RouteLine';

const RADIUS = 16; // CSS pixels along the path on either side of a bend.
const STEP = 4;
const MAX_STEPS = (2 * RADIUS) / STEP;
const MAX_LEGS = MAX_ROUTE_SEGMENTS * (1 + MAX_STEPS);
const EDGE = 1.75; // Half-width including the antialias fringe in CSS pixels.

/** A single screen-space ribbon shared by the visible and planet-occluded passes. */
export class RouteStroke {
  readonly geometry = new BufferGeometry();
  private readonly positions = new BufferAttribute(new Float32Array(MAX_LEGS * 12), 3).setUsage(
    DynamicDrawUsage,
  );
  private readonly style = new BufferAttribute(new Float32Array(MAX_LEGS * 12), 3).setUsage(
    DynamicDrawUsage,
  );
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly updates = [this.positions, this.style].map((attribute) => ({
    attribute,
    range: { start: 0, count: 0 },
  }));
  private readonly pen = new Vector3();
  private firstTurn = 0;
  private nx = 0;
  private ny = 0;
  private pixels = 0;
  private vertex = 0;

  constructor() {
    const indices = new Uint16Array(MAX_LEGS * 6);
    for (let i = 0; i < MAX_LEGS; i++) {
      const v = i * 4;
      const offset = i * 6;
      indices[offset] = v;
      indices[offset + 1] = indices[offset + 4] = v + 1;
      indices[offset + 2] = indices[offset + 3] = v + 2;
      indices[offset + 5] = v + 3;
    }
    this.geometry.setIndex(new BufferAttribute(indices, 1));
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('stroke', this.style);
    this.geometry.addGroup(0, Infinity, 0);
    this.geometry.addGroup(0, Infinity, 1);
  }

  build(route: RouteDashes, perspective: boolean, approachEnd: number) {
    const { positions, count } = route;
    this.vertex = this.pixels = 0;
    for (let start = 0; start < count; ) {
      // Split at near-plane crossings. Never bridge the rear of the camera.
      let end = start + 1;
      while (
        end + 1 < count &&
        this.a
          .fromBufferAttribute(positions, end)
          .equals(this.b.fromBufferAttribute(positions, end + 1))
      )
        end += 2;
      this.firstTurn = start + 2;
      this.pen.fromBufferAttribute(positions, start);
      this.nx = this.ny = 0;
      for (let i = start; i < end; i += 2) {
        this.a.fromBufferAttribute(positions, i);
        this.b.fromBufferAttribute(positions, i + 1);
        this.leg(route, start, end, i, perspective, i < approachEnd ? 1 : 0);
      }
      start = end + 1;
    }
    this.geometry.setDrawRange(0, (this.vertex / 4) * 6);
    for (const { attribute, range } of this.updates) {
      attribute.clearUpdateRanges();
      range.count = this.vertex * 3;
      attribute.updateRanges.push(range);
      attribute.needsUpdate = true;
    }
  }

  private leg(
    route: RouteDashes,
    start: number,
    end: number,
    i: number,
    perspective: boolean,
    amber: number,
  ) {
    const { a, b } = this;
    const { distances, turns } = route;
    const from = distances.getX(i),
      to = distances.getX(i + 1);
    const length = to - from;
    // Only the ends of long legs can curve. Keep their straight middles as one quad.
    const left = i === start ? 0 : RADIUS;
    const right = i + 1 === end ? 0 : RADIUS;
    const steps = Math.max(1, Math.ceil(Math.min(length, left + right) / STEP));
    const gap = Math.max(0, length - left - right);
    const samples = left + right === 0 ? 1 : steps + Number(gap > 0);
    for (let j = 1; j <= samples; j++) {
      let along = (length * j) / samples;
      if (j === samples) along = length;
      else if (gap > 0) along = j * STEP <= left ? j * STEP : length - (samples - j) * STEP;
      const s = from + along;
      const t = along / length;
      let x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t;
      const r = Math.min(RADIUS, s - distances.getX(start), distances.getX(end) - s);
      // A symmetric moving average of a polyline is a sum of quadratic bends.
      // Combine all turns in the window, even when foreshortening packs many
      // samples into one pixel. The centre moves at most r/2 and endpoints stay fixed.
      if (r > 0) {
        while (this.firstTurn < end && distances.getX(this.firstTurn) <= s - r) this.firstTurn += 2;
        for (let k = this.firstTurn; k < end; k += 2) {
          const overlap = r - Math.abs(distances.getX(k) - s);
          if (overlap <= 0) break;
          const turn = turns[k / 2];
          if (!turn) continue;
          const weight = (overlap * overlap) / (4 * r);
          x += turn.x * weight;
          y += turn.y * weight;
        }
      }
      // Retain original depth, interpolating reciprocal Z along perspective legs.
      const z = perspective ? 1 / ((1 - t) / a.z + t / b.z) : (1 - t) * a.z + t * b.z;
      this.extend(x, y, z, amber);
    }
  }

  private edge(v: number, x: number, y: number, z: number, nx: number, ny: number) {
    this.positions.setXYZ(v, x + nx, y + ny, z);
    this.positions.setXYZ(v + 1, x - nx, y - ny, z);
  }

  private extend(x: number, y: number, z: number, amber: number) {
    const { pen, vertex: v, style, pixels } = this;
    const dx = x - pen.x,
      dy = y - pen.y;
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const nx = -dy / length,
      ny = dx / length;
    // Share the bisector at joins, but don't form a spike on a hairpin.
    const divisor = 1 + nx * this.nx + ny * this.ny;
    if (divisor > 0.5 && (this.nx || this.ny)) {
      const mx = (EDGE * (nx + this.nx)) / divisor,
        my = (EDGE * (ny + this.ny)) / divisor;
      this.edge(v - 2, pen.x, pen.y, pen.z, mx, my);
      this.edge(v, pen.x, pen.y, pen.z, mx, my);
    } else {
      this.edge(v, pen.x, pen.y, pen.z, EDGE * nx, EDGE * ny);
    }
    this.edge(v + 2, x, y, z, EDGE * nx, EDGE * ny);
    this.pixels += length;
    style.setXYZ(v, EDGE, pixels, amber);
    style.setXYZ(v + 1, -EDGE, pixels, amber);
    style.setXYZ(v + 2, EDGE, this.pixels, amber);
    style.setXYZ(v + 3, -EDGE, this.pixels, amber);
    this.vertex += 4;
    this.nx = nx;
    this.ny = ny;
    pen.set(x, y, z);
  }
}
