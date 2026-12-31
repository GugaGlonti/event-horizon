import { lateralSpeedLimit } from '@/engine/navigation/autopilotSpeed';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { CombatShip } from './combatTypes';
import { COMBAT_TURN } from './config';

// The fitted jets must bend the trajectory and the nose must keep up.
// Solve v / r <= steeringRateAt(v) below the lateral and drive ceilings.
export function combatTurnSpeed(ship: FlightController, radius: number = COMBAT_TURN.outerRadius) {
  let high = lateralSpeedLimit(radius * COMBAT_TURN.lateralShare, ship);
  if (high <= radius * ship.steeringRateAt(high)) return high;
  let low = 0;
  for (let i = 0; i < 16; i++) {
    const speed = (low + high) / 2;
    if (speed <= radius * ship.steeringRateAt(speed)) low = speed;
    else high = speed;
  }
  return low;
}

/** Read-only, sampled with the combat instruments. Positive means closing. */
export function combatGuidance(player: CombatShip, target: CombatShip) {
  const ship = player.controller;
  const line = target.position.clone().sub(player.position);
  const distance = line.length();
  const closingSpeed =
    distance > 0 ? (line.dot(player.velocity) - line.dot(target.velocity)) / distance : 0;
  return {
    distance,
    closingSpeed,
    ownSpeed: player.velocity.length(),
    turnBand:
      ship.transit && !ship.flightLocked && ship.fuelFraction > 0
        ? {
            low: combatTurnSpeed(ship, COMBAT_TURN.innerRadius),
            high: combatTurnSpeed(ship),
          }
        : null,
  };
}
