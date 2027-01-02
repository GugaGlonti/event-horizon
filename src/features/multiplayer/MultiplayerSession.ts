import type { WalkingInput } from '@/engine/characters/CharacterController';
import { capitalConfig, isCapital } from '@/engine/combat/capital';
import { CombatShip } from '@/engine/combat/combatTypes';
import {
  COMBAT_ENTITY_LIMITS,
  ENEMY_SHIP,
  PLAYER_SHIP,
  PRACTICE_TARGET,
  TARGETING_CONFIG,
} from '@/engine/combat/config';
import { squadmates } from '@/engine/combat/targeting';
import { deriveShip, sameFit } from '@/engine/fleet/shipFit';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { AutopilotRequest } from '@/engine/navigation/Autopilot';
import { neutralInput, RELEASED_FLIGHT_CONTROLS } from '@/engine/network/InputQueue';
import { Prediction } from '@/engine/network/Prediction';
import type { JoinOptions, NetworkInput, WorldSnapshot } from '@/engine/network/protocol';
import { readPadLease } from '@/engine/network/protocol';
import { MAX_EXTRAPOLATION_SECONDS, SnapshotBuffer } from '@/engine/network/SnapshotBuffer';
import { MAIN_REALM_ID, type RealmId } from '@/engine/realms/realmDirectory';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import type { CombatSession } from '@/features/combat/CombatSession';
import { GAME_CONFIG } from '@/features/flight/config';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { squadLabel, useRadio } from '@/stores/radioStore';
import { LaunchHandoff } from './LaunchHandoff';
import { NetworkSession } from './NetworkSession';
import { ServerRenderClock } from './ServerRenderClock';

/** Client presentation and prediction only. CombatSimulation here is a read model, never stepped. */
export class MultiplayerSession {
  enabled = false;
  readonly network: NetworkSession;
  readonly prediction: Prediction;
  readonly buffer = new SnapshotBuffer();
  readonly renderClock = new ServerRenderClock();
  private readonly launches = new Map<CombatShip, LaunchHandoff>();
  readonly names = new Map<string, string>();
  private readonly previousPosition = new Vector3();
  private readonly previousOrientation = new Quaternion();
  private readonly currentPosition = new Vector3();
  private readonly currentOrientation = new Quaternion();
  private sequence = 0;
  private firstAutopilotCommand: { revision: number; sequence: number } | null = null;

  hasAcknowledgedAutopilot(revision: number) {
    const command = this.firstAutopilotCommand;
    return command?.revision === revision && (this.network.latest?.ack ?? 0) >= command.sequence;
  }
  private elapsed = 0;
  private publication = 0;
  private lastReceived = 0;
  private fuelSample: { fuel: number; time: number } | null = null;
  private measuredFuelBurnRate: number | null = null;
  private readonly combat: CombatSession;
  private readonly busy: () => boolean;
  private readonly onFirst: (snapshot: WorldSnapshot) => void;
  private readonly point = new Vector3();
  private readonly rotation = new Quaternion();
  constructor(
    controller: FlightController,
    combat: CombatSession,
    busy: () => boolean,
    onFirst: (snapshot: WorldSnapshot) => void,
    realmId: RealmId = MAIN_REALM_ID,
    startSystemId = 'solara',
  ) {
    this.combat = combat;
    this.busy = busy;
    this.onFirst = onFirst;
    this.buffer.delay =
      Math.max(50, Math.min(300, Number(import.meta.env.VITE_INTERPOLATION_MS) || 100)) / 1000;
    this.prediction = new Prediction(controller);
    this.network = new NetworkSession(this.receive, undefined, realmId, startSystemId);
  }
  connect(name: string, systemId: JoinOptions['systemId'], poolId = 'public', persistent = false) {
    this.enabled = true;
    this.sequence = 0;
    this.prediction.reset();
    this.buffer.clear();
    this.combat.depart();
    void this.network.connect(name, systemId, poolId, persistent);
  }
  // The reticle tracks the interpolated hull. Lead starts at the last authoritative
  // pose and advances to the same input tick as the predicted local ship.
  aimPosition(target: CombatShip, out: Vector3) {
    const snapshot = this.network.latest;
    if (!snapshot || performance.now() / 1000 - this.lastReceived > MAX_EXTRAPOLATION_SECONDS)
      return false;
    const remote = snapshot.ships.find((ship) => ship.id === target.id);
    if (!remote || remote.transferring || remote.hull <= 0) return false;
    const ahead = Math.min(MAX_EXTRAPOLATION_SECONDS, this.prediction.pending / snapshot.tickRate);
    out.fromArray(remote.flight.position).addScaledVector(target.velocity, ahead);
    return true;
  }

