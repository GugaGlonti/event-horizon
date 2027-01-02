import { bankFrame, landingFrame } from '@/engine/characters/fieldWalk';
import { PRACTICE_TARGET } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import { describeSurface } from '@/engine/planetary/surfaceDescription';
import { surfaceHeight, terrainHeight, terrainNormal } from '@/engine/planetary/terrain';
import { heliosStation } from '@/engine/stations/helios';
import { portPose, stationPose } from '@/engine/stations/stationGeometry';
export const verificationScenarios = [
  'deep',
  'orbit',
  'entry',
  'descent',
  'low',
  'land',
  'station',
  'hangar',
  'city',
  'city-approach',
  'city-pad',
  'regional',
  'lunar',
  'river',
  'coast',
  'forest',
  'ridge',
  'rime-ridge',
  'rime-approach',
] as const;

/** Vesper at t=242. The ridge crests about 2.2 km ahead in a whiteout. */
export const rimeRidge = {
  latitude: -0.20564642,
  longitude: 4.58921632,
  heading: 1.5 * Math.PI,
  speed: 185,
  altitude: 200,
};
export type VerificationScenario = (typeof verificationScenarios)[number];

/** Place the second guest on the adjacent pad before the two-client weather replay. */
export function placeRimePair(world: MultiplayerWorld, sky: 'storm' | 'clear') {
  const [, observer] = world.pilots.values();
  const station = 'rime-regional-0-spaceport';
  if (world.pilots.size !== 2 || !observer || world.system.definition.id !== 'vesper')
    throw Error('Expected two guests in Vesper');
  world.traffic.clear();
  world.time = sky === 'storm' ? 985679 : 985800;
  world.system.update(world.time);
  if (
    !placeVerificationPilots(world, 'rime-approach') ||
    !world.simulation.stations?.restorePadLanding(observer.id, station, 'pad-2')
  )
    throw Error('Rime Survey approach or observer berth unavailable');
  return { station, start: world.time };
}

