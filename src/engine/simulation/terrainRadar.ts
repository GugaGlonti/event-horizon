import { Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { waterLevel } from '@/engine/planetary/inlandWater';
import {
  type SurfaceSample,
  type TerrainApproach,
  unsafeSurfaceContact,
} from '@/engine/planetary/PlanetaryEnvironment';
import { terrainHeight } from '@/engine/planetary/terrain';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { FlightController } from './FlightController';
import type { FlightInput } from './flightTypes';

export const RADAR_SECONDS = 12;
const MAX_STEPS = 48;
const MAX_RANGE = 6000;

export interface TerrainReturn {
  /** Along-track range and metres below the projected hull. Negative means penetration. */
  readonly distance: number;
  readonly clearance: number;
  readonly water: boolean;
}

export interface TerrainRadar {
  readonly bodyId: string;
  readonly time: number;
  readonly approach: TerrainApproach;
  readonly speed: number;
  readonly seconds: number;
  readonly coverage: 'full' | 'limited' | 'unknown' | 'stationary';
  readonly returns: readonly TerrainReturn[];
  readonly closest: TerrainReturn | null;
  readonly impact: { seconds: number; water: boolean } | null;
  readonly braking: boolean;
  readonly stopDistance: number | null;
}

/** Constant inertial course, sampled in the rotating body's frame at each future time.
 * The centre and both hull edges share the same height and liquid queries as contact physics. */
export function scanTerrain(
  world: SystemRuntime,
  sample: SurfaceSample,
  ship: FlightController,
  position: Readonly<Vector3>,
  velocity: Readonly<Vector3>,
  radius: number,
  input?: Readonly<FlightInput>,
  approach = ship.terrainApproach(sample.normal),
  legSeconds?: number,
): TerrainRadar | null {
  const { body, up } = sample;
  if (!body || (ship.flightLocked && legSeconds === undefined) || ship.surface.phase !== 'flying')
    return null;
  const relative = new Vector3().subVectors(velocity, sample.velocity);
  const speed = relative.length();
  const seconds =
    speed < 0.05 ? 0 : Math.min(RADAR_SECONDS, MAX_RANGE / speed, legSeconds ?? Infinity);
  const returns: TerrainReturn[] = [];
  const base = {
    bodyId: body.id,
    time: world.time,
    approach,
    speed,
    seconds,
    returns,
    braking: ship.brakingEffort > 0.01,
  };
  if (!body.terrain || !seconds)
    return {
      ...base,
      coverage: body.terrain ? 'stationary' : 'unknown',
      closest: null,
      impact: null,
      stopDistance: null,
    };

  const span = speed * seconds;
  const steps = Math.min(MAX_STEPS, Math.max(12, Math.ceil(span / 40)));
  const side = new Vector3().crossVectors(relative, up);
  const groundSpeed = side.length();
  if (groundSpeed < 0.05) {
    // Pure sink still needs a footprint. Use a stable tangent, even at the poles.
    side.crossVectors(side.set(0, 1, 0), up);
    if (side.lengthSq() < 1e-8) side.crossVectors(side.set(1, 0, 0), up);
  }
  side.normalize().multiplyScalar(radius);
  const centre = new Vector3(),
    offset = new Vector3(),
    local = new Vector3();
  const inverse = new Quaternion();
  const previousCentre = new Vector3(),
    motion = new Vector3(),
    nearest = new Vector3();
  let closest: TerrainReturn | null = null;
  let impact: TerrainRadar['impact'] = null;
  let coverage: TerrainRadar['coverage'] = seconds < RADAR_SECONDS ? 'limited' : 'full';
  const dt = seconds / steps;
  for (let i = 0; i <= steps; i++) {
    const time = world.time + dt * i;
    world.bodyPositionAt(body, time, centre);
    offset.subVectors(position, centre).addScaledVector(velocity, dt * i);
    bodyRotation(body, time, inverse).invert();
    motion.copy(offset).applyQuaternion(inverse).sub(previousCentre);
    previousCentre.copy(offset).applyQuaternion(inverse);
    let clearance = Infinity,
      water = false;
    for (let lane = -1; lane <= 1; lane++) {
      local.copy(offset).addScaledVector(side, lane).applyQuaternion(inverse);
      const distance = local.length();
      if (!(distance > 0)) {
        clearance = NaN;
        break;
      }
      local.divideScalar(distance);
      const ground = terrainHeight(body, local);
      const liquid = waterLevel(body, local);
      const gap = distance - body.radius - Math.max(ground, liquid) - approach.hull;
      if (!Number.isFinite(gap)) {
        clearance = NaN;
        break;
      }
      if (gap < clearance) {
        nearest.copy(local);
        clearance = gap;
        water = liquid >= ground;
      }
    }
    if (!Number.isFinite(clearance)) {
      coverage = returns.length > 1 ? 'limited' : 'unknown';
      break;
    }
    const point = { distance: speed * dt * i, clearance, water };
    const previous = returns.at(-1);
    returns.push(point);
    if (!closest || clearance < closest.clearance) closest = point;
    if (!impact && previous && clearance <= 0 && clearance < previous.clearance) {
      const closure = (previous.clearance - clearance) / dt;
      if (unsafeSurfaceContact(body, nearest, motion, dt, time, water, approach)) {
        impact = { seconds: (i - 1) * dt + Math.max(0, previous.clearance) / closure, water };
      }
    }
  }
  return {
    ...base,
    seconds: dt * Math.max(0, returns.length - 1),
    coverage,
    closest,
    impact,
    stopDistance: ship.fuelFraction > 0 ? ship.estimateStop(speed, input).distance : null,
  };
}
