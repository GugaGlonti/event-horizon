import { Box3, type BufferGeometry, Matrix4, Vector3 } from 'three';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { type Scope, selectedAreas } from '@/engine/realms/structureAreas';
import { view } from '@/engine/realms/structureSites';

export const origins = [
  'Modular Kits',
  'Bespoke Architecture',
  'Shared Assets',
  'Procedural Architecture',
  'Unclassified',
] as const;
export type Origin = (typeof origins)[number];
export const metrics = {
  coverage: 'Architectural coverage',
  instances: 'Instance count',
  triangles: 'Triangle count',
};
export type Metric = keyof typeof metrics;
export type Source = {
  id: string;
  area: string;
  origin: Origin;
  family: string;
  file: string;
  placement: 'Authored' | 'Procedural';
  /** Repeated moving parts with one shared draw and selection ID. */
  instances?: number;
  modelId?: string;
  kit?: { id: string; variant: number; adapted?: boolean };
};
export type Placement = Source & {
  bounds: Box3;
  triangles: number | null;
  coverage: number | null;
};
const bespoke = new Set([
  'heliosGeometry',
  'heliosYard',
  'havenGeometry',
  'havenArcade',
  'havenGarden',
  'havenYard',
  'helios-observatory',
  'rimeExterior',
  'rimeApron',
  'rimeShelter',
  'rimeVertical',
  'rimeHall',
  'rimeRooms',
  'rimeRelay',
  'RimeFloor',
  'eclipseGeometry',
  'mantaBay',
  'mantaSigns',
  'mantaHull',
  'mantaPromenade',
  'mantaElevators',
  'mantaArcade',
  'foundry',
  'foundryHall',
  'foundrySigns',
  'StationSigns',
]);
const shared = new Set([
  'terminalGeometry',
  'TerminalGates',
  'ConcourseScene',
  'TerminalScene',
  'StationScene',
  'BerthAccess',
  'meridian-beacon',
]);
export function owner(id: string, area: string): Source {
  const [file = '', label = ''] = id.split('/');
  return {
    id,
    area,
    file,
    family: label.split('#')[0] || id,
    origin: shared.has(file)
      ? 'Shared Assets'
      : bespoke.has(file)
        ? 'Bespoke Architecture'
        : 'Unclassified',
    placement: 'Authored',
  };
}

// Only call at an actual kit model placement. A plan or a palette is insufficient.
export function kitSource(
  id: string,
  area: string,
  kit: NonNullable<Source['kit']>,
  placement: Source['placement'],
  family: string,
  file: string,
): Source {
  return { id, area, kit, family, file, origin: 'Modular Kits', placement };
}
export type SourceRange = { id: string; start: number };
// The single non-indexed markings draw starts with the walkable berth, then
// the two external berths. Share these sections between isolation and totals.
export function guideSections(station: string, sources: readonly SourceRange[]): SourceRange[] {
  const outside =
    station === walkingPorts.orbital.station
      ? 'hangar'
      : station === walkingPorts.eclipse.station
        ? 'berths'
        : 'dock';
  const first = sources[0]?.id.split('#')[1];
  const next = sources.find((s) => s.id.split('#')[1] !== first);
  return [{ id: 'hangar', start: 0 }, ...(next ? [{ id: outside, start: next.start }] : [])];
}
export const solarOwner = 'urbanLandmark/Solar observatory#solar';

// Deck tops and retaining walls share the structural subtree. Runway markings
// and drainage belong to the network even when baked into the paving buffer.
export function constructionArea(id: string) {
  if (id.startsWith('foundation/')) return 'foundations';
  if (id === 'lot/apron' || id.startsWith('street/')) return 'roads';
  if (id.startsWith('lot/')) return 'decks';
  return null;
}

// Keep area selection and the worker in agreement even when one city batch
// spans independent shops, the civic landmark and the surrounding streets.
export function urbanArea(id: string, venues: ReadonlySet<string>) {
  if (id === solarOwner) return 'lots-civic';
  if (id.startsWith('urban/Transit ') || id.startsWith('urbanKit/16#')) return 'transit';
  if (!id.startsWith('urban')) return null;
  if (id.startsWith('urban/Marina promenade#')) return 'marina';
  if (id.startsWith('urban/Coral gardens#') || id.startsWith('urban/Aquaculture#')) return 'reef';
  const key = id.split('#')[1];
  if (key === 'gardens' || key?.startsWith('gardens-')) return 'gardens';
  if (key?.startsWith('hill-') || key?.startsWith('link-')) return 'research';
  if (key && venues.has(key)) return `venue-${key}`;
  return 'high-street';
}
export function geometryCount(g: BufferGeometry) {
  return g.index?.count ?? g.getAttribute('position')?.count ?? 0;
}
export function shares(items: readonly Placement[], metric: Metric) {
  let total = 0,
    missing = 0;
  for (const item of items) {
    const size = metric === 'instances' ? (item.instances ?? 1) : item[metric];
    if (size === null) missing++;
    else total += size;
  }
  return { total, missing };
}
export function scoped(items: Placement[], areas: Scope[], id: string) {
  const members = selectedAreas(areas, id);
  return items.filter((p) => members.has(p.area));
}
export function locate(item: Placement) {
  const c = item.bounds.getCenter(new Vector3());
  const span = Math.max(2.5, item.bounds.getSize(new Vector3()).length() * 0.77);
  return view(
    item.family,
    [c.x + span * 0.52, c.y + span * 0.85, c.z + span * 1.13],
    c.toArray(),
    49,
  );
}

