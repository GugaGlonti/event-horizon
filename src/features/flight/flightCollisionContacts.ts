import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { ENEMY_SHIP, PLAYER_SHIP, PRACTICE_TARGET } from '@/engine/combat/config';
import { Vector3 } from '@/engine/math/linear';
import type { WorldSnapshot } from '@/engine/network/protocol';
import type { CollisionContact } from '@/engine/simulation/collisionForecast';
import {
  ORBITAL_TRAFFIC_RANGE,
  orbitalGates,
  orbitalTraffic,
} from '@/engine/stations/orbitalTraffic';
import { stationPose } from '@/engine/stations/stationGeometry';

export function* flightCollisionContacts(
  simulation: CombatSimulation,
  snapshot?: WorldSnapshot,
): Generator<CollisionContact> {
  const stations = simulation.stations;
  if (stations) {
    const time = snapshot?.time ?? stations.world.time;
    const local = snapshot?.ships.find((ship) => ship.id === snapshot.playerId);
    const origin = local
      ? new Vector3().fromArray(local.flight.position)
      : simulation.player.position;
    for (const station of stations.world.definition.stations ?? []) {
      if (!orbitalGates(station.id).length) continue;
      const pose = stationPose(stations.world, station);
      if (pose.position.distanceToSquared(origin) > (2 * ORBITAL_TRAFFIC_RANGE) ** 2) continue;
      const row = snapshot?.gateClocks?.find((clock) => clock.stationId === station.id);
      const delays = snapshot ? row?.delays : stations.traffic.delays(station.id, time);
      const held = snapshot ? row?.held : stations.traffic.heldMask(station.id);
      for (const ship of orbitalTraffic(station.id, time, delays, held)) {
        // The HUD's existing closest-pass model uses spheres. Actual impacts
        // use the oriented hull and articulated equipment in station space.
        yield {
          id: ship.id,
          kind: 'ship',
          name: ship.name,
          position: new Vector3()
            .fromArray(ship.position)
            .applyQuaternion(pose.orientation)
            .add(pose.position),
          velocity: new Vector3()
            .fromArray(ship.velocity)
            .applyQuaternion(pose.orientation)
            .add(pose.velocity),
          radius: Math.hypot(...ship.size) / 2,
        };
      }
    }
  }
  if (snapshot) {
    // Interpolated render poses lag the pilot. Use only contacts in the latest snapshot.
    for (const ship of snapshot.ships) {
      if (ship.id === snapshot.playerId || ship.hull <= 0 || ship.transferring) continue;
      const config = ship.player ? PLAYER_SHIP : ship.stationary ? PRACTICE_TARGET : ENEMY_SHIP;
      yield {
        id: ship.id,
        kind: 'ship',
        name: ship.name,
        position: new Vector3().fromArray(ship.flight.position),
        velocity: new Vector3().fromArray(ship.flight.velocity),
        radius: config.radius,
      };
    }
    return;
  }

  for (const ship of simulation.ships.values()) {
    if (ship === simulation.player || ship.health.destroyed || ship.transferring) continue;
    yield {
      id: ship.id,
      kind: 'ship',
      name: ship.config.name,
      position: ship.position,
      velocity: ship.velocity,
      radius: ship.radius,
    };
  }
  for (const obstacle of simulation.obstacles) {
    if (obstacle.kind === 'asteroid') yield { ...obstacle, kind: 'asteroid', name: 'Asteroid' };
  }
}
