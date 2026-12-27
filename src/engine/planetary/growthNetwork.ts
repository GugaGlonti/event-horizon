import { type Street, streetEnd, yawRotation } from './cityPlan';
import type { SettlementDefinition } from './environmentTypes';
import { landSample, surveyHeight } from './landSurvey';
import { seededRandom } from './seededRandom';
import type { UrbanPlan } from './urbanPlan';
import { havenGrade } from './urbanWater';

export type GrowthOptions = {
  pattern: 'local' | 'grid' | 'branching';
  stage: 1 | 2 | 3 | 4;
  density: number;
  direction: 'balanced' | 'east' | 'west' | 'north' | 'south';
};
export const defaultGrowth: GrowthOptions = {
  pattern: 'local',
  stage: 4,
  density: 1,
  direction: 'balanced',
};

export type Alignment = readonly [x: number, z: number, formation?: number];
export type Node = readonly [x: number, z: number, y: number];
function alignmentHeight(city: SettlementDefinition, x: number, z: number, h: number) {
  return city.id === 'pelagos-regional-2' ? havenGrade(city, x, z, h) : h;
}
export class Network {
  readonly roads: Street[] = [];
  readonly links: { a: Node; b: Node; width: number; stage: number; district: string }[] = [];
  private readonly city: SettlementDefinition;
  private readonly options: GrowthOptions;
  private readonly rand;
  constructor(city: SettlementDefinition, options: GrowthOptions) {
    this.city = city;
    this.options = options;
    this.rand = seededRandom(city.seed ^ 12481);
  }
  private paths: {
    path: readonly Alignment[];
    width: number;
    stage: number;
    district: string;
    meander: number;
  }[] = [];
  trace(path: readonly Alignment[], width: number, stage: number, district: string, meander = 0) {
    this.paths.push({ path, width, stage, district, meander });
  }

