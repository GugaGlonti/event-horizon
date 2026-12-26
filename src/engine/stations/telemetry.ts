import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { carrier } from '@/engine/combat/capital';
import { portFits } from '@/engine/fleet/definitions';
import { Vector3, type VectorLike } from '@/engine/math/linear';
import { DOCKING_CONFIG } from './config';
import { dockingGuidancePoint, portPose, stationPose } from './stationGeometry';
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
  const model = ship?.config.fit?.model;
  let station =
    operations?.facility(state.stationId ?? targetId) ??
    stationForTarget(operations?.world.definition.stations, state.stationId ?? targetId);
  if (!station && ship && operations) {
    station = operations.facility(carrier);
    let nearest = station
      ? stationPose(operations.world, station).position.distanceTo(ship.position)
      : Infinity;
    for (const candidate of operations.world.definition.stations ?? []) {
      const distance = stationPose(operations.world, candidate).position.distanceTo(ship.position);
      if (distance < nearest) {
        nearest = distance;
        station = candidate;
      }
    }
  }
  const port = station?.ports.find((p) => p.id === state.portId);
  const pose = operations && station && port ? portPose(operations.world, station, port) : null;
  const waypoint =
    pose &&
    (state.phase === 'taking-off' && state.offset
      ? new Vector3().fromArray(state.offset).applyQuaternion(pose.orientation).add(pose.position)
      : dockingGuidancePoint(pose, state.phase, ship?.position ?? pose.position));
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
        .filter((port) => !model || portFits(model, port.kind, port.clearance))
        .map((port) => {
          const berth = operations && portPose(operations.world, station, port);
          return {
            id: port.id,
            name: port.name,
            kind: port.kind,
            occupant: operations?.occupancy.get(`${station.id}/${port.id}`) ?? null,
            approachDistance: ship && berth ? ship.position.distanceTo(berth.approach) : Infinity,
            relativeSpeed: ship && berth ? ship.velocity.distanceTo(berth.velocity) : Infinity,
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
