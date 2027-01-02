import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { GEAR_CLEARANCE } from '@/engine/fleet/definitions';
import { Quaternion, quaternionFromBasis, Vector3 } from '@/engine/math/linear';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { waterLevel } from '@/engine/planetary/inlandWater';
import type { SurfaceState } from '@/engine/planetary/planetTypes';
import { type SurfaceConditions, surfaceConditions } from '@/engine/planetary/surfaceConditions';
import { terrainHeight, terrainNormal } from '@/engine/planetary/terrain';
import { traceStation } from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { type BoardingLayout, peregrine } from './boardingLayout';
import type { CharacterController } from './CharacterController';
import type { Concourse } from './concourse';
import { type Deck, supportAt, surveyDeckY, type Tread, treadHeight } from './deck';
import type { DeckAnchor } from './peregrineBoarding';
import { settlementWalk, streetLink, streetRamp } from './settlementWalk';
import { SurfacePilot } from './surfacePilot';
import { type WalkingObstacle, WalkingScenery } from './walkingScenery';

// The lab starts on a measured, dry bank. +X in the ship frame points toward the river.
export const bank = {
  kind: 'surface',
  body: 'pelagos',
  latitude: 0.0105,
  longitude: 2.2393 + 79 / 186000,
  altitude: 18,
} as const;
export function bankFrame(body: CelestialDefinition) {
  const up = surfaceDirection(bank.latitude, bank.longitude);
  const height = terrainHeight(body, up);
  const normal = terrainNormal(body, up);
  if (!body.landable || height <= waterLevel(body, up) || normal.dot(up) < 0.99)
    throw new Error('Unsafe Silver Run landing');
  return {
    up,
    center: up.clone().multiplyScalar(body.radius + height + GEAR_CLEARANCE),
    rotation: tangentFrame(normal),
  };
}

// A save carries only the rotating anchor and heading. Recompute the ground from
// the current catalogue before placing the hull or building a walking surface.
export function landingFrame(
  body: CelestialDefinition,
  anchor: NonNullable<SurfaceState['anchor']>,
  orientation: NonNullable<SurfaceState['orientation']>,
) {
  const up = new Vector3().fromArray(anchor);
  const rotation = new Quaternion().fromArray(orientation);
  if (
    !body.landable ||
    !(Math.abs(up.lengthSq() - 1) < 1e-8 && Math.abs(rotation.lengthSq() - 1) < 1e-8)
  )
    return null;
  const height = terrainHeight(body, up);
  const normal = terrainNormal(body, up);
  if (
    height <= waterLevel(body, up) ||
    normal.dot(up) < SURFACE_FLIGHT_CONFIG.minLandingSlopeAlignment ||
    new Vector3(0, 1, 0).applyQuaternion(rotation).dot(normal) < 1 - 1e-6
  )
    return null;
  return { up, rotation, center: up.clone().multiplyScalar(body.radius + height + GEAR_CLEARANCE) };
}

type Frame = ReturnType<typeof bankFrame>;

// Share the metre grid and triangle split between the feet and the visible inlay.
export class WalkingPatch {
  private readonly body: CelestialDefinition;
  private readonly inverse: Quaternion;
  private readonly point = new Vector3();
  private readonly heights: Float64Array;
  private readonly land: Uint8Array;
  private complete = false;
  readonly width: number;
  readonly left: number;
  readonly back: number;
  readonly frame: Frame;
  readonly solids: WalkingObstacle[] = [];
  readonly sceneryCount: number;
  readonly city;
  readonly props;
  private readonly patch: Tread = { x: 0, z: 0, height: 0, grade: 0, width: 1, depth: 1 };

