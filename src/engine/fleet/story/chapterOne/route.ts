import { Vector3 } from '@/engine/math/linear';
import { HYPERSPACE_MOTION } from '@/engine/navigation/HyperspaceController';
import {
  departureWindow,
  planDepartureDirection,
  routeArrival,
  travelDirection,
} from '@/engine/navigation/hyperspaceRoute';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { moon, snow, wreck } from './bindings';

// Fixed itinerary. Prepare both sets before starting the chapter. Ordinary
// navigation and the player's deployed fleet never enter these local frames.
export function prepareRoute() {
  const from = SYSTEMS.find((s) => s.id === 'vesper'),
    to = SYSTEMS.find((s) => s.id === 'solara');
  if (!from || !to?.bodies.some((b) => b.id === moon && b.parentId === wreck.body))
    throw Error('Missing hospital system');
  const source = new SystemRuntime(from, 30),
    destination = new SystemRuntime(to, 30);
  const clearing = scenarioPose(source, snow),
    crash = scenarioPose(destination, wreck);
  const direction = travelDirection(from, to);
  const waypoint = new Vector3().fromArray(clearing.position);
  const center = source.positions.get(snow.body);
  if (!center) throw Error('Missing clearing');
  waypoint.sub(center).normalize().multiplyScalar(260000).add(center);
  const heading = planDepartureDirection(
    source,
    waypoint,
    direction,
    HYPERSPACE_MOTION.entryDistanceM,
    departureWindow(from, to),
  );
  if (!heading) throw Error('Blocked launch waypoint');
  const approach = routeArrival(
    destination,
    direction,
    HYPERSPACE_MOTION.exitDistanceM,
    undefined,
    wreck.body,
  );
  const emergency = planDepartureDirection(
    destination,
    approach.position,
    direction.clone().negate(),
    HYPERSPACE_MOTION.entryDistanceM,
    departureWindow(to, from),
  );
  if (!emergency) throw Error('Blocked emergency bearing');
  return { clearing, crash, waypoint, heading, approach, escape: emergency };
}
