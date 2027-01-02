import { Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import type {
  PlanetaryEnvironment,
  TerrainApproach,
} from '@/engine/planetary/PlanetaryEnvironment';
import { traceStation } from '@/engine/stations/stationGeometry';
import type { TerrainRadar } from './terrainRadar';

export const COLLISION_WARNING_SECONDS = 8;
export const COLLISION_IMMINENT_SECONDS = 3;
export const MAX_COLLISION_TRAFFIC = 2;
const MAX_PASS_CLEARANCE = 160;
const EVASION_CLEARANCE_M = 12;

export interface CollisionHazard {
  readonly surface?: 'terrain' | 'water' | undefined;
  readonly kind: CollisionContact['kind'] | 'body' | 'terrain' | 'station';
  readonly id: string;
  readonly name: string;
}

export function sameHazard(
  a: CollisionHazard | null | undefined,
  b: CollisionHazard | null | undefined,
) {
  return a?.kind === b?.kind && a?.id === b?.id && a?.surface === b?.surface;
}

export interface CollisionWarning {
  readonly bodyId?: string;
  readonly name: string;
  readonly seconds: number;
  readonly critical?: true;
  /** Remaining coast time before a fitted straight stop would reach the hazard. */
  readonly recovery?: {
    readonly distance: number;
    readonly stopDistance: number | null;
    readonly brakeIn: number | null;
  };
}

export function collisionSeverity(warning: CollisionWarning) {
  if (warning.critical) return 'critical';
  return warning.seconds <= COLLISION_IMMINENT_SECONDS ? 'imminent' : 'caution';
}

export interface CollisionContact {
  readonly id: string;
  readonly kind: 'ship' | 'asteroid';
  readonly name: string;
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly radius: number;
}

export interface CollisionPass {
  readonly id: string;
  readonly name: string;
  readonly seconds: number;
  readonly clearance: number;
}

export interface CollisionForecast {
  readonly end: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly warning: CollisionWarning | null;
  /** The first impact, or that same hazard while the projected pass remains close. */
  readonly hazard: CollisionHazard | null;
  readonly encounterSeconds: number | null;
  readonly traffic: readonly CollisionPass[];
}

export type TerrainProfile = Pick<
  TerrainRadar,
  'bodyId' | 'speed' | 'coverage' | 'returns' | 'closest' | 'stopDistance' | 'braking'
> & {
  readonly impact: { distance: number; water: boolean } | null;
};

/** Draw the selected encounter on the profile. A nearer ship supersedes a later ridge. */
export function terrainProfile(
  scan: TerrainRadar | null,
  forecast: CollisionForecast,
): TerrainProfile | null {
  if (!scan) return null;
  const { bodyId, speed, coverage, returns, closest, braking, stopDistance } = scan;
  const { hazard, warning } = forecast;
  const distance = warning?.recovery?.distance;
  const impact =
    hazard && distance !== undefined ? { distance, water: hazard.surface === 'water' } : null;
  return { bodyId, speed, coverage, returns, closest, braking, stopDistance, impact };
}

/** Project current motion in logical coordinates. This query does not advance physics. */
export function forecastCollision(
  position: Readonly<Vector3>,
  velocity: Readonly<Vector3>,
  radius: number,
  environment: PlanetaryEnvironment,
  contacts: Iterable<CollisionContact>,
  trackedHazard?: CollisionHazard | null,
  radar?: TerrainRadar | null,
  fitted?: TerrainApproach,
  legSeconds = Infinity,
): CollisionForecast {
  const horizon = Math.min(legSeconds, COLLISION_WARNING_SECONDS);
  const end = new Vector3().copy(position).addScaledVector(velocity, horizon);
  const relative = new Vector3();
  const motion = new Vector3();
  const passes: CollisionPass[] = [];
  const first: { seconds: number; hazard: CollisionHazard | null } = {
    seconds: Infinity,
    hazard: null,
  };
  let closePass: number | null = null;
  const sphereFraction = (combinedRadius: number) =>
    sweepSphere(relative.x, relative.y, relative.z, motion.x, motion.y, motion.z, combinedRadius);
  const considerImpact = (
    seconds: number,
    kind: CollisionHazard['kind'],
    id: string,
    name: string,
    surface?: CollisionHazard['surface'],
  ) => {
    if (seconds <= legSeconds && seconds < first.seconds) {
      first.seconds = seconds;
      first.hazard = { kind, id, name, surface };
    }
  };
  const checkSphere = (
    kind: CollisionHazard['kind'],
    id: string,
    name: string,
    contactRadius: number,
  ) => {
    const combinedRadius = radius + contactRadius;
    const fraction = sphereFraction(combinedRadius);
    if (trackedHazard?.kind === kind && trackedHazard.id === id)
      closePass = sphereFraction(combinedRadius + EVASION_CLEARANCE_M);
    if (fraction === null || relative.dot(motion) + fraction * motion.lengthSq() >= -1e-8)
      return false;
    considerImpact(fraction * horizon, kind, id, name);
    return true;
  };

  for (const contact of contacts) {
    relative.subVectors(position, contact.position);
    motion.subVectors(velocity, contact.velocity).multiplyScalar(horizon);
    if (
      checkSphere(contact.kind, contact.id, contact.name, contact.radius) ||
      contact.kind !== 'ship'
    )
      continue;
    const motionSquared = motion.lengthSq();
    if (motionSquared <= 1e-12) continue;
    const closest = -relative.dot(motion) / motionSquared;
    if (closest <= 0 || closest > 1) continue;
    const clearance = relative.addScaledVector(motion, closest).length() - radius - contact.radius;
    if (clearance <= 0 || clearance > MAX_PASS_CLEARANCE) continue;
    const seconds = closest * horizon;
    passes.push({
      id: contact.id,
      name: contact.name,
      seconds,
      clearance,
    });
  }

  const { world } = environment;
  const future = new Vector3();
  for (const body of world.definition.bodies) {
    const center = world.positions.get(body.id);
    if (body.terrain || !center) continue;
    world.bodyPositionAt(body, world.time + horizon, future);
    relative.subVectors(position, center);
    motion.subVectors(end, future).sub(relative);
    checkSphere('body', body.id, body.name, body.radius);
  }

  // The profile publishes at 10 Hz. Keep the finer centre sweep at collision cadence.
  const age = radar ? world.time - radar.time : Infinity;
  const scan = age >= 0 && age <= 0.15 ? radar : null;
  const approach = fitted ?? scan?.approach;
  const terrain = environment.forecastImpact(position, end, horizon, { approach });
  if (terrain) {
    const surface = terrain.water ? 'water' : 'terrain';
    const label = approach || terrain.water ? surface : 'surface';
    considerImpact(
      terrain.fraction * horizon,
      'terrain',
      terrain.body.id,
      `${terrain.body.name} ${label}`,
      surface,
    );
  }

  if (scan?.impact) {
    const body = world.definition.bodies.find((b) => b.id === scan.bodyId);
    if (body)
      considerImpact(
        Math.max(0, scan.impact.seconds - age),
        'terrain',
        body.id,
        `${body.name} ${scan.impact.water ? 'water' : 'terrain'}`,
        scan.impact.water ? 'water' : 'terrain',
      );
  }

  // Extend solid geometry to the end of the visible terrain profile. Traffic retains its own horizon.
  const stationSeconds = scan
    ? Math.min(legSeconds, Math.max(horizon, scan.seconds - age))
    : horizon;
  const stationEnd =
    stationSeconds === horizon
      ? end
      : new Vector3().copy(position).addScaledVector(velocity, stationSeconds);
  const station = traceStation(world, position, stationEnd, radius, stationSeconds, 'start');
  if (station) {
    const name =
      world.definition.stations?.find(({ id }) => id === station.stationId)?.name ?? 'Facility';
    considerImpact(station.fraction * stationSeconds, 'station', station.stationId, name);
  }
  const { seconds } = first;
  const recovery =
    scan &&
    scan.seconds > 0 &&
    (first.hazard?.kind === 'station' ||
      (first.hazard?.kind === 'terrain' && scan.bodyId === first.hazard.id))
      ? {
          distance: seconds * scan.speed,
          stopDistance: scan.stopDistance,
          brakeIn: scan.stopDistance === null ? null : seconds - scan.stopDistance / scan.speed,
        }
      : null;
  const warning = first.hazard
    ? {
        name: first.hazard.name,
        seconds,
        ...(recovery && { recovery }),
        ...((first.hazard.kind === 'body' || first.hazard.kind === 'terrain') && {
          bodyId: first.hazard.id,
        }),
      }
    : null;
  if (!warning && trackedHazard?.kind === 'terrain') {
    closePass =
      environment.forecastImpact(position, end, horizon, {
        bodyId: trackedHazard.id,
        approach,
        clearance: EVASION_CLEARANCE_M,
      })?.fraction ?? null;
  } else if (!warning && trackedHazard?.kind === 'station') {
    closePass =
      traceStation(world, position, end, radius + EVASION_CLEARANCE_M, horizon, 'start', {
        stationId: trackedHazard.id,
      })?.fraction ?? null;
  }
  return {
    end: warning ? end.copy(position).addScaledVector(velocity, warning.seconds) : end,
    velocity: new Vector3().copy(velocity),
    warning,
    hazard: first.hazard ?? (closePass !== null ? (trackedHazard ?? null) : null),
    encounterSeconds: warning?.seconds ?? (closePass === null ? null : closePass * horizon),
    traffic: passes
      .filter(({ seconds }) => seconds < (warning?.seconds ?? Infinity))
      .sort(
        (a, b) => a.clearance - b.clearance || a.seconds - b.seconds || a.id.localeCompare(b.id),
      )
      .slice(0, MAX_COLLISION_TRAFFIC),
  };
}
