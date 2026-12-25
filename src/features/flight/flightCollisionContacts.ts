import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { ENEMY_SHIP, PLAYER_SHIP, PRACTICE_TARGET } from '@/engine/combat/config';
import { Vector3 } from '@/engine/math/linear';
import type { WorldSnapshot } from '@/engine/network/protocol';
import type { CollisionContact } from '@/engine/simulation/collisionForecast';

export function* flightCollisionContacts(
  simulation: CombatSimulation,
  snapshot?: WorldSnapshot,
): Generator<CollisionContact> {
  if (snapshot) {
    // Interpolated render poses lag the pilot. Use only contacts in the latest snapshot.
    const position = new Vector3();
    const velocity = new Vector3();
    for (const ship of snapshot.ships) {
      if (ship.id === snapshot.playerId || ship.hull <= 0 || ship.transferring) continue;
      const config = ship.player ? PLAYER_SHIP : ship.stationary ? PRACTICE_TARGET : ENEMY_SHIP;
      yield {
        id: ship.id,
        kind: 'ship',
        name: ship.name,
        position: position.fromArray(ship.flight.position),
        velocity: velocity.fromArray(ship.flight.velocity),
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
