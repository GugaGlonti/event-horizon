import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { escort } from '@/engine/combat/capital';
import { squadmates } from '@/engine/combat/targeting';
import { sweepSphere } from '@/engine/physics/spheres';

/** Network snapshots carry missile motion but omit locks. Also catch unguided intercepts. */
export function missileInbound(
  { player, projectiles, ships }: CombatSimulation,
  networkPilot?: string,
) {
  for (const shot of projectiles) {
    if (shot.kind !== 'missile' || shot.owner === player.id || shot.owner === networkPilot)
      continue;
    if (shot.team === player.team && (!networkPilot || escort(shot.owner))) continue;
    if (squadmates(ships.get(shot.owner), player)) continue;
    if (shot.targetId) {
      if (shot.targetId === player.id || shot.targetId === networkPilot) return true;
      continue;
    }
    const time = Math.min(shot.life, shot.range / shot.speed);
    if (
      sweepSphere(
        shot.position.x - player.position.x,
        shot.position.y - player.position.y,
        shot.position.z - player.position.z,
        (shot.velocity.x - player.velocity.x) * time,
        (shot.velocity.y - player.velocity.y) * time,
        (shot.velocity.z - player.velocity.z) * time,
        shot.radius + player.radius,
      ) !== null
    )
      return true;
  }
  return false;
}
