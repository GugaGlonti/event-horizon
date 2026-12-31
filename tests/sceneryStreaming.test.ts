import { Frustum, Matrix4, PerspectiveCamera, Texture, Vector3 as ThreeVector } from 'three';
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import {
  buildSceneryCell,
  buildSceneryTile,
  CANOPY_STRIDE,
  createCanopyTile,
} from '@/engine/planetary/scenery';
import {
  SCENERY_CELL_LIMIT,
  SCENERY_REGION_FACTOR,
  type SceneryTile,
  sceneryCellAt,
  sceneryCellDirection,
  sceneryTileKey,
  selectSceneryTiles,
} from '@/engine/planetary/sceneryCells';
import { terrainHeight } from '@/engine/planetary/terrain';
import { SYSTEMS } from '@/engine/world/systems';
import {
  graphicsOptions,
  graphicsPresets,
  resolveGraphics,
} from '@/features/planets/rendering/celestialQuality';
import type { PlanetGeneration } from '@/features/planets/rendering/PlanetGeneration';
import { createSceneryBatches } from '@/features/planets/rendering/sceneryBatches';
import { sceneryCoverage } from '@/features/planets/rendering/sceneryLod';
import { SCENERY_CACHE_LIMIT, SceneryStream } from '@/features/planets/rendering/sceneryStream';
import { valleyMistUniforms } from '@/features/planets/rendering/valleyMist';
import { visualMetrics } from '@/features/planets/rendering/visualBudget';
import { createWoodland } from '@/features/planets/rendering/woodland';

const body = SYSTEMS.flatMap((system) => system.bodies).find(({ id }) => id === 'pelagos');
if (!body) throw new Error('Pelagos fixture missing.');
const lowlands = surfaceDirection(0.0162, 2.2602);

const tile = (x: number, lod: SceneryTile['lod'] = 'regional'): SceneryTile => ({
  x,
  y: 1,
  face: 4,
  lod,
});
function mockQueue() {
  const jobs: {
    job: Parameters<PlanetGeneration['request']>[2];
    done: Parameters<PlanetGeneration['request']>[3];
    failed: (() => void) | undefined;
    cancelled: boolean;
  }[] = [];
  const request: PlanetGeneration['request'] = (_key, _priority, job, done, failed) => {
    const entry = { job, done, failed, cancelled: false };
    jobs.push(entry);
    return () => {
      entry.cancelled = true;
    };
  };
  const finish = (index: number) =>
    jobs[index]?.done({
      ms: 1,
      id: index,
      revision: 4,
      result: { kind: 'scenery', instances: [] },
    });
  return { jobs, request, finish };
}

