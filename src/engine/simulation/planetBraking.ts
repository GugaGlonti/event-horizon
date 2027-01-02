import { Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { bodyRotation } from '@/engine/planetary/coordinates';
import type {
  PlanetaryEnvironment,
  TerrainApproach,
} from '@/engine/planetary/PlanetaryEnvironment';
import { maximumTerrainHeight, surfaceHeight } from '@/engine/planetary/terrain';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { COLLISION_WARNING_SECONDS, type CollisionWarning } from './collisionForecast';

export interface PlanetBraking {
  readonly bodyId: string;
  readonly name: string;
  readonly surfaceDistance: number;
  readonly stopDistance: number;
  /** Along the current velocity vector, independent of radial altitude. */
  readonly contactDistance: number | null;
  readonly contactSeconds: number | null;
  readonly path: 'stationary' | 'receding' | 'flyby' | 'approach';
  /** Coasting time remaining before a straight stop would reach contact. */
  readonly brakeIn: number | null;
}

function contactTime(
  environment: PlanetaryEnvironment,
  body: CelestialDefinition,
  position: Readonly<Vector3>,
  velocity: Readonly<Vector3>,
  offset: Vector3,
  radius: number,
  approach?: TerrainApproach,
) {
  // The catalogue's planets have fixed centres. Reject a miss before rotating terrain
  // into the trace, and skip the potentially very long empty part of the ray.
  const closest = -offset.dot(velocity) / velocity.lengthSq();
  const motion = velocity.clone().multiplyScalar(closest);
  function entry(r: number) {
    const t = sweepSphere(offset.x, offset.y, offset.z, motion.x, motion.y, motion.z, r);
    return t === null ? null : t * closest;
  }
  if (!body.terrain) return entry(body.radius + radius);
  const surface = body.radius + (approach?.hull ?? SURFACE_FLIGHT_CONFIG.contactClearance);
  const outer = entry(surface + maximumTerrainHeight(body));
  if (outer === null) return null;

  // Short moving-frame chords avoid sweeping through the planet on a slow pass.
  // Beyond the stopping horizon use the reference sphere for a distant ETA.
  const start = position.clone().addScaledVector(velocity, outer);
  const end = new Vector3();
  let elapsed = outer;
  for (let i = 0; i < 5; i++) {
    const dt = COLLISION_WARNING_SECONDS;
    end.copy(start).addScaledVector(velocity, dt);
    const hit = environment.forecastImpact(start, end, dt, {
      bodyId: body.id,
      approach,
      elapsed,
    });
    if (hit) return elapsed + dt * hit.fraction;
    elapsed += dt;
    if (elapsed >= closest) return null;
    start.copy(end);
  }
  const estimate = entry(surface);
  return estimate !== null && estimate > elapsed ? estimate : null;
}

/** Manual, constant-course advisory. Never writes a command or advances the world. */
export function planetBraking(
  environment: PlanetaryEnvironment,
  targetId: string | null,
  position: Readonly<Vector3>,
  velocity: Readonly<Vector3>,
  radius: number,
  stopDistance: number,
  approach?: TerrainApproach,
  warning?: CollisionWarning | null,
): PlanetBraking | null {
  const { world } = environment;
  const body = world.definition.bodies.find((candidate) => candidate.id === targetId);
  if (!body || (body.kind !== 'rocky' && body.kind !== 'gas-giant') || body.orbit) return null;
  const center = world.positions.get(body.id);
  if (!center) return null;
  const offset = new Vector3().subVectors(position, center);
  const height = body.terrain
    ? surfaceHeight(
        body,
        offset.clone().normalize().applyQuaternion(bodyRotation(body, world.time).invert()),
      )
    : 0;
  const result = {
    bodyId: body.id,
    name: body.name,
    surfaceDistance: Math.max(0, offset.length() - body.radius - height),
    stopDistance,
    contactDistance: null,
    contactSeconds: null,
    brakeIn: null,
  };
  const speed = velocity.length();
  // The navigation plot may look farther ahead, but never override a local encounter.
  if (warning) {
    if (warning.bodyId !== body.id) return null;
    const recovery = warning.recovery;
    return {
      ...result,
      path: 'approach',
      stopDistance: recovery?.stopDistance ?? stopDistance,
      contactSeconds: warning.seconds,
      contactDistance: recovery?.distance ?? warning.seconds * speed,
      brakeIn: recovery
        ? recovery.brakeIn
        : speed > 0
          ? warning.seconds - stopDistance / speed
          : null,
    };
  }
  if (speed <= SURFACE_FLIGHT_CONFIG.impactSpeedThreshold) return { ...result, path: 'stationary' };
  if (offset.dot(velocity) >= 0) return { ...result, path: 'receding' };
  const seconds = contactTime(environment, body, position, velocity, offset, radius, approach);
  if (seconds === null) return { ...result, path: 'flyby' };
  return {
    ...result,
    path: 'approach',
    contactSeconds: seconds,
    contactDistance: seconds * speed,
    brakeIn: seconds - stopDistance / speed,
  };
}
