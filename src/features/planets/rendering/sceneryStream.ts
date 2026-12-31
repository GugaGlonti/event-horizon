import type { CanopyTile, SceneryInstance } from '@/engine/planetary/scenery';
import {
  SCENERY_CELL_LIMIT,
  type SceneryTile,
  sceneryTileKey,
} from '@/engine/planetary/sceneryCells';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { PlanetGeneration } from './PlanetGeneration';

export const SCENERY_CACHE_LIMIT = SCENERY_CELL_LIMIT * 2;
const JOB_LIMIT = 7;
const PUBLISH_LIMIT = 4;
const RETENTION_MS = 850;
const FADE_MS = 460;
// At walking speed a cell can leave the shortlist for several seconds
// at a projection boundary. Keep completed data, never its visible fade.
const WALK_CACHE_MS = 8000;

export interface ReadySceneryTile {
  tile: SceneryTile;
  canopy?: CanopyTile;
  instances: readonly SceneryInstance[];
  fade: number;
}

interface Entry {
  tile: SceneryTile;
  canopy?: CanopyTile;
  lastWanted: number;
  lastReserve?: number;
  wanted: boolean;
  fade: number;
  instances?: SceneryInstance[];
  renderable: boolean;
  requestId?: number;
  speculative?: boolean;
  cancel?: (() => void) | undefined;
}

export class SceneryStream {
  private entries = new Map<string, Entry>();
  private lastTick = 0;
  private requestId = 0;
  revision = 0;
  generationMs = 0;
  latencyMs = 0;
  pending = 0;
  get cacheSize() {
    return this.entries.size;
  }
  private readonly body: CelestialDefinition;
  private readonly generation: Pick<PlanetGeneration, 'request'>;
  constructor(body: CelestialDefinition, generation: Pick<PlanetGeneration, 'request'>) {
    this.body = body;
    this.generation = generation;
  }

  update(
    tiles: readonly SceneryTile[],
    now: number,
    upcoming: readonly SceneryTile[] = [],
    warmLimit = 1,
  ): ReadySceneryTile[] {
    const dt = Math.min(140, Math.max(0, now - this.lastTick));
    this.lastTick = now;
    const keys = new Set(tiles.map(sceneryTileKey));
    const reserve = new Set(upcoming.map(sceneryTileKey));
    const residents = { regional: 0, local: 0 };
    for (const [key, entry] of this.entries) {
      entry.wanted = keys.has(key);
      residents[entry.tile.lod]++;
    }
    for (const tile of tiles) {
      const key = sceneryTileKey(tile);
      let entry = this.entries.get(key);
      if (!entry) {
        if (residents[tile.lod] === SCENERY_CELL_LIMIT) {
          const stale = [...this.entries].find(
            ([, item]) => item.tile.lod === tile.lod && !item.wanted && item.fade === 0,
          );
          if (!stale) continue;
          this.remove(...stale);
          residents[tile.lod]--;
        }
        entry = { tile, lastWanted: now, wanted: true, fade: 0, renderable: false };
        this.entries.set(key, entry);
        residents[tile.lod]++;
      }
      if (entry.speculative && entry.cancel) {
        // Rejoin a running job or move a queued one to visible priority.
        // Old completions cannot publish into the replacement subscription.
        entry.cancel();
        entry.cancel = undefined;
        this.pending--;
      }
      entry.lastWanted = now;
    }

    for (const [key, entry] of this.entries) {
      if (entry.wanted) continue;
      if (reserve.has(key)) {
        entry.lastReserve = now;
        if (!entry.renderable && entry.cancel) continue;
      }
      if (entry.cancel) {
        entry.cancel();
        entry.cancel = undefined;
        this.pending--;
      }
      if (!entry.instances) {
        this.remove(key, entry);
      } else if (entry.fade === 0 && now - entry.lastWanted > RETENTION_MS + FADE_MS) {
        // Cold entries can still be evicted immediately by required tiles.
        // Re-enter through the normal bounded publication path.
        entry.renderable = false;
        const last = Math.max(entry.lastWanted, entry.lastReserve ?? 0);
        if (!reserve.size || now - last > WALK_CACHE_MS) this.remove(key, entry);
      }
    }

    const ready: ReadySceneryTile[] = [];
    let published = 0;
    for (const entry of this.entries.values()) {
      if (!entry.instances) continue;
      if (entry.wanted && !entry.renderable && published < PUBLISH_LIMIT) {
        entry.renderable = true;
        published++;
      }
      if (!entry.renderable) continue;
      const keep = entry.wanted || now - entry.lastWanted < RETENTION_MS;
      const fade = Math.max(0, Math.min(1, entry.fade + (keep ? dt : -dt) / FADE_MS));
      if (fade !== entry.fade) this.revision++;
      entry.fade = fade;
      if (entry.fade > 0)
        ready.push({
          tile: entry.tile,
          instances: entry.instances,
          fade: entry.fade,
          ...(entry.canopy ? { canopy: entry.canopy } : {}),
        });
    }

    // Central regional coverage comes first; alternate ahead coverage with local upgrades.
    const localStart = tiles.findIndex((tile) => tile.lod === 'local');
    const queued = tiles
      .flatMap((tile, index) => {
        const key = sceneryTileKey(tile);
        const entry = this.entries.get(key);
        if (!entry || entry.cancel || entry.instances) return [];
        const priority = tile.lod === 'regional' ? index * 2 : 11 + (index - localStart) * 2;
        return [{ key, entry, priority }];
      })
      .sort((a, b) => a.priority - b.priority);
    for (const { key, entry, priority } of queued) {
      if (this.pending >= JOB_LIMIT) break;
      this.request(key, entry, 1.15 + priority * 0.045);
    }
    // With no visible work pending, warm at most one cell per worker.
    // These records never publish, fade in or displace a required tile.
    if (!this.pending && !queued.length && warmLimit > 0) {
      for (const tile of upcoming) {
        const key = sceneryTileKey(tile);
        if (residents[tile.lod] >= SCENERY_CELL_LIMIT || this.entries.has(key)) continue;
        const entry = { tile, lastWanted: now, wanted: false, fade: 0, renderable: false };
        this.entries.set(key, entry);
        residents[tile.lod]++;
        this.request(key, entry, 4);
        if (this.pending >= Math.min(2, warmLimit)) break;
      }
    }
    return ready;
  }

  private request(key: string, entry: Entry, priority: number) {
    this.pending++;
    entry.cancel = () => {};
    const requestId = ++this.requestId;
    entry.requestId = requestId;
    entry.speculative = !entry.wanted;
    const start = performance.now();
    const settle = () => {
      if (this.entries.get(key) !== entry || entry.requestId !== requestId || !entry.cancel)
        return false;
      entry.cancel = undefined;
      this.pending--;
      return true;
    };
    const cancel = this.generation.request(
      `${this.body.id}/scenery/${key}`,
      priority,
      { kind: 'scenery', body: this.body, tile: entry.tile },
      (response) => {
        if (!settle() || response.result.kind !== 'scenery') return;
        this.generationMs = response.ms;
        this.latencyMs = performance.now() - start;
        entry.instances = response.result.instances;
        if (response.result.canopy) entry.canopy = response.result.canopy;
      },
      settle,
    );
    // The shared queue can reject synchronously when full or unavailable.
    if (entry.cancel) entry.cancel = cancel;
  }

  private remove(key: string, entry: Entry) {
    if (entry.cancel) {
      entry.cancel();
      this.pending--;
    }
    this.entries.delete(key);
  }

  dispose() {
    for (const [key, entry] of this.entries) this.remove(key, entry);
  }
}