describe('planetary environment ownership', () => {
  it('predicts a fast crossing without changing the current draw selection', () => {
    const eye = new Vector3(body.radius + 620, 0, 0);
    const velocity = new Vector3(0, 500, 0);
    const look = velocity.clone().normalize();
    const future: SceneryTile[] = [];
    const current = selectSceneryTiles(body, eye, velocity, look, 620, 60, future);
    expect(current).toEqual(selectSceneryTiles(body, eye, velocity, look, 620, 60));
    expect(
      future.some((cell) =>
        current.some((visible) => sceneryTileKey(cell) === sceneryTileKey(visible)),
      ),
    ).toBe(false);
    const moved = eye.clone().addScaledVector(velocity, 0.3);
    const next = new Set(
      selectSceneryTiles(body, moved, velocity, look, 620, 60).map(sceneryTileKey),
    );
    expect(future.some((item) => next.has(sceneryTileKey(item)))).toBe(true);
  });

  it('only stages the next altitude tier while descending toward its boundary', () => {
    const reserve: SceneryTile[] = [];
    const select = (height: number, speed: number) => {
      reserve.length = 0;
      return selectSceneryTiles(
        body,
        new Vector3(body.radius + height, 0, 0),
        new Vector3(speed, 0, 0),
        new Vector3(0, 1, 0),
        height,
        0,
        reserve,
        4100,
      );
    };
    expect(select(5500, -800)).toHaveLength(0);
    expect(reserve).toHaveLength(18);
    expect(select(5500, 800)).toHaveLength(0);
    expect(reserve).toHaveLength(0);
    expect(select(2600, -600)).toHaveLength(18);
    expect(reserve).toHaveLength(14);
    expect(reserve.every((tile) => tile.lod === 'local')).toBe(true);
    expect(select(1300, -300)).toHaveLength(32);
  });

  it('reserves at most two idle slots and cancels speculative work on diversion', () => {
    const queue = mockQueue();
    const stream = new SceneryStream(body, queue);
    const near = tile(1);
    const future = [tile(2), tile(3), tile(4)];
    stream.update([near], 100, future, 5);
    expect(queue.jobs).toHaveLength(1);
    queue.finish(0);
    expect(stream.update([near], 200, future, 5).map((item) => item.tile)).toEqual([near]);
    expect(stream.pending).toBe(2);
    stream.update([near, tile(6)], 300, [], 2);
    expect(queue.jobs.slice(1, 3).every((job) => job.cancelled)).toBe(true);
    queue.finish(1);
    expect(stream.pending).toBe(1);
    stream.dispose();
    expect(stream.pending).toBe(0);
    expect(stream.cacheSize).toBe(0);
  });
  it('promotes a queued prediction when it becomes visible and ignores the old completion', () => {
    const queue = mockQueue();
    const stream = new SceneryStream(body, queue);
    const future = tile(2);
    stream.update([], 100, [future]);
    stream.update([future], 200);
    expect(queue.jobs[0]?.cancelled).toBe(true);
    queue.finish(0);
    expect(stream.pending).toBe(1);
    expect(stream.update([future], 300)).toHaveLength(0);
    queue.finish(1);
    expect(stream.update([future], 400)).toHaveLength(1);
    expect(stream.pending).toBe(0);
    stream.dispose();
  });

  it('uses spare cache for a walking handoff without rendering speculative tiles', () => {
    const queue = mockQueue();
    const stream = new SceneryStream(body, queue);
    const near = tile(1),
      next = tile(2),
      beyond = tile(3);
    stream.update([near], 100, [next]);
    expect(queue.jobs).toHaveLength(1);
    queue.finish(0);
    expect(stream.update([near], 200, [next])).toHaveLength(1);
    queue.finish(1);
    expect(stream.update([near], 300, [next, beyond])).toHaveLength(1);
    expect(stream.update([next], 400).some((item) => item.tile === next && item.fade > 0)).toBe(
      true,
    );
    expect(queue.jobs[2]?.cancelled).toBe(true);
    expect(stream.pending).toBe(0);
    stream.dispose();
  });

  it('uses the exact same regional and local identities, appearance and terrain anchors', () => {
    const region = sceneryCellAt(body.radius, lowlands, true);
    const regional = buildSceneryTile(body, { ...region, lod: 'regional' });
    const children = Array.from({ length: SCENERY_REGION_FACTOR ** 2 }, (_, index) =>
      buildSceneryCell(body, {
        face: region.face,
        x: region.x * SCENERY_REGION_FACTOR + (index % SCENERY_REGION_FACTOR),
        y: region.y * SCENERY_REGION_FACTOR + Math.floor(index / SCENERY_REGION_FACTOR),
      }),
    ).flat();
    const tile = { ...region, lod: 'regional' } as const;
    const packet = createCanopyTile(body, tile);
    if (!packet) throw new Error('Missing woodland');
    expect(createCanopyTile(body, { ...tile, lod: 'local' })).toBeUndefined();
    expect(buildSceneryTile(body, tile, [], packet)).toEqual(regional);
    const trees = children.filter(({ kind }) => kind === 'broadleaf' || kind === 'conifer');
    expect(packet.count).toBe(trees.length);
    expect(packet.count).toBeGreaterThan(100);
    const indices = new Set<number>();
    for (const tree of trees) {
      const index = packet.slots[tree.canopySlot ?? -1];
      if (!index || index > packet.count) throw new Error('Lost packed crown');
      indices.add(index);
      const offset = (index - 1) * CANOPY_STRIDE;
      expect(packet.trees.subarray(offset, offset + CANOPY_STRIDE)).toEqual(
        new Float32Array([
          ...tree.position,
          tree.kind === 'conifer' ? -tree.width : tree.width,
          tree.height,
          tree.tint,
          tree.detailRank,
          ...tree.normal,
        ]),
      );
    }
    expect(indices.size).toBe(packet.count);
    expect(regional.length).toBeGreaterThan(10);
    expect(children.filter((item) => item.regional)).toEqual(regional);
    expect(new Set(children.map((item) => item.id)).size).toBe(children.length);
    for (const item of children) {
      const point = new Vector3().fromArray(item.position);
      const up = point.clone().normalize();
      const { face, x, y } = sceneryCellAt(body.radius, up);
      expect(item.id.startsWith(`${body.id}/${face}/${x}/${y}/`)).toBe(true);
      const ground = body.radius + terrainHeight(body, up);
      expect(ground - point.length()).toBeGreaterThanOrEqual(-1e-8);
      expect(ground - point.length()).toBeLessThan(item.height * 0.36 + 1e-8);
    }
  });

  it('keeps solid neighbours visible at low detail before and after their worker tile arrives', () => {
    const tile = { ...sceneryCellAt(body.radius, lowlands), lod: 'local' } as const;
    const cell = buildSceneryCell(body, tile);
    const batches = createSceneryBatches('meadow');
    try {
      const nearby = (['broadleaf', 'rock', 'conifer'] as const).map((kind) => {
        batches.addModel(kind, undefined, 0);
        const item = cell.find((entry) => entry.kind === kind);
        if (!item) throw new Error('Missing solid neighbour');
        return { tile, item };
      });
      const instances = nearby.map(({ item }) => item);
      for (const loaded of [false, true]) {
        const eye = new ThreeVector().fromArray(nearby[0]?.item.position ?? []);
        batches.update(
          loaded ? [{ tile, instances, fade: 1 }] : [],
          eye,
          eye.clone().setLength(body.radius),
          new Vector3(1, 0, 0),
          720,
          resolveGraphics(graphicsOptions(graphicsPresets.low)),
          loaded ? 1000 : 0,
          undefined,
          undefined,
          nearby,
        );
        expect(batches.counts.local).toBe(nearby.length);
        for (const { item } of nearby) {
          const batch = batches.batches.get(item.kind);
          expect(batch?.mesh.count).toBe(1);
          expect(batch?.coverage.getY(0)).toBe(1);
        }
      }
    } finally {
      batches.dispose();
    }
  });

  it('hands a packed crown to a resident mesh, restores it on departure and releases the stand', () => {
    const local = { ...sceneryCellAt(body.radius, lowlands), lod: 'local' } as const;
    const region = { ...sceneryCellAt(body.radius, lowlands, true), lod: 'regional' } as const;
    const writer = createCanopyTile(body, region);
    if (!writer) throw new Error('Canopy writer missing');
    const instances = buildSceneryTile(body, region, [], writer);
    const candidate = buildSceneryCell(body, local).find((tree) => tree.kind === 'broadleaf');
    if (candidate?.canopySlot === undefined) throw new Error('Alder missing');
    const index = (writer.slots[candidate.canopySlot] ?? 0) - 1;
    const canopy = {
      slots: writer.slots,
      trees: writer.trees.slice(0, writer.count * CANOPY_STRIDE),
    };
    const ready = [
      { tile: region, canopy, instances, fade: 1 },
      { tile: local, instances: [candidate], fade: 1 },
    ];
    const texture = new Texture();
    const batches = createSceneryBatches('meadow');
    batches.addModel('broadleaf', undefined, 0);
    const baseBytes = visualMetrics.bytes;
    const eye = new ThreeVector().fromArray(candidate.position).addScalar(18);
    const ground = new ThreeVector().fromArray(candidate.position).setLength(body.radius);
    const woodland = createWoodland(
      body.radius,
      eye,
      new ThreeVector(1, 0, 0),
      valleyMistUniforms(body),
      { value: 1 },
    );
    try {
      expect(woodland.sync(ready, null, 1600, true)).toBe(0);
      expect(woodland.sync(ready, texture, 1600, true)).toBe(writer.count);
      expect(visualMetrics.bytes).toBeGreaterThan(baseBytes);
      const stand = woodland.stand(local);
      expect(stand).toBe(woodland.stand(region));
      const update = (now: number) =>
        batches.update(
          ready,
          eye,
          ground,
          new Vector3(1, 0, 0),
          720,
          resolveGraphics(graphicsOptions(graphicsPresets.high)),
          now,
          undefined,
          woodland,
        );
      update(0);
      expect(stand?.detail.getX(index)).toBe(0);
      update(1000);
      expect(stand?.detail.getX(index)).toBe(1);
      eye.addScalar(250);
      woodland.sync(ready, texture, 1600, true);
      update(1200);
      expect(stand?.detail.getX(index)).toBe(0);
      expect(woodland.sync([], texture, 1600, true)).toBe(0);
      expect(woodland.root.children).toHaveLength(0);
      expect(visualMetrics.bytes).toBe(baseBytes);
    } finally {
      woodland.dispose();
      batches.dispose();
      texture.dispose();
    }
  });

  it('keeps canonical ownership at cube seams, across sampled directions and motion', () => {
    const up = new Vector3(1, 0.33, 1).normalize();
    const eye = up.clone().multiplyScalar(body.radius + 620);
    const velocity = new Vector3(-800, 0, 800);
    const stationary = selectSceneryTiles(body, eye, new Vector3(), new Vector3(), 620);
    const moving = selectSceneryTiles(body, eye, velocity, velocity.clone().normalize(), 620);
    expect(new Set(moving.map(sceneryTileKey)).size).toBe(moving.length);
    expect(moving.length).toBeLessThanOrEqual(SCENERY_CELL_LIMIT);
    expect(moving.map(sceneryTileKey)).not.toEqual(stationary.map(sceneryTileKey));
    expect(moving.slice(0, 9)).toEqual(stationary.slice(0, 9));
    const forward = ({ lod, ...cell }: SceneryTile) =>
      sceneryCellDirection(body.radius, cell, 0.5, 0.5, lod === 'regional').dot(velocity);
    expect(moving.reduce((sum, item) => sum + forward(item), 0)).toBeGreaterThan(
      stationary.reduce((sum, item) => sum + forward(item), 0),
    );
  });
});

