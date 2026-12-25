import { Vector3 } from '@/engine/math/linear';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Obstacle } from './combatTypes';

export function addSystemObstacles(world: SystemRuntime, obstacles: Obstacle[]) {
  const add = (id: string, kind: Obstacle['kind'], radius: number, position: Vector3) => {
    obstacles.push({
      id,
      kind,
      radius,
      inverseMass: 0,
      layer: 2,
      mask: 5,
      position,
      previous: position.clone(),
      velocity: new Vector3(),
    });
  };
  for (const body of world.definition.bodies) {
    const center = world.positions.get(body.id);
    if (center) add(`body:${body.id}`, 'celestial', body.radius, center.clone());
  }
  world.definition.fixedAsteroids?.forEach((rock, index) => {
    add(`range-rock:${index}`, 'asteroid', rock.radius, new Vector3().fromArray(rock.position));
  });
}