  constructor(
    body: CelestialDefinition,
    frame: Frame,
    kind: 'lab' | 'ship' | 'trail',
    world?: SystemRuntime,
    scenery?: WalkingScenery,
  ) {
    this.frame = frame;
    // Keep the full lab riverbank and the existing landing patch for boarding.
    const half = kind === 'ship' ? 24 : 14;
    this.left = kind === 'lab' ? -12 : -half;
    this.back = kind === 'lab' ? -16 : -half;
    this.width = kind === 'lab' ? 53 : 2 * half + 1;
    this.heights = new Float64Array(this.width * (1 - 2 * this.back)).fill(Number.NaN);
    this.land = new Uint8Array(this.heights.length);
    this.body = body;
    this.inverse = frame.rotation.clone().invert();
    const reach = half * Math.SQRT2 + 5;
    this.props = scenery?.collect(body, frame, reach, this.solids) ?? [];
    this.sceneryCount = this.solids.length;
    this.city = scenery && settlementWalk(body, frame, reach, this.solids, world);
  }

  // The room needs only the cells touched by collision probes. The visible
  // inlay requests the entire grid once, using the exact same corner samples.
  private corner(i: number) {
    if (!Number.isNaN(this.heights[i])) return;
    const { frame, body, point: p } = this;
    const x = this.left + (i % this.width),
      z = Math.floor(i / this.width) + this.back;
    let y = surveyDeckY;
    for (let j = 0; j < 2; j++) {
      p.set(x, y, z).applyQuaternion(frame.rotation).add(frame.center).normalize();
      const h = terrainHeight(body, p);
      if (j === 1) this.land[i] = Number(h > waterLevel(body, p));
      y = p
        .multiplyScalar(body.radius + h)
        .sub(frame.center)
        .applyQuaternion(this.inverse).y;
    }
    this.heights[i] = y;
  }
  private fillGrid() {
    if (this.complete) return;
    for (let i = 0; i < this.heights.length; i++) this.corner(i);
    this.complete = true;
  }
  get elevations() {
    this.fillGrid();
    return this.heights;
  }
  get dry() {
    this.fillGrid();
    return this.land;
  }

  sample(x: number, z: number, paved = true, referenceY?: number) {
    const ride = paved && this.city?.transit?.sample(x, z, referenceY);
    if (ride) return ride;
    const i = Math.floor(x),
      j = Math.floor(z);
    const { left: low, width: side } = this;
    const extent = -this.back;
    // Leave the dropped seam of the close mesh outside the walking area.
    if (i <= low || i >= low + side - 2 || j <= -extent || j >= extent - 1) return;
    const k = (j + extent) * side + i - low;
    if (!this.complete) {
      this.corner(k);
      this.corner(k + 1);
      this.corner(k + side);
      this.corner(k + side + 1);
    }
    const dry = !!(
      this.land[k] &&
      this.land[k + 1] &&
      this.land[k + side] &&
      this.land[k + side + 1]
    );
    const dx = x - i,
      dz = z - j;
    const a = this.heights[k] ?? 0,
      b = this.heights[k + 1] ?? 0,
      c = this.heights[k + side] ?? 0,
      d = this.heights[k + side + 1] ?? 0;
    const gx = dx + dz <= 1 ? b - a : d - c;
    const gz = dx + dz <= 1 ? c - a : d - b;
    const gentle = Math.hypot(gx, gz) <= Math.tan(Math.PI / 6);
    const p = this.patch;
    p.x = x;
    p.z = z;
    p.grade = -gz;
    p.height = dx + dz <= 1 ? a + dx * gx + dz * gz : d + (dx - 1) * gx + (dz - 1) * gz;
    if (paved && this.city) return this.city.support(p, dry, gentle, referenceY);
    return dry && gentle ? p : undefined;
  }
}

// Project the old right axis onto the next tangent plane. A longitude-based
// heading would flip at a pole and turn a held forward input around.
function transportedFrame(up: Vector3, previous: Quaternion) {
  const east = new Vector3(1, 0, 0).applyQuaternion(previous);
  const south = new Vector3().crossVectors(east, up).normalize();
  east.crossVectors(up, south);
  return quaternionFromBasis(new Quaternion(), east, up, south).normalize();
}

