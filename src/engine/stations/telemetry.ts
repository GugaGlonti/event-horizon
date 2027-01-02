import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { portFits } from '@/engine/fleet/definitions';
import { Vector3, type VectorLike } from '@/engine/math/linear';
import {
  approachCommand,
  approachPoint,
  corridor,
  padOffset,
  padPoint,
  relativeMotion,
} from './approach';
import { DOCKING_CONFIG } from './config';
import { portPose, stationPose } from './stationGeometry';
import { stationForTarget } from './stationTypes';

export function dockingClosingSpeed(
  position: VectorLike,
  velocity: VectorLike,
  waypoint: VectorLike,
  berthVelocity: VectorLike,
) {
  const bearing = new Vector3().subVectors(waypoint, position).normalize();
  return new Vector3().subVectors(velocity, berthVelocity).dot(bearing);
}

export function stationTelemetry(
  simulation: CombatSimulation,
  id: string,
  targetId: string | null,
) {
  const ship = simulation.ships.get(id),
    operations = simulation.stations;
  const state = operations?.state(id) ?? {
    phase: 'none' as const,
    stationId: null,
    portId: null,
    offset: null,
  };
  const lease = operations?.leases.get(id);
  const missed = operations?.missed.get(id);
  const model = ship?.config.fit?.model;
  let station = stationForTarget(
    operations?.world.definition.stations,
    state.stationId ?? missed?.stationId ?? targetId,
  );
  if (!station && ship && operations) {
    let nearest = Infinity;
    for (const candidate of operations.world.definition.stations ?? []) {
      const distance = stationPose(operations.world, candidate).position.distanceTo(ship.position);
      if (distance < nearest) {
        nearest = distance;
        station = candidate;
      }
    }
  }
  const port = station?.ports.find((p) => p.id === (state.portId ?? missed?.portId));
  const pose = operations && station && port ? portPose(operations.world, station, port) : null;
  const waypoint = !pose
    ? null
    : missed
      ? missed.exit && padPoint(pose, missed.exit)
      : state.phase === 'taking-off' && state.offset
        ? padPoint(pose, state.offset)
        : lease
          ? approachPoint(pose, lease)
          : null;
  let approach = null;
  if (pose && ship && (lease?.approach || missed)) {
    const final = state.phase === 'final';
    const command = approachCommand(ship, pose, waypoint ?? ship.position, final);
    const lane = corridor(pose, ship.position);
    const inverse = pose.orientation.clone().invert();
    const attitude = inverse.clone().multiply(ship.orientation);
    const forward = new Vector3(0, 0, -1).applyQuaternion(attitude);
    const up = new Vector3(0, 1, 0).applyQuaternion(attitude);
    const degrees = 180 / Math.PI;
    const holding = missed && command.distance <= 3 && command.relative.length() <= 3;
    approach = {
      leg: missed
        ? !waypoint
          ? 'Blocked'
          : holding
            ? 'Hold'
            : station?.surfaceAnchor
              ? 'Go around'
              : 'Withdraw'
        : final
          ? 'Final'
          : state.phase === 'aligning'
            ? 'Align'
            : 'Intercept',
      manual: !!(lease?.manual || missed?.manual),
      cleared: !missed,
      surface: !!station?.surfaceAnchor,
      ready: final && command.height <= 10 && command.ready && command.sink >= 0,
      lateral: lane.lateral,
      vertical: final ? lane.height : lane.vertical,
      height: lane.height,
      drift: command.drift,
      sink: command.sink,
      targetVertical: command.desired.dot(pose.up),
      speed: command.relative.length(),
      recommended: command.desired.length(),
      closing: command.closing,
      distance: command.distance,
      pitch: Math.asin(Math.max(-1, Math.min(1, forward.y))) * degrees,
      yaw: Math.atan2(forward.x, -forward.z) * degrees,
      roll: Math.atan2(up.x, up.y) * degrees,
      offset: waypoint ? padOffset(waypoint, pose) : null,
      translation: waypoint
        ? waypoint.clone().sub(ship.position).applyQuaternion(inverse).toArray()
        : null,
    };
  }
  let surfacePad = null;
  if (!missed && station?.surfaceAnchor && pose && ship && waypoint) {
    const offset = new Vector3().subVectors(ship.position, pose.position);
    const relative = new Vector3()
      .subVectors(ship.velocity, pose.velocity)
      .sub(new Vector3().crossVectors(pose.angularVelocity, offset));
    surfacePad = {
      // The settled origin, the active corridor waypoint and the rotating deck are distinct references.
      height: offset.dot(pose.up),
      waypointDistance: ship.position.distanceTo(waypoint),
      drift: relative.addScaledVector(pose.up, -relative.dot(pose.up)).length(),
      inbound: new Vector3().subVectors(pose.position, pose.approach),
    };
  }
  let waypointVelocity = pose?.velocity;
  if (pose && waypoint && waypoint !== pose.position) {
    const offset = new Vector3().subVectors(waypoint, pose.position);
    waypointVelocity = offset.crossVectors(pose.angularVelocity, offset).add(pose.velocity);
  }
  const distance =
    ship && station && operations
      ? stationPose(operations.world, station).position.distanceTo(ship.position)
      : Infinity;
  return {
    phase: state.phase,
    stationId: station?.id ?? null,
    stationName: station?.name ?? '',
    portId: port?.id ?? null,
    portName: port?.name ?? '',
    surfacePad,
    approach,
    distance,
    captureDistance: ship && pose ? ship.position.distanceTo(pose.position) : Infinity,
    approachDistance: ship && pose ? ship.position.distanceTo(pose.approach) : Infinity,
    alignment: ship && pose ? (ship.orientation.angleTo(pose.orientation) * 180) / Math.PI : 180,
    speed: ship ? (pose ? ship.velocity.distanceTo(pose.velocity) : ship.velocity.length()) : 0,
    closingSpeed:
      ship && waypoint && waypointVelocity
        ? dockingClosingSpeed(ship.position, ship.velocity, waypoint, waypointVelocity)
        : 0,
    ports:
      station?.ports
        .filter((port) => !model || portFits(model, port.clearance))
        .map((port) => {
          const berth = operations && portPose(operations.world, station, port);
          return {
            id: port.id,
            name: port.name,
            occupant: operations?.occupancy.get(`${station.id}/${port.id}`) ?? null,
            approachDistance: ship && berth ? ship.position.distanceTo(berth.approach) : Infinity,
            relativeSpeed: ship && berth ? relativeMotion(ship, berth).relative.length() : Infinity,
          };
        }) ?? [],
    services: station?.services ?? [],
    waypoint: waypoint?.toArray() ?? null,
  };
}
export type StationReadout = ReturnType<typeof stationTelemetry>;

export function freeBerthApproach(ports: StationReadout['ports']) {
  let count = 0;
  let distance = Infinity;
  let ready = false;
  for (const port of ports) {
    if (port.occupant) continue;
    count++;
    distance = Math.min(distance, port.approachDistance);
    ready ||=
      port.approachDistance <= DOCKING_CONFIG.requestRange &&
      port.relativeSpeed < DOCKING_CONFIG.requestMaxSpeed;
  }
  return { count, distance, ready };
}
