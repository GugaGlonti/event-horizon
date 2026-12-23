import { Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import type { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { traceStation } from '@/engine/stations/stationGeometry';

export const COLLISION_WARNING_SECONDS = 8;
export const COLLISION_IMMINENT_SECONDS = 3;

export interface CollisionWarning {
  readonly name: string;
  readonly seconds: number;
}

export interface CollisionContact {
  readonly name: string;
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly radius: number;
}

/** Time to first danger at current velocity, in logical coordinates. Does not advance physics. */
export function forecastCollision(
  position: Readonly<Vector3>,
  velocity: Readonly<Vector3>,
  radius: number,
  environment: PlanetaryEnvironment,
  contacts: Iterable<CollisionContact>,
): CollisionWarning | null {
  const horizon = COLLISION_WARNING_SECONDS;
  const end = new Vector3().copy(position).addScaledVector(velocity, horizon);
  const relative = new Vector3();
  const motion = new Vector3();
  let name = '';
  let first = Infinity;
  const checkSphere = (contactName: string, contactRadius: number) => {
    const fraction = sweepSphere(
      relative.x,
      relative.y,
      relative.z,
      motion.x,
      motion.y,
      motion.z,
      radius + contactRadius,
    );
    if (
      fraction === null ||
      fraction >= first ||
      relative.addScaledVector(motion, fraction).dot(motion) >= -1e-8
    )
      return;
    first = fraction;
    name = contactName;
  };

  for (const contact of contacts) {
    relative.subVectors(position, contact.position);
    motion.subVectors(velocity, contact.velocity).multiplyScalar(horizon);
    checkSphere(contact.name, contact.radius);
  }

  const { world } = environment;
  const future = new Vector3();
  for (const body of world.definition.bodies) {
    const center = world.positions.get(body.id);
    if (body.terrain || !center) continue;
    world.bodyPositionAt(body, world.time + horizon, future);
    relative.subVectors(position, center);
    motion.subVectors(end, future).sub(relative);
    checkSphere(body.name, body.radius);
  }

  const terrain = environment.forecastImpact(position, end, horizon);
  if (terrain && terrain.fraction < first) {
    first = terrain.fraction;
    name = `${terrain.body.name} surface`;
  }

  const station = traceStation(world, position, end, radius, horizon, 'start');
  if (station && station.fraction < first) {
    first = station.fraction;
    name =
      world.definition.stations?.find(({ id }) => id === station.stationId)?.name ?? 'Facility';
  }
  return first === Infinity ? null : { name, seconds: first * horizon };
}