// Only the public apron connects to the surface. The station lease, physical
// exit point and all room interactions remain in the original berth coordinates.
export function portWalk(world: SystemRuntime, site: Concourse) {
  const body = world.definition.bodies.find((b) => b.id === site.port.body);
  const station = world.definition.stations?.find((s) => s.id === site.port.station);
  const pad = station?.ports.find((p) => p.id === site.pad);
  const anchor = station?.surfaceAnchor;
  if (!anchor || !pad || !body) return null;
  const up = surfaceDirection(anchor.latitude, anchor.longitude);
  const rotation = tangentFrame(up).multiply(new Quaternion().fromArray(station.orientation));
  const center = new Vector3()
    .fromArray(pad.position)
    .applyQuaternion(rotation)
    .addScaledVector(up, body.radius + anchor.elevation);
  rotation.multiply(new Quaternion().fromArray(pad.orientation));
  if (site.street) site.floor.push(...streetLink);
  return new BankWalk(body, { up: center.clone().normalize(), center, rotation }, world, site);
}

const empty = [] as const;
// Switch back to the original grid before reaching the parked ship. If the route
// back crosses a cliff or shore, never bypass hull collision on the trail.
const shipApproach = 11;
const hullClearance = 6;

export class BankWalk implements Deck {
  readonly layout: BoardingLayout;
  readonly id: string;
  readonly patrolSite: boolean;
  readonly body: CelestialDefinition;
  readonly pilot = new SurfacePilot();
  conditions: SurfaceConditions | undefined;
  private untilSample = 0;
  private readonly scenery = new WalkingScenery();
  private readonly homeObstacles;
  private readonly portPoint = new Vector3();
  private readonly inverseHome: Quaternion;
  readonly port: Concourse | undefined;
  get floor() {
    return this.roaming ? empty : (this.port?.floor ?? empty);
  }
  readonly frame: Frame;
  readonly direction;
  readonly orientation;
  readonly home: WalkingPatch;
  private ground: WalkingPatch;
  private readonly canRoam: boolean;
  readonly world: SystemRuntime | undefined;
  private readonly exitDirection: Vector3;
  private readonly point = new Vector3();
  private readonly listeners = new Set<() => void>();
  private readonly failedAt = new Vector3(Infinity, 0, 0);

  constructor(
    body: CelestialDefinition,
    landing?: Frame,
    world?: SystemRuntime,
    port?: Concourse,
    layout: BoardingLayout = port?.layout ?? peregrine,
  ) {
    this.layout = layout;
    const { entryX, entryZ } = layout;
    this.port = port;
    this.body = body;
    this.world = world;
    this.canRoam = !!landing && (!port || port.street);
    this.id = port?.id ?? (landing ? `${body.id}/terrain` : 'pelagos/silver-run');
    this.frame = landing ?? bankFrame(body);
    const survey = body.landingZones?.find((zone) => zone.id === 'pelagos-survey');
    this.patrolSite = !!(
      landing &&
      !port &&
      survey &&
      surfaceDirection(survey.latitude, survey.longitude).distanceTo(landing.up) * body.radius <
        survey.radius * 0.7
    );

    this.direction = this.frame.up.toArray();
    this.orientation = this.frame.rotation.toArray();
    this.home = this.ground = new WalkingPatch(
      body,
      this.frame,
      landing ? 'ship' : 'lab',
      world,
      landing && !port ? this.scenery : undefined,
    );
    this.homeObstacles = port?.obstacles ?? [...layout.hull, ...this.home.solids];
    this.inverseHome = this.frame.rotation.clone().invert();
    this.exitDirection = new Vector3(entryX, surveyDeckY, entryZ)
      .applyQuaternion(this.frame.rotation)
      .add(this.frame.center)
      .normalize();
    this.checkConditions();
  }

  // The ship and the walking pilot can be on opposite sides of a rotating
  // world. Recheck immediately at handoff and every 0.1 s of active play.
  checkConditions(position?: Vector3, dt = 0) {
    if ((!this.canRoam && !this.port?.surface) || !this.body.gravity) return;
    this.untilSample -= dt;
    if (dt > 0 && this.untilSample > 1e-8) return;
    this.untilSample = 0.1;
    const local = position ? this.bodyPoint(position, this.point).normalize() : this.frame.up;
    this.conditions = surfaceConditions(this.body, local, this.world);
  }