  // Solve the shared junctions before laying out any frontage. Limit both
  // cut and fill by projecting the desired heights into the grade envelope
  // of every neighbouring junction, including across growth-stage seams.
  fit() {
    const city = this.city,
      pad = city.radius * 0.64;
    const haven = city.id === 'pelagos-regional-2',
      capital = city.kind === 'capital';
    const nodes = new Map<string, { x: number; z: number; y: number; fixed: boolean }>();
    const get = ([x, z, formation]: Alignment) => {
      const key = `${x.toFixed(3)}/${z.toFixed(3)}`;
      let node = nodes.get(key);
      if (!node) {
        const fixed =
          formation !== undefined ||
          (Math.abs(x) <= (capital ? 166 : 71) && Math.abs(z) <= (capital ? 166 : 71)) ||
          (z >= pad - (capital ? 352 : 400) && Math.abs(x) <= (capital ? 345 : 266)) ||
          (haven && (Math.abs(z) <= 25 || (z > pad + 30 && x < 0) || (Math.abs(x) < 270 && z > 0)));
        node = {
          x,
          z,
          y:
            formation ??
            (fixed ? 0 : Math.round(alignmentHeight(city, x, z, surveyHeight(city, x, z)))),
          fixed,
        };
        nodes.set(key, node);
      }
      return node;
    };
    const paths = this.paths.map((p) => ({ ...p, points: p.path.map(get) }));
    const edges = paths.flatMap(({ points }) =>
      points.slice(1).map((b, i) => {
        const a = points[i] ?? b;
        return { a, b, limit: 0.114 * Math.hypot(a.x - b.x, a.z - b.z) };
      }),
    );
    for (let i = 0; i < 256; i++) {
      let error = 0;
      for (const { a, b, limit } of edges) {
        const delta = b.y - a.y;
        const excess = Math.abs(delta) - limit;
        if (excess <= 0) continue;
        error = Math.max(error, excess);
        const correction = Math.sign(delta) * excess;
        if (!a.fixed) a.y += correction * (b.fixed ? 1 : 0.5);
        if (!b.fixed) b.y -= correction * (a.fixed ? 1 : 0.5);
      }
      if (error < 0.00001) break;
    }
    for (const { a, b, limit } of edges)
      if (Math.abs(b.y - a.y) > limit + 0.001)
        throw Error(`Infeasible alignment at ${city.id} ${a.x},${a.z}`);
    for (const { points, width, stage, district, meander } of paths)
      this.lay(
        points.map(({ x, z, y }) => [x, z, y]),
        points.map((p) => p.fixed),
        width,
        stage,
        district,
        meander,
      );
    return this;
  }
  // All polylines share explicit terminal nodes. Explore either shoulder of the
  // predicted alignment and prefer the lower-cost contour at each station.
  private lay(
    path: readonly Node[],
    fixed: readonly boolean[],
    width: number,
    stage: number,
    district: string,
    meander = 0,
  ) {
    const city = this.city,
      mode = this.options.pattern;
    let last = path[0];
    if (!last) return;
    for (const [leg, end] of path.slice(1).entries()) {
      const prev: Node = last;
      const dx = end[0] - prev[0],
        dz = end[1] - prev[1],
        l = Math.hypot(dx, dz);
      const n = Math.max(1, Math.ceil(l / (city.kind === 'capital' ? 154 : 102)));
      for (let i = 1; i <= n; i++) {
        const t = i / n,
          x = prev[0] + dx * t,
          z = prev[1] + dz * t,
          y = prev[2] + (end[2] - prev[2]) * t;
        let next: Node = i === n ? end : [x, z, y];
        if (i !== n && meander && mode !== 'grid') {
          let cost = Infinity;
          for (const sign of [-1, 0, 1]) {
            const e = meander * sign * (mode === 'branching' ? 1.5 : 1);
            const a = x + (e * dz) / l,
              b = z - (e * dx) / l;
            const land = landSample(city, a, b);
            const deviation =
              Math.abs(land.h - y) * 0.06 +
              land.slope * 12 +
              Math.max(0, land.relief) * 0.18 +
              (land.water ? 32 : 0) +
              land.vegetation * 2 +
              Math.abs(sign) * 0.65 +
              this.rand() * 1.7;
            if (deviation < cost) {
              cost = deviation;
              const change =
                ((Math.min(i, n - i) * l) / n) *
                Math.max(0, 0.105 - Math.abs(end[2] - prev[2]) / l);
              const adjusted = Math.max(
                y - change,
                Math.min(y + change, alignmentHeight(city, a, b, land.h)),
              );
              next = [
                a,
                b,
                // Between two engineered nodes, follow the specified
                // formation. Never pull a viaduct down into the valley.
                fixed[leg] && fixed[leg + 1] ? y : Math.round(adjusted * 2) / 2,
              ];
            }
          }
        }
        const len = Math.hypot(next[0] - last[0], next[1] - last[1]);
        if (len < 0.01) continue;
        if (i !== n) {
          const limit = (0.12 * l) / n;
          const low = Math.max(last[2] - limit, end[2] - limit * (n - i));
          const high = Math.min(last[2] + limit, end[2] + limit * (n - i));
          next = [next[0], next[1], Math.min(high, Math.max(low, next[2]))];
        }
        const grade = (next[2] - last[2]) / len;
        const a = (next[0] + last[0]) / 2,
          b = (next[1] + last[1]) / 2,
          h = (last[2] + next[2]) / 2;
        this.links.push({ a: last, b: next, width, stage, district });
        if (stage <= this.options.stage)
          this.roads.push({
            center: [a, h + 0.18, b],
            size: [len + Math.min(width * 0.4, 5), 0.24, width],
            orientation: yawRotation(-Math.atan2(next[1] - last[1], next[0] - last[0])),
            grade,
            stage,
            district,
            bridge: h - surveyHeight(city, a, b) > 14,
          });
        last = next;
      }
    }
  }
}
// Leave room for a level regional transfer and the turn onto the ice.
export const iceEntranceLength = 104;
export function gateway(city: SettlementDefinition, angle: number): Node {
  const edge = streetEnd(city, angle);
  const x = Math.cos(angle) * edge,
    z = Math.sin(angle) * edge;
  // The regional link samples the abutment at its actual ground height.
  // Fit the short level ice entrance at the middle of its approach.
  if (city.id === 'rime-regional-0' && angle === 0)
    return [x, z, Math.round(surveyHeight(city, x - iceEntranceLength / 2, z))];
  const upland =
    city.id === 'rime-regional-0' ||
    (city.id === 'pelagos-regional-2' && z < 1) ||
    (city.id === 'pelagos-capital-0' && angle !== 0);
  return [x, z, upland ? Math.round(surveyHeight(city, x, z)) : 0];
}
export function portApproach(p: UrbanPlan): Node {
  return [p.line.x + (p.line.ramp ? 49 : 12), p.pad - 318, 0];
}
