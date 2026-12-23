import { Quaternion, Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import { traceStation } from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { SURFACE_FLIGHT_CONFIG } from './config';
import { bodyRotation, surfaceDirection } from './coordinates';
import { weatherAt } from './environment';
import {
  atmosphericDensity,
  gravityAcceleration,
  maximumTerrainHeight,
  surfaceHeight,
  terrainHeight,
  terrainNormal,
} from './terrain';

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
  transitClearance = Infinity;
}
/** Lightweight analytical authority. It never builds or inspects rendered terrain patches. */
export class PlanetaryEnvironment {
  readonly world: SystemRuntime;
  private readonly lookahead = new Vector3();
  constructor(world: SystemRuntime) {
    this.world = world;
  }
  /** A bounded forward sweep sees ridges and facilities before the speed envelope commits. */
  flightClearance(position: Readonly<Vector3>, direction: Readonly<Vector3>, distance: number) {
    this.lookahead.copy(position).addScaledVector(direction, distance);
    const terrain = this.trace(position, this.lookahead, 10);
    const station = traceStation(this.world, position, this.lookahead, 25);
    return Math.min(terrain ?? 1, station?.fraction ?? 1) * distance;
  }
  sample(position: Readonly<Vector3>, out: SurfaceSample) {
    out.body = null;
    out.altitude = Infinity;
    out.density = out.gravity = 0;
    out.wind.set(0, 0, 0);
    out.liquid = false;
    out.acceleration.set(0, 0, 0);
    out.zoneId = null;
    out.zoneDistance = Infinity;
    out.transitClearance = Infinity;
    for (const station of this.world.definition.stations ?? []) {
      const center = this.world.positions.get(station.id);
      if (center)
        out.transitClearance = Math.min(out.transitClearance, position.distanceTo(center) - 2000);
    }
    let nearest = Infinity;
    for (const body of this.world.definition.bodies) {
      if (!body.gravity) continue;
      const center = this.world.positions.get(body.id);
      if (!center) continue;
      const distance = position.distanceTo(center);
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
    bodyRotation(body, this.world.time, out.rotation);
    out.local.copy(out.up).applyQuaternion(new Quaternion().copy(out.rotation).invert());
    out.altitude = position.distanceTo(out.center) - body.radius - surfaceHeight(body, out.local);
    out.gravity = out.acceleration.length();
    out.density = atmosphericDensity(body, out.altitude);
    out.liquid = Boolean(body.ocean && terrainHeight(body, out.local) <= body.ocean.level);
    if (out.density > 0) {
      const weather = weatherAt(body, this.world.time, out.local);
      const east = new Vector3().crossVectors(new Vector3(0, 1, 0), out.local).normalize();
      const north = new Vector3().crossVectors(out.local, east).normalize();
      out.wind
        .copy(east)
        .multiplyScalar(weather.windEast)
        .addScaledVector(north, weather.windNorth)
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
      const angle = orbit.phase + (this.world.time * Math.PI * 2) / orbit.period;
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
  trace(start: Readonly<Vector3>, end: Readonly<Vector3>, radius: number) {
    return this.traceTerrain(start, end, radius, 0)?.fraction ?? null;
  }

  /** Forecast an unsafe contact along a straight world-space path. */
  forecastImpact(start: Readonly<Vector3>, end: Readonly<Vector3>, seconds: number) {
    return this.traceTerrain(start, end, SURFACE_FLIGHT_CONFIG.contactClearance, seconds);
  }

  private traceTerrain(
    start: Readonly<Vector3>,
    end: Readonly<Vector3>,
    radius: number,
    seconds: number,
  ) {
    let earliest: { fraction: number; body: CelestialDefinition } | null = null;
    const direction = new Vector3(),
      point = new Vector3(),
      offset = new Vector3(),
      inverse = new Quaternion();
    for (const body of this.world.definition.bodies) {
      if (!body.terrain) continue;
      const center = this.world.positions.get(body.id);
      if (!center) continue;
      offset.subVectors(start, center);
      if (seconds === 0) direction.subVectors(end, start);
      else {
        // Approximate the path by a chord in the moving terrain's own frame.
        const future = this.world.time + seconds;
        this.world.bodyPositionAt(body, future, point);
        direction.subVectors(end, point).applyQuaternion(bodyRotation(body, future).invert());
        offset.applyQuaternion(bodyRotation(body, this.world.time, inverse).invert());
        direction.sub(offset);
        inverse.identity();
      }
      const length = direction.length();
      if (!length) continue;
      const broad = sweepSphere(
        offset.x,
        offset.y,
        offset.z,
        direction.x,
        direction.y,
        direction.z,
        body.radius + maximumTerrainHeight(body) + radius,
      );
      if (broad === null) continue;
      if (seconds === 0) bodyRotation(body, this.world.time, inverse).invert();
      const slopeBound =
        1 + (6 * body.terrain.relief * body.terrain.frequency * body.terrain.octaves) / body.radius;
      let t = broad;
      let iteration = 0;
      for (; iteration < 128 && t <= (earliest?.fraction ?? 1); iteration++) {
        point.copy(offset).addScaledVector(direction, t);
        const distance = point.length();
        point.divideScalar(distance || 1).applyQuaternion(inverse);
        const clearance = distance - body.radius - surfaceHeight(body, point) - radius;
        if (clearance <= 0.002) {
          if (seconds > 0) {
            const liquid = body.ocean && terrainHeight(body, point) <= body.ocean.level;
            const normal = liquid ? point : terrainNormal(body, point);
            if (-direction.dot(normal) <= SURFACE_FLIGHT_CONFIG.impactSpeedThreshold * seconds)
              break;
          }
          earliest = { fraction: t, body };
          break;
        }
        t += Math.max(1e-8, clearance / (length * slopeBound));
      }
      // A nearly tangent sweep may exhaust the work budget. Hold at the last safe point.
      if (seconds === 0 && iteration === 128 && t <= (earliest?.fraction ?? 1))
        earliest = { fraction: t, body };
    }
    return earliest;
  }
}