  sheltered(position: Vector3) {
    if (!this.roaming) return !!this.port?.sheltered(position);
    const city = this.ground.city;
    return !!(city?.transit?.aboard(position) || city?.venueAt(position));
  }

  get wing() {
    return this.roaming ? undefined : this.port?.wing;
  }
  get range() {
    return this.roaming ? undefined : this.port?.range;
  }
  get roaming() {
    return this.ground !== this.home;
  }
  get obstacles() {
    return this.roaming ? this.ground.solids : this.homeObstacles;
  }
  current = () => this.ground;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  throwSurface(point: { x: number; y: number; z: number }): 'water' | 'ice' | 'dry' {
    if (this.port && !this.roaming) return 'dry';
    const { rotation, center } = this.ground.frame;
    const p = this.point.copy(point).applyQuaternion(rotation).add(center);
    const altitude = p.length() - this.body.radius;
    const wet = altitude <= waterLevel(this.body, p.normalize()) + 0.14;
    if ((this.conditions?.celsius ?? 20) < 0 && (wet || this.body.surface.pattern === 'ice'))
      return 'ice';
    return wet ? 'water' : 'dry';
  }
  belowTerrain(x: number, y: number, z: number) {
    const { rotation, center } = this.ground.frame;
    const p = this.point.set(x, y, z).applyQuaternion(rotation).add(center);
    const altitude = p.length() - this.body.radius;
    return altitude < terrainHeight(this.body, p.normalize());
  }

  sample(x: number, z: number, referenceY?: number) {
    if (this.port && !this.roaming) return supportAt(this.port, x, z, referenceY);
    const floor = this.ground.sample(x, z, true, referenceY);
    if (this.port && floor) {
      const p = this.toPort(this.portPoint.set(x, floor.height, z));
      if (
        Math.abs(p.x - streetRamp.x) <= streetRamp.width / 2 &&
        Math.abs(p.z - streetRamp.z) <= streetRamp.depth / 2
      ) {
        const rise = treadHeight(streetRamp, p.z) - p.y;
        if (rise > 0) floor.height += rise;
      }
    }
    if (floor && this.roaming && this.nearHull(this.ground, x, floor.height, z)) return;
    // A jump can clear a curb, but never start a descent off a viaduct
    // into the valley. Compare successive paw levels, not the airborne body.
    if (floor && referenceY !== undefined && this.ground.city && floor.height < referenceY - 0.65)
      return;
    return floor;
  }

  private toPort(point: Vector3) {
    return this.bodyPoint(point, this.portPoint)
      .sub(this.frame.center)
      .applyQuaternion(this.inverseHome);
  }

  private nearHull(ground: WalkingPatch, x: number, y: number, z: number) {
    const { center, rotation } = ground.frame;
    if (center.distanceToSquared(this.frame.center) > 32 ** 2) return false;
    const point = this.point.set(x, y, z).applyQuaternion(rotation).add(center);
    return point.distanceToSquared(this.frame.center) < hullClearance ** 2;
  }

  private refresh() {
    this.failedAt.set(Infinity, 0, 0);
    for (const listener of this.listeners) listener();
  }

  private trail(rotation: Quaternion) {
    const up = new Vector3(0, 1, 0).applyQuaternion(rotation);
    const center = up
      .clone()
      .multiplyScalar(this.body.radius + terrainHeight(this.body, up) + GEAR_CLEARANCE);
    return new WalkingPatch(this.body, { up, center, rotation }, 'trail', this.world, this.scenery);
  }

