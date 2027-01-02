import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { neutralWalk, type WalkingInput } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { BankWalk, landingFrame, portWalk } from '@/engine/characters/fieldWalk';
import { issueLoadout } from '@/engine/characters/groundWeapons';
import { AccessPose, ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { roamingResidentsEnabled } from '@/engine/characters/residentConfig';
import { fullHealth, type SuitId } from '@/engine/characters/surfacePilot';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { STARTER_MODEL } from '@/engine/fleet/definitions';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { encodePistol, encodePose, type PilotAction, type WalkState } from './walking';

function eligible(ship: CombatShip) {
  return !ship.health.destroyed && !ship.transferring && ship.controller.surface.phase === 'landed';
}

// The room and browser build the same fixed deck from the settled ship. Only the
// room may advance its controller or grant a change of seat.
export function walkSite(sim: CombatSimulation, ship: CombatShip) {
  const stations = sim.stations;
  if (!stations || !eligible(ship)) return null;
  const { world } = stations;
  const { surface, flightLocked } = ship.controller;
  const layout = boardingLayouts[ship.config.fit?.model ?? STARTER_MODEL];
  const lease = stations.leases.get(ship.id);
  if (lease) {
    const { stationId, portId } = lease;
    const site = walkingBerth(stationId, portId, world.definition);
    if (
      !site ||
      !flightLocked ||
      lease.approach ||
      site.site.system !== world.definition.id ||
      stations.occupancy.get(`${stationId}/${portId}`) !== ship.id
    )
      return null;
    const station = new Concourse(site.key, 'standard', site.pad, false, layout, site.site);
    const outdoors = station.surface ? portWalk(world, station) : null;
    if (station.surface && !outdoors) return null;
    return { station, field: null, outdoors, deck: outdoors ?? station };
  }
  if (flightLocked || !surface.anchor || !surface.orientation) return null;
  const body = world.definition.bodies.find((b) => b.id === surface.bodyId);
  const frame = body && landingFrame(body, surface.anchor, surface.orientation);
  if (!body || !frame) return null;
  const field = new BankWalk(body, frame, world, undefined, layout);
  return { field, station: null, outdoors: field, deck: field };
}
export type WalkSite = NonNullable<ReturnType<typeof walkSite>>;
export function sameSite(site: WalkSite, sim: CombatSimulation, ship: CombatShip) {
  if (!eligible(ship) || site.deck.layout.model !== (ship.config.fit?.model ?? STARTER_MODEL))
    return false;
  const lease = sim.stations?.leases.get(ship.id);
  if (site.field)
    return !ship.controller.flightLocked && !lease && site.field.matches(ship.controller.surface);
  return (
    !!lease &&
    !lease.approach &&
    ship.controller.flightLocked &&
    lease.stationId === site.station.port.station &&
    lease.portId === site.station.pad &&
    sim.stations?.occupancy.get(site.station.id) === ship.id
  );
}

export class SharedWalk {
  readonly site: WalkSite;
  access: ShipBoarding;
  private readonly ship: CombatShip;
  private readonly world: SystemRuntime;
  private readonly transfer = new AccessPose();
  private readonly offset = new Vector3();
  readonly location = new Vector3();
  private recovery = 0;
  private readonly clear: boolean;
  constructor(
    site: WalkSite,
    ship: CombatShip,
    world: SystemRuntime,
    suit: SuitId,
    loadout = issueLoadout(),
  ) {
    this.site = site;
    this.ship = ship;
    this.world = world;
    this.access = new ShipBoarding(ship.id, [], site.deck);
    this.access.arsenal.loadout = loadout;
    this.clear = site.field?.exitClear() ?? true;
    if (site.outdoors) site.outdoors.pilot.suit = suit;
    this.location.copy(ship.position);
  }
  request(action: PilotAction) {
    const { access, site } = this;
    const { outdoors, station } = site;
    if (action.kind === 'suit') {
      if (!outdoors || access.traversing || (access.away && !access.walker?.grounded)) return false;
      outdoors.pilot.suit = action.suit;
      this.recovery = 0;
      return true;
    }
    if (action.op === 'refill') return access.refill();
    if (action.op === 'door') {
      const walker = access.walker;
      return !!(
        station &&
        access.mode === 'walking' &&
        !outdoors?.roaming &&
        walker?.grounded &&
        station.door.open(walker.pose.position)
      );
    }
    // Protocol 34 can still deliver a legacy reverse request. Leave the transfer alone.
    if (!this.clear || action.op === 'reverse') return false;
    if (action.op === 'exit' ? access.away : !access.inReach) return false;
    this.recovery = 0;
    return access.request();
  }
  step(dt: number, input: WalkingInput = neutralWalk) {
    const { station, outdoors } = this.site;
    const p = this.access.walker?.pose.position;
    this.recovery = Math.max(0, this.recovery - dt);
    if (station?.wing) station.wing.ready = true;
    if (this.access.away)
      station?.step(this.world.time, dt, outdoors?.roaming ? undefined : p, false);
    if (this.access.mode === 'walking' && p && outdoors) {
      if (outdoors.conditions && !outdoors.sheltered(p))
        outdoors.pilot.expose(outdoors.conditions, dt);
      if (!outdoors.pilot.health) {
        outdoors.resetGround();
        const loadout = this.access.arsenal.loadout;
        this.access = new ShipBoarding(this.ship.id, [], this.site.deck);
        this.access.arsenal.loadout = loadout;
        this.recovery = 5;
      }
    }
    if (this.access.away) this.access.tick(dt, input);
    else {
      this.access.arsenal.throws.advance(dt);
      outdoors?.checkConditions(undefined, dt);
    }
    if (!this.access.away && outdoors) outdoors.pilot.health = fullHealth;
  }
  private readonly inverse = new Quaternion();
  private readonly fieldPoint = new Vector3();
  // Resolve only the source's new field tick. Convert through the common
  // rotating body or orbital frame, never through a client's render origin.
  receive(source: SharedWalk) {
    const t = source.access.arsenal.throws;
    const pose = this.access.walker?.pose;
    if (!pose || this.access.mode !== 'walking' || !t.stepped) return;
    const a = source.site.outdoors,
      b = this.site.outdoors;
    if (
      a?.body.id !== b?.body.id ||
      (!a && this.site.station?.port.station !== source.site.station?.port.station)
    )
      return;
    for (const g of t.pool) {
      if (!g.serial || (g.active && g.age > 0 && g.kind !== 'gravity' && g.kind !== 'fire'))
        continue;
      const p = this.fieldPoint;
      if (a && b) {
        const { center, rotation } = b.current().frame;
        a.bodyPoint(g.point, p).sub(center).applyQuaternion(this.inverse.copy(rotation).invert());
      } else
        p.copy(g.point)
          .applyQuaternion(source.ship.orientation)
          .add(source.ship.position)
          .sub(this.ship.position)
          .applyQuaternion(this.inverse.copy(this.ship.orientation).invert());
      const field = this.access.arsenal.throws;
      if (!g.active) {
        if (pose.position.distanceTo(p) < g.spec.radius + 3) {
          field.warning = g.kind;
          field.warningTime = 0.12;
        }
        continue;
      }
      if (g.kind === 'gravity') field.attractFrom(p);
      field.affect(pose, g, p, 1 / 30, this.access.pilot.scale, true);
    }
  }
  updateLocation() {
    const { outdoors } = this.site;
    const p = this.access.walker?.pose.position;
    if (p && outdoors && this.access.mode === 'walking') {
      const center = this.world.positions.get(outdoors.body.id);
      if (center)
        return outdoors
          .bodyPoint(p, this.location)
          .applyQuaternion(bodyRotation(outdoors.body, this.world.time))
          .add(center);
    }
    if (p && this.access.mode === 'walking') {
      this.location.copy(p).applyQuaternion(this.ship.orientation).add(this.ship.position);
      return;
    }
    this.location.copy(this.ship.position);
  }
  snapshot(local = true): WalkState {
    const { access, site, ship } = this;
    const { station, outdoors } = site;
    const transfer = access.transfer;
    const state: WalkState = {
      mode: access.mode,
      progress: access.progress,
      returning: transfer.returning,
      blocked: this.clear
        ? access.blocked
        : 'Exit needs clear, dry, level ground. Reposition the ship.',
      suit: outdoors?.pilot.suit ?? 'flight',
      health: outdoors?.pilot.health ?? fullHealth,
      door: station?.door.fraction ?? 0,
      recovered: this.recovery > 0,
    };
    if (!access.away) return state;
    const patrol = access.encounter?.actors[0];
    if (patrol && outdoors?.patrolSite && access.mode === 'walking') {
      state.patrol = {
        pose: encodePose(patrol.pose),
        health: patrol.hp,
        hit: patrol.hit,
        downAt: patrol.downAt,
        state: patrol.state,
        gun: encodePistol(patrol.gun),
      };
    }
    if (
      access.mode === 'walking' &&
      (local ||
        access.arsenal.state !== 'holstered' ||
        access.arsenal.injection ||
        access.arsenal.throws.ready ||
        access.arsenal.throws.live ||
        access.arsenal.throws.flash ||
        access.arsenal.throws.emp ||
        access.arsenal.time - access.arsenal.lastShot < 1.3 ||
        access.arsenal.bag.carried.pistol !== 'pistol' ||
        access.arsenal.bag.carried.rifle !== 'rifle')
    )
      state.pistol = encodePistol(access.arsenal);
    const wing = station?.wing;
    if (wing?.fraction) state.shutter = wing.fraction;
    // The local visitor draws one worker. Do not send duplicate copies on
    // remote ship records, or keep staff data on the wire outside the room.
    const p = access.walker?.pose.position;
    if (
      roamingResidentsEnabled &&
      local &&
      wing &&
      p &&
      !outdoors?.roaming &&
      Math.abs(p.x - wing.location.x) < 23 &&
      Math.abs(p.z - wing.location.z) < 23
    ) {
      const { offset, yaw, speed, travel, yielding } = wing.attendant;
      state.attendant = { offset, yaw, speed, travel, yielding };
    }
    const frame = outdoors?.current().frame;
    const body = outdoors?.body.id ?? station?.port.body;
    const parent = body && this.world.positions.get(body);
    if (!body || !parent) throw new Error('Missing walking frame');
    const pose =
      access.mode === 'walking' && access.walker
        ? access.walker.pose
        : access.sample(this.transfer, 1);
    state.actor = {
      pose: encodePose(pose),
      grounded: !!access.walker?.grounded,
      anchor: transfer.anchor,
      body,
      rotating: !!frame,
      roaming: !!outdoors?.roaming,
      center: (frame?.center ?? this.offset.subVectors(ship.position, parent)).toArray(),
      rotation: (frame?.rotation ?? ship.orientation).toArray(),
    };
    return state;
  }
}
