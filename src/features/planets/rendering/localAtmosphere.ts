import { Quaternion, Vector2, Vector3, Vector4 } from 'three';
import { Quaternion as Rotation } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { WEATHER_CELL, weatherPhase } from '@/engine/planetary/environment';
import { type StormCell, stormCellsAt, stormWeight } from '@/engine/planetary/stormCells';
import { smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { sampleCloudNoise } from './cloudNoise';
import { frontThreshold, weatherBands } from './cloudPolicy';
import { aerialWeight } from './regionalSurface';

// FogExp2 uses inverse metres. The existing aerial pass still owns the
// long path to the horizon. Keep nearby station air clear behind a roof.
export function localExtinction(density: number, storm: number, cloud: number, shelter: number) {
  return (
    Math.sqrt(Math.min(1, Math.max(0, density))) *
    (1.7e-5 + storm * 1.65e-4 + cloud * 3.2e-5) *
    (1 - 0.96 * shelter)
  );
}

function stormAt(
  p: Vector3,
  phase: number,
  bands: Vector4,
  limit: Vector2,
  storms: readonly StormCell[],
  altitude: number,
) {
  const { prevailing, fronts, frontWeight } = WEATHER_CELL;
  const threshold = limit.x + p.y * limit.y;
  const broad = Math.sin(phase + p.x * prevailing[0] + p.z * prevailing[2]);
  const front = Math.sin(2 * phase + p.x * fronts[0] + p.y * fronts[1] + p.z * fronts[2]);
  const cell = Math.max(
    0,
    Math.min(1, (broad + front * (1 - broad * broad) * frontWeight - threshold) / (1 - threshold)),
  );
  const y = bands.x + p.y;
  const regime = bands.y + (bands.z - bands.y) * smoothLod(-0.045, 0.045, y);
  let strength = cell * (regime + (bands.w - regime) * smoothLod(0.955, 1.045, y));
  for (const storm of storms) strength += (1 - strength) * stormWeight(storm, p, altitude);
  return strength;
}

// One sample per viewer or facility, matching stormField.bankShadow and the
// terrain vertex's sunward offset. No framebuffer readback or extra texture.
export class LocalAtmosphere {
  private readonly spin = new Rotation();
  private readonly inverse = new Quaternion();
  private readonly bands = new Vector4();
  private readonly threshold = new Vector2();
  private readonly radial = new Vector3();
  private readonly sun = new Vector3();
  storm = 0;
  shade = 0;

  sample(
    body: CelestialDefinition | undefined,
    time: number,
    up: Vector3,
    light: Vector3,
    elevation: number,
    animate: boolean,
  ) {
    this.storm = this.shade = 0;
    if (!body?.atmosphere || !body.climate || elevation >= (body.atmosphere.height ?? 0)) return;
    const q = bodyRotation(body, time, this.spin);
    this.inverse.set(q.x, q.y, q.z, q.w).invert();
    const p = this.radial.copy(up).applyQuaternion(this.inverse);
    const sun = this.sun.copy(light).applyQuaternion(this.inverse);
    const phase = (weatherPhase(body, time) % 1) * 2 * Math.PI;
    weatherBands(body, time, this.bands);
    frontThreshold(body, time, this.threshold);
    const storms = stormCellsAt(body, time);
    this.storm = stormAt(p, phase, this.bands, this.threshold, storms, elevation);
    const cover = body.climate.cloudCover;
    if (cover <= 0.05 || elevation >= 6500) return;
    const radius = body.radius;
    const drift =
      Math.max(0, (2100 + this.storm * 980 - elevation) / radius) / Math.max(0.26, p.dot(sun));
    p.addScaledVector(sun, drift).normalize();
    const angle = animate ? (time * 12) / radius : 0;
    const seed = (body.surface.seed % 1024) * 0.63;
    const x = (Math.cos(angle) * p.x - Math.sin(angle) * p.z) * radius + seed * 139;
    const y = p.y * radius + seed * 97;
    const z = (Math.sin(angle) * p.x + Math.cos(angle) * p.z) * radius;
    const bank =
      0.57 * sampleCloudNoise(x / 8200, y / 8200, z / 8200) +
      0.43 * sampleCloudNoise(z / 3190, x / 3190, y / 3190);
    const field = bank + 0.39 * (sampleCloudNoise(x * 0.0032, y * 0.0032, z * 0.0032, 1) - 0.45);
    const edge =
      0.695 - cover * 0.29 - stormAt(p, phase, this.bands, this.threshold, storms, 0) * 0.15;
    this.shade =
      smoothLod(edge - 0.1, edge + 0.14, field) *
      (0.44 + 0.13 * aerialWeight(elevation, radius)) *
      (1 - smoothLod(2000, 6500, elevation));
  }
}
