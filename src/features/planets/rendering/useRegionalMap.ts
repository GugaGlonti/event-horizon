import { useEffect, useMemo, useRef } from 'react';
import {
  DataTexture,
  LinearFilter,
  RGBAFormat,
  RGFormat,
  type ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import {
  COASTAL_DEPTH_SIZE,
  coastalDepthFrame,
  containsCoast,
} from '@/engine/planetary/coastalDepth';
import { type SceneryCell, sceneryCellAt, sceneryCellKey } from '@/engine/planetary/sceneryCells';
import { advanceBlend } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { PlanetGeneration } from './PlanetGeneration';
import { type RegionalLayer, regionalSpan } from './regionalSurface';
import { reserveVisualBytes, visualMetrics } from './visualBudget';

const SIZE = COASTAL_DEPTH_SIZE;
const STRIP = 8;

interface RegionalMap {
  texture: DataTexture;
  release: () => void;
  east: Vector4;
  north: Vector3;
}

function dispose(map: RegionalMap | null) {
  map?.texture.dispose();
  map?.release();
}

const idle = (_eye: Vector3, _dt: number, _material: ShaderMaterial | null) => {};

export function useRegionalMap(
  body: CelestialDefinition,
  active: boolean,
  generation: PlanetGeneration,
  layer: RegionalLayer,
) {
  const uniforms = useMemo(
    () => ({
      uRegionTexture: { value: null as DataTexture | null },
      uRegionPrevious: { value: null as DataTexture | null },
      uRegionEast: { value: new Vector4() },
      uRegionNorth: { value: new Vector3() },
      uRegionOldEast: { value: new Vector4() },
      uRegionOldNorth: { value: new Vector3() },
      uRegionBlend: { value: 0 },
    }),
    [],
  );
  const update = useRef(idle);
  useEffect(() => {
    const relief = layer === 'relief';
    if (!active || (!relief && !body.ocean)) return;
    let lastSpan = 0;
    let anchor: LogicalVector | undefined;
    let current: RegionalMap | null = null;
    let previous: RegionalMap | null = null;
    let pending: RegionalMap | null = null;
    let mounted: ShaderMaterial['uniforms'] | null = null;
    let cancel = () => {};
    let wanted = '';
    let blend = 1;
    let last = -Infinity;
    let stopped = false;
    const direction = new LogicalVector();
    const oldEye = new Vector3();
    const future = new Vector3();

    function request(tile: SceneryCell, key: string, span: number) {
      const pixels = new Uint8Array(SIZE * SIZE * (relief ? 4 : 2));
      const release = reserveVisualBytes(pixels.byteLength);
      if (!release) {
        wanted = '';
        return;
      }
      const texture = new DataTexture(pixels, SIZE, SIZE, relief ? RGBAFormat : RGFormat);
      texture.minFilter = texture.magFilter = LinearFilter;
      const { east, north } = coastalDepthFrame(body.radius, tile);
      const map = {
        texture,
        release,
        east: new Vector4(east.x, east.y, east.z, body.radius / span),
        north: new Vector3(north.x, north.y, north.z),
      };
      pending = map;
      let row = 0;
      function part() {
        cancel = generation.request(
          `${body.id}/${layer}/${key}/${row}`,
          relief ? 3.5 : 2.8,
          { kind: layer, body, tile, span, row, rows: STRIP },
          (response) => {
            if (stopped || pending !== map || response.result.kind !== layer) return;
            pixels.set(response.result.pixels, row * SIZE * (relief ? 4 : 2));
            row += STRIP;
            if (row < SIZE) {
              part();
              return;
            }
            dispose(previous);
            previous = current;
            current = map;
            pending = null;
            texture.needsUpdate = true;
            blend = 0;
          },
          () => {
            if (pending !== map) return;
            dispose(pending);
            pending = null;
            wanted = '';
          },
        );
      }
      part();
    }

    function select(eye: Vector3, now: number, strength: number) {
      const elapsed = now - last;
      const altitude = eye.length() - body.radius;
      if (elapsed < 290 || pending || blend < 1) return;
      if (relief ? altitude > Math.min(body.radius, 96000) || strength <= 0 : altitude > 22000)
        return;
      const span = regionalSpan(layer, altitude, lastSpan);
      last = now;
      future
        .copy(eye)
        .sub(oldEye)
        .multiplyScalar(620 / elapsed)
        .clampLength(0, 1300)
        .add(eye);
      oldEye.copy(eye);
      direction.set(future.x, future.y, future.z).normalize();
      if (
        wanted &&
        anchor &&
        lastSpan === span &&
        direction.distanceTo(anchor) * body.radius < span * 0.115
      )
        return;
      const tile = sceneryCellAt(body.radius, direction, true);
      const key = `${span}/${sceneryCellKey(tile)}`;
      if (key === wanted) return;
      lastSpan = span;
      anchor = direction.clone();
      wanted = key;
      if (relief || containsCoast(body, tile, span)) request(tile, key, span);
    }

    update.current = (eye, dt, material) => {
      if (!material) return;
      select(eye, performance.now(), material.uniforms.uAerial?.value ?? 1);
      blend = advanceBlend(blend, 1, dt, 0.65);
      if (blend === 1 && previous) {
        dispose(previous);
        previous = null;
      }
      if (!relief) visualMetrics.coastalMaps = Number(Boolean(current)) + Number(Boolean(previous));
      mounted = material.uniforms;
      if (mounted.uRegionTexture && mounted.uRegionPrevious && mounted.uRegionBlend) {
        mounted.uRegionTexture.value = current?.texture ?? null;
        mounted.uRegionPrevious.value = previous?.texture ?? null;
        mounted.uRegionBlend.value = blend;
      }
      if (current) {
        mounted.uRegionEast?.value.copy(current.east);
        mounted.uRegionNorth?.value.copy(current.north);
      } else mounted.uRegionEast?.value.set(0, 0, 0, 0);
      if (previous) {
        mounted.uRegionOldEast?.value.copy(previous.east);
        mounted.uRegionOldNorth?.value.copy(previous.north);
      } else mounted.uRegionOldEast?.value.set(0, 0, 0, 0);
    };
    return () => {
      stopped = true;
      update.current = idle;
      cancel();
      dispose(pending);
      dispose(previous);
      dispose(current);
      if (mounted?.uRegionTexture) mounted.uRegionTexture.value = null;
      if (mounted?.uRegionPrevious) mounted.uRegionPrevious.value = null;
      mounted?.uRegionEast?.value.set(0, 0, 0, 0);
      mounted?.uRegionOldEast?.value.set(0, 0, 0, 0);
      if (!relief) visualMetrics.coastalMaps = 0;
    };
  }, [body, active, generation, layer]);
  return useMemo(() => ({ uniforms, update }), [uniforms]);
}
