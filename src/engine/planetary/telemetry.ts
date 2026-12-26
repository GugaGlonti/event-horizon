import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { descentEta, descentSpeedLimit } from './approach';
import { SURFACE_FLIGHT_CONFIG } from './config';
import { tangentFrame } from './coordinates';
import { daylightAt, restrictedAirspace, weatherAt } from './environment';
import { safeTouchdown } from './landing';
import { SurfaceSample } from './PlanetaryEnvironment';

const SURFACE_APPROACH_ALTITUDE = 3_000;
const BRAKE_WARNING_SPEED_MARGIN = 8;
const BRAKE_WARNING_DISTANCE_MARGIN = 5;

export function skyAt(world: SystemRuntime, body: CelestialDefinition, local: Readonly<Vector3>) {
  return {
    weather: weatherAt(body, world.time, local),
    solarElevation:
      Math.asin(MathUtils.clamp(daylightAt(world, body, local), -1, 1)) * MathUtils.RAD2DEG,
  };
}

export function planetaryTelemetry(controller: FlightController) {
  const surface = SURFACE_FLIGHT_CONFIG;
  const position = new Vector3(),
    orientation = new Quaternion();
  controller.copyTransform(position, orientation);
  const sample = new SurfaceSample();
  controller.environment?.sample(position, sample);
  const velocity = controller.copyVelocity(new Vector3()).sub(sample.velocity);
  const vertical = velocity.dot(sample.up);
  const ground = velocity.clone().addScaledVector(sample.up, -vertical).length();
  const normalSpeed = velocity.dot(sample.normal);
  const contactVertical = Math.abs(normalSpeed);
  const contactGround = velocity.addScaledVector(sample.normal, -normalSpeed).length();
  const clearance = Math.max(0, sample.altitude - controller.terrainClearance(sample.normal)),
    downSpeed = Math.max(0, -vertical);
  const descentLimit = descentSpeedLimit(clearance, controller.planetaryConfig);
  const brakingDistance = downSpeed ** 2 / (2 * controller.planetaryConfig.descentBraking);
  const localForward = new Vector3(0, 0, -1)
    .applyQuaternion(orientation)
    .applyQuaternion(tangentFrame(sample.up).invert());
  const zone = sample.body?.landingZones?.find((p) => p.id === sample.zoneId);
  const restricted = sample.body && restrictedAirspace(sample.body, sample.local, sample.altitude);
  const normalInShip = sample.normal.clone().applyQuaternion(orientation.invert());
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
    sample.body?.landable &&
      !sample.liquid &&
      controller.landingClearance &&
      safeTouchdown(controller.planetaryConfig, contactVertical, contactGround, alignment) &&
      slopeAlignment >= surface.minLandingSlopeAlignment,
  );
  return {
    ...(sample.body && controller.environment
      ? skyAt(controller.environment.world, sample.body, sample.local)
      : { weather: null, solarElevation: null }),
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
              ? 'Reduce descent rate'
              : alignment < surface.minLandingAlignment
                ? 'Level with horizon'
                : slopeAlignment < surface.minLandingSlopeAlignment
                  ? 'Terrain too steep'
                  : 'Landing envelope safe',
  };
}
export type PlanetaryReadout = ReturnType<typeof planetaryTelemetry>;
