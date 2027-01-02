import { MathUtils, Quaternion, Vector3, type VectorLike } from '@/engine/math/linear';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { descentEta, descentSpeedLimit } from './approach';
import { SURFACE_FLIGHT_CONFIG, WIND_CONFIG } from './config';
import { tangentFrame } from './coordinates';
import { daylightAt, restrictedAirspace, weatherAt } from './environment';
import { landingSurface, safeTouchdown } from './landing';
import { SurfaceSample } from './PlanetaryEnvironment';
import { localSeason } from './seasons';
import { freshSnowAt, snowClimate } from './snow';
import { atmosphericDensity } from './terrain';

const SURFACE_APPROACH_ALTITUDE = 3_000;
const BRAKE_WARNING_SPEED_MARGIN = 8;
const BRAKE_WARNING_DISTANCE_MARGIN = 5;

export function skyAt(
  world: SystemRuntime,
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  altitude = 0,
) {
  return {
    weather: weatherAt(body, world.time, local, altitude),
    season: localSeason(body, world.time, local.y),
    solarElevation:
      Math.asin(MathUtils.clamp(daylightAt(world, body, local), -1, 1)) * MathUtils.RAD2DEG,
  };
}

/** Wind points downwind on the pilot's compass. Positive crosswind pushes to the right. */
export function flightWind(sample: SurfaceSample, forward: VectorLike, inbound?: VectorLike) {
  if (sample.density <= 0) return null;
  const right = new Vector3().crossVectors(forward, sample.up).normalize();
  const ahead = new Vector3().crossVectors(sample.up, right);
  const laneRight = inbound && new Vector3().crossVectors(inbound, sample.up);
  const approach = !!laneRight && laneRight.lengthSq() > 1e-6;
  const wind = sample.wind;
  const lateral = wind.dot(right);
  const along = wind.dot(ahead);
  return {
    speed: Math.hypot(lateral, along),
    angle: Math.atan2(lateral, along) * MathUtils.RAD2DEG,
    cross: wind.dot(approach ? laneRight.normalize() : right),
    approach,
  };
}

/** Horizontal vector change through the layer immediately below the ship.
 * During the flare keep the bottom of the layer at the ground. Only sampled at HUD cadence. */
export function approachShear(
  body: CelestialDefinition,
  time: number,
  local: Readonly<Vector3>,
  altitude: number,
) {
  const { shearDepth, warningCeiling } = WIND_CONFIG;
  if (!body.landable || !body.atmosphere || altitude > warningCeiling) return 0;
  const low = Math.max(0, altitude - shearDepth);
  const high = low + shearDepth;
  const a = weatherAt(body, time, local, low);
  const b = weatherAt(body, time, local, high);
  const lower = Math.min(1, atmosphericDensity(body, low));
  const upper = Math.min(1, atmosphericDensity(body, high));
  return Math.hypot(
    b.windEast * upper - a.windEast * lower,
    b.windNorth * upper - a.windNorth * lower,
  );
}

