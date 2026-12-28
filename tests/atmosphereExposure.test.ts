import { Group, Quaternion, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyRotation, surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { weatherPasses } from '@/engine/realms/weatherPasses';
import { FixtureBank, FixtureField } from '@/engine/rendering/fixtureLighting';
import { createSurfaceLight } from '@/engine/rendering/surfaceLighting';
import { cloudLattice, sampleCloudNoise } from '@/features/planets/rendering/cloudNoise';
import { LocalAtmosphere, localExtinction } from '@/features/planets/rendering/localAtmosphere';
import { adaptExposure, exposureDarkness } from '@/features/planets/rendering/stellarLighting';

describe('Environmental light meter', () => {
  it('excludes the fixture slot budget and the inspection toggle, and detects an outage', () => {
    const meter = new FixtureField(createSurfaceLight());
    const bank = new FixtureBank('test');
    bank.add({ id: 'ceiling', at: [0, 4, 0], paint: '#ffffff', output: 2, range: 10 });
    bank.enclosure = { bounds: new Vector4(25, 0, -30, 30), top: 6, aperture: 0 };
    const frame = new Group();
    meter.mount(bank, frame);
    const position = new Vector3(0, 2, 0);
    meter.update(position, 3, 0.1, frame);
    const power = meter.illumination;
    expect(power).toBeGreaterThan(0);
    const darkness = () => exposureDarkness(2.1, 0, 0.4, 0.1, meter.shelter, meter.illumination, 0);
    const lit = darkness();
    meter.update(position, 0, 0.1, frame, true);
    expect(meter.illumination).toEqual(power);
    expect(meter.shelter).toBe(1);
    expect(darkness()).toBe(lit);
    bank.supply = 0;
    meter.update(position, 0, 0.1, frame);
    expect(darkness()).toBeGreaterThan(lit);
    meter.update(position.setZ(35), 0, 0.1, frame);
    expect(darkness()).toBeLessThan(lit);
    expect(meter.shelter).toBe(0);
  });
  it('keeps shadows bounded through long stays, pauses and different refresh rates', () => {
    const at = (rate: number) => {
      let gain = 1;
      for (let i = 0; i < rate * 4; i++) gain = adaptExposure(gain, 1, 1 / rate);
      expect(adaptExposure(gain, 0, 0)).toEqual(gain);
      return gain;
    };
    expect(at(30)).toBeCloseTo(at(144), 9);
    expect(at(60)).toBeLessThan(1.32);
    expect(adaptExposure(1.32, 1, 3600)).toBe(1.32);
  });
  it('wraps and filters both channels of the GPU cloud lattice', () => {
    const data = cloudLattice();
    expect(sampleCloudNoise(64, 0, 0)).toBe((data[0] ?? 0) / 255);
    expect(sampleCloudNoise(-0.5, 0, 0)).toBeCloseTo(((data[126] ?? 0) + (data[0] ?? 0)) / 510);
    expect(sampleCloudNoise(-1.28, 5, 4, 1)).toBeCloseTo(sampleCloudNoise(62.72, 5, 4, 1));
  });
  it('samples the rotating climate at each weather pass and clears air on departure', () => {
    const lab = resolveRealm('planetary-lab', true);
    const sample = new LocalAtmosphere();
    let peak = 0;
    for (const start of weatherPasses) {
      const loc = start.location;
      if (loc.kind !== 'surface' || start.time === undefined) throw Error('missing start');
      const body = lab?.systems
        .find((s) => s.id === start.systemId)
        ?.bodies.find((b) => b.id === loc.body);
      if (!body) throw Error('missing climate');
      const q = bodyRotation(body, start.time);
      const p = surfaceDirection(loc.latitude, loc.longitude);
      const up = new Vector3().copy(p).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w));
      sample.sample(body, start.time, up, up, 20, true);
      const weather = weatherAt(body, start.time, p);
      if (weather.kind === 'clear') expect(sample.storm).toBeLessThan(0.05);
      else expect(sample.storm).toBeGreaterThan(0.5);
      peak = Math.max(peak, sample.shade);
      const shade = sample.shade;
      sample.sample(body, start.time, up, up, 7500, true);
      expect(sample.shade).toBe(0);
      sample.sample(body, start.time, up, up, 20, true);
      expect(sample.shade).toBe(shade);
    }
    expect(peak).toBeGreaterThan(0.1);
    sample.sample(undefined, 0, new Vector3(), new Vector3(), 0, true);
    expect(sample.storm + sample.shade).toBe(0);
    expect(localExtinction(0, 1, 0.5, 0)).toBe(0);
    expect(localExtinction(1, 1, 0.5, 1)).toBeLessThan(0.05 * localExtinction(1, 1, 0.5, 0));
  });
});