/** Server-side test fixtures only. No client action can call this function. */
export function placeVerificationPilots(world: MultiplayerWorld, scenario: VerificationScenario) {
  const { bodies, defaultTargetId } = world.system.definition;
  const ridge = scenario === 'rime-ridge' ? rimeRidge : null;
  const survey = scenario === 'rime-approach';
  const body =
    ridge || survey
      ? bodies.find((body) => body.id === 'rime')
      : scenario === 'lunar'
        ? bodies.find((body) => body.kind === 'moon' && body.landable && body.settlements?.length)
        : (bodies.find((body) => body.landable) ??
          bodies.find((body) => body.id === defaultTargetId));
  const city =
    scenario === 'regional'
      ? body?.settlements?.find((city) => city.kind === 'regional')
      : body?.settlements?.[0];
  const approach = survey || ['city-approach', 'regional', 'lunar'].includes(scenario);
  const cityPort = approach || scenario === 'city' || scenario === 'city-pad';
  const zone = body?.landingZones?.[0],
    center = body && world.system.positions.get(body.id),
    station = cityPort
      ? world.system.definition.stations?.find((s) => s.id === `${city?.id}-spaceport`)
      : world.system.definition.stations?.[0],
    port = station?.ports[0];
  if (!body || !center || (approach && !port)) return false;
  world.encounter.clear();
  for (const [id, ship] of world.simulation.ships)
    if (ship.team === 'hostile') world.simulation.ships.delete(id);
  let i = 0;
  for (const pilot of world.pilots.values()) {
    const ship = pilot.ship;
    world.simulation.stations?.remove(pilot.id);
    pilot.inputs.clear();
    const reference =
      scenario === 'river'
        ? [0.0105, 2.2393]
        : scenario === 'coast'
          ? [-0.035, 2.27]
          : scenario === 'forest'
            ? [0.015, 2.26]
            : scenario === 'ridge'
              ? [0.025, 2.22]
              : null;
    const up = surfaceDirection(
        ridge?.latitude ?? reference?.[0] ?? zone?.latitude ?? 0,
        ridge?.longitude ?? reference?.[1] ?? zone?.longitude ?? 0,
      ),
      orientation = tangentFrame(up, ridge?.heading);
    const east = new Vector3(1, 0, 0).applyQuaternion(orientation),
      north = new Vector3(0, 0, -1).applyQuaternion(orientation);
    const altitude =
      ridge?.altitude ??
      (scenario === 'river'
        ? 92
        : scenario === 'coast'
          ? 400
          : scenario === 'forest'
            ? 120
            : scenario === 'ridge'
              ? 350
              : scenario === 'deep'
                ? 400000
                : scenario === 'orbit'
                  ? 22000
                  : scenario === 'descent'
                    ? 6000
                    : scenario === 'entry'
                      ? 13000
                      : scenario === 'low'
                        ? 120
                        : 5.01);
    const direction = up
      .clone()
      .multiplyScalar(body.radius)
      .addScaledVector(east, (i % 4) * 80)
      .addScaledVector(north, Math.floor(i / 4) * 80)
      .normalize();
    const rotation = bodyRotation(body, world.time);
    const ground =
      scenario === 'river' ? surfaceHeight(body, direction) : terrainHeight(body, direction);
    const point = direction
      .clone()
      .multiplyScalar(body.radius + ground + altitude)
      .applyQuaternion(rotation)
      .add(center);
    orientation.copy(rotation.clone().multiply(orientation.clone()));
    const angularVelocity = new Vector3(0, body.rotation.speed, 0).applyQuaternion(
      new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
    );
    const velocity = new Vector3().crossVectors(angularVelocity, point.clone().sub(center));
    if ((cityPort || scenario === 'station' || scenario === 'hangar') && station && port) {
      const pose = portPose(world.system, station, port);
      point
        .copy(
          scenario === 'hangar' || scenario === 'city-pad'
            ? pose.position.clone().add(new Vector3(0, 0, 20).applyQuaternion(pose.orientation))
            : pose.approach,
        )
        .add(new Vector3(i * 70, 0, 0).applyQuaternion(pose.orientation));
      orientation.copy(pose.orientation);
      if (scenario === 'city-approach') {
        point.add(new Vector3(0, 13500, 11500).applyQuaternion(pose.orientation));
        orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.75));
      }
      const facility = stationPose(world.system, station);
      velocity
        .copy(facility.velocity)
        .add(
          new Vector3().crossVectors(
            facility.angularVelocity,
            point.clone().sub(facility.position),
          ),
        );
    }
    if (ridge) {
      ship.controller.relocate(point, orientation, ridge.speed, 'travel');
      velocity.add(new Vector3(0, 0, -ridge.speed).applyQuaternion(orientation));
    } else ship.controller.relocate(point, orientation);
    ship.controller.resolveMotion(point, velocity);
    if (scenario === 'land') {
      ship.controller.travelMode = 'surface';
      ship.controller.resolveMotion(
        point,
        velocity.clone().addScaledVector(up.clone().applyQuaternion(rotation), -1),
      );
    }
    ship.health.hull = 100;
    ship.health.shields = 100;
    ship.health.invulnerability = 120;
    ship.sync();
    ship.previous.copy(point);
    ship.previousOrientation.copy(orientation);
    if ((scenario === 'hangar' || scenario === 'city-pad') && station && port) {
      world.simulation.stations?.request(pilot.id, station.id, port.id);
      world.simulation.stations?.step(1 / 120);
    }
    i++;
  }
  return true;
}

export const celestialViewStages = [
  'deep',
  'orbit',
  'entry',
  'cloud',
  'low',
  'ground',
  'ecosystem',
  'ring',
] as const;
type CelestialViewStage = (typeof celestialViewStages)[number];

