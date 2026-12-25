import { Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { terrainHeight } from '@/engine/planetary/terrain';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { ScenarioLocation } from './realmTypes';

/** Test setup is resolved from authored coordinates in the same frames used by authority. */
export function scenarioPose(world: SystemRuntime, location: ScenarioLocation) {
  const position = new Vector3();
  const velocity = new Vector3();
  const orientation = new Quaternion();
  if (location.kind === 'arrival') {
    const arrival = world.arrival();
    position.fromArray(arrival.position);
    orientation.fromArray(arrival.orientation);
  } else if (location.kind === 'berth') {
    const station = world.definition.stations?.find((entry) => entry.id === location.station);
    const port = station?.ports.find((entry) => !location.port || entry.id === location.port);
    if (!station || !port) throw new Error('Scenario berth is unavailable.');
    const berth = portPose(world, station, port);
    const frame = stationPose(world, station);
    position.copy(berth.approach);
    if (location.approach)
      position.add(new Vector3().fromArray(location.approach).applyQuaternion(berth.orientation));
    orientation
      .copy(berth.orientation)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), location.pitch ?? 0));
    velocity
      .copy(frame.velocity)
      .add(new Vector3().crossVectors(frame.angularVelocity, position.clone().sub(frame.position)));
  } else {
    const body = world.definition.bodies.find((entry) => entry.id === location.body);
    const center = body && world.positions.get(body.id);
    if (!body || !center) throw new Error('Scenario body is unavailable.');
    if (location.kind === 'ring') {
      if (!body.rings) throw new Error('Scenario ring is unavailable.');
      const frame = new Quaternion()
        .setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt)
        .multiply(
          new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + body.rings.tilt),
        );
      position
        .set(body.radius * (body.rings.inner + body.rings.outer) * 0.5, 0, 195)
        .applyQuaternion(frame)
        .add(center);
      orientation.setFromUnitVectors(
        new Vector3(0, 0, -1),
        new Vector3(-0.49, 0.85, -0.15).normalize().applyQuaternion(frame),
      );
    } else {
      const direction = surfaceDirection(location.latitude, location.longitude);
      const frame = bodyRotation(body, world.time);
      const elevation = Math.max(body.ocean?.level ?? -Infinity, terrainHeight(body, direction));
      position
        .copy(direction)
        .multiplyScalar(body.radius + elevation + location.altitude)
        .applyQuaternion(frame)
        .add(center);
      orientation
        .copy(frame)
        .multiply(tangentFrame(direction, location.yaw ?? 0))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), location.pitch ?? 0));
      const spin = new Vector3(0, body.rotation.speed, 0).applyQuaternion(
        new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt),
      );
      velocity.crossVectors(spin, position.clone().sub(center));
    }
  }
  for (const body of world.definition.bodies) {
    const center = world.positions.get(body.id);
    if (!center) continue;
    const local = position
      .clone()
      .sub(center)
      .applyQuaternion(bodyRotation(body, world.time).invert());
    const distance = local.length();
    const elevation = Math.max(
      body.ocean?.level ?? -Infinity,
      terrainHeight(body, local.normalize()),
    );
    if (distance < body.radius + elevation + 8) throw new Error('Scenario intersects a surface.');
  }
  if (traceStation(world, position, position, 4)) throw new Error('Scenario intersects a station.');
  if (
    world.definition.fixedAsteroids?.some(
      (rock) =>
        Math.hypot(
          position.x - rock.position[0],
          position.y - rock.position[1],
          position.z - rock.position[2],
        ) <
        rock.radius + 8,
    )
  )
    throw new Error('Scenario intersects an asteroid.');
  return {
    position: position.toArray(),
    orientation: orientation.toArray(),
    velocity: velocity.toArray(),
  };
}