describe('scenery representations', () => {
  it('fades by projected size and category and does not change regional coverage with detail range', () => {
    const tree = sceneryCoverage('broadleaf', 14, 17, 1800, 720, 1550, 430);
    const fine = sceneryCoverage('flowers', 3, 0.7, 1800, 720, 1550, 430);
    expect(tree.regional).toBeGreaterThan(0.8);
    expect(fine.detail).toBe(0);
    expect(sceneryCoverage('broadleaf', 14, 17, 1800, 720, 1550, 750).regional).toBe(tree.regional);
    const approach = [530, 420, 315, 220, 95].map(
      (distance) => sceneryCoverage('broadleaf', 14, 17, distance, 720, distance, 635).upgrade,
    );
    expect(approach).toEqual([...approach].sort((a, b) => a - b));
    expect(approach[0]).toBe(0);
    expect(approach.at(-1)).toBe(1);
  });

  it('shares a saturated family batch across tiles instead of dropping the later tile', () => {
    const region = sceneryCellAt(body.radius, lowlands, true);
    const sample = buildSceneryTile(body, { ...region, lod: 'regional' }).find(
      ({ kind }) => kind === 'broadleaf',
    );
    if (!sample) throw new Error('Canopy fixture missing.');
    const ground = new ThreeVector(lowlands.x, lowlands.y, lowlands.z).multiplyScalar(body.radius);
    const eye = ground.clone().multiplyScalar(1.002);
    const readMatrix = new Matrix4();
    const batches = createSceneryBatches('meadow');
    batches.addModel('broadleaf', undefined, 0);
    try {
      batches.update(
        [24, 72].map((offset) => ({
          tile: tile(offset),
          fade: 1,
          instances: Array.from({ length: 550 }, (_, i) => ({
            ...sample,
            id: `${offset}/${i}`,
            position: [ground.x, ground.y + offset, ground.z],
          })),
        })),
        eye,
        ground,
        new Vector3(0, 1, 0),
        720,
        resolveGraphics(graphicsOptions(graphicsPresets.high)),
        1000,
      );
      const batch = batches.batches.get('broadleaf/1');
      expect(batch?.mesh.count).toBe(batch?.capacity);
      const positions = new Set<number>();
      if (!batch) throw new Error('Canopy batch missing.');
      for (let i = 0; i < batch.mesh.count; i++) {
        batch.mesh.getMatrixAt(i, readMatrix);
        positions.add(Math.round(readMatrix.elements[13] - ground.y));
      }
      expect(positions).toEqual(new Set([24, 72]));
      expect(batches.counts.dropped).toBeGreaterThan(0);
    } finally {
      batches.dispose();
    }
  });

  it('keeps uploaded instances inside renderer bounds through a floating-origin rebase', () => {
    const region = sceneryCellAt(body.radius, lowlands, true);
    const instances = buildSceneryTile(body, { ...region, lod: 'regional' });
    const ground = new ThreeVector(lowlands.x, lowlands.y, lowlands.z).multiplyScalar(body.radius);
    const batches = createSceneryBatches('meadow');
    batches.addModel('broadleaf', undefined, 0);
    batches.addModel('conifer', undefined, 0);
    try {
      const eye = ground.clone().multiplyScalar(1.002);
      batches.update(
        [{ tile: { ...region, lod: 'regional' }, instances, fade: 1 }],
        eye,
        ground,
        new Vector3(1, 0, 0),
        720,
        resolveGraphics(graphicsOptions(graphicsPresets.high)),
        1000,
      );
      const camera = new PerspectiveCamera(65, 1.77, 0.1, 100000);
      const frustum = new Frustum();
      const matrix = new Matrix4();
      const observations = [new ThreeVector(), new ThreeVector(3072, -1024, 9216)].map((origin) => {
        batches.root.position.copy(origin).negate();
        batches.root.updateMatrixWorld(true);
        camera.position.copy(eye).sub(origin);
        camera.lookAt(ground.clone().sub(origin));
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(
          matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        );
        return [...batches.batches.values()].flatMap(({ mesh }) =>
          mesh.count && mesh.boundingSphere
            ? [
                {
                  count: mesh.count,
                  visible: frustum.intersectsSphere(
                    mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld),
                  ),
                },
              ]
            : [],
        );
      });
      expect(observations[0]?.some(({ visible }) => visible)).toBe(true);
      expect(observations[1]).toEqual(observations[0]);
    } finally {
      batches.dispose();
    }
  });
});