/** Point normal flight cameras at a repeatable day-side approach for any catalogue body. */
export function placeCelestialView(
  world: MultiplayerWorld,
  bodyId: string,
  stage: CelestialViewStage,
  night = false,
) {
  const body = world.system.definition.bodies.find((candidate) => candidate.id === bodyId);
  const center = body && world.system.positions.get(body.id);
  if (!body || !center) return false;
  const star = world.system.definition.bodies.find((candidate) => candidate.kind === 'star');
  const sun = star && world.system.positions.get(star.id);
  const rotation = bodyRotation(body, world.time);
  const point =
    sun && sun !== center ? sun.clone().sub(center).normalize() : new Vector3(0, 0.35, 1);
  // View the day side at an oblique angle to expose the terminator and ring plane together.
  point.applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.54));
  point.y += 0.44;
  if (night) point.negate();
  point.normalize();
  const local = point.clone().applyQuaternion(rotation.clone().invert());
  if (stage === 'ecosystem' && body.terrain) {
    // Match the catalogue's seed, while framing a sunlit stand on the dry side of the coast.
    const light = local.clone(),
      candidate = new Vector3();
    let best = -Infinity;
    for (let i = 0; i < 5000; i++) {
      surfaceDirection(Math.asin((i + 0.5) / 2500 - 1), i * 2.39996323, candidate);
      const sunlit = candidate.dot(light);
      if (sunlit < 0.46) continue;
      const sample = describeSurface(body, candidate);
      if (sample.elevation < (body.ocean?.level ?? 0) + 32 || sample.slope > 0.05) continue;
      const score = sample.forest * 2 + sample.cover[0] * 0.1 + sunlit * 0.19;
      if (score <= best) continue;
      best = score;
      local.copy(candidate);
    }
    point.copy(local).applyQuaternion(rotation);
  }
  const air = body.atmosphere?.height ?? 12000;
  const nonSolid = !body.terrain;
  const clearance =
    stage === 'deep'
      ? body.radius * 3.6
      : stage === 'orbit'
        ? body.radius * 0.19
        : stage === 'entry'
          ? air * 0.91
          : stage === 'cloud'
            ? air * 0.55
            : stage === 'low'
              ? 155
              : 11;
  const radialHeight = Math.max(body.ocean?.level ?? 0, terrainHeight(body, local));
  point.multiplyScalar(body.radius + radialHeight + clearance).add(center);
  const tilt = stage === 'deep' || nonSolid ? -Math.PI / 2 : stage === 'orbit' ? -0.84 : -0.15;
  const facing = tangentFrame(local, stage === 'ecosystem' ? 0.74 : 0).multiply(
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt),
  );
  const orientation = rotation.clone().multiply(facing);
  if (stage === 'ring') {
    if (!body.rings) return false;
    const ringRotation = new Quaternion()
      .setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt)
      .multiply(
        new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + body.rings.tilt),
      );
    point
      .set(body.radius * (body.rings.inner + body.rings.outer) * 0.5, 0, 195)
      .applyQuaternion(ringRotation)
      .add(center);
    orientation.setFromUnitVectors(
      new Vector3(0, 0, -1),
      new Vector3(-0.49, 0.85, -0.15).normalize().applyQuaternion(ringRotation),
    );
  }
  const spin = new Vector3(0, nonSolid ? 0 : body.rotation.speed, 0).applyQuaternion(
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
  );
  world.encounter.clear();
  for (const [id, ship] of world.simulation.ships)
    if (ship.team === 'hostile') world.simulation.ships.delete(id);
  for (const pilot of world.pilots.values()) {
    world.simulation.stations?.remove(pilot.id);
    pilot.inputs.clear();
    const ship = pilot.ship;
    const velocity = new Vector3().crossVectors(spin, point.clone().sub(center));
    ship.controller.relocate(point, orientation);
    ship.controller.resolveMotion(point, velocity);
    ship.health.hull = 100;
    ship.health.shields = 100;
    ship.health.invulnerability = 120;
    ship.sync();
    ship.previous.copy(point);
    ship.previousOrientation.copy(orientation);
  }
  return true;
}

/** Sample explicit world times for a rotating first settlement, then use the city fixture. */
export function setVerificationLight(
  world: MultiplayerWorld,
  light: 'day' | 'night' | 'dawn' | 'dusk',
) {
  const body = world.system.definition.bodies.find((body) => body.landable);
  const city = body?.settlements?.[0];
  if (!body || !city || body.rotation.speed === 0) return false;
  const local = surfaceDirection(city.latitude, city.longitude),
    base = world.time,
    period = (Math.PI * 2) / Math.abs(body.rotation.speed);
  let best = Infinity,
    time = base;
  for (let i = 0; i < 128; i++) {
    const candidate = base + (period * i) / 128;
    world.system.update(candidate);
    const day = daylightAt(world.system, body, local);
    let score = light === 'night' ? day : -day;
    if (light === 'dawn' || light === 'dusk') {
      world.system.update(candidate + period / 512);
      const rising = daylightAt(world.system, body, local) > day;
      if (rising !== (light === 'dawn')) continue;
      score = Math.abs(day);
    }
    if (score < best) {
      best = score;
      time = candidate;
    }
  }
  return placeCityAtTime(world, time);
}