export function planetaryTelemetry(
  controller: FlightController,
  sample = new SurfaceSample(),
  inbound?: VectorLike,
) {
  const surface = SURFACE_FLIGHT_CONFIG;
  const position = new Vector3(),
    orientation = new Quaternion();
  controller.copyTransform(position, orientation);
  controller.environment?.sample(position, sample);
  const velocity = controller.copyVelocity(new Vector3()).sub(sample.velocity);
  const vertical = velocity.dot(sample.up);
  const ground = velocity.clone().addScaledVector(sample.up, -vertical).length();
  const normalSpeed = velocity.dot(sample.normal);
  const contactVertical = Math.abs(normalSpeed);
  const contactGround = velocity.clone().addScaledVector(sample.normal, -normalSpeed).length();
  const clearance = Math.max(0, sample.altitude - controller.terrainClearance(sample.normal)),
    downSpeed = Math.max(0, -vertical);
  const descentLimit = descentSpeedLimit(clearance, controller.planetaryConfig);
  const brakingDistance = downSpeed ** 2 / (2 * controller.planetaryConfig.descentBraking);
  const forward = new Vector3(0, 0, -1).applyQuaternion(orientation);
  // At vertical pitch use the wing axis to keep heading and wind direction well-defined.
  if (Math.abs(forward.dot(sample.up)) > 1 - 1e-8) {
    const right = new Vector3(1, 0, 0).applyQuaternion(orientation);
    forward.crossVectors(sample.up, right).normalize();
  }
  const wind = flightWind(sample, forward, inbound);
  // Use the body's north pole, including axial tilt, just like surface navigation.
  const localForward = forward.applyQuaternion(
    sample.body
      ? sample.rotation.clone().multiply(tangentFrame(sample.local)).invert()
      : tangentFrame(sample.up).invert(),
  );
  const zone = sample.body?.landingZones?.find((p) => p.id === sample.zoneId);
  const restricted = sample.body && restrictedAirspace(sample.body, sample.local, sample.altitude);
  const inverse = orientation.invert();
  const normalInShip = sample.normal.clone().applyQuaternion(inverse);
  const radial = sample.up.clone().applyQuaternion(inverse);
  const alignment = normalInShip.y;
  const landingCorrection =
    sample.body?.landable && !sample.liquid && alignment < surface.minLandingAlignment
      ? {
          roll: Math.atan2(normalInShip.x, normalInShip.y) * MathUtils.RAD2DEG,
          pitch:
            Math.atan2(normalInShip.z, Math.hypot(normalInShip.x, normalInShip.y)) *
            MathUtils.RAD2DEG,
        }
      : null;
  const slopeAlignment = sample.normal.dot(sample.up);
  const safe = Boolean(
    landingSurface(sample.body?.landable, sample.liquid, slopeAlignment) &&
      controller.landingClearance &&
      safeTouchdown(controller.planetaryConfig, contactVertical, contactGround, alignment),
  );
  return {
    ...(sample.body && controller.environment
      ? skyAt(controller.environment.world, sample.body, sample.local, sample.altitude)
      : { weather: null, solarElevation: null, season: null }),
    freshSnowCm:
      sample.body &&
      controller.environment &&
      !sample.liquid &&
      sample.altitude < 2000 &&
      snowClimate(sample.body)
        ? freshSnowAt(
            sample.body,
            controller.environment.world.time,
            sample.local,
            sample.normal.clone().applyQuaternion(sample.rotation.clone().invert()),
          )
        : null,
    restricted: restricted ?? null,
    bodyId: sample.body?.id ?? null,
    landingAvailable: sample.body?.landable ?? false,
    bodyName: sample.body?.name ?? '',
    altitude: sample.altitude,
    referenceAltitude: sample.body
      ? position.distanceTo(sample.center) - sample.body.radius
      : Infinity,
    clearance,
    density: sample.density,
    airVelocity: {
      x: sample.velocity.x + sample.wind.x,
      y: sample.velocity.y + sample.wind.y,
      z: sample.velocity.z + sample.wind.z,
    },
    gravity: sample.gravity,
    verticalSpeed: vertical,
    // Bank is relative to the radial horizon. At vertical pitch roll is undefined.
    bank:
      Math.hypot(radial.x, radial.y) > 1e-4
        ? Math.atan2(radial.x, radial.y) * MathUtils.RAD2DEG
        : 0,
    descentLimit,
    brakingDistance,
    brakeNow:
      downSpeed > descentLimit + BRAKE_WARNING_SPEED_MARGIN ||
      brakingDistance > clearance + BRAKE_WARNING_DISTANCE_MARGIN,
    descentEta:
      controller.travelMode === 'surface'
        ? descentEta(clearance, downSpeed, controller.planetaryConfig)
        : null,
    approachStage:
      clearance < controller.planetaryConfig.descentFinalAltitude
        ? 'FINAL APPROACH'
        : clearance < SURFACE_APPROACH_ALTITUDE
          ? 'SURFACE APPROACH'
          : clearance < (sample.body?.atmosphere?.height ?? 0)
            ? 'ATMOSPHERIC ENTRY'
            : 'ORBITAL APPROACH',
    groundSpeed: ground,
    groundVelocity: { x: velocity.x, y: velocity.y, z: velocity.z },
    wind,
    windShear:
      wind && sample.body && controller.environment && controller.surface.phase === 'flying'
        ? approachShear(
            sample.body,
            controller.environment.world.time,
            sample.local,
            sample.altitude,
          )
        : 0,
    heading: (Math.atan2(-localForward.x, -localForward.z) * MathUtils.RAD2DEG + 360) % 360,
    phase: controller.surface.phase,
    flightMode: controller.flightMode,
    travelMode: controller.travelMode,
    zoneId: zone?.id ?? null,
    zoneName: zone?.name ?? '',
    zoneDistance: Math.hypot(sample.zoneDistance, sample.altitude),
    zoneGroundDistance: sample.zoneDistance,
    safe,
    landingCorrection,
    guidance: !sample.body?.landable
      ? 'Surface unavailable'
      : sample.liquid
        ? 'Ocean surface / select dry land or a spaceport'
        : !controller.landingClearance
          ? 'Touchdown area obstructed'
          : contactGround > controller.planetaryConfig.landingGroundSpeed
            ? 'Reduce ground speed'
            : contactVertical > controller.planetaryConfig.landingVerticalSpeed
              ? normalSpeed > 0
                ? 'Moving away from ground'
                : 'Reduce descent rate'
              : alignment < surface.minLandingAlignment
                ? 'Level with horizon'
                : slopeAlignment < surface.minLandingSlopeAlignment
                  ? 'Terrain too steep'
                  : 'Landing envelope safe',
  };
}
export type PlanetaryReadout = ReturnType<typeof planetaryTelemetry>;
