import { Matrix4, type Vector2, Vector4 } from 'three';
import { WEATHER_CELL, weatherPhase, weatherRegime } from '@/engine/planetary/environment';
import { seasonalStrength, stormThresholdSlope } from '@/engine/planetary/seasons';
import { stormCellsAt } from '@/engine/planetary/stormCells';
import type { FlightLighting } from '@/engine/rendering/flightLighting';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { QualityLevel } from './celestialQuality';

// RGBA8 radiance/coverage and RG8 front/mean log distances, double buffered.
export const CLOUD_BYTES_PER_PIXEL = 12;
const profiles = [
  { divisor: 4, width: 512, samples: 6, floor: 4 },
  { divisor: 3, width: 576, samples: 9, floor: 6 },
  { divisor: 2, width: 704, samples: 14, floor: 10 },
  { divisor: 2, width: 960, samples: 21, floor: 16 },
] as const;
export function cloudSize(width: number, height: number, level: QualityLevel) {
  const profile = profiles[level];
  const scale = Math.min(
    1 / profile.divisor,
    profile.width / Math.max(1, width),
    (profile.width * 9) / 16 / Math.max(1, height),
  );
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}

// Ignore suspended tabs. Lower the march budget after sustained pressure and recover
// slowly. Changing the number of samples never reallocates the render targets.
export class CloudPacing {
  private elapsed = 0;
  private intervals = 0;
  private debt = 0;
  private reduction = 0;

  samples(level: QualityLevel, dt: number) {
    if (dt > 0 && dt < 0.25) {
      this.elapsed += dt;
      this.intervals++;
      if (this.elapsed >= 0.5) {
        const ms = (1000 * this.elapsed) / this.intervals;
        this.debt =
          ms > 18.6 ? Math.max(this.debt, 0) + 1 : ms < 17.15 ? Math.min(this.debt, 0) - 1 : 0;
        if (this.debt >= 3 || this.debt <= -10) {
          this.reduction = Math.min(1, Math.max(0, this.reduction + (this.debt > 0 ? 0.5 : -0.25)));
          this.debt = 0;
        }
        this.elapsed = this.intervals = 0;
      }
    }
    const p = profiles[level];
    return Math.round(p.samples - (p.samples - p.floor) * this.reduction);
  }
}

export function acceptsCloudHistory(
  dt: number,
  seconds: number,
  travel: number,
  rotationDot: number,
  projectionChange: number,
) {
  return (
    dt > 0 &&
    dt < 0.085 &&
    seconds >= 0 &&
    seconds < 0.1 &&
    travel < 105 &&
    rotationDot > 0.997 &&
    projectionChange < 0.04
  );
}

// The same latitude-dependent front threshold feeds the cloud volume and both shadow paths.
export function frontThreshold(body: CelestialDefinition, time: number, out: Vector2) {
  return out.set(WEATHER_CELL.threshold, stormThresholdSlope(body, seasonalStrength(body, time)));
}

export function stormUniforms() {
  return {
    uLightning: { value: new Vector4(0, 0, 0, 0) },
    uStormFootprints: { value: new Matrix4() },
    uStormPower: { value: new Vector4(0, 0, 0, 0) },
    uStormHeight: { value: new Vector4(1, 1, 1, 1) },
  };
}

// Each matrix row maps vec4(bodyLocalDirection, 1) to one cell's radial weight.
export function publishStorms(
  body: CelestialDefinition,
  time: number,
  uniforms: ReturnType<typeof stormUniforms>,
  lightning?: FlightLighting['lightning'],
) {
  const pulse = uniforms.uLightning.value;
  if (lightning?.bodyId === body.id) pulse.copy(lightning.pulse);
  else pulse.w = 0;
  const cells = stormCellsAt(body, time);
  const matrix = uniforms.uStormFootprints.value.elements;
  uniforms.uStormPower.value.set(0, 0, 0, 0);
  let i = 0;
  for (const cell of cells) {
    const { center, inverseWidth: scale } = cell;
    matrix[i] = center.x * scale;
    matrix[i + 4] = center.y * scale;
    matrix[i + 8] = center.z * scale;
    matrix[i + 12] = 1 - scale;
    uniforms.uStormPower.value.setComponent(i, cell.power);
    uniforms.uStormHeight.value.setComponent(i, cell.height);
    i++;
  }
}

// A latitude in [-1,1] can touch at most three consecutive climate regimes.
export function weatherBands(body: CelestialDefinition, time: number, out: Vector4) {
  const band = weatherPhase(body, time) / 3 + 10000;
  const index = Math.floor(band);
  return out.set(
    band - index,
    weatherRegime(body, index - 1),
    weatherRegime(body, index),
    weatherRegime(body, index + 1),
  );
}
