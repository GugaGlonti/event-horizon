import {
  type BoardingLayout,
  boardingLayouts,
  peregrine,
} from '@/engine/characters/boardingLayout';
import type { WalkingInput } from '@/engine/characters/CharacterController';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { ResidentPath } from '@/engine/characters/residentPath';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { Vector3, type VectorLike } from '@/engine/math/linear';
import { Contact, sweepCapsule } from '@/engine/physics/capsule';
import { type Destination, destination, instance } from './destination';
import type { StationSimulation } from './StationSimulation';
import type { StationDefinition } from './stationTypes';
import { rotate } from './structureFrame';
import { stationServices } from './structureServices';
import { levelSupport, structureWalk } from './structureWalk';

// Keep orbit/body motion and services on the host. A construction revision gets
// a fresh definition, never a mutation of a cached production collision set.
export function constructedStation(
  site: Destination,
  host: Omit<StationDefinition, 'id' | 'boxes' | 'ports'>,
): StationDefinition {
  return { ...host, id: site.graph.id, boxes: site.graph.boxes, ports: site.graph.ports };
}
export function lineOfSight(
  obstacles: ResidentPath['obstacles'],
  from: VectorLike,
  to: VectorLike,
) {
  const hit = new Contact(),
    delta = new Vector3().subVectors(to, from);
  for (const box of obstacles) {
    sweepCapsule(from, delta, 0.015, 0, box, hit);
    if (hit.time < 1) return false;
  }
  return true;
}

// One instance per authoritative facility. Resolve a pilot from the simulation,
// never accept a position or berth supplied by a client.
export function destinationAccess(site: Destination, stations: StationSimulation) {
  const services = stationServices(site);
  const visits = new Map<string, ReturnType<typeof board>>();
  function lease(id: string) {
    const current = stations.leases.get(id);
    if (
      !current ||
      current.stationId !== site.graph.id ||
      current.approach !== null ||
      stations.occupancy.get(`${current.stationId}/${current.portId}`) !== id ||
      stations.ships.get(id)?.controller.surface.phase !== 'landed' ||
      stations.ships.get(id)?.health.destroyed
    )
      return;
    return current;
  }
  function board(id: string, layout: BoardingLayout) {
    const token = lease(id);
    const port = site.graph.ports.find((p) => p.id === token?.portId);
    if (!token || !port || Math.abs(port.orientation[0]) + Math.abs(port.orientation[2]) > 1e-6)
      return;
    const [x, y, z] = port.position;
    const angle = -2 * Math.atan2(port.orientation[1], port.orientation[3]);
    const local = destination(
      site.graph.id,
      site.sections.map((r) =>
        instance(r.key, r.plan, rotate([r.x - x, r.y - y, r.z - z], angle), r.turn + angle),
      ),
    );
    let access: ShipBoarding | undefined;
    const run = structureWalk(local, 0, () => {
      const pose = access?.walker?.pose;
      return pose ? pose.position.y - pose.airborneHeight : surveyDeckY;
    });
    const deck = { ...run.deck, layout, obstacles: [...run.deck.obstacles, ...layout.hull] };
    access = new ShipBoarding(id, [], deck);
    return { access, token, run, port, local };
  }
  function leave(id: string) {
    for (const a of services.stations) if (a.occupant === id) services.release(a.key, id);
  }
  function release(id: string) {
    visits.delete(id);
    leave(id);
  }
  function visit(id: string) {
    const v = visits.get(id);
    if (!v || lease(id) !== v.token) {
      release(id);
      return;
    }
    return v;
  }
  function request(id: string) {
    let v = visit(id);
    if (!v) {
      const model = stations.ships.get(id)?.config.fit?.model;
      v = board(id, model ? boardingLayouts[model] : peregrine);
      if (!v) return false;
      visits.set(id, v);
    }
    if (
      v.access.inReach &&
      Math.abs((v.access.walker?.pose.position.y ?? Infinity) - v.access.landingY) > 0.35
    )
      return false;
    if (!v.access.request()) return false;
    leave(id);
    return true;
  }
  // Claims are scoped to this lease and to a live, supported approach.
  function claim(id: string, key: string) {
    const v = visit(id);
    const p = v?.access.walker?.pose.position;
    if (!p || !v?.access.walker?.grounded || v.access.mode !== 'walking') return false;
    const a = v.run.services.near(p);
    if (!a || a.key !== key || services.stations.some((s) => s.occupant === id)) return false;
    return services.reserve(key, id);
  }
  function tick(id: string, dt: number, input: WalkingInput) {
    const v = visit(id);
    if (!v) return false;
    v.access.tick(dt, input);
    const p = v.access.walker?.pose.position;
    for (const a of services.stations)
      if (
        a.occupant === id &&
        (!p || v.run.services.near(p)?.key !== a.key || a.needs?.some((u) => !services.powered(u)))
      )
        services.release(a.key, id);
    return true;
  }
  function focus(id: string, key: string) {
    const v = visit(id);
    const p = v?.access.walker?.pose.position;
    if (!v || !p || v.access.mode !== 'walking') return;
    const marks = v.local.graph.marks;
    const m = marks.find((m) => m.id === key);
    if (!m || (m.kind !== 'mission' && m.kind !== 'conversation')) return;
    const target = new Vector3(...m.at);
    if (target.distanceTo(p) > 2.25) return;
    target.y += 0.62;
    if (!lineOfSight(v.run.deck.obstacles, new Vector3(p.x, p.y + 0.62, p.z), target)) return;
    const camera = marks.find(
      (c) =>
        c.kind === 'camera' &&
        c.id.split('/')[0] === key.split('/')[0] &&
        lineOfSight(v.run.deck.obstacles, new Vector3(...c.at), target),
    );
    return { mark: m, camera };
  }
  return { request, visit, release, services, claim, leave, tick, focus };
}
export function residentPassage(run: ReturnType<typeof structureWalk>, from: Vector3, to: Vector3) {
  const path = new ResidentPath();
  path.obstacles = run.deck.obstacles;
  if (!path.clear(from, to)) return false;
  const n = Math.max(1, Math.ceil(from.distanceTo(to) / 0.2));
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = from.x + (to.x - from.x) * t,
      z = from.z + (to.z - from.z) * t;
    if (!levelSupport(run.deck.floor, x, z, from.y + (to.y - from.y) * t)) return false;
  }
  return true;
}