  /** The pilot and moving berth must be sampled at the same input tick.
   * Automatic capture consumes server poses directly, with no prediction lead. */
  get approachLead() {
    const { player, stations } = this.combat.simulation;
    const approach = stations?.leases.get(player.id) ?? stations?.missed.get(player.id);
    return approach?.manual && !player.controller.flightLocked
      ? Math.min(MAX_EXTRAPOLATION_SECONDS, this.prediction.pending / this.prediction.tickRate)
      : 0;
  }

  get fuelBurnRate() {
    return this.network.active && this.network.latest ? this.measuredFuelBurnRate : null;
  }
  private receive = (snapshot: WorldSnapshot, first: boolean) => {
    this.lastReceived = performance.now() / 1000;
    this.prediction.tickRate = snapshot.tickRate;
    if (first) {
      this.launches.clear();
      this.renderClock.reset(snapshot.time);
      this.combat.audio.resetEvents();
      this.buffer.clear();
      this.prediction.reset();
      this.sequence = snapshot.ack;
      if (!this.busy()) this.onFirst(snapshot);
      this.prediction.controller.copyTransform(this.previousPosition, this.previousOrientation);
    }
    this.buffer.push(snapshot, this.lastReceived);
    const simulation = this.combat.simulation;
    simulation.stations?.traffic.synchronize(snapshot.time, snapshot.gateClocks);
    const local = snapshot.ships.find((ship) => ship.id === snapshot.playerId);
    const fitChanged = local && !sameFit(local.fit, simulation.player.config.fit);
    if (fitChanged) {
      simulation.player.configure(local.fit ? deriveShip(local.fit) : PLAYER_SHIP);
      this.prediction.reset();
    }
    const respawned = simulation.player.health.destroyed && local && local.hull > 0;
    // Measure against server time so prediction corrections and packet spacing do not affect burn.
    const previousFuel = first || respawned ? null : this.fuelSample;
    this.fuelSample =
      local && local.hull > 0 && !local.transferring
        ? { fuel: local.flight.fuel, time: snapshot.time }
        : null;
    const fuel = this.fuelSample;
    this.measuredFuelBurnRate =
      previousFuel && fuel && fuel.time > previousFuel.time
        ? Math.max(0, (previousFuel.fuel - fuel.fuel) / (fuel.time - previousFuel.time))
        : null;
    if (local && !this.busy()) {
      const released = this.prediction.controller.flightLocked && !local.flight.flightLocked;
      if (respawned || local.walk) this.prediction.reset();
      this.prediction.setTraffic(
        simulation.stations?.traffic,
        snapshot.time,
        simulation.player.radius,
      );
      if (first || local.walk || fitChanged || local.hull <= 0 || local.transferring)
        this.prediction.controller.restore(local.flight);
      else this.prediction.reconcile(local.flight, snapshot.ack);
      if (respawned || fitChanged || local.walk || released)
        this.prediction.controller.copyTransform(this.previousPosition, this.previousOrientation);
    }
    const ids = new Set(snapshot.roster);
    for (const [id, ship] of simulation.ships)
      if (ship !== simulation.player && !ids.has(id)) {
        this.launches.delete(ship);
        simulation.ships.delete(id);
        simulation.stations?.leases.delete(id);
        simulation.stations?.missed.delete(id);
        this.names.delete(id);
      }
    this.names.set('player', useMultiplayerStore.getState().name);
    for (const state of snapshot.ships) {
      const own = state.id === snapshot.playerId;
      let ship = own ? simulation.player : simulation.ships.get(state.id);
      if (!ship) {
        ship = new CombatShip(
          state.id,
          state.player ? 'player' : 'hostile',
          isCapital(state.id)
            ? capitalConfig(state.id)
            : state.fit
              ? deriveShip(state.fit)
              : state.player
                ? PLAYER_SHIP
                : state.stationary
                  ? PRACTICE_TARGET
                  : ENEMY_SHIP,
        );
        simulation.ships.set(state.id, ship);
      }
      if (!own && state.fit && !sameFit(ship.config.fit, state.fit))
        ship.configure(deriveShip(state.fit));
      ship.sections = state.sections;
      if (state.systems) {
        ship.missiles = state.systems.missiles;
        ship.flak = state.systems.flak;
        ship.heat = state.systems.heat;
      }
      const group = useRadio.getState().directory;
      ship.squad =
        group?.squad && (own || group.pilots.some((p) => p.ship === state.id && p.role))
          ? group.squad.id
          : null;
      this.names.set(ship.id, squadLabel(ship.id, state.name));
      const lease = readPadLease(state);
      if (state.docking.missed) simulation.stations?.missed.set(ship.id, state.docking.missed);
      else simulation.stations?.missed.delete(ship.id);
      if (lease) simulation.stations?.leases.set(ship.id, lease);
      else simulation.stations?.leases.delete(ship.id);
      if (!own) ship.controller.restore(state.flight);
      if (state.hull <= 0 || state.transferring || state.flight.surface.phase === 'landed')
        this.launches.delete(ship);
      ship.health.shields = state.shields;
      ship.health.hull = state.hull;
      ship.health.invulnerability = state.protection;
      ship.transferring = state.transferring;
      ship.stationary = state.stationary;
      ship.cooldown = state.cooldown;
      ship.railgunCharge = state.charge;
      ship.weapon = own ? this.combat.requestedWeapon : state.weapon;
      ship.command.fire = state.firing;
      ship.hitFlash = state.hitFlash;
      ship.shieldHit = state.shieldHit;
      ship.sync();
      ship.previous.copy(ship.position);
      ship.previousOrientation.copy(ship.orientation);
    }
    simulation.stations?.occupancy.clear();
    for (const port of snapshot.ports)
      if (port.occupant)
        simulation.stations?.occupancy.set(
          `${port.stationId}/${port.portId}`,
          port.occupant === snapshot.playerId ? 'player' : port.occupant,
        );
    const selected = simulation.targetId && simulation.ships.get(simulation.targetId);
    if (
      !selected ||
      selected.health.destroyed ||
      squadmates(simulation.player, selected) ||
      selected.transferring ||
      selected.position.distanceTo(simulation.player.position) >
        (simulation.player.config.sensorRange ?? TARGETING_CONFIG.range)
    )
      simulation.targetId = null;
    simulation.kills = snapshot.kills;
    simulation.time = snapshot.time;
    simulation.alpha = 1;
    simulation.effects.length = 0;
    simulation.effects.push(
      ...snapshot.effects.map((effect) => ({
        ...effect,
        position: new Vector3().fromArray(effect.position),
      })),
    );
    // Effects describe the latest visible frame. Events can arrive several snapshots per frame.
    if (first) simulation.events.length = 0;
    const lastEvent = simulation.events.at(-1)?.id ?? 0;
    for (const event of snapshot.events) if (event.id > lastEvent) simulation.events.push(event);
    const overflow = simulation.events.length - COMBAT_ENTITY_LIMITS.events;
    if (overflow > 0) simulation.events.splice(0, overflow);
    simulation.tracers.length = 0;
    simulation.tracers.push(
      ...snapshot.tracers.map((trace) => ({
        ...trace,
        start: new Vector3().fromArray(trace.start),
        end: new Vector3().fromArray(trace.end),
      })),
    );
    simulation.projectiles.length = 0;
    for (const shot of snapshot.projectiles) {
      const owner =
        simulation.ships.get(shot.owner === snapshot.playerId ? 'player' : shot.owner)?.config ??
        PLAYER_SHIP;
      const config =
        shot.kind === 'missile' ? owner.missile : shot.kind === 'flak' ? owner.flak : owner.laser;
      const base = {
        ...shot,
        position: new Vector3().fromArray(shot.position),
        previous: new Vector3().fromArray(shot.position),
        velocity: new Vector3().fromArray(shot.velocity),
        damage: config.damage,
        radius: config.radius,
        range: config.range,
        speed: config.speed,
      };
      if (shot.kind === 'missile')
        simulation.projectiles.push({
          ...base,
          kind: 'missile',
          targetId: null,
          heading: new Vector3().fromArray(shot.velocity).normalize(),
          inheritedVelocity: new Vector3(),
          turnRate: 0,
        });
      else simulation.projectiles.push({ ...base, kind: shot.kind });
    }
    this.combat.status = `Shared sector / ${snapshot.players} pilots / PvP enabled`;
    this.combat.targetNames = this.names;
    if (first) this.combat.publish();
  };
  advance(
    delta: number,
    sampleFlight: () => Readonly<FlightInput>,
    fire: boolean,
    paused: boolean,
    autopilot?: AutopilotRequest,
    guide?: (input: Readonly<FlightInput>) => Readonly<FlightInput> | null,
    sampleWalk?: () => WalkingInput,
  ) {
    this.network.ping();
    const snapshot = this.network.latest,
      simulation = this.combat.simulation;
    if (!snapshot) return;
    const dt = Math.min(0.1, delta);
    this.elapsed += dt;
    const step = 1 / snapshot.tickRate;
    const walk = snapshot.ships.find((s) => s.id === snapshot.playerId)?.walk;
    const released = paused || !!(walk && walk.mode !== 'seated');
    for (let count = 0; this.elapsed >= step && count < 6; count++) {
      this.elapsed -= step;
      if (!this.network.active || this.busy()) continue;
      const command: NetworkInput = {
        ...neutralInput(++this.sequence),
        ...(sampleWalk && !paused && walk?.mode === 'walking' ? { walk: { ...sampleWalk() } } : {}),
        flight: released ? RELEASED_FLIGHT_CONTROLS : { ...sampleFlight() },
        fire: !released && fire,
        paused,
        weapon: this.combat.requestedWeapon,
        targetId: paused ? null : simulation.targetId,
        ...(!released && autopilot ? { autopilot } : {}),
      };
      if (command.autopilot && this.firstAutopilotCommand?.revision !== command.autopilot.revision)
        this.firstAutopilotCommand = {
          revision: command.autopilot.revision,
          sequence: command.seq,
        };
      this.prediction.controller.copyTransform(this.previousPosition, this.previousOrientation);
      if (!walk && !simulation.player.health.destroyed && !simulation.player.transferring)
        this.prediction.apply(
          command,
          !paused
            ? (simulation.stations?.manualControls(simulation.player, command.flight) ??
                guide?.(command.flight) ??
                undefined)
            : undefined,
        );
      this.network.send(command);
    }
    this.prediction.visualOffset.multiplyScalar(Math.exp(-12 * dt));
    const now = performance.now() / 1000;
    this.renderClock.advance(dt, snapshot.time, now - this.lastReceived);
    for (const ship of simulation.ships.values()) {
      if (ship === simulation.player) {
        ship.sync();
        continue;
      }
      if (this.buffer.sample(ship.id, now, this.point, this.rotation)) {
        if (ship.controller.surface.phase === 'flying') this.blendLaunch(ship);
        ship.position.copy(this.point);
        ship.previous.copy(this.point);
        ship.orientation.copy(this.rotation);
        ship.previousOrientation.copy(this.rotation);
      }
      ship.hitFlash = Math.max(0, ship.hitFlash - dt);
    }
    for (const effect of simulation.effects) effect.age += dt;
    for (const trace of simulation.tracers) trace.age += dt;
    for (const shot of simulation.projectiles) {
      shot.previous.copy(shot.position);
      if (now - this.lastReceived < 0.15) shot.position.addScaledVector(shot.velocity, dt);
    }
    this.publication += dt;
    if (this.publication >= GAME_CONFIG.telemetryInterval) {
      this.publication %= GAME_CONFIG.telemetryInterval;
      useMultiplayerStore.setState({
        fps: delta > 0 ? Math.round(1 / delta) : 0,
        delay: Math.round((now - this.lastReceived) * 1000),
        corrections: this.prediction.corrections,
      });
      this.combat.publish();
    }
  }
  pause() {
    if (!this.enabled || !this.network.active || !this.network.latest) return;
    const input = {
      ...neutralInput(++this.sequence),
      flight: RELEASED_FLIGHT_CONTROLS,
      weapon: this.combat.simulation.player.weapon,
    };
    this.network.send(input);
  }
  present(
    position: { set(x: number, y: number, z: number): unknown },
    orientation: { set(x: number, y: number, z: number, w: number): unknown },
  ) {
    this.prediction.controller.copyTransform(this.currentPosition, this.currentOrientation);
    this.point.lerpVectors(
      this.previousPosition,
      this.currentPosition,
      Math.min(1, this.elapsed * this.prediction.tickRate),
    );
    this.point.add(this.prediction.visualOffset);
    this.rotation.slerpQuaternions(
      this.previousOrientation,
      this.currentOrientation,
      Math.min(1, this.elapsed * this.prediction.tickRate),
    );
    this.blendLaunch(this.combat.simulation.player);
    position.set(this.point.x, this.point.y, this.point.z);
    orientation.set(this.rotation.x, this.rotation.y, this.rotation.z, this.rotation.w);
  }