// Sparse 16 × 8 × 16 m tiles. Each bit owns a cubic metre of architectural
// skin. A page packs 1024 tiles, with two adjacent 16 m rows per word.
class Shell {
  private tiles = new Map<number, number>();
  private pages: Uint32Array[] = [];
  private tile: Uint32Array = new Uint32Array(0);
  private offset = 0;
  private key = NaN;
  count = 0;
  private mark(x: number, y: number, z: number) {
    x = Math.floor(x);
    y = Math.floor(y);
    z = Math.floor(z);
    const key = (x >> 4) * 16777216 + (y >> 3) * 4096 + (z >> 4);
    if (key !== this.key) {
      let slot = this.tiles.get(key);
      if (slot === undefined) {
        slot = this.tiles.size;
        if (slot >= 262144) throw Error('Coverage exceeds the 64 MiB sampling budget');
        if (!(slot & 1023)) this.pages.push(new Uint32Array(65536));
        this.tiles.set(key, slot);
      }
      const page = this.pages[slot >> 10];
      if (!page) throw Error('Missing sampling page');
      this.tile = page;
      this.offset = (slot & 1023) << 6;
      this.key = key;
    }
    const i = this.offset + ((y & 7) << 3) + ((z & 15) >> 1),
      bit = 1 << ((x & 15) + ((z & 1) << 4)),
      prev = this.tile[i] ?? 0;
    if (!(prev & bit)) {
      this.tile[i] = prev | bit;
      this.count++;
    }
  }
  triangle(a: Vector3, b: Vector3, c: Vector3) {
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      vx = c.x - a.x,
      vy = c.y - a.y,
      vz = c.z - a.z;
    const x = Math.abs(uy * vz - uz * vy),
      y = Math.abs(uz * vx - ux * vz),
      z = Math.abs(ux * vy - uy * vx);
    const d = x >= y && x >= z ? 'x' : y >= z ? 'y' : 'z';
    const u = d === 'x' ? 'y' : 'x',
      v = d === 'z' ? 'y' : 'z';
    const e = b[u] - a[u],
      f = b[v] - a[v],
      g = c[u] - a[u],
      h = c[v] - a[v],
      det = e * h - f * g;
    if (!det) return;
    const l = Math.ceil(Math.min(a[u], b[u], c[u]) - 0.5) + 0.5,
      r = Math.max(a[u], b[u], c[u]);
    const t = Math.ceil(Math.min(a[v], b[v], c[v]) - 0.5) + 0.5,
      end = Math.max(a[v], b[v], c[v]);
    if (r - l > 30000 || end - t > 30000) throw Error('Architectural span out of bounds');
    let hit = false;
    for (let j = t; j <= end; j++) {
      const q = j - a[v];
      for (let i = l; i <= r; i++) {
        const p = i - a[u],
          s = (p * h - q * g) / det,
          w = (e * q - f * p) / det;
        if (s < 0 || w < 0 || s + w > 1) continue;
        const k = a[d] + (b[d] - a[d]) * s + (c[d] - a[d]) * w;
        this.mark(d === 'x' ? k : i, d === 'x' ? i : d === 'y' ? k : j, d === 'z' ? k : j);
        hit = true;
      }
    }
    if (!hit) this.mark((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
  }
}

const identity = new Matrix4();
export class Survey {
  readonly sourcesOnly: boolean;
  constructor(sourcesOnly = false) {
    this.sourcesOnly = sourcesOnly;
  }
  private shell = new Shell();
  private entries = new Map<string, Placement>();
  private a = new Vector3();
  private b = new Vector3();
  private c = new Vector3();
  result() {
    return [...this.entries.values()];
  }
  record(source: Source) {
    let entry = this.entries.get(source.id);
    if (!entry) {
      entry = {
        ...source,
        bounds: new Box3(),
        triangles: this.sourcesOnly ? null : 0,
        coverage: this.sourcesOnly ? null : 0,
      };
      this.entries.set(source.id, entry);
    } else if (
      entry.area !== source.area ||
      entry.origin !== source.origin ||
      entry.family !== source.family ||
      entry.instances !== source.instances ||
      entry.kit?.id !== source.kit?.id ||
      entry.kit?.variant !== source.kit?.variant
    ) {
      throw Error(`Conflicting architecture owners for ${source.id}`);
    }
    return entry;
  }
  add(source: Source, g: BufferGeometry, matrix = identity, start = 0, end = geometryCount(g)) {
    if (start === end) return;
    const entry = this.record(source);
    if (this.sourcesOnly) return;
    const points = g.getAttribute('position'),
      indices = g.index;
    if (!points || start < 0 || end > geometryCount(g) || start % 3 || end % 3)
      throw Error('Invalid source range');
    const before = this.shell.count;
    const load = (v: Vector3, i: number) => {
      v.fromBufferAttribute(points, indices ? indices.getX(i) : i).applyMatrix4(matrix);
      entry.bounds.expandByPoint(v);
    };
    for (let i = start; i < end; i += 3) {
      load(this.a, i);
      load(this.b, i + 1);
      load(this.c, i + 2);
      this.shell.triangle(this.a, this.b, this.c);
    }
    if (entry.triangles !== null) entry.triangles += (end - start) / 3;
    if (entry.coverage !== null) entry.coverage += this.shell.count - before;
  }
}
