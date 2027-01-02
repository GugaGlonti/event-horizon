import { Vector3, type VectorLike } from '@/engine/math/linear';
import { arcSeconds } from '@/engine/navigation/autopilotSpeed';
import { HYPERSPACE_MOTION } from '@/engine/navigation/HyperspaceController';
import { routeArrival, travelDirection } from '@/engine/navigation/hyperspaceRoute';
import { WIND_CONFIG } from '@/engine/planetary/config';
import { bodyRotation, surfaceArc, surfaceDirection } from '@/engine/planetary/coordinates';
import { restrictedAirspace, weatherAt } from '@/engine/planetary/environment';
import { approachShear } from '@/engine/planetary/telemetry';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { SystemRuntime, systemBodyPositionAt } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { GlobeCenter } from './globeProjection';
import { chartCondition, weatherRisk } from './surveyWeather';

type Site = GlobeCenter & { id: string; name: string };
type Point = { body: CelestialDefinition; local: Vector3 };
type Weather = ReturnType<typeof weatherAt>;

export const forecastStep = 10;
export const forecastHorizon = 600;

// The ship warns on a single layer. For an approach inspect each layer down to touchdown.
export function approachRisk({ body, local }: Point, time: number) {
  const { shearDepth, warningCeiling, shearWarning } = WIND_CONFIG;
  let shear = 0;
  for (let top = shearDepth; top <= warningCeiling; top += shearDepth)
    shear = Math.max(shear, approachShear(body, time, local, top));
  return { shear, high: shear >= shearWarning };
}

function favorable(point: Point, time: number) {
  return weatherRisk(at(point, time)) === 'Favorable' && !approachRisk(point, time).high;
}
const severe = (sample: Weather) => ['Severe', 'Whiteout'].includes(weatherRisk(sample));
const at = (point: Point, time: number) => weatherAt(point.body, time, point.local);
const direction = (site: GlobeCenter) => surfaceDirection(site.latitude, site.longitude);

function localPosition(
  system: StarSystemDefinition,
  body: CelestialDefinition,
  position: VectorLike,
  time: number,
) {
  return new Vector3()
    .copy(position)
    .sub(systemBodyPositionAt(system, body, time, new Vector3()))
    .applyQuaternion(bodyRotation(body, time).invert());
}

// Check both ends of a proposed trip over the same 30-second window. Offsets are
// relative to live time, independent of the forecast layer being inspected.
export function weatherWindows(destination: Point, time: number, eta: number, origin?: Point) {
  const now = at(destination, time);
  let onset: number | null = null,
    improves: number | null = null,
    clears: number | null = null,
    depart: number | null = null,
    warning: number | null = null;
  let run = 0;
  for (let offset = 0; offset <= forecastHorizon; offset += forecastStep) {
    const sample = at(destination, time + offset);
    if (
      improves === null &&
      (sample.visibility >= now.visibility * 1.5 || sample.intensity <= now.intensity - 0.2)
    )
      improves = offset;
    const clear = chartCondition(sample) === 'clear';
    if (onset === null && !clear) onset = offset;
    if (onset !== null && clears === null && clear) {
      clears = offset;
      improves ??= offset;
    }
    if (warning === null && severe(sample)) warning = offset;
    if (depart === null) {
      run =
        favorable(destination, time + offset + eta) && (!origin || favorable(origin, time + offset))
          ? run + 1
          : 0;
      if ((run - 1) * forecastStep >= 30) depart = offset - 30;
    }
  }
  return { onset, improves, clears, depart, warning };
}

export function alternateSite(
  body: CelestialDefinition,
  site: Site,
  etaAt: (local: Vector3) => number,
) {
  const target = direction(site);
  return [...(body.settlements ?? []), ...(body.landingZones ?? [])]
    .filter((candidate) => candidate.id !== site.id)
    .map((candidate) => {
      const local = direction(candidate);
      return {
        id: candidate.id,
        name: candidate.name,
        local,
        range: surfaceArc(target, local) * body.radius,
      };
    })
    .sort((a, b) => a.range - b.range)
    .find(
      ({ local }) =>
        !restrictedAirspace(body, local, 0) && favorable({ body, local }, etaAt(local)),
    );
}

function departureSite(world: SystemRuntime, position: VectorLike) {
  for (const body of world.definition.bodies) {
    if (!body.atmosphere?.height || !body.landable) continue;
    const local = localPosition(world.definition, body, position, world.time);
    if (local.length() <= body.radius + body.atmosphere.height)
      return { body, local: local.normalize() };
  }
}

