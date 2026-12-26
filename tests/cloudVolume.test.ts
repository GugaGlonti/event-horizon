import {
  PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import { describe, expect, it } from 'vitest';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt, weatherPhase } from '@/engine/planetary/environment';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { weatherPasses } from '@/engine/realms/weatherPasses';
import { cloudLattice } from '@/features/planets/rendering/cloudNoise';
import { cloudInputs, createCloudPass } from '@/features/planets/rendering/cloudPass';
import {
  acceptsCloudHistory,
  CLOUD_BYTES_PER_PIXEL,
  CloudPacing,
  cloudSize,
  weatherBands,
} from '@/features/planets/rendering/cloudPolicy';
import {
  PLANET_VISUAL_BYTES,
  reserveVisualBytes,
  visualMetrics,
} from '@/features/planets/rendering/visualBudget';

describe('regional cloud volumes', () => {
  it('restores render state, releases both targets and retries after a denied allocation', () => {
    const body = resolveRealm('planetary-lab', true)
      ?.systems.find((s) => s.id === 'elysium-lab')
      ?.bodies.find((b) => b.id === 'elysium');
    if (!body) throw new Error('Missing Elysium');
    const before = visualMetrics.bytes;
    const pass = createCloudPass(body, {});
    const uniforms = cloudInputs();
    const material = new ShaderMaterial({ uniforms });
    const view = new PerspectiveCamera(65, 16 / 9, 0.1, 20000000);
    const eye = new Vector3(1.02, 0, 0);
    const rotation = new Quaternion();
    const previous = new WebGLRenderTarget(1, 1);
    let active: WebGLRenderTarget | null = previous;
    let draws = 0;
    const renderer: Parameters<typeof pass.render>[0] = {
      domElement: { width: 1280, height: 720 },
      getRenderTarget: () => active,
      setRenderTarget: (target) => {
        active = target;
      },
      render: () => {
        expect(active).not.toBe(previous);
        draws++;
      },
    };
    const draw = () =>
      pass.render(renderer, view, rotation, eye, draws / 60, 1 / 60, 2, material, true);
    let release: (() => void) | null = null;
    try {
      draw();
      expect(active).toBe(previous);
      expect(visualMetrics.bytes - before).toBe(640 * 360 * CLOUD_BYTES_PER_PIXEL);
      const first = uniforms.uSkyColor.value;
      draw();
      expect(uniforms.uSkyColor.value).not.toBe(first);
      draw();
      expect(uniforms.uSkyColor.value).toBe(first);
      eye.x = 2.2;
      draw();
      expect(visualMetrics.bytes).toBe(before);
      expect(uniforms.uSkyWeight.value).toBe(0);
      release = reserveVisualBytes(PLANET_VISUAL_BYTES - before);
      eye.x = 1.1;
      draw();
      expect(draws).toBe(3);
      expect(uniforms.uSkyColor.value).toBeNull();
      release?.();
      draw();
      expect(draws).toBe(4);
      expect(uniforms.uSkyWeight.value).toBe(1);
      renderer.domElement.width = 640;
      renderer.domElement.height = 360;
      draw();
      expect(visualMetrics.bytes - before).toBe(320 * 180 * CLOUD_BYTES_PER_PIXEL);
    } finally {
      release?.();
      pass.dispose();
      previous.dispose();
      material.dispose();
    }
    expect(visualMetrics.bytes).toBe(before);
  });
  it('keeps projected cost bounded at extreme viewport sizes', () => {
    expect(cloudSize(1280, 720, 2)).toEqual({ width: 640, height: 360 });
    expect(cloudSize(1920, 1080, 0)).toEqual({ width: 480, height: 270 });
    for (const [w, h] of [
      [8192, 4096],
      [4096, 8192],
      [7680, 4320],
    ] as const) {
      const result = cloudSize(w, h, 3);
      expect(result.width / result.height).toBeCloseTo(w / h, 2);
      expect(result.width * result.height * CLOUD_BYTES_PER_PIXEL).toBeLessThan(11 * 1024 * 1024);
    }
  });
  it('holds quality through spikes and uses slower recovery than reduction', () => {
    const control = new CloudPacing();
    expect(control.samples(2, 0.19)).toBe(14);
    for (let i = 0; i < 100; i++) control.samples(2, 0.03);
    expect(control.samples(2, 0.016)).toBe(10);
    for (let i = 0; i < 265; i++) control.samples(2, 0.016);
    expect(control.samples(2, 0.016)).toBe(10);
    for (let i = 0; i < 1100; i++) control.samples(2, 0.016);
    expect(control.samples(2, 0.016)).toBe(14);
  });
  it('rejects disoccluded history on a reset, long pause, hard turn, jump or zoom cut', () => {
    expect(acceptsCloudHistory(0.016, 0.016, 48, 0.999, 0.001)).toBe(true);
    expect(acceptsCloudHistory(0.016, -42, 0, 1, 0)).toBe(false);
    expect(acceptsCloudHistory(0.3, 0, 0, 1, 0)).toBe(false);
    expect(acceptsCloudHistory(0.016, 0.016, 1000, 1, 0)).toBe(false);
    expect(acceptsCloudHistory(0.016, 0.016, 0, 0.7, 0)).toBe(false);
    expect(acceptsCloudHistory(0.016, 0.016, 0, 1, 0.12)).toBe(false);
  });
  it('keeps the existing terrain noise stream intact in the packed volume', () => {
    const random = seededRandom(37489),
      data = cloudLattice();
    let matches = true,
      peaks = 0;
    for (let i = 0; i < data.length; i += 2) {
      if (data[i] !== Math.floor(random() * 256)) matches = false;
      if ((data[i + 1] ?? 0) > 200) peaks++;
    }
    expect(matches).toBe(true);
    expect(peaks).toBeGreaterThan(500);
  });
  it('samples the actual climate at laboratory starts and preserves the regime across clients', () => {
    const realm = resolveRealm('planetary-lab', true);
    for (const scenario of weatherPasses) {
      const loc = scenario.location;
      if (loc.kind !== 'surface' || scenario.time === undefined)
        throw new Error('Missing weather test pose');
      const body = realm?.systems
        .find((s) => s.id === scenario.systemId)
        ?.bodies.find((b) => b.id === loc.body);
      if (!body) throw new Error('Missing climate');
      const local = surfaceDirection(loc.latitude, loc.longitude);
      const bands = weatherBands(body, scenario.time, new Vector4());
      const weather = weatherAt(structuredClone(body), scenario.time, local);
      expect(weatherBands(structuredClone(body), scenario.time, new Vector4())).toEqual(bands);
      const index = 1 + Math.floor(bands.x + local.y);
      expect(bands.getComponent(index + 1) > 0).toBe(weather.kind !== 'clear');
      if (scenario.id === 'sky-sun' || scenario.id === 'sky-above')
        expect(weather.kind).toBe('clear');
      else expect(weather.intensity).toBeGreaterThan(0.95);
      expect(weatherPhase(body, scenario.time)).toBeGreaterThan(0);
    }
  });
});