  private blendLaunch(ship: CombatShip) {
    const launch = this.launches.get(ship);
    if (launch && !launch.blend(this.renderClock.time, this.point, this.rotation))
      this.launches.delete(ship);
  }

  // The server drives pad capture, terrain settling and launch.
  // Sample the motion on the same timeline as the moving support.
  presentLocked(
    ship: CombatShip,
    position: { set(x: number, y: number, z: number): unknown },
    orientation: { set(x: number, y: number, z: number, w: number): unknown },
  ) {
    const { flightLocked, surface } = ship.controller;
    if (!flightLocked && surface.phase !== 'landing' && surface.phase !== 'taking-off')
      return false;
    const id = ship === this.combat.simulation.player ? this.network.latest?.playerId : ship.id;
    if (!id) return false;
    const time = this.renderClock.time;
    const sample = this.buffer.sampleAt(id, time, this.point, this.rotation);
    if (!sample) return false;
    if (surface.phase === 'taking-off') {
      let launch = this.launches.get(ship);
      if (!launch) {
        launch = new LaunchHandoff();
        this.launches.set(ship, launch);
      }
      launch.capture(time, this.network.latest?.time ?? time, this.point, this.rotation, sample);
    }
    position.set(this.point.x, this.point.y, this.point.z);
    orientation.set(this.rotation.x, this.rotation.y, this.rotation.z, this.rotation.w);
    return true;
  }

  restoreArrival() {
    this.launches.clear();
    const snapshot = this.network.latest,
      local = snapshot?.ships.find((ship) => ship.id === snapshot.playerId);
    if (local) this.prediction.controller.restore(local.flight);
    this.prediction.reset();
    this.prediction.controller.copyTransform(this.previousPosition, this.previousOrientation);
    this.elapsed = 0;
    this.network.ready();
  }
  disconnect() {
    this.launches.clear();
    this.enabled = false;
    this.network.disconnect();
    this.buffer.clear();
    this.prediction.reset();
    this.names.clear();
    this.combat.targetNames = null;
    this.combat.depart();
    this.combat.audio.resetEvents();
  }
}
