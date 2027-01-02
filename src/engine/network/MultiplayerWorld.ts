import type { WalkingInput } from '@/engine/characters/CharacterController';
import { elapseInventory, issueLoadout, type Loadout } from '@/engine/characters/groundWeapons';
import { ServiceShutter } from '@/engine/characters/publicWing';
import type { SuitId } from '@/engine/characters/surfacePilot';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { CombatShip, type ShipCommand } from '@/engine/combat/combatTypes';
import {
  AI_CONFIG,
  COMBAT_ENTITY_LIMITS,
  ENCOUNTER_CONFIG,
  ENEMY_SHIP,
  PLAYER_SHIP,
  PRACTICE_TARGET,
  TARGETING_CONFIG,
} from '@/engine/combat/config';
import { Encounter } from '@/engine/combat/Encounter';
import { encounterSpace } from '@/engine/combat/encounterSpace';
import { addSystemObstacles } from '@/engine/combat/systemObstacles';
import { validTarget } from '@/engine/combat/targeting';
import { applyOwnedShip, checkpointShip, fleetContext } from '@/engine/fleet/fleetOperations';
import type { FleetProfile } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { Autopilot, manualSteering } from '@/engine/navigation/Autopilot';
import { arrivalTarget } from '@/engine/navigation/contacts';
import {
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  hyperspaceDuration,
} from '@/engine/navigation/HyperspaceController';
import {
  departureObstruction,
  departureWindow,
  planDepartureDirection,
  routeArrival,
  travelDirection,
  travelDistance,
} from '@/engine/navigation/hyperspaceRoute';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { COMBAT_ARENA_ID, MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import type { RealmDefinition } from '@/engine/realms/realmTypes';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { DEFAULT_PLAYER_FLIGHT_MODE, flightSubsteps } from '@/engine/simulation/config';
import { AmbientTraffic } from '@/engine/stations/AmbientTraffic';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { NETWORK_TICK_RATE } from './config';
import { InputQueue, neutralInput } from './InputQueue';
import {
  type FlightState,
  type NetworkInput,
  PROTOCOL_VERSION,
  padSnapshot,
  type ShipState,
  type WorldSnapshot,
} from './protocol';
import { SharedWalk, sameSite, walkSite } from './SharedWalk';
import type { PilotAction } from './walking';

export interface Pilot {
  walk: SharedWalk | null;
  loadout: Loadout;
  walkingEnabled: boolean;
  suit: SuitId;
  movement: WalkingInput | undefined;
  id: string;
  name: string;
  ship: CombatShip;
  inputs: InputQueue;
  autopilot: Autopilot;
  autopilotRevision: number;
  revokedAutopilotRevision: number;
  kills: number;
  deaths: number;
  connected: boolean;
  travelCooldown: number;
}
export class MultiplayerWorld {
  readonly system: SystemRuntime;
  readonly simulation = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  private readonly shutters = new Map<string, ServiceShutter>();
  readonly pilots = new Map<string, Pilot>();
  readonly encounter = new Encounter(ENCOUNTER_CONFIG);
  readonly traffic: AmbientTraffic;
  tick = 0;
  time = 0;
  private eventCursor = 0;
  private readonly commands = new Map<string, ShipCommand>();
  private readonly guided = new Map<string, NonNullable<NetworkInput['autopilot']>>();
  readonly instanceId: string;
  readonly tickRate: number;
  readonly realm: RealmDefinition;
  readonly poolId: string;
  constructor(
    systemId: string,
    instanceId = 'public',
    tickRate: number = NETWORK_TICK_RATE.default,
    realm: RealmDefinition = MAIN_REALM,
    poolId = 'public',
  ) {
    this.realm = realm;
    this.poolId = poolId;
    this.instanceId = instanceId;
    this.tickRate = tickRate;
    const definition = this.realm.systems.find((system) => system.id === systemId);
    if (!definition) throw new Error('Unknown star system.');
    this.system = new SystemRuntime(definition);
    this.simulation.environment = new PlanetaryEnvironment(this.system);
    this.simulation.stations = new StationSimulation(this.system, this.simulation.ships);
    this.simulation.ships.clear();
    this.traffic = new AmbientTraffic(this.system, this.simulation);
    this.simulation.pvp = this.realm.metadata.combat;
    this.encounter.reset(
      systemId,
      realm.metadata.id === 'transition-range' ? 'waiting' : 'dormant',
    );
    addSystemObstacles(this.system, this.simulation.obstacles);
  }
  private safe(point: Vector3, ignoreId?: string) {
    return (
      this.simulation.obstacles.every(
        (body) => point.distanceTo(body.position) > body.radius + 120,
      ) &&
      [...this.simulation.ships.values()].every(
        (ship) =>
          ship.id === ignoreId || ship.health.destroyed || point.distanceTo(ship.position) > 80,
      )
    );
  }
  safePose(sourceId?: string, contactId?: string, brakingScale = 1, resumeSpeed?: number) {
    const source = this.realm.systems.find((system) => system.id === sourceId);
    // Admission happens on tunnel entry, before the client's distance-scaled transit finishes.
    const horizon =
      HYPERSPACE_TIMING.preparationTimeout +
      HYPERSPACE_TIMING.EXITING +
      1 +
      (source ? hyperspaceDuration(travelDistance(source, this.system.definition)) : 0);
    const direction = source && travelDirection(source, this.system.definition);
    const route =
      direction &&
      routeArrival(
        this.system,
        direction,
        HYPERSPACE_MOTION.exitDistanceM,
        horizon,
        contactId,
        brakingScale,
        resumeSpeed,
      );
    const arrival = this.system.arrival();
    const position = route?.position ?? new Vector3().fromArray(arrival.position);
    const orientation = route?.orientation ?? new Quaternion().fromArray(arrival.orientation);
    const base = position.clone();
    for (let i = 0; i < 256; i++) {
      position
        .copy(base)
        .add(new Vector3((i % 8) * 90, Math.floor(i / 64) * 140, (Math.floor(i / 8) % 8) * 90));
      if (!this.safe(position)) continue;
      if (route && direction) {
        const start = position.clone().addScaledVector(direction, -HYPERSPACE_MOTION.exitDistanceM);
        if (departureObstruction(this.system, start, direction, route.sweepDistance, horizon))
          continue;
      }
      return { position, orientation };
    }
    throw new Error('No safe spawn is available.');
  }
  addPlayer(
    id: string,
    name: string,
    health?: {
      shields: number;
      hull: number;
      kills: number;
      deaths: number;
      flight?: FlightState;
      sinceDamage?: number;
    },
    sourceId?: string,
    fleet?: FleetProfile,
    contactId?: string,
  ) {
    if (this.pilots.has(id)) throw new Error('Duplicate player.');
    const ship = new CombatShip(id, 'player', PLAYER_SHIP);
    if (fleet) applyOwnedShip(ship, fleet);
    const pose = this.safePose(
      sourceId,
      contactId,
      ship.controller.brakingScale,
      ship.controller.travelMaxSpeed,
    );
    if (this.simulation.ships.size >= COMBAT_ENTITY_LIMITS.ships) this.traffic.clear();
    if (this.simulation.ships.size >= COMBAT_ENTITY_LIMITS.ships)
      this.simulation.fleet.releaseWing(this.simulation);
    if (this.simulation.ships.size >= COMBAT_ENTITY_LIMITS.ships) throw new Error('Airspace full.');
    if (health?.flight) ship.controller.restore(health.flight);
    ship.controller.setFlightMode(DEFAULT_PLAYER_FLIGHT_MODE);
    if (sourceId) {
      ship.controller.relocate(
        pose.position,
        pose.orientation,
        ship.controller.travelMaxSpeed,
        'travel',
      );
    } else ship.controller.relocate(pose.position, pose.orientation);
    ship.sync();
    ship.previous.copy(ship.position);
    ship.previousOrientation.copy(ship.orientation);
    ship.health.invulnerability = 3;
    if (health) {
      ship.health.shields = health.shields;
      ship.health.hull = health.hull;
      ship.health.sinceDamage = health.sinceDamage ?? 0;
    }
    const pilot: Pilot = {
      walk: null,
      loadout: issueLoadout(),
      walkingEnabled: this.realm.metadata.id === MAIN_REALM_ID,
      suit: 'flight',
      movement: undefined,
      id,
      name,
      ship,
      inputs: new InputQueue(),
      autopilot: new Autopilot(),
      autopilotRevision: 0,
      revokedAutopilotRevision: 0,
      kills: health?.kills ?? 0,
      deaths: health?.deaths ?? 0,
      connected: true,
      travelCooldown: sourceId ? 5 : 0,
    };
    this.pilots.set(id, pilot);
    pilot.inputs.clear(ship.controller.flightMode);
    this.simulation.ships.set(id, ship);
    if (fleet && !sourceId) {
      const site = activeShip(fleet).site;
      if (site?.systemId === this.system.definition.id)
        this.simulation.stations?.restorePadLanding(id, site.stationId);
    }
    return pilot;
  }
  releasePlayer(id: string, ready = false) {
    const pilot = this.pilots.get(id);
    if (!pilot) return false;
    if (!pilot.ship.transferring) {
      pilot.inputs.clear();
      return true;
    }
    const ship = pilot.ship,
      point = new Vector3();
    for (let i = 0; i < 256; i++) {
      point
        .copy(ship.position)
        .add(new Vector3((i % 8) * 90, Math.floor(i / 64) * 140, (Math.floor(i / 8) % 8) * 90));
      if (!this.safe(point, id)) continue;
      ship.controller.resolveMotion(point, ship.velocity);
      ship.sync();
      ship.previous.copy(ship.position);
      ship.previousOrientation.copy(ship.orientation);
      ship.transferring = false;
      pilot.inputs.clear(ship.controller.flightMode, !ready);
      return true;
    }
    return false;
  }
  removePlayer(id: string) {
    this.simulation.stations?.remove(id);
    this.pilots.delete(id);
    this.simulation.ships.delete(id);
    this.commands.delete(id);
    for (let i = this.simulation.projectiles.length - 1; i >= 0; i--)
      if (this.simulation.projectiles[i]?.owner === id) this.simulation.projectiles.splice(i, 1);
    for (const ship of this.simulation.ships.values())
      if (ship.targetId === id) ship.targetId = null;
  }
  respawn(id: string, fleet?: FleetProfile) {
    const pilot = this.pilots.get(id);
    if (!pilot?.ship.health.destroyed || pilot.ship.transferring) return false;
    const { name, kills, deaths } = pilot;
    const flightMode = pilot.ship.controller.flightMode;
    pilot.inputs.clear(flightMode);
    this.removePlayer(id);
    const replacement = this.addPlayer(
      id,
      name,
      { shields: 100, hull: 100, kills, deaths },
      undefined,
      fleet,
    );
    if (fleet) applyOwnedShip(replacement.ship, fleet);
    replacement.ship.controller.setFlightMode(flightMode);
    replacement.inputs = pilot.inputs;
    replacement.walkingEnabled = pilot.walkingEnabled;
    replacement.suit = pilot.suit;
    replacement.loadout = pilot.loadout;
    return true;
  }
  checkpoint(id: string, profile: FleetProfile) {
    const ship = this.pilots.get(id)?.ship;
    if (ship)
      checkpointShip(
        profile,
        ship,
        fleetContext(this.simulation.stations, ship).dock?.site ?? null,
      );
  }

  private syncWalk(pilot: Pilot) {
    if (!pilot.walkingEnabled) return;
    if (pilot.walk && sameSite(pilot.walk.site, this.simulation, pilot.ship)) return;
    const site = walkSite(this.simulation, pilot.ship);
    pilot.walk = site
      ? new SharedWalk(site, pilot.ship, this.system, pilot.suit, pilot.loadout)
      : null;
  }
  pilotAction(id: string, action: PilotAction) {
    const pilot = this.pilots.get(id);
    if (!pilot?.connected || !pilot.walkingEnabled) return false;
    this.syncWalk(pilot);
    if (!pilot.walk?.request(action)) return false;
    if (action.kind === 'suit') pilot.suit = action.suit;
    else if (action.op !== 'door' && action.op !== 'refill') {
      pilot.inputs.clear(pilot.ship.controller.flightMode);
      pilot.ship.command.fire = false;
      pilot.movement = undefined;
      pilot.autopilot.clear();
    }
    return true;
  }
  canTravel(id: string, destination: string, contactId?: string) {
    if (!this.realm.metadata.hyperspace) return false;
    const pilot = this.pilots.get(id),
      target = this.realm.systems.find((system) => system.id === destination);
    if (
      !pilot ||
      !target ||
      pilot.walk?.access.away ||
      destination === this.system.definition.id ||
      (contactId !== undefined && !arrivalTarget(target, contactId)) ||
      pilot.ship.health.destroyed ||
      pilot.ship.transferring ||
      pilot.travelCooldown > 0 ||
      pilot.ship.controller.surface.phase !== 'flying' ||
      this.simulation.stations?.leases.has(id)
    )
      return false;
    return (
      planDepartureDirection(
        this.system,
        pilot.ship.position,
        travelDirection(this.system.definition, target),
        HYPERSPACE_MOTION.entryDistanceM,
        departureWindow(this.system.definition, target),
      ) !== null
    );
  }
  startEncounter(practice: boolean) {
    if (this.realm.metadata.id !== COMBAT_ARENA_ID) return false;
    if ([...this.simulation.ships.values()].some((ship) => ship.team === 'hostile')) return false;
    this.encounter.begin(practice, practice ? 1 : 5);
    this.encounter.advance(0, this.simulation.ships, this.spawn);
    return true;
  }
  private spawn = (slot: Readonly<{ id: string; index: number }>) => {
    const player = [...this.pilots.values()].find(
      (pilot) => pilot.connected && encounterSpace(this.simulation, pilot.ship),
    )?.ship;
    if (!player) return false;
    const practice = this.encounter.mode === 'practice';
    for (let attempt = 0; attempt < 48; attempt++) {
      const angle = slot.index * 2.399 + attempt * 0.7;
      const radius = practice && attempt === 0 ? 0 : 170 + slot.index * 35 + attempt * 12;
      const point = new Vector3(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        practice ? -260 : -600 - (slot.index % 3) * 100,
      )
        .applyQuaternion(player.orientation)
        .add(player.position);
      if (!this.safe(point)) continue;
      const orientation = new Quaternion().setFromUnitVectors(
        new Vector3(0, 0, -1),
        new Vector3().subVectors(player.position, point).normalize(),
      );
      return (
        this.simulation.spawn(
          practice ? PRACTICE_TARGET : ENEMY_SHIP,
          point,
          orientation,
          practice,
          slot.id,
          practice ? 0 : ENCOUNTER_CONFIG.spawnProtection,
        ) !== null
      );
    }
    return false;
  };
  step() {
    const dt = 1 / this.tickRate;
    this.tick++;
    this.commands.clear();
    let hasActive = false;
    this.guided.clear();
    for (const pilot of this.pilots.values()) {
      const input = pilot.inputs.step(dt),
        ship = pilot.ship;
      this.syncWalk(pilot);
      const walking = pilot.walk?.access.away;
      pilot.movement = walking && pilot.connected && !input.paused ? input.walk : undefined;
      if (!pilot.movement) pilot.walk?.access.arsenal.cancelTrigger();
      const active = pilot.connected && !walking && !ship.transferring && !ship.health.destroyed;
      const command = active
        ? input
        : { ...neutralInput(), flightMode: ship.controller.flightMode };
      // A stale or disconnected pilot stops driving. An explicit menu release
      // holds speed, and a lost packet must not cancel a surface coast.
      if (!ship.transferring && command.paused && command.flight.throttleAdjust === null)
        ship.controller.clearThrottle();
      // Release all keys at the neutral timeout. Preserve the clearance for
      // the same bounded packet gap as a cruise route, never an explicit pause.
      if (!active || (command.paused && !pilot.inputs.awaitingFlightInput))
        this.simulation.stations?.cancel(ship.id);
      if (!input.paused && pilot.connected && !ship.health.destroyed) hasActive = true;
      ship.targetId = command.targetId;
      const target = ship.targetId && this.simulation.ships.get(ship.targetId);
      if (!target || !validTarget(target, ship, ship.config.sensorRange ?? TARGETING_CONFIG.range))
        ship.targetId = null;
      const autopilot = command.autopilot;

      if (
        active &&
        !command.paused &&
        autopilot &&
        autopilot.revision > pilot.revokedAutopilotRevision &&
        !manualSteering(command.flight) &&
        (autopilot.kind !== 'departure' || this.realm.metadata.hyperspace)
      ) {
        this.guided.set(pilot.id, autopilot);
        pilot.autopilotRevision = autopilot.revision;
      } else if (!active || !pilot.inputs.awaitingGuidanceInput) {
        pilot.revokedAutopilotRevision = Math.max(
          pilot.revokedAutopilotRevision,
          pilot.autopilotRevision,
          autopilot?.revision ?? 0,
        );
        if (pilot.autopilot.landing) this.simulation.stations?.cancel(ship.id);
        pilot.autopilot.clear();
      }
      this.commands.set(pilot.id, {
        flight: command.flight,
        fire: active && !command.paused && command.fire,
        weapon: command.weapon,
      });
      pilot.travelCooldown = Math.max(0, pilot.travelCooldown - dt);
    }
    const substeps = flightSubsteps(this.tickRate),
      subDt = dt / substeps;
    for (let sub = 0; sub < substeps; sub++) {
      this.time += subDt;
      this.system.update(this.time);
      for (const obstacle of this.simulation.obstacles) {
        obstacle.previous.copy(obstacle.position);
        const center = this.system.positions.get(obstacle.id.slice(5));
        if (center) obstacle.velocity.subVectors(center, obstacle.previous).divideScalar(subDt);
      }
      if (sub === 0)
        for (const [id, request] of this.guided) {
          const pilot = this.pilots.get(id);
          const command = this.commands.get(id);
          if (!pilot || !command) continue;
          const guide = pilot.autopilot.guideShip(
            request,
            this.system,
            this.realm.systems,
            this.simulation,
            pilot.ship,
            command.flight,
          );
          if (guide)
            this.commands.set(id, {
              ...command,
              flight: guide,
            });
        }
      this.traffic.update(
        subDt,
        [...this.pilots.values()]
          .filter((pilot) => !pilot.ship.transferring && !pilot.ship.health.destroyed)
          .map((pilot) => pilot.ship.position),
      );
      for (const [id, ship] of this.simulation.ships)
        if (id.startsWith('traffic-')) this.commands.set(id, ship.command);
      this.simulation.step({ flight: neutralInput().flight, fire: false }, subDt, this.commands);
      for (const pilot of this.pilots.values()) {
        this.syncWalk(pilot);
        const walk = pilot.walk;
        const station = walk?.site.station;
        const wing = station?.wing;
        if (!walk || !station || !wing) continue;
        // All occupied berths observe one doorway. Evaluate every sensor
        // before any pilot moves, including pilots in reconnect grace.
        let door = this.shutters.get(station.port.station);
        if (!door) {
          door = new ServiceShutter();
          this.shutters.set(station.port.station, door);
        }
        wing.sharedDoor = door;
        if (!walk.site.outdoors?.roaming) door.observe(wing, walk.access.walker?.pose.position);
      }
      for (const door of this.shutters.values()) door.advance(this.time, subDt, true);
      for (const pilot of this.pilots.values()) {
        const walk = pilot.walk;
        if (!walk?.access.away) elapseInventory(pilot.loadout.inventory, subDt);
        if (!walk) continue;
        const away = walk.access.away;
        walk.step(subDt, pilot.movement);
        // A mouse sample is a displacement. Held axes still apply to every substep.
        if (
          sub === 0 &&
          (pilot.movement?.lookYaw || pilot.movement?.lookPitch || pilot.movement?.weapon)
        )
          pilot.movement = { ...pilot.movement, weapon: undefined, lookYaw: 0, lookPitch: 0 };
        if (away && !walk.access.away) pilot.inputs.clear(pilot.ship.controller.flightMode);
        if (sub === substeps - 1) walk.updateLocation();
      }
      for (const source of this.pilots.values()) {
        if (!source.walk?.access.arsenal.throws.stepped) continue;
        for (const target of this.pilots.values())
          if (target !== source) target.walk?.receive(source.walk);
      }
      for (const obstacle of this.simulation.obstacles) {
        const center = this.system.positions.get(obstacle.id.slice(5));
        if (center) obstacle.position.copy(center);
      }
    }
    for (const event of this.simulation.events) {
      if (event.id <= this.eventCursor) continue;
      this.eventCursor = event.id;
      if (event.kind !== 'destroyed') continue;
      const victim = this.pilots.get(event.shipId),
        killer = event.sourceId && this.pilots.get(event.sourceId);
      if (victim) victim.deaths++;
      if (killer && killer !== victim) killer.kills++;
    }
    if (this.encounter.mode !== 'waiting' || hasActive)
      this.encounter.advance(dt, this.simulation.ships, this.spawn);
  }
  /** Shared only within one synchronous send pass. Keep visibility and pilot data per recipient. */
  snapshotFrame(): Pick<
    WorldSnapshot,
    'players' | 'roster' | 'ports' | 'projectiles' | 'effects' | 'tracers'
  > {
    return {
      players: [...this.pilots.values()].filter((pilot) => pilot.connected).length,
      roster: [...this.simulation.ships.keys()],
      ports: (this.system.definition.stations ?? []).flatMap((station) =>
        station.ports.map((port) => ({
          stationId: station.id,
          portId: port.id,
          occupant: this.simulation.stations?.occupancy.get(`${station.id}/${port.id}`) ?? null,
        })),
      ),
      projectiles: this.simulation.projectiles.map((shot) => ({
        id: shot.id,
        owner: shot.owner,
        team: shot.team,
        kind: shot.kind,
        position: shot.position.toArray(),
        velocity: shot.velocity.toArray(),
        life: shot.life,
      })),
      effects: this.simulation.effects.map((effect) => ({
        ...effect,
        position: effect.position.toArray(),
      })),
      tracers: this.simulation.tracers.map((trace) => ({
        ...trace,
        start: trace.start.toArray(),
        end: trace.end.toArray(),
      })),
    };
  }
  snapshot(
    id: string,
    relevance: number,
    distant = false,
    afterEvent = 0,
    walking = true,
    orbitalTraffic = true,
    frame = this.snapshotFrame(),
  ): WorldSnapshot {
    const pilot = this.pilots.get(id);
    if (!pilot) throw new Error('Player is not in this room.');
    const ships: ShipState[] = [];
    const viewer = pilot.walk?.location ?? pilot.ship.position;
    for (const ship of this.simulation.ships.values()) {
      const visit = walking ? this.pilots.get(ship.id)?.walk : null;
      const includeWalk =
        visit &&
        (ship.id === id ||
          (visit.access.away && viewer.distanceToSquared(visit.location) <= relevance ** 2));
      if (
        !includeWalk &&
        viewer.distanceToSquared(ship.position) > relevance ** 2 &&
        !distant &&
        ship.id !== id &&
        ship.position.distanceToSquared(pilot.ship.position) > relevance ** 2 &&
        ship.targetId !== id &&
        pilot.ship.targetId !== ship.id
      )
        continue;
      ships.push({
        ...(includeWalk ? { walk: visit.snapshot(ship.id === id) } : {}),
        id: ship.id,
        ...(ship.sections ? { sections: { ...ship.sections } } : {}),
        name: this.pilots.get(ship.id)?.name ?? ship.config.name,
        player: ship.team === 'player',
        stationary: ship.stationary,
        ...(ship.config.fit
          ? {
              fit: ship.config.fit,
              systems: { missiles: ship.missiles, flak: ship.flak, heat: ship.heat },
            }
          : {}),
        flight: ship.controller.snapshot(),
        docking: padSnapshot(
          this.simulation.stations?.leases.get(ship.id),
          ship.controller.surface,
          this.simulation.stations?.missed.get(ship.id),
        ),
        shields: ship.health.shields,
        hull: ship.health.hull,
        protection: ship.health.invulnerability,
        transferring: ship.transferring,
        weapon: ship.weapon,
        cooldown: ship.cooldown,
        charge: ship.railgunCharge,
        firing: ship.command.fire,
        hitFlash: ship.hitFlash,
        shieldHit: ship.shieldHit,
      });
    }
    const center = pilot.ship.position;
    const nearby = (point: readonly [number, number, number]) =>
      (point[0] - center.x) ** 2 + (point[1] - center.y) ** 2 + (point[2] - center.z) ** 2 <=
      relevance ** 2;
    const autopilot = pilot.autopilot.readout;
    const gateClocks = orbitalTraffic && this.simulation.stations?.traffic.snapshot();
    return {
      v: PROTOCOL_VERSION,
      ...(gateClocks ? { gateClocks } : {}),
      ...(autopilot ? { autopilot } : {}),
      tick: this.tick,
      time: this.time,
      systemId: this.system.definition.id,
      realmId: this.realm.metadata.id,
      poolId: this.poolId,
      instanceId: this.instanceId,
      playerId: id,
      ack: pilot.inputs.ack,
      tickRate: this.tickRate,
      players: frame.players,
      kills: pilot.kills,
      deaths: pilot.deaths,
      tickMs: 0,
      overruns: 0,
      roster: frame.roster,
      ports: frame.ports,
      ships,
      projectiles: frame.projectiles.filter((shot) => nearby(shot.position)),
      effects: frame.effects.filter((effect) => nearby(effect.position)),
      events: this.simulation.events.filter((event) => {
        if (event.id <= afterEvent) return false;
        if (
          event.shipId === id ||
          ('sourceId' in event && event.sourceId === id) ||
          ('targetId' in event && event.targetId === id)
        )
          return true;
        return nearby(event.position);
      }),
      tracers: frame.tracers.filter((trace) => nearby(trace.start)),
    };
  }
}