// Interpolate over ground distance, with the final leg ending at the charted site.
// These are surface forecasts under the track, not cloud conditions at cruise altitude.
export function trackForecast(
  body: CelestialDefinition,
  path: Vector3[],
  start: number,
  duration: number,
) {
  const legs = path.slice(1).map((end, i) => {
    const from = path[i] ?? end;
    return { from, end, angle: surfaceArc(from, end) };
  });
  const total = legs.reduce((sum, leg) => sum + leg.angle, 0);
  return [0.25, 0.5, 0.75].map((fraction) => {
    let remaining = total * fraction;
    for (const { from, end, angle } of legs) {
      if (remaining <= angle && angle > 1e-6) {
        const local = from
          .clone()
          .multiplyScalar(Math.sin(angle - remaining))
          .addScaledVector(end, Math.sin(remaining))
          .normalize();
        if (local.lengthSq() > 0)
          return chartCondition(weatherAt(body, start + duration * fraction, local));
      }
      remaining -= angle;
    }
    return chartCondition(
      weatherAt(body, start + duration * fraction, path.at(-1) ?? new Vector3(1, 0, 0)),
    );
  });
}

export function approachForecast(
  session: FlightSession,
  system: StarSystemDefinition,
  body: CelestialDefinition,
  site: Site,
  time: number,
) {
  const { exploration, controller: ship } = session;
  const source = exploration.world.definition;
  const remote = source.id !== system.id;
  const jump = remote ? exploration.estimatedJumpSeconds(system) : 0;
  let position: VectorLike = session.position;
  if (remote) {
    try {
      position = routeArrival(
        new SystemRuntime(system, time + jump),
        travelDirection(source, system),
        HYPERSPACE_MOTION.exitDistanceM,
        undefined,
        site.id,
        ship.brakingScale,
        ship.travelMaxSpeed,
      ).position;
    } catch {
      return null;
    }
  }
  const origin = localPosition(system, body, position, time + jump);
  const height = Math.max(0, origin.length() - body.radius);
  origin.normalize();
  const destination = direction(site);
  const route =
    !remote &&
    (session.autopilotContactId === site.id ||
      session.autopilotStation?.id === `${site.id}-spaceport`)
      ? session.autopilotRoute
      : null;
  const estimate = (local: Vector3) =>
    jump +
    arcSeconds(
      height + surfaceArc(origin, local) * body.radius,
      ship,
      height > 0 ? ship.travelMaxSpeed : ship.orbitalSpeed,
      0,
      height,
    );
  const active = route?.phase === 'flying' && route.seconds != null;
  const eta = Math.ceil(active ? route.seconds : estimate(destination));
  const arrival = weatherAt(body, time + eta, destination);
  const risk = approachRisk({ body, local: destination }, time + eta);
  const path = active
    ? route.path.map((p) =>
        localPosition(system, body, new Vector3().fromArray(p), time).normalize(),
      )
    : [];
  return {
    active,
    eta,
    arrival,
    risk,
    track: trackForecast(body, [origin, ...path, destination], time + jump, eta - jump),
    windows: weatherWindows(
      { body, local: destination },
      time,
      eta,
      active ? undefined : departureSite(exploration.world, session.position),
    ),
    alternate:
      weatherRisk(arrival) === 'Favorable' && !risk.high
        ? null
        : alternateSite(body, site, (local) => time + Math.ceil(estimate(local))),
  };
}

// A short straight-line extrapolation for the flight instrument. Use the actual moving
// body and ground height, and stop at terrain rather than predicting through a planet.
export function stormAhead(world: SystemRuntime, position: VectorLike, velocity: Vector3) {
  for (const body of world.definition.bodies) {
    const height = body.atmosphere?.height;
    if (!height || !body.landable) continue;
    for (const seconds of [0, 5, 10, 15, 20, 25, 30]) {
      const time = world.time + seconds;
      const local = localPosition(
        world.definition,
        body,
        new Vector3().copy(position).addScaledVector(velocity, seconds),
        time,
      );
      const elevation = local.length() - body.radius;
      if (elevation > height) continue;
      const altitude = elevation - surfaceHeight(body, local.normalize());
      if (altitude < 0) break;
      const sample = weatherAt(body, time, local, altitude);
      if (severe(sample)) return { seconds, kind: sample.kind };
    }
  }
  return null;
}