/** Place the survey pilot in a reproducible weather cell over the first settled reference city. */
export function setVerificationWeather(world: MultiplayerWorld) {
  const body = world.system.definition.bodies.find((candidate) => candidate.landable);
  const city = body?.settlements?.[0];
  const climate = body?.climate;
  if (!body?.atmosphere || !city || !climate?.weather.length) return false;
  const direction = surfaceDirection(city.latitude, city.longitude);
  let time = world.time;
  let intensity = 0;
  for (let i = 0; i < climate.weather.length * 3 * 24; i++) {
    const candidate = world.time + (climate.period * i) / 24;
    const weather = weatherAt(body, candidate, direction);
    if (weather.intensity <= intensity) continue;
    intensity = weather.intensity;
    time = candidate;
  }
  return intensity > 0.15 && placeCityAtTime(world, time);
}

function placeCityAtTime(world: MultiplayerWorld, time: number) {
  world.traffic.clear();
  world.time = time;
  world.system.update(time);
  return placeVerificationPilots(world, 'city');
}

const surveyViews = {
  'ridge-high': [0.01, 2.191, 3200, 0.78, -0.31],
  'ridge-valley': [0.031, 2.211, 170, -0.45, -0.22],
  'ridge-peak': [0.023, 2.222, 42, -0.95, -0.29],
  'ridge-ground': [0.029, 2.222, 8, 1.26, -0.11],
  'forest-high': [0.008, 2.27, 1200, -0.55, -0.45],
  'forest-clearing': [0.0171, 2.2609, 18, -1.6, -0.14],
  'forest-floor': [0.0162, 2.2602, 6, 0.68, -0.1],
  'meadow-floor': [0.0164, 2.26103, 7.5, 0, -0.14],
  'forest-edge': [0.027, 2.252, 95, 1.1, -0.18],
  'sea-low': [-0.037, 2.273, 20, -0.32, -0.11],
  beach: [-0.005, 2.28, 24, 2.69, -0.2],
  lake: [0.0259, 2.2764, 97, 0.82, -0.41],
  'cloud-above': [0.019, 2.252, 13400, -0.42, -0.42],
  'cloud-inside': [0.015, 2.261, 7800, 0.84, 0],
  'cloud-bank': [0.125, 2.17, 7200, 0.22, -0.07],
  'cloud-below': [0.017, 2.261, 2800, -0.9, 0.11],
  'pad-above': [0, Math.atan2(0.8, -0.6), 280, 0.12, -1.25],
} as const;

export const surveyViewNames = Object.keys(surveyViews);

export function placeSurveyView(world: MultiplayerWorld, name: string) {
  const view = Object.entries(surveyViews).find(([key]) => key === name)?.[1];
  const body = world.system.definition.bodies.find((candidate) => candidate.id === 'pelagos');
  const center = body && world.system.positions.get(body.id);
  if (!view || !body || !center) return false;
  const [latitude, longitude, altitude, heading, pitch] = view;
  const direction = surfaceDirection(latitude, longitude);
  const ground = Math.max(body.ocean?.level ?? 0, terrainHeight(body, direction));
  const rotation = bodyRotation(body, world.time);
  const point = direction
    .clone()
    .multiplyScalar(body.radius + ground + altitude)
    .applyQuaternion(rotation)
    .add(center);
  const orientation = rotation
    .multiply(tangentFrame(direction, heading))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch));
  world.encounter.clear();
  world.traffic.clear();
  for (const [id, ship] of world.simulation.ships)
    if (ship.team === 'hostile') world.simulation.ships.delete(id);
  for (const pilot of world.pilots.values()) {
    world.simulation.stations?.remove(pilot.id);
    pilot.inputs.clear();
    const ship = pilot.ship;
    ship.controller.relocate(point, orientation);
    ship.health.hull = 100;
    ship.health.shields = 100;
    ship.health.invulnerability = 120;
    ship.sync();
    ship.previous.copy(point);
    ship.previousOrientation.copy(orientation);
  }
  return true;
}

