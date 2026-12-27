import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection, tangentFrame } from './coordinates';
import { type ElevationPlan, planElevation } from './elevationPlan';
import type { SettlementDefinition } from './environmentTypes';
import { transitLine } from './urbanTransit';

// Survey once, before the city exists. Heights are relative to the port tangent
// plane (including curvature), in decimetres. No renderer or bound body in a job.
export interface LandSurvey {
  version: 2;
  design: ElevationPlan;
  heights: number[];
  spacing: number;
  radius: number;
  sea: number | null;
  moisture: number;
  temperature: number;
  hazard: number;
  development: number;
}
const n = 24,
  side = n * 2 + 1;
export function surveySettlement(
  body: CelestialDefinition,
  city: SettlementDefinition,
  natural: (b: CelestialDefinition, p: Readonly<Vector3>) => number,
): SettlementDefinition {
  if (!transitLine(city) || city.survey?.version === 2) return city;
  const design = planElevation(body, city, natural);
  const q = tangentFrame(surfaceDirection(city.latitude, city.longitude)),
    r = body.radius + design.elevation;
  const p = new Vector3(),
    heights: number[] = [];
  const spacing = city.radius / 20;
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      p.set(i * spacing, r, j * spacing);
      const cos = r / p.length();
      p.normalize().applyQuaternion(q);
      heights.push(Math.round(10 * ((body.radius + natural(body, p)) * cos - r)));
    }
  const survey: LandSurvey = {
    version: 2,
    design,
    spacing,
    heights,
    radius: r,
    sea: body.ocean ? body.ocean.level - design.elevation : null,
    temperature: body.climate?.temperature ?? 280,
    moisture: body.climate?.moisture ?? 0,
    hazard: body.hazards?.length ?? 0,
    development: body.civilization === 'HIGHLY_URBANIZED' ? 1 : 0.8,
  };
  return { ...city, elevation: design.elevation, survey };
}
export function surveyHeight(city: SettlementDefinition, x: number, z: number) {
  const s = city.survey;
  if (!s) return 0;
  const u = Math.min(side - 1, Math.max(0, n + x / s.spacing)),
    v = Math.min(side - 1, Math.max(0, n + z / s.spacing));
  const i = Math.min(side - 2, Math.floor(u)),
    j = Math.min(side - 2, Math.floor(v)),
    k = j * side + i;
  const a = u - i,
    b = v - j,
    h = s.heights;
  return (
    (((h[k] ?? 0) * (1 - a) + (h[k + 1] ?? 0) * a) * (1 - b) +
      ((h[k + side] ?? 0) * (1 - a) + (h[k + side + 1] ?? 0) * a) * b) *
    0.1
  );
}
export function landSample(city: SettlementDefinition, x: number, z: number) {
  const h = surveyHeight(city, x, z),
    d = city.survey?.spacing ?? 50;
  const l = surveyHeight(city, x - d, z),
    r = surveyHeight(city, x + d, z),
    a = surveyHeight(city, x, z - d),
    b = surveyHeight(city, x, z + d);
  const slope = Math.hypot(l - r, a - b) / (2 * d),
    relief = h - (l + r + a + b) * 0.25;
  const survey = city.survey;
  const water =
    survey && survey.sea !== null
      ? (survey.radius + h) * Math.hypot(survey.radius, x, z) <=
        survey.radius * (survey.radius + survey.sea)
      : false;
  const ice = (city.survey?.temperature ?? 280) < 253;
  const rock = Math.min(1, slope * 3 + Math.abs(relief) / 18);
  const vegetation = water || ice ? 0 : (city.survey?.moisture ?? 0) * (1 - rock);
  return { h, slope, relief, water, ice, rock, vegetation };
}