describe('scenery streaming', () => {
  it('keeps a visible tile through pending replacement and rejects an obsolete completion', () => {
    const worker = mockQueue();
    const stream = new SceneryStream(body, worker);
    const old = tile(1);
    const next = tile(2);
    expect(stream.update([old], 0)).toEqual([]);
    worker.finish(0);
    for (let time = 100; time <= 500; time += 100) stream.update([old], time);
    expect(stream.update([next], 600)[0]?.fade).toBe(1);
    expect(stream.update([old], 700)[0]?.tile).toEqual(old);
    expect(worker.jobs[1]?.cancelled).toBe(true);
    stream.update([old, next], 800);
    worker.finish(1);
    expect(stream.update([old, next], 900).some(({ tile }) => tile === next)).toBe(false);
    worker.finish(2);
    expect(
      stream.update([old, next], 1000).some(({ tile, fade }) => tile === next && fade > 0),
    ).toBe(true);
    stream.dispose();
    expect(stream.cacheSize).toBe(0);
  });

  it('reuses completed walking cells across rank reversals without extending their fade', () => {
    const worker = mockQueue();
    const stream = new SceneryStream(body, worker);
    const old = tile(1),
      warm = tile(2),
      other = tile(3),
      next = tile(4);
    stream.update([old], 100, [warm]);
    worker.finish(0);
    stream.update([old], 200, [warm]);
    worker.finish(1);
    stream.update([old], 300, [other]);
    worker.finish(2);
    for (let t = 400; t <= 6200; t += 100) {
      const shown = stream.update([other], t, [next]);
      if (t === 400) worker.finish(3);
      if (t >= 1800) expect(shown.map((item) => item.tile)).toEqual([other]);
    }
    const ready = stream.update([old, warm], 6300, [next]);
    for (const cell of [old, warm])
      expect(ready.some(({ tile, fade }) => tile === cell && fade > 0 && fade < 1)).toBe(true);
    expect(worker.jobs).toHaveLength(4);
    for (let t = 6400; t <= 15000; t += 100) stream.update([other], t, [next]);
    expect(stream.cacheSize).toBe(2);
    stream.dispose();
  });

  it('bounds cache, generation requests and publication through repeated new areas', () => {
    const worker = mockQueue();
    const stream = new SceneryStream(body, worker);
    let completed = 0;
    for (let step = 0; step < 100; step++) {
      const ready = stream.update(
        Array.from({ length: 32 }, (_, i) => tile(step * 8 + i)),
        step * 110,
      );
      expect(stream.pending).toBeLessThanOrEqual(7);
      expect(stream.cacheSize).toBeLessThanOrEqual(SCENERY_CACHE_LIMIT);
      const newTiles = ready.filter(
        ({ tile: item, fade }) => fade < 0.25 && item.x >= step * 8 && item.x < step * 8 + 32,
      );
      expect(newTiles.length).toBeLessThanOrEqual(4);
      while (completed < worker.jobs.length) worker.finish(completed++);
    }
    stream.dispose();
    expect(stream.pending).toBe(0);
  });
});