/** Park a line of player ships on dry ground alongside Silver Run. */
export function placeWalkingPilots(world: MultiplayerWorld) {
  const body = world.system.definition.bodies.find((b) => b.id === 'pelagos');
  const center = body && world.system.positions.get(body.id);
  if (!body || !center) throw Error('Missing Pelagos');
  const home = bankFrame(body);
  const spin = bodyRotation(body, world.system.time);
  let index = 0;
  for (const { ship } of world.pilots.values()) {
    const offset = index++ - Math.floor(world.pilots.size / 2);
    const up = new Vector3(0, 0, offset * 18)
      .applyQuaternion(home.rotation)
      .add(home.center)
      .normalize();
    const frame = landingFrame(body, up.toArray(), tangentFrame(terrainNormal(body, up)).toArray());
    if (!frame) throw Error('Unsafe landing for walking benchmark');
    const controller = ship.controller;
    controller.relocate(
      frame.center.clone().applyQuaternion(spin).add(center),
      spin.clone().multiply(frame.rotation),
    );
    Object.assign(controller.surface, {
      phase: 'landed',
      bodyId: body.id,
      anchor: frame.up.toArray(),
      orientation: frame.rotation.toArray(),
    });
    ship.sync();
  }
}

/** Keep the same ground track while changing the initial slip and roll over Rime. */
export function placeSightFlight(
  simulation: import('../src/engine/combat/CombatSimulation').CombatSimulation,
  scene: 'aligned' | 'offset' | 'drift' | 'bank' | 'ridge' | 'outside',
) {
  const world = simulation.stations?.world;
  const body = world?.definition.bodies.find((item) => item.id === 'rime');
  const center = world?.positions.get('rime');
  if (!world || !body || !center) throw Error('Sight fixture requires Vesper');
  const ridge = scene === 'ridge' || scene === 'outside';
  const up = surfaceDirection(rimeRidge.latitude, rimeRidge.longitude);
  const rotation = bodyRotation(body, world.time);
  const frame = rotation.clone().multiply(tangentFrame(up, rimeRidge.heading));
  const position = up
    .clone()
    .multiplyScalar(body.radius + terrainHeight(body, up) + (ridge ? rimeRidge.altitude : 1400))
    .applyQuaternion(rotation)
    .add(center);
  const spin = new Vector3(0, body.rotation.speed, 0).applyQuaternion(
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
  );
  const velocity = new Vector3()
    .crossVectors(spin, position.clone().sub(center))
    .add(new Vector3(0, 0, -rimeRidge.speed).applyQuaternion(frame));
  const yaw =
    scene === 'outside'
      ? 1.35
      : scene === 'drift' || scene === 'bank'
        ? 0.21
        : scene === 'offset'
          ? 0.032
          : 0;
  const orientation = frame
    .clone()
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw));
  if (scene === 'bank')
    orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.7));
  const ship = simulation.player;
  ship.controller.relocate(position, orientation, rimeRidge.speed, 'travel');
  ship.controller.resolveMotion(position, velocity);
  ship.sync();
  ship.previous.copy(position);
  ship.previousOrientation.copy(orientation);
}

/** Turn away from the starter station so Tab has one unambiguous candidate. */
export function turnSightFlight(
  simulation: import('../src/engine/combat/CombatSimulation').CombatSimulation,
) {
  const ship = simulation.player;
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.38);
  ship.controller.relocate(ship.position, ship.orientation.clone().multiply(turn));
  ship.sync();
  ship.previousOrientation.copy(ship.orientation);
}

/** A stationary contact on the starter's nose. All subsequent motion is pilot input. */
export function placeSightContact(
  simulation: import('../src/engine/combat/CombatSimulation').CombatSimulation,
  ridge = false,
) {
  const { position, orientation } = simulation.player;
  const point = new Vector3(0, ridge ? 42 : 0, ridge ? -1500 : -260)
    .applyQuaternion(orientation)
    .add(position);
  return simulation.spawn(PRACTICE_TARGET, point, orientation, true)?.id;
}