  // The landing anchor never changes. Retire the previous walking patch only
  // once the new tangent frame supports the same pilot and interpolation step.
  followWalker(walker: CharacterController) {
    if (!this.canRoam) return;
    const p = walker.pose.position;
    const previous = this.ground;
    const frame = previous.frame;
    const point = this.bodyPoint(p, this.point);
    let home = this.roaming && point.distanceToSquared(this.frame.center) < shipApproach ** 2;
    if (this.port) {
      if (!this.roaming && p.z < 58) return;
      const local = this.toPort(p);
      home =
        this.roaming && Math.abs(local.x - streetRamp.x) < 1.86 && local.z > 50 && local.z < 56;
    }
    if (!home && Math.max(Math.abs(p.x), Math.abs(p.z)) < (this.roaming ? 8 : 17)) return;
    if (this.failedAt.distanceToSquared(p) < 0.5 ** 2) return;
    // Shift by whole metres to keep the shared cells aligned along shorelines.
    point
      .set(Math.round(p.x), p.y - walker.pose.airborneHeight, Math.round(p.z))
      .applyQuaternion(frame.rotation)
      .add(frame.center);
    const next = home ? this.home : this.trail(transportedFrame(point.normalize(), frame.rotation));
    const inverse = next.frame.rotation.clone().invert();
    const offset = frame.center.clone().sub(next.frame.center).applyQuaternion(inverse);
    const rotation = inverse.multiply(frame.rotation);
    this.ground = next;
    if (!walker.reframe(rotation, offset)) {
      this.ground = previous;
      this.failedAt.copy(p);
      return;
    }
    this.refresh();
    return { rotation, offset };
  }

  // Server poses can arrive mid-jump, so do not require a grounded save point.
  followFrame(rotation: readonly number[]) {
    this.ground = this.trail(new Quaternion().fromArray(rotation).normalize());
    this.refresh();
  }

  resetGround() {
    if (!this.roaming) return;
    this.ground = this.home;
    this.checkConditions();
    this.refresh();
  }

  // A street bookmark is measured from the parked pad, not from the
  // transient walking grid. Place that grid under the bookmark and project
  // the authored heading onto its tangent plane. Ship and lease stay fixed.
  restoreStreet(anchor: Readonly<DeckAnchor>): DeckAnchor | undefined {
    if (!this.port?.street || !Number.isFinite(anchor.x + anchor.z)) return;
    const up = new Vector3(anchor.x, -8, anchor.z)
      .applyQuaternion(this.frame.rotation)
      .add(this.frame.center)
      .normalize();
    const rotation = transportedFrame(up, this.frame.rotation);
    if (!this.restoreGround(rotation.toArray(), 0, 0)) return;
    const relative = rotation.invert().multiply(this.frame.rotation);
    const heading = (yaw: number) => {
      const v = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(relative);
      return Math.atan2(v.x, v.z);
    };
    return { ...anchor, x: 0, z: 0, yaw: heading(anchor.yaw), orbit: heading(anchor.orbit) };
  }

  // A radial frame's rotation contains both its centre direction and heading.
  // Never let a restored remote patch overlap the hull without its collision.
  restoreGround(rotation: readonly number[], x: number, z: number, supportY?: number) {
    const q = new Quaternion().fromArray(rotation);
    if (!this.canRoam || rotation.length !== 4 || !(Math.abs(q.lengthSq() - 1) < 1e-8))
      return false;
    const ground = this.trail(q.normalize());
    const floor = ground.sample(x, z, true, supportY);
    if (!floor || this.nearHull(ground, x, floor.height, z)) return false;
    this.ground = ground;
    this.refresh();
    return true;
  }

  bodyPoint(position: Vector3, out: Vector3) {
    const { rotation, center } = this.ground.frame;
    return out.copy(position).applyQuaternion(rotation).add(center);
  }

  exitDistance(position: Vector3) {
    const up = this.bodyPoint(position, this.point).normalize();
    const dot = this.exitDirection.dot(up);
    const tangent = up.multiplyScalar(-dot).add(this.exitDirection);
    return this.body.radius * Math.atan2(tangent.length(), dot);
  }

