import { Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { validateSystem } from './validateSystem';
import type { CelestialDefinition, Position3, StarSystemDefinition } from './worldTypes';

/** Pure analytical orbits: identical system/time produces identical positions, regardless of FPS. */
export function orbitalOffset(
  orbit: NonNullable<CelestialDefinition['orbit']>,
  time: number,
  out: Vector3,
) {
  const angle = orbit.phase + ((time % orbit.period) / orbit.period) * Math.PI * 2;
  return out.set(
    Math.cos(angle) * orbit.radius,
    Math.sin(angle) * orbit.radius * Math.sin(orbit.inclination),
    Math.sin(angle) * orbit.radius * Math.cos(orbit.inclination),
  );
}

export function systemBodyPositionAt(
  system: StarSystemDefinition,
  body: CelestialDefinition,
  time: number,
  out: Vector3,
) {
  out.set(0, 0, 0);
  const offset = new Vector3();
  let current: CelestialDefinition | undefined = body;
  while (current) {
    out.add(
      current.orbit
        ? orbitalOffset(current.orbit, time, offset)
        : offset.fromArray(current.position ?? [0, 0, 0]),
    );
    const parentId: string | undefined = current.parentId;
    current = parentId ? system.bodies.find((candidate) => candidate.id === parentId) : undefined;
  }
  return out;
}

/** CPU-only system state. Parent relationships are sorted once; vectors are reused. */
export class SystemRuntime {
  readonly definition: StarSystemDefinition;
  readonly positions = new Map<string, Vector3>();
  private readonly ordered: CelestialDefinition[] = [];
  private readonly surfaceSites: {
    body: CelestialDefinition;
    points: { local: Vector3; position: Vector3 }[];
  }[] = [];
  time = 0;

  constructor(definition: StarSystemDefinition, time = 0) {
    validateSystem(definition);
    this.definition = definition;
    const visit = (body: CelestialDefinition) => {
      if (this.positions.has(body.id)) return;
      if (body.parentId) {
        const parent = definition.bodies.find((candidate) => candidate.id === body.parentId);
        if (parent) visit(parent);
      }
      this.positions.set(body.id, new Vector3());
      this.ordered.push(body);
    };
    for (const body of definition.bodies) visit(body);
    for (const station of definition.stations ?? []) this.positions.set(station.id, new Vector3());
    // Catalogue sites are fixed in the body frame. Sample terrain once per
    // runtime, then move the same navigation vectors with the analytical body.
    for (const body of definition.bodies) {
      const points = [
        ...(body.landingZones ?? []),
        ...(body.pointsOfInterest ?? []),
        ...(body.settlements ?? []),
      ].map((point) => {
        const local = surfaceDirection(point.latitude, point.longitude);
        local.multiplyScalar(body.radius + surfaceHeight(body, local) + 2);
        const position = new Vector3();
        this.positions.set(point.id, position);
        return { local, position };
      });
      if (points.length) this.surfaceSites.push({ body, points });
    }
    this.update(time);
  }

  bodyPositionAt(body: CelestialDefinition, time: number, out: Vector3) {
    return systemBodyPositionAt(this.definition, body, time, out);
  }

  update(time: number) {
    if (!Number.isFinite(time) || time < 0)
      throw new RangeError('System time must be finite and nonnegative.');
    this.time = time;
    for (const body of this.ordered) {
      const position = this.positions.get(body.id);
      if (!position) continue;
      if (body.orbit) orbitalOffset(body.orbit, time, position);
      else position.fromArray(body.position ?? [0, 0, 0]);
      if (body.parentId) {
        const parent = this.positions.get(body.parentId);
        if (parent) position.add(parent);
      }
    }
    for (const station of this.definition.stations ?? []) {
      const position = this.positions.get(station.id);
      if (!position) continue;
      if (station.surfaceAnchor) {
        const body = this.definition.bodies.find((b) => b.id === station.parentId);
        if (body)
          surfaceDirection(
            station.surfaceAnchor.latitude,
            station.surfaceAnchor.longitude,
            position,
          )
            .multiplyScalar(body.radius + station.surfaceAnchor.elevation)
            .applyQuaternion(bodyRotation(body, time));
        // Surface navigation points at a usable approach beacon, away from civic buildings.
        const port = station.ports[0];
        if (body && port) {
          const local = surfaceDirection(
            station.surfaceAnchor.latitude,
            station.surfaceAnchor.longitude,
          );
          const frame = bodyRotation(body, time)
            .multiply(tangentFrame(local))
            .multiply(new Quaternion().fromArray(station.orientation));
          position.add(new Vector3().fromArray(port.approach).applyQuaternion(frame));
        }
      } else position.fromArray(station.position);
      if (station.orbit) position.add(orbitalOffset(station.orbit, time, new Vector3()));
      const parent = station.parentId && this.positions.get(station.parentId);
      if (parent) position.add(parent);
    }
    for (const { body, points } of this.surfaceSites) {
      const center = this.positions.get(body.id);
      if (!center) continue;
      const rotation = bodyRotation(body, time);
      for (const { local, position } of points)
        position.copy(local).applyQuaternion(rotation).add(center);
    }
  }

  arrival(spawnId = this.definition.arrivalId): {
    position: Position3;
    orientation: readonly [number, number, number, number];
  } {
    const spawn = this.definition.spawns.find((candidate) => candidate.id === spawnId);
    if (!spawn) throw new Error('Unknown arrival point.');
    const position = new Vector3().fromArray(spawn.offset);
    if (spawn.bodyId) {
      const anchor = this.positions.get(spawn.bodyId);
      if (!anchor) throw new Error('Unknown arrival anchor.');
      position.add(anchor);
    }
    // A moving moon may cross a configured arrival. Move above the entire local system if necessary.
    if (
      this.definition.bodies.some(
        (body) => position.distanceTo(this.positions.get(body.id) ?? position) < body.radius + 100,
      )
    ) {
      let ceiling = position.y;
      for (const body of this.definition.bodies)
        ceiling = Math.max(ceiling, (this.positions.get(body.id)?.y ?? 0) + body.radius + 500);
      position.y = ceiling;
    }
    return {
      position: position.toArray() as [number, number, number],
      orientation: spawn.orientation,
    };
  }
}