/** One initial condition per route for solo Main and the loopback authority. */
export function placeBlindArrival(
  simulation: import('../src/engine/combat/CombatSimulation').CombatSimulation,
  id: string,
  route: 'ridge' | 'behind' | 'offset' | 'helios',
) {
  const ops = simulation.stations;
  const ship = simulation.ships.get(id);
  const station = ops?.facility(
    route === 'helios'
      ? heliosStation
      : route === 'ridge'
        ? 'rime-regional-0-spaceport'
        : 'solara-orbital',
  );
  const port = station?.ports[0];
  if (!ops || !ship || !station || !port) throw Error('Wrong system for approach');
  const pose = portPose(ops.world, station, port);
  const offset =
    route === 'ridge'
      ? new Vector3(-1543, -180, -1458)
      : route === 'behind'
        ? new Vector3(0, 180, -600)
        : new Vector3(-250, 0, -70);
  const position = offset
    .applyQuaternion(pose.orientation)
    .add(route === 'offset' || route === 'helios' ? pose.approach : pose.position);
  const velocity = new Vector3()
    .crossVectors(pose.angularVelocity, position.clone().sub(pose.position))
    .add(pose.velocity);
  ops.remove(id);
  ship.controller.relocate(position, pose.orientation, 0, 'travel');
  ship.controller.resolveMotion(position, velocity);
  ship.sync();
  ship.previous.copy(position);
  ship.previousOrientation.copy(pose.orientation);
  return station.id;
}

/** Pose only. Use the actual Pelagos slope, body rotation and Port Helios contact. */
export function placeScaleFlight(
  simulation: import('../src/engine/combat/CombatSimulation').CombatSimulation,
  scene: 'climb' | 'descent' | 'drift' | 'gear' | 'ridge',
) {
  const world = simulation.stations?.world;
  const body = world?.definition.bodies.find((item) => item.id === 'pelagos');
  const center = world?.positions.get('pelagos');
  const port = world?.positions.get(heliosStation);
  if (!world || !body || !center || !port) throw Error('Expected Port Helios in Solara');
  const rotation = bodyRotation(body, world.time);
  const local = port.clone().sub(center).applyQuaternion(rotation.clone().invert()).normalize();
  // The wooded Pelagos track rises 129 m over the first 800 m.
  const ridge = scene === 'ridge';
  const up = ridge
    ? surfaceDirection(0.007, 2.248)
    : local
        .clone()
        .multiplyScalar(body.radius)
        .add(new Vector3(0, 0, 36000).applyQuaternion(tangentFrame(local)))
        .normalize();
  const low = scene === 'drift' || scene === 'gear';
  const altitude = ridge ? 110 : scene === 'drift' ? 22 : scene === 'gear' ? 87 : 2100;
  const height = surfaceHeight(body, up);
  if (height !== terrainHeight(body, up))
    throw Error('Expected dry ground under the flight scales');
  const position = up
    .clone()
    .multiplyScalar(body.radius + height + altitude)
    .applyQuaternion(rotation)
    .add(center);
  const heading = ridge ? -Math.PI / 3 : scene === 'descent' ? -1.7 : 0.18;
  const orientation = rotation.clone().multiply(tangentFrame(up, heading));
  const spin = new Vector3(0, body.rotation.speed, 0).applyQuaternion(
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
  );
  const speed = low ? 0 : 150;
  const velocity = new Vector3()
    .crossVectors(spin, position.clone().sub(center))
    .add(
      new Vector3(0, low ? -1 : scene === 'climb' ? 25 : -31, -speed).applyQuaternion(orientation),
    );
  const ship = simulation.player;
  ship.controller.relocate(position, orientation, speed, 'travel');
  ship.controller.resolveMotion(position, velocity);
  ship.sync();
  ship.previous.copy(position);
  ship.previousOrientation.copy(orientation);
  return { id: heliosStation, slope: (Math.acos(up.dot(terrainNormal(body, up))) * 180) / Math.PI };
}
