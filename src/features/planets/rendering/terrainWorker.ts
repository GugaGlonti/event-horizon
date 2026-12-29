import { generateTransportRoutes, type TransportRoute } from '@/engine/planetary/cities';
import { gardenRows } from '@/engine/planetary/cityGardens';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { cityPaving } from '@/engine/planetary/cityPaving';
import { bakeCoastalDepth } from '@/engine/planetary/coastalDepth';
import { buildSceneryTile, CANOPY_STRIDE, createCanopyTile } from '@/engine/planetary/scenery';
import { SURFACE_GENERATION_REVISION } from '@/engine/planetary/surfaceNoise';
import { buildTerrainPatch } from '@/engine/planetary/terrainLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { buildInfrastructure } from './infrastructureWorker';
import type { PlanetResult, PlanetWorkerRequest } from './planetGenerationJobs';
import { bakeRegionalSurface } from './regionalSurface';
import { bakeSurfaceFace } from './surfaceBake';

const bodies = new Map<string, { definition: CelestialDefinition; routes?: TransportRoute[] }>();

function surface(body: CelestialDefinition) {
  let state = bodies.get(body.id);
  if (!state) {
    // The generation queue belongs to one immutable system catalogue. Reusing the
    // first structured clone retains its terrain, watershed and foundation caches.
    state = { definition: body };
    bodies.set(body.id, state);
  }
  return state;
}

self.onmessage = (event: MessageEvent<PlanetWorkerRequest>) => {
  const { id, revision, job } = event.data;
  if (revision !== SURFACE_GENERATION_REVISION) return;
  const start = performance.now();
  let result: PlanetResult;
  const transfer: ArrayBuffer[] = [];
  switch (job.kind) {
    case 'street': {
      // Keep the architecture and Three modules out of initial terrain startup.
      // The slot stays occupied until the request has posted or failed.
      import('./streetDetail')
        .then(({ bakeStreetDetail }) => {
          const detail = bakeStreetDetail(job.plan, job.landmark, transfer);
          const result: PlanetResult = { kind: 'street', detail };
          self.postMessage({ id, revision, result, ms: performance.now() - start }, { transfer });
        })
        .catch((error: unknown) => {
          // Forward promise rejections to PlanetGeneration's worker error / retry path.
          queueMicrotask(() => {
            throw error;
          });
        });
      return;
    }
    case 'terrain': {
      const data = buildTerrainPatch(surface(job.body).definition, job.patch);
      transfer.push(
        data.positions.buffer,
        data.coarse.buffer,
        data.normals.buffer,
        data.elevations.buffer,
        data.indices.buffer,
        data.directions.buffer,
        data.cover.buffer,
        data.climate.buffer,
        data.wetness.buffer,
      );
      result = { kind: 'terrain', data };
      break;
    }
    case 'surface': {
      const pixels = bakeSurfaceFace(
        surface(job.body).definition,
        job.face,
        job.resolution,
        job.row,
        job.rows,
      );
      transfer.push(pixels.buffer);
      result = { kind: 'surface', pixels };
      break;
    }
    case 'scenery': {
      const state = surface(job.body);
      state.routes ??= generateTransportRoutes(state.definition);
      const writer = createCanopyTile(state.definition, job.tile);
      const instances = buildSceneryTile(state.definition, job.tile, state.routes, writer);
      instances.sort((a, b) => a.detailRank - b.detailRank);
      result = { kind: 'scenery', instances };
      if (writer?.count) {
        const { trees, slots, count } = writer;
        const packed = trees.slice(0, count * CANOPY_STRIDE);
        result.canopy = { trees: packed, slots };
        transfer.push(packed.buffer, slots.buffer);
      }
      break;
    }
    case 'relief': {
      const pixels = bakeRegionalSurface(
        surface(job.body).definition,
        job.tile,
        job.span,
        job.row,
        job.rows,
      );
      transfer.push(pixels.buffer);
      result = { kind: 'relief', pixels };
      break;
    }
    case 'coastal-depth': {
      const pixels = bakeCoastalDepth(
        surface(job.body).definition,
        job.tile,
        job.row,
        job.rows,
        job.span,
      );
      transfer.push(pixels.buffer);
      result = { kind: 'coastal-depth', pixels };
      break;
    }
    case 'city': {
      const body = job.body && surface(job.body).definition;
      const city = body?.settlements?.find((c) => c.id === job.city.id) ?? job.city;
      const { buildings, blocks, roads, foundations } = generateCityLayout(city);
      const paving = cityPaving(city, blocks, foundations);
      const rows = gardenRows(city, { buildings, blocks, roads }, body);
      transfer.push(rows.buffer, paving.vertices.buffer, paving.indices.buffer);
      result = { kind: 'city', layout: { buildings, blocks, roads, paving, rows } };
      break;
    }
    case 'roads': {
      const data = buildInfrastructure(surface(job.body).definition);
      transfer.push(data.vertices.buffer, data.triangles.buffer);
      result = { kind: 'roads', ...data };
      break;
    }
  }
  self.postMessage({ id, revision, result, ms: performance.now() - start }, { transfer });
};
