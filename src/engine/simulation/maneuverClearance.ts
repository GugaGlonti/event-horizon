import { Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import type { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { maximumTerrainHeight } from '@/engine/planetary/terrain';
import { stationExtent, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import type { CollisionContact } from './collisionForecast';

export const MAX_MANEUVER_CLEARANCE = 256;

export interface ManeuverPoint {
  readonly position: Readonly<Vector3>;
  readonly seconds: number;
}

interface Obstruction {
  readonly name: string;
  readonly seconds: number;
}

export interface PathClearance {
  readonly clearance: number;
  readonly obstruction: Obstruction | null;
}

interface MovingVolume {
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly name: string;
  readonly radius: number;
}

interface GeometryBounds extends MovingVolume {
  readonly id: string;
  readonly kind: 'terrain' | 'station';
}

interface GeometrySegment {
  readonly bounds: GeometryBounds;
  readonly start: ManeuverPoint;
  readonly end: ManeuverPoint;
}

/** Use one contact read across all paths. Positions and velocities stay in logical coordinates. */
export class ManeuverClearance {
  private readonly environment: PlanetaryEnvironment;
  private readonly hullRadius: number;
  private readonly spheres: MovingVolume[] = [];
  private readonly geometry: GeometryBounds[] = [];
  private readonly relative = new Vector3();
  private readonly motion = new Vector3();
  private readonly closest = new Vector3();

  constructor(
    environment: PlanetaryEnvironment,
    hullRadius: number,
    contacts: readonly CollisionContact[],
    horizon: number,
  ) {
    this.environment = environment;
    this.hullRadius = hullRadius;
    for (const contact of contacts) {
      this.spheres.push({
        name: contact.name,
        radius: contact.radius + hullRadius,
        position: contact.position,
        velocity: contact.velocity,
      });
    }
    const { world } = environment;
    for (const body of world.definition.bodies) {
      const position = world.positions.get(body.id);
      if (!position) continue;
      const velocity = world
        .bodyPositionAt(body, world.time + horizon, new Vector3())
        .sub(position)
        .divideScalar(horizon);
      if (body.terrain) {
        this.geometry.push({
          id: body.id,
          kind: 'terrain',
          name: `${body.name} surface`,
          position,
          velocity,
          radius: body.radius + maximumTerrainHeight(body) + SURFACE_FLIGHT_CONFIG.contactClearance,
        });
      } else
        this.spheres.push({
          name: body.name,
          radius: body.radius + hullRadius,
          position,
          velocity,
        });
    }
    for (const station of world.definition.stations ?? []) {
      const pose = stationPose(world, station);
      this.geometry.push({
        id: station.id,
        kind: 'station',
        name: station.name,
        position: pose.position,
        velocity: pose.velocity,
        radius: stationExtent(station) + hullRadius,
      });
    }
  }

  private distance(start: ManeuverPoint, end: ManeuverPoint, volume: MovingVolume) {
    this.relative
      .subVectors(start.position, volume.position)
      .addScaledVector(volume.velocity, -start.seconds);
    this.motion
      .subVectors(end.position, start.position)
      .addScaledVector(volume.velocity, start.seconds - end.seconds);
    const squared = this.motion.lengthSq();
    const t = squared > 0 ? Math.max(0, Math.min(1, -this.relative.dot(this.motion) / squared)) : 0;
    return this.closest.copy(this.relative).addScaledVector(this.motion, t).length();
  }

  private trace(segment: GeometrySegment, clearance: number) {
    const { bounds, start, end } = segment;
    const seconds = end.seconds - start.seconds;
    if (bounds.kind === 'terrain')
      return this.environment.forecastImpact(start.position, end.position, seconds, {
        bodyId: bounds.id,
        clearance,
        elapsed: start.seconds,
      });
    return traceStation(
      this.environment.world,
      start.position,
      end.position,
      this.hullRadius + clearance,
      seconds,
      'start',
      { stationId: bounds.id, elapsed: start.seconds },
    );
  }

  scan(path: readonly ManeuverPoint[]): PathClearance {
    let clearance = MAX_MANEUVER_CLEARANCE;
    let obstruction: Obstruction | null = null;
    const nearby: GeometrySegment[] = [];
    for (let index = 1; index < path.length; index++) {
      const start = path[index - 1];
      const end = path[index];
      if (!start || !end) continue;
      for (const volume of this.spheres) {
        const margin = this.distance(start, end, volume) - volume.radius;
        clearance = Math.min(clearance, margin);
        if (margin > 0 || (obstruction && obstruction.seconds <= start.seconds)) continue;
        const { relative, motion } = this;
        const fraction = sweepSphere(
          relative.x,
          relative.y,
          relative.z,
          motion.x,
          motion.y,
          motion.z,
          volume.radius,
        );
        if (fraction === null) continue;
        const seconds = start.seconds + fraction * (end.seconds - start.seconds);
        if (!obstruction || seconds < obstruction.seconds)
          obstruction = { name: volume.name, seconds };
      }
      for (const bounds of this.geometry) {
        // The extra margin also covers the small orbital chord error over the preview.
        if (this.distance(start, end, bounds) > bounds.radius + MAX_MANEUVER_CLEARANCE + 8)
          continue;
        const segment = { bounds, start, end };
        nearby.push(segment);
        if (obstruction && obstruction.seconds <= start.seconds) continue;
        const hit = this.trace(segment, 0);
        if (!hit) continue;
        const seconds = start.seconds + hit.fraction * (end.seconds - start.seconds);
        if (!obstruction || seconds < obstruction.seconds)
          obstruction = { name: bounds.name, seconds };
      }
    }
    if (obstruction) return { clearance: Math.min(0, clearance), obstruction };

    // Find a whole-metre lower estimate for non-spherical clearance using the same volume sweeps.
    let low = 0;
    let high = Math.max(0, Math.floor(clearance));
    if (!nearby.some((segment) => this.trace(segment, high))) low = high;
    while (low < high) {
      const padding = Math.ceil((low + high) / 2);
      if (nearby.some((segment) => this.trace(segment, padding))) high = padding - 1;
      else low = padding;
    }
    return { clearance: low, obstruction };
  }
}
