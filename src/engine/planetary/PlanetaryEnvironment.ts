import { Quaternion, Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { type PlanetaryFlightConfig, SURFACE_FLIGHT_CONFIG } from './config';
import { bodyRotation, surfaceDirection } from './coordinates';
import { weatherAt } from './environment';
import { waterLevel } from './inlandWater';
import { landingSurface, safeTouchdown } from './landing';
import {
  atmosphericDensity,
  gravityAcceleration,
  maximumTerrainHeight,
  surfaceHeight,
  terrainHeight,
  terrainNormal,
} from './terrain';

const TERRAIN_TRACE_STEPS = 128;
const ADVISORY_TRACE_STEPS = 512;

export interface TerrainApproach {
  readonly hull: number;
  readonly up: Readonly<Vector3>;
  readonly config: Readonly<PlanetaryFlightConfig>;
  readonly cleared: boolean;
}

/** Both inputs are in the rotating body's frame. A gentle water contact is still unsafe. */
export function unsafeSurfaceContact(
  body: CelestialDefinition,
  point: Vector3,
  motion: Readonly<Vector3>,
  seconds: number,
  time: number,
  water: boolean,
  approach?: TerrainApproach,
) {
  const normal = water ? point : terrainNormal(body, point);
  const vertical = motion.dot(normal) / seconds;
  if (vertical >= 0) return false;
  if (water) return true;
  if (!approach) return -vertical > SURFACE_FLIGHT_CONFIG.impactSpeedThreshold;
  if (!approach.cleared || !landingSurface(body.landable, water, point.dot(normal))) return true;
  const drift = Math.sqrt(Math.max(0, motion.lengthSq() / (seconds * seconds) - vertical ** 2));
  const alignment = normal.applyQuaternion(bodyRotation(body, time)).dot(approach.up);
  return !safeTouchdown(approach.config, vertical, drift, alignment);
}

interface TerrainQuery {
  readonly approach?: TerrainApproach | undefined;
  readonly bodyId?: string;
  readonly elapsed?: number;
  /** Omit for unsafe impacts. A clearance query includes gentle contacts, even at zero margin. */
  readonly clearance?: number;
}

export class SurfaceSample {
  body: CelestialDefinition | null = null;
  readonly up = new Vector3(0, 1, 0);
  readonly normal = new Vector3(0, 1, 0);
  readonly local = new Vector3();
  readonly center = new Vector3();
  readonly velocity = new Vector3();
  readonly acceleration = new Vector3();
  readonly wind = new Vector3();
  liquid = false;
  readonly rotation = new Quaternion();
  altitude = Infinity;
  density = 0;
  gravity = 0;
  zoneId: string | null = null;
  zoneDistance = Infinity;
}
/** Lightweight analytical authority. It never builds or inspects rendered terrain patches. */
export class PlanetaryEnvironment {
  readonly world: SystemRuntime;
  private readonly predictedCenter = new Vector3();
  constructor(world: SystemRuntime) {
    this.world = world;
  }
  sample(position: Readonly<Vector3>, out: SurfaceSample, time = this.world.time) {
    out.body = null;
    out.altitude = Infinity;
    out.density = out.gravity = 0;
    out.wind.set(0, 0, 0);
    out.liquid = false;
    out.acceleration.set(0, 0, 0);
    out.zoneId = null;
    out.zoneDistance = Infinity;
    let nearest = Infinity;
    for (const body of this.world.definition.bodies) {
      const center =
        time === this.world.time
          ? this.world.positions.get(body.id)
          : this.world.bodyPositionAt(body, time, this.predictedCenter);
      if (!center) continue;
      const distance = position.distanceTo(center);
      if (!body.gravity) continue;
      const gravity = gravityAcceleration(body, distance);
      if (gravity > 0)
        out.acceleration.addScaledVector(
          new Vector3().subVectors(center, position),
          gravity / Math.max(1, distance),
        );
      if (distance - body.radius >= nearest) continue;
      nearest = distance - body.radius;
      out.body = body;
      out.center.copy(center);
    }
    const body = out.body;
    if (!body) return out;
    out.up.subVectors(position, out.center).normalize();
    bodyRotation(body, time, out.rotation);
    out.local.copy(out.up).applyQuaternion(new Quaternion().copy(out.rotation).invert());
    const ground = terrainHeight(body, out.local);
    const liquid = waterLevel(body, out.local);
    out.altitude = position.distanceTo(out.center) - body.radius - Math.max(ground, liquid);
    out.gravity = out.acceleration.length();
    out.density = atmosphericDensity(body, out.altitude);
    out.liquid = ground <= liquid;
    if (out.density > 0) {
      const weather = weatherAt(body, time, out.local, out.altitude);
      const east = new Vector3(out.local.z, 0, -out.local.x);
      if (east.lengthSq() < 1e-8) east.set(-out.local.y, out.local.x, 0);
      east.normalize();
      const north = new Vector3().crossVectors(out.local, east).normalize();
      out.wind
        .copy(east)
        .multiplyScalar(weather.windEast)
        .addScaledVector(north, weather.windNorth)
        .addScaledVector(out.local, weather.windUp)
        .applyQuaternion(out.rotation)
        .multiplyScalar(Math.min(1, out.density));
    }
    if (body.terrain && !out.liquid && out.altitude < 2000)
      terrainNormal(body, out.local, out.normal).applyQuaternion(out.rotation);
    else out.normal.copy(out.up);
    // Analytical axial velocity. Parent translation does not inherit axial spin.
    const axis = new Vector3(0, 1, 0).applyQuaternion(
      new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
    );
    out.velocity
      .crossVectors(axis, new Vector3().subVectors(position, out.center))
      .multiplyScalar(body.rotation.speed);
    if (body.orbit) {
      const orbit = body.orbit;
      const angle = orbit.phase + (time * Math.PI * 2) / orbit.period;
      const rate = (orbit.radius * Math.PI * 2) / orbit.period;
      out.velocity.add(
        new Vector3(
          -Math.sin(angle) * rate,
          Math.cos(angle) * rate * Math.sin(orbit.inclination),
          Math.cos(angle) * rate * Math.cos(orbit.inclination),
        ),
      );
    }
    for (const zone of body.landingZones ?? []) {
      const distance =
        surfaceDirection(zone.latitude, zone.longitude).distanceTo(out.local) * body.radius;
      if (distance < out.zoneDistance) {
        out.zoneDistance = distance;
        out.zoneId = zone.id;
      }
    }
    return out;
  }
  /** Conservative advancement over a height field with a configured slope bound. */
  trace(start: Readonly<Vector3>, end: Readonly<Vector3>, radius: number, time = this.world.time) {
    return this.traceTerrain(start, end, radius, 0, undefined, time)?.fraction ?? null;
  }

  /** Forecast unsafe contact, or sweep a terrain clearance volume at a future time. */
  forecastImpact(
    start: Readonly<Vector3>,
    end: Readonly<Vector3>,
    seconds: number,
    query?: TerrainQuery,
  ) {
    return this.traceTerrain(
      start,
      end,
      query?.approach?.hull ?? SURFACE_FLIGHT_CONFIG.contactClearance,
      seconds,
      query,
    );
  }

  private traceTerrain(
    start: Readonly<Vector3>,
    end: Readonly<Vector3>,
    radius: number,
    seconds: number,
    query?: TerrainQuery,
    currentTime = this.world.time + (query?.elapsed ?? 0),
  ) {
    let earliest: { fraction: number; body: CelestialDefinition; water?: boolean } | null = null;
    const direction = new Vector3(),
      point = new Vector3(),
      offset = new Vector3(),
      inverse = new Quaternion();
    const clearanceRadius = radius + (query?.clearance ?? 0);
    const impact = seconds > 0 && query?.clearance === undefined;
    const limit = impact ? ADVISORY_TRACE_STEPS : TERRAIN_TRACE_STEPS;
    for (const body of this.world.definition.bodies) {
      if (!body.terrain || (query?.bodyId && body.id !== query.bodyId)) continue;
      const center =
        currentTime !== this.world.time
          ? this.world.bodyPositionAt(body, currentTime, point)
          : this.world.positions.get(body.id);
      if (!center) continue;
      offset.subVectors(start, center);
      if (seconds === 0) direction.subVectors(end, start);
      else {
        // Approximate the path by a chord in the moving terrain's own frame.
        const future = currentTime + seconds;
        this.world.bodyPositionAt(body, future, point);
        direction.subVectors(end, point).applyQuaternion(bodyRotation(body, future).invert());
        offset.applyQuaternion(bodyRotation(body, currentTime, inverse).invert());
        direction.sub(offset);
        inverse.identity();
      }
      const length = direction.length();
      if (!length && query?.clearance === undefined) continue;
      const broad = sweepSphere(
        offset.x,
        offset.y,
        offset.z,
        direction.x,
        direction.y,
        direction.z,
        body.radius + maximumTerrainHeight(body) + clearanceRadius,
      );
      if (broad === null) continue;
      if (seconds === 0) bodyRotation(body, currentTime, inverse).invert();
      const slopeBound =
        1 + (6 * body.terrain.relief * body.terrain.frequency * body.terrain.octaves) / body.radius;
      let t = broad;
      // For the advisory, distribute the sample budget across just the chord
      // inside the broad sphere. Only an observed contact can trigger a cue.
      const exit =
        impact && length
          ? Math.min(1, (-2 * offset.dot(direction)) / direction.lengthSq() - broad)
          : 1;
      let minimumStep = 1e-8;
      let iteration = 0;
      for (; iteration < limit && t <= (earliest?.fraction ?? 1); iteration++) {
        point.copy(offset).addScaledVector(direction, t);
        const distance = point.length();
        point.divideScalar(distance || 1).applyQuaternion(inverse);
        const clearance = distance - body.radius - surfaceHeight(body, point) - clearanceRadius;
        if (clearance <= 0.002) {
          if (impact) {
            const water = terrainHeight(body, point) <= waterLevel(body, point);
            if (
              !unsafeSurfaceContact(
                body,
                point,
                direction,
                seconds,
                currentTime + t * seconds,
                water,
                query?.approach,
              )
            )
              break;
            earliest = { fraction: t, body, water };
          } else earliest = { fraction: t, body };
          break;
        }
        if (impact && iteration + 1 === TERRAIN_TRACE_STEPS)
          minimumStep = Math.max(minimumStep, (exit - t) / (limit - TERRAIN_TRACE_STEPS));
        t += Math.max(minimumStep, clearance / (length * slopeBound));
      }
      // A nearly tangent sweep may exhaust the work budget. Hold at the last safe point.
      if (
        (seconds === 0 || query?.elapsed !== undefined) &&
        !impact &&
        iteration === limit &&
        t <= (earliest?.fraction ?? 1)
      )
        earliest = { fraction: t, body };
    }
    return earliest;
  }
}