  exitBearing(position: Vector3) {
    const up = this.bodyPoint(position, this.point).normalize();
    const tangent = up.multiplyScalar(-this.exitDirection.dot(up)).add(this.exitDirection);
    tangent.applyQuaternion(this.ground.frame.rotation.clone().invert());
    return Math.atan2(-tangent.x, -tangent.z);
  }

  apronGuidance(position: Vector3) {
    const { rotation } = this.ground.frame;
    const up = this.bodyPoint(position, this.point).normalize();
    const aligned = Math.abs(this.toPort(position).x - streetRamp.x) < 1.76;
    const target = new Vector3(
      streetRamp.x,
      streetRamp.height,
      streetRamp.z + (aligned ? -5 : streetRamp.depth / 2),
    )
      .applyQuaternion(this.frame.rotation)
      .add(this.frame.center)
      .normalize();
    const tangent = target.clone().addScaledVector(up, -target.dot(up));
    const distance = this.body.radius * Math.atan2(tangent.length(), target.dot(up));
    tangent.applyQuaternion(rotation.clone().invert());
    return { distance, bearing: Math.atan2(-tangent.x, -tangent.z) };
  }

  matches(surface: SurfaceState) {
    return (
      surface.bodyId === this.body.id &&
      !!surface.anchor &&
      !!surface.orientation &&
      surface.anchor.every((v, i) => v === this.direction[i]) &&
      surface.orientation.every((v, i) => v === this.orientation[i])
    );
  }

  exitClear() {
    const { entryX, entryZ, sillY, seatX, seatZ } = this.layout;
    // Keep the landing and turn clear in the direction of this hull's exit.
    // The full curved transfer is swept again when requested.
    const dx = entryX - seatX,
      dz = entryZ - seatZ;
    const length = Math.hypot(dx, dz);
    for (const { center, half, axis } of this.home.solids) {
      const c = axis?.x ?? 1,
        s = axis?.z ?? 0;
      if (center.y - half.y > sillY + 1 || center.y + half.y < surveyDeckY) continue;
      for (let d = 0; d <= length + 0.1; d += 0.2) {
        const x = seatX + (dx * d) / length - center.x,
          z = seatZ + (dz * d) / length - center.z;
        if (Math.abs(x * c + z * s) < half.x + 0.65 && Math.abs(z * c - x * s) < half.z + 0.65)
          return false;
      }
    }
    const start = this.layout.model === 'peregrine' ? 1.5 : entryX - 0.9;
    for (let x = start; x <= entryX + 0.9; x += 0.25)
      for (let z = entryZ - 0.65; z <= entryZ + 0.65; z += 0.25) {
        // The landing gear rests on terrain beneath any thin paving.
        const p = this.home.sample(x, z, false);
        if (!p || Math.abs(p.height - surveyDeckY) > 0.105) return false;
      }
    return true;
  }

  // Only for the authored lab start or a validated local save, never a live touchdown.
  place(world: SystemRuntime, { player, ships }: CombatSimulation) {
    const { controller, radius } = player;
    const body = this.body;
    const center = world.positions.get(body.id);
    if (!center || !world.definition.bodies.includes(body)) return false;
    const spin = bodyRotation(body, world.time);
    const offset = this.frame.center.clone().applyQuaternion(spin);
    const pos = offset.clone().add(center);
    if (traceStation(world, pos, pos, radius)) return false;
    for (const other of ships.values()) {
      if (
        other !== player &&
        !other.health.destroyed &&
        pos.distanceTo(other.position) < radius + other.radius
      )
        return false;
    }
    const velocity = new Vector3().crossVectors(
      new Vector3(0, body.rotation.speed, 0).applyQuaternion(spin),
      offset,
    );
    controller.relocate(pos, spin.clone().multiply(this.frame.rotation));
    controller.resolveMotion(pos, velocity);
    Object.assign(controller.surface, {
      phase: 'landed',
      bodyId: body.id,
      anchor: this.frame.up.toArray(),
      orientation: this.frame.rotation.toArray(),
    });
    return true;
  }
}
