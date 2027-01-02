import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import { type Client, getMessageBytes, Protocol, Room, Server, ServerError } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { raid } from '@/engine/combat/capital';
import { battleCredit, recordBalance, visit } from '@/engine/fleet/commerce';
import { PATROL_REWARD } from '@/engine/fleet/definitions';
import { applyOwnedShip, fleetContext } from '@/engine/fleet/fleetOperations';
import type { FleetProfile, FleetRequest } from '@/engine/fleet/fleetTypes';
import { MAX_CREDITS } from '@/engine/fleet/fleetTypes';
import { activeShip, fitFor } from '@/engine/fleet/shipFit';
import { MultiplayerWorld, type Pilot } from '@/engine/network/MultiplayerWorld';
import {
  actionSchema,
  decodeShipAction,
  type JoinOptions,
  joinSchema,
  PROTOCOL_VERSION,
  ROOM_NAME,
  type TravelPermit,
} from '@/engine/network/protocol';
import { FLEET_LAB_ID, MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { performGameplayAction } from '@/engine/simulation/shipActions';
import { type ServerConfig, snapshotScope } from './config';
import { FleetRepository, type FleetSeat } from './FleetRepository';

interface Ticket {
  id: string;
  name: string;
  source: StarSystemRoom;
  destination: JoinOptions['systemId'];
  contactId: string | undefined;
  expires: number;
}
interface Peer {
  snapshotOffset: number;
  walking: boolean;
  orbitalTraffic: boolean;
  id: string;
  event: number;
  actions: number;
  tokens: number;
  fleet?: FleetSeat;
  directory?: string;
  radioNext?: number;
  pendingReward: number;
  destroyed: boolean;
  onPad: boolean;
}
export interface RoomMetrics {
  ticks: number;
  totalMs: number;
  maxMs: number;
  overruns: number;
  maxThreadMs: number | null;
  threadOverruns: number | null;
  bytes: number;
  snapshots: number;
}
export class StarSystemRoom extends Room {
  world!: MultiplayerWorld;
  metrics: RoomMetrics = {
    ticks: 0,
    totalMs: 0,
    maxMs: 0,
    overruns: 0,
    maxThreadMs: null,
    threadOverruns: null,
    bytes: 0,
    snapshots: 0,
  };
  config!: ServerConfig;
  tickets!: Map<string, Ticket>;
  rooms!: Set<StarSystemRoom>;
  private fleetRepository!: FleetRepository;
  private rewardEvent = 0;
  private peers = new Map<string, Peer>();
  private nextSnapshotOffset = 0;
  private latestTickMs = 0;
  initialize(
    options: unknown,
    config: ServerConfig,
    tickets: Map<string, Ticket>,
    rooms: Set<StarSystemRoom>,
    fleetRepository: FleetRepository,
  ) {
    this.config = config;
    this.fleetRepository = fleetRepository;
    this.tickets = tickets;
    this.rooms = rooms;
    const join = joinSchema.parse(options);
    const realm = resolveRealm(join.realmId, config.testRealms);
    if (
      !realm?.metadata.multiplayer ||
      (join.realmId === MAIN_REALM_ID && join.instanceId !== 'public')
    )
      throw new ServerError(403, 'This realm or instance is unavailable.');
    if (
      join.realmId !== MAIN_REALM_ID &&
      [...rooms].filter((room) => room.world.realm.metadata.category === 'TEST').length >= 24
    )
      throw new ServerError(429, 'The test room limit is reached.');
    this.maxClients = config.capacity;
    this.world = new MultiplayerWorld(
      join.systemId,
      this.roomId,
      config.tickRate,
      realm,
      join.instanceId,
    );
    this.setMetadata({
      realmId: join.realmId,
      systemId: join.systemId,
      poolId: join.instanceId,
      instanceId: join.instanceId,
      roomKey: this.roomId,
    });
    this.maxMessagesPerSecond = 120;
    rooms.add(this);
    this.onMessage('input', (client, data: unknown) => {
      const peer = this.peers.get(client.sessionId),
        pilot = peer && this.world.pilots.get(peer.id);
      if (pilot && !pilot.ship.transferring && !pilot.inputs.accept(data))
        this.error(client, 'INPUT', 'Input rejected.');
    });
    this.onMessage('action', (client, data: unknown) => this.action(client, data));
    this.onMessage('*', (client) => this.error(client, 'MESSAGE', 'Unknown message type.'));
    this.setFixedTimestep(() => this.tick(), config.tickRate);
  }
  onAuth(_client: Client, options: unknown) {
    const parsed = joinSchema.safeParse(options);
    if (!parsed.success)
      throw new ServerError(400, 'Incompatible protocol or invalid join options.');
    if (
      parsed.data.systemId !== this.world.system.definition.id ||
      parsed.data.realmId !== this.world.realm.metadata.id ||
      parsed.data.instanceId !== this.world.poolId
    )
      throw new ServerError(400, 'Room identity mismatch.');
    return true;
  }
  onJoin(client: Client, options: unknown) {
    const join = joinSchema.parse(options),
      ticket = join.ticket ? this.tickets.get(join.ticket) : undefined;
    if (
      join.ticket &&
      (!ticket ||
        ticket.expires < Date.now() ||
        ticket.destination !== join.systemId ||
        ticket.source.world.realm.metadata.id !== join.realmId ||
        ticket.source.world.poolId !== join.instanceId)
    )
      throw new ServerError(403, 'Travel permit expired.');
    const id = ticket ? ticket.id : randomUUID();
    const source = ticket ? ticket.source.world.pilots.get(id) : undefined;
    if (ticket && !source) throw new ServerError(409, 'Travel session no longer exists.');
    const previous = ticket && [...ticket.source.peers.values()].find((peer) => peer.id === id);
    let seat = previous?.fleet;
    let profile: FleetProfile | undefined;
    if (
      (join.fleet || join.fleetToken) &&
      (![MAIN_REALM_ID, FLEET_LAB_ID].some((id) => join.realmId === id) || ticket)
    )
      throw new ServerError(
        403,
        'Fleet admission requires a direct join to a fleet-enabled realm.',
      );
    try {
      if (seat && ticket) {
        profile = this.fleetRepository.checkpoint(seat, (state) =>
          ticket.source.world.checkpoint(id, state),
        );
      } else if (join.fleet || join.fleetToken) {
        const opened = this.fleetRepository.open(id, join.fleetToken);
        seat = opened.seat;
        profile = opened.profile;
        if (profile.career.freightSystem && profile.career.freightSystem !== join.systemId) {
          this.fleetRepository.release(seat);
          throw new Error(`Redeploy your cargo in ${profile.career.freightSystem} first.`);
        }
      }
    } catch (error) {
      throw new ServerError(409, error instanceof Error ? error.message : 'Fleet unavailable.');
    }
    let pilot: Pilot;
    try {
      pilot = this.world.addPlayer(
        id,
        ticket ? ticket.name : join.name,
        source && {
          flight: source.ship.controller.snapshot(),
          sinceDamage: source.ship.health.sinceDamage,
          shields: source.ship.health.shields,
          hull: source.ship.health.hull,
          kills: source.kills,
          deaths: source.deaths,
        },
        ticket ? ticket.source.world.system.definition.id : undefined,
        profile,
        ticket?.contactId,
      );
    } catch (error) {
      if (seat && !previous?.fleet) this.fleetRepository.release(seat);
      throw error;
    }
    pilot.walkingEnabled = pilot.walkingEnabled && !!join.walking;
    if (seat) pilot.ship.squad = this.fleetRepository.social.membership(seat.owner);
    if (ticket && join.ticket) {
      if (seat) {
        try {
          this.fleetRepository.checkpoint(seat, (state) => {
            visit(state.career, join.systemId);
          });
        } catch {
          this.world.removePlayer(id);
          throw new ServerError(409, 'Could not save travel.');
        }
      }
      pilot.ship.transferring = true;
      if (source) {
        pilot.ship.heat = source.ship.heat;
        pilot.suit = source.suit;
      }
      if (previous?.directory) {
        this.fleetRepository.social.disconnect(previous.directory, id);
        delete previous.directory;
      }
      if (previous?.fleet) delete previous.fleet;
      ticket.source.world.removePlayer(id);
      this.tickets.delete(join.ticket);
    }
    this.peers.set(client.sessionId, {
      snapshotOffset: this.nextSnapshotOffset,
      walking: pilot.walkingEnabled,
      orbitalTraffic: join.orbitalTraffic === true,
      id,
      event: this.world.simulation.events.at(-1)?.id ?? 0,
      actions: 0,
      tokens: 10,
      ...(seat ? { fleet: seat } : {}),
      pendingReward: previous?.pendingReward ?? 0,
      destroyed: pilot.ship.health.destroyed,
      onPad: this.world.simulation.stations?.state(id).phase === 'landed',
    });
    this.nextSnapshotOffset = (this.nextSnapshotOffset + 1) % this.config.tickRate;
    this.sendWelcome(client, id);
  }
  private sendWelcome(client: Client, id: string) {
    client.send('welcome', {
      v: PROTOCOL_VERSION,
      playerId: id,
      systemId: this.world.system.definition.id,
      realmId: this.world.realm.metadata.id,
      poolId: this.world.poolId,
      instanceId: this.world.instanceId,
      tickRate: this.config.tickRate,
    });
  }
  private error(client: Client, code: string, message: string) {
    client.send('error', { code, message });
  }
  private directory(client: Client, peer: Peer) {
    if (!peer.fleet) return;
    const profile = this.fleetRepository.snapshot(peer.fleet);
    const pilot = this.world.pilots.get(peer.id);
    if (pilot && profile.career.name !== 'Rookie') pilot.name = profile.career.name;
    peer.directory = this.fleetRepository.social.connect(peer.fleet.owner, profile.career, {
      scope: `${this.world.realm.metadata.id}/${this.world.poolId}`,
      system: this.world.system.definition.id,
      ship: peer.id,
      send: (packet) => {
        if ('me' in packet && pilot) pilot.ship.squad = packet.squad?.id ?? null;
        client.send('me' in packet ? 'directory' : 'radio', packet);
      },
    });
  }
  private publishFleet(client: Client, peer: Peer) {
    if (!peer.fleet) return;
    try {
      const profile = this.checkpoint(peer);
      client.send('fleet', { profile, ...(peer.fleet.token ? { token: peer.fleet.token } : {}) });
    } catch {
      this.error(client, 'FLEET', 'The fleet profile is temporarily unavailable.');
    }
  }

  private award(profile: FleetProfile, reward: number, peer: Peer) {
    const before = profile.credits;
    profile.credits = Math.min(MAX_CREDITS, before + reward);
    battleCredit(
      profile,
      reward / PATROL_REWARD,
      this.world.pilots.get(peer.id)?.ship.battleResult,
      this.world.system.definition.id,
    );
    recordBalance(profile, profile.credits - before, 'Combat award');
  }
  private checkpoint(peer: Peer) {
    if (!peer.fleet) throw new Error('No fleet lease.');
    const reward = peer.pendingReward;
    const profile = this.fleetRepository.checkpoint(peer.fleet, (state) => {
      this.world.checkpoint(peer.id, state);
      this.award(state, reward, peer);
    });
    peer.pendingReward = 0;
    const ship = this.world.pilots.get(peer.id)?.ship;
    const equipment = ship?.config.fit?.condition;
    if (ship) ship.battleResult = undefined;
    if (ship && equipment) {
      const current = activeShip(profile);
      const worn = (['engine', 'shield', 'weapon'] as const).some(
        (slot, index) =>
          profile.equipment.find((item) => item.id === current.slots[slot])?.condition !==
          equipment[index],
      );
      if (worn || ship.config.fit?.cargo !== fitFor(profile, current).cargo)
        applyOwnedShip(ship, profile, false);
    }
    return profile;
  }

  private fleetAction(client: Client, peer: Peer, pilot: Pilot, request: FleetRequest) {
    if (!peer.fleet || pilot.ship.transferring) {
      this.error(client, 'FLEET', 'Connect a persistent fleet to use this action.');
      return;
    }
    try {
      const reward = peer.pendingReward;
      const old = this.fleetRepository.snapshot(peer.fleet).activeId;
      const result = this.fleetRepository.transact(
        peer.fleet,
        request,
        fleetContext(
          this.world.simulation.stations,
          pilot.ship,
          this.world.realm.metadata.hyperspace,
        ),
        (profile) => {
          this.world.checkpoint(peer.id, profile);
          this.award(profile, reward, peer);
        },
      );
      if (result.sampled) {
        peer.pendingReward = 0;
        pilot.ship.battleResult = undefined;
      }
      if (result.applied) {
        if (request.command.kind === 'recover') this.world.respawn(peer.id, result.reply.profile);
        else {
          applyOwnedShip(pilot.ship, result.reply.profile);
          if (old !== result.reply.profile.activeId) {
            pilot.ship.heat = 0;
            pilot.ship.cooldown = 0;
            pilot.inputs.clear(pilot.ship.controller.flightMode);
          }
        }
      }
      client.send('fleet', result.reply);
      if (result.applied && request.command.kind === 'identity' && peer.directory)
        this.directory(client, peer);
    } catch {
      this.error(
        client,
        'FLEET',
        'Fleet operation could not be completed. Refresh the shipyard and retry.',
      );
    }
  }

  private action(client: Client, data: unknown) {
    const peer = this.peers.get(client.sessionId);
    if (!peer || peer.tokens < 1) return;
    peer.tokens--;
    peer.actions++;
    const action = actionSchema.safeParse(data);
    if (!action.success) {
      this.error(client, 'ACTION', 'Invalid action.');
      return;
    }
    const pilot = this.world.pilots.get(peer.id);
    if (!pilot) return;
    if (
      pilot.walk?.access.away &&
      !['pilot', 'suit', 'ping', 'directory', 'social', 'fleet-view'].includes(action.data.kind)
    ) {
      this.error(client, 'WALKING', 'Board your ship before using flight or fleet controls.');
      return;
    }
    switch (action.data.kind) {
      case 'pilot':
      case 'suit':
        if (!this.world.pilotAction(peer.id, action.data))
          this.error(client, 'WALKING', 'Pilot action unavailable here.');
        return;
      case 'takeoff':
      case 'dock':
      case 'approach-control':
      case 'capture':
      case 'cancel-docking':
      case 'undock':
      case 'service': {
        if (action.data.kind === 'service' && peer.fleet) {
          this.error(client, 'FLEET', 'Use the shipyard service desk for a fleet spacecraft.');
          return;
        }
        const error = performGameplayAction(
          this.world.simulation,
          peer.id,
          decodeShipAction(action.data),
        );
        if (error) this.error(client, 'SHIP_ACTION', error);
        else if (action.data.kind === 'approach-control') {
          pilot.inputs.releaseApproachControls();
          pilot.revokedAutopilotRevision = Math.max(
            pilot.revokedAutopilotRevision,
            pilot.autopilotRevision,
          );
          pilot.autopilot.clear();
        }
        break;
      }
      case 'ping':
        client.send('pong', { nonce: action.data.nonce });
        this.sendWelcome(client, peer.id);
        break;
      case 'directory':
      case 'social':
        if (!peer.fleet || (pilot.ship.transferring && action.data.kind === 'social')) return;
        try {
          if (action.data.kind === 'directory') {
            if (!peer.directory) this.directory(client, peer);
            return;
          }
          if (!peer.directory) return;
          if (action.data.request.op === 'send') {
            if ((peer.radioNext ?? 0) > Date.now())
              return this.error(client, 'RADIO', 'Wait one second between messages.');
            peer.radioNext = Date.now() + 1000;
          }
          this.fleetRepository.coordinate(
            peer.fleet,
            peer.directory,
            action.data,
            this.world.realm.systems,
          );
        } catch (error) {
          this.error(
            client,
            'RADIO',
            error instanceof Error && error.constructor === Error
              ? error.message.slice(0, 120)
              : 'Radio unavailable.',
          );
        }
        return;
      case 'fleet-view':
        this.publishFleet(client, peer);
        break;
      case 'fleet':
        this.fleetAction(client, peer, pilot, action.data.request);
        break;
      case 'respawn':
        if (peer.fleet) {
          this.error(client, 'FLEET', 'Use insurance recovery for a fleet spacecraft.');
          break;
        }
        if (!this.world.respawn(peer.id))
          this.error(client, 'RESPAWN', 'Respawn requires a destroyed ship.');
        break;
      case 'sortie': {
        const sim = this.world.simulation;
        if (
          peer.fleet &&
          this.world.realm.metadata.combat &&
          sim.fleet.start(sim, pilot.ship, action.data.count)
        )
          this.world.encounter.clear();
        else
          this.error(
            client,
            'BATTLE',
            'Finish hostiles and move into clear space before answering.',
          );
        break;
      }
      case 'encounter':
        // Protocol 34 clients may still send this. The combat arena is solo-only.
        this.error(client, 'ACTION', 'Manual encounters are only available in Combat Arena.');
        break;
      case 'ready':
        for (const [key, ticket] of this.tickets)
          if (ticket.id === peer.id && ticket.source === this) this.tickets.delete(key);
        if (!this.world.releasePlayer(peer.id, true))
          this.error(client, 'ARRIVAL', 'Arrival is occupied. Holding safely; retry when clear.');
        break;
      case 'cancel-travel':
        for (const [key, ticket] of this.tickets)
          if (ticket.id === peer.id && ticket.source === this) this.tickets.delete(key);
        if (!this.world.releasePlayer(peer.id))
          this.error(client, 'ARRIVAL', 'Arrival is occupied. Holding safely; retry when clear.');
        break;
      case 'travel': {
        if (!this.world.canTravel(peer.id, action.data.destination, action.data.contactId)) {
          this.error(client, 'TRAVEL', 'Hyperdrive unavailable or departure corridor blocked.');
          return;
        }
        const ticket = randomUUID();
        pilot.ship.transferring = true;
        pilot.travelCooldown = 13;
        pilot.inputs.clear();
        pilot.ship.command.fire = false;
        pilot.ship.railgunCharge = 0;
        this.tickets.set(ticket, {
          id: peer.id,
          name: pilot.name,
          source: this,
          destination: action.data.destination,
          contactId: action.data.contactId,
          expires: Date.now() + 30000,
        });
        const permit: TravelPermit = {
          destination: action.data.destination,
          ticket,
          expiresIn: 30,
        };
        client.send('travel', permit);
        break;
      }
    }
  }
  private tick() {
    const start = performance.now();
    const cpu = process.threadCpuUsage?.();
    this.world.step();
    if ([...this.peers.values()].some((peer) => peer.fleet)) {
      for (const event of this.world.simulation.events) {
        if (event.id <= this.rewardEvent) continue;
        this.rewardEvent = event.id;
        if (
          event.kind !== 'destroyed' ||
          (!event.shipId.includes(':patrol-') && !raid(event.shipId))
        )
          continue;
        for (const peer of this.peers.values())
          if (peer.fleet && peer.id === event.sourceId) peer.pendingReward += PATROL_REWARD;
      }
    }
    for (const peer of this.peers.values())
      peer.tokens = Math.min(10, peer.tokens + 5 / this.config.tickRate);
    for (const peer of this.peers.values()) {
      if (!peer.fleet) continue;
      const pilot = this.world.pilots.get(peer.id);
      if (!pilot) continue;
      const destroyed = pilot.ship.health.destroyed;
      // A berth handoff can finish a job or change the service quote without a client request.
      const onPad = this.world.simulation.stations?.state(peer.id).phase === 'landed';
      const changed =
        onPad !== peer.onPad || destroyed !== peer.destroyed || !!pilot.ship.battleResult;
      peer.onPad = onPad;
      peer.destroyed = destroyed;
      if (changed || peer.pendingReward || this.world.tick % (this.config.tickRate * 3) === 0) {
        const client = this.clients.find((item) => this.peers.get(item.sessionId) === peer);
        if (client && (changed || peer.pendingReward)) this.publishFleet(client, peer);
        else
          try {
            this.checkpoint(peer);
          } catch {
            /* An expired lease cannot write. */
          }
      }
    }
    for (const [key, ticket] of this.tickets)
      if (ticket.source === this && ticket.expires < Date.now()) {
        this.tickets.delete(key);
        const pilot = this.world.pilots.get(ticket.id);
        if (pilot) {
          this.world.releasePlayer(pilot.id);
          for (const client of this.clients)
            if (this.peers.get(client.sessionId)?.id === pilot.id)
              this.error(
                client,
                'TRAVEL_EXPIRED',
                'Travel permit expired. Holding in the source system.',
              );
        }
      }
    this.sendSnapshots();
    this.latestTickMs = performance.now() - start;
    const budget = 1000 / this.config.tickRate;
    // Keep elapsed overruns intact. Thread time excludes descheduling and
    // CPU spent by other threads, including other workers in this process.
    if (cpu) {
      const { user, system } = process.threadCpuUsage(cpu);
      const ms = (user + system) / 1000;
      this.metrics.maxThreadMs = Math.max(this.metrics.maxThreadMs ?? 0, ms);
      this.metrics.threadOverruns = (this.metrics.threadOverruns ?? 0) + Number(ms > budget);
    }
    if (this.config.debug && this.world.tick % (this.config.tickRate * 5) === 0)
      console.info(
        JSON.stringify({
          room: this.roomId,
          system: this.world.system.definition.id,
          players: this.world.pilots.size,
          ...this.metrics,
        }),
      );
    this.metrics.ticks++;
    this.metrics.totalMs += this.latestTickMs;
    this.metrics.maxMs = Math.max(this.metrics.maxMs, this.latestTickMs);
    if (this.latestTickMs > budget) this.metrics.overruns++;
  }
  private sendSnapshots() {
    let shared: ReturnType<MultiplayerWorld['snapshotFrame']> | undefined;
    for (const client of this.clients) {
      const peer = this.peers.get(client.sessionId);
      if (!peer || !this.world.pilots.has(peer.id)) continue;
      const scope = snapshotScope(this.world.tick, peer.snapshotOffset, this.config);
      if (!scope) continue;
      shared ??= this.world.snapshotFrame();
      const snapshot = this.world.snapshot(
        peer.id,
        this.config.relevance,
        scope === 'all',
        peer.event,
        peer.walking,
        peer.orbitalTraffic,
        shared,
      );
      snapshot.tickMs = this.latestTickMs;
      snapshot.overruns = this.metrics.overruns;
      peer.event = this.world.simulation.events.at(-1)?.id ?? peer.event;
      // Use the same Colyseus frame and join queue as Client.send. Count the
      // actual payload without serializing every recipient's snapshot twice.
      const frame = getMessageBytes.raw(Protocol.ROOM_DATA, 'snapshot', snapshot);
      client.enqueueRaw(frame);
      this.metrics.bytes += frame.byteLength;
      this.metrics.snapshots++;
    }
  }
  async onDrop(client: Client) {
    const peer = this.peers.get(client.sessionId),
      pilot = peer && this.world.pilots.get(peer.id);
    if (peer?.directory) this.fleetRepository.social.disconnect(peer.directory, peer.id);
    if (pilot) {
      this.world.simulation.stations?.cancel(pilot.id);
      pilot.connected = false;
      pilot.inputs.clear();
      pilot.ship.command.fire = false;
    }
    try {
      await this.allowReconnection(client, this.config.grace);
    } catch {
      /* Permanent cleanup is owned by onLeave. */
    }
  }
  onReconnect(client: Client) {
    const peer = this.peers.get(client.sessionId),
      pilot = peer && this.world.pilots.get(peer.id);
    if (pilot) {
      pilot.connected = true;
      pilot.inputs.clear();
      this.sendWelcome(client, pilot.id);
      if (peer.directory) this.directory(client, peer);
      this.publishFleet(client, peer);
    }
  }
  onLeave(client: Client) {
    const peer = this.peers.get(client.sessionId);
    if (peer) {
      if (peer.directory)
        this.fleetRepository.social.disconnect(
          peer.directory,
          peer.id,
          this.world.realm.metadata.category === 'TEST',
        );
      if (peer.fleet) {
        try {
          this.checkpoint(peer);
        } catch {
          /* An expired lease cannot write. */
        }
        this.fleetRepository.release(peer.fleet);
      }
      this.world.removePlayer(peer.id);
      for (const [key, ticket] of this.tickets)
        if (ticket.id === peer.id && ticket.source === this) this.tickets.delete(key);
    }
    this.peers.delete(client.sessionId);
  }
  onDispose() {
    this.rooms.delete(this);
    for (const [key, ticket] of this.tickets) if (ticket.source === this) this.tickets.delete(key);
  }
}
export async function createGameServer(config: ServerConfig, port = config.port) {
  if (config.testRealms && !['127.0.0.1', '::1'].includes(config.host))
    throw new Error('Test realm multiplayer requires a loopback listener.');
  const rooms = new Set<StarSystemRoom>(),
    tickets = new Map<string, Ticket>();
  const fleet = new FleetRepository(config.fleetDatabase ?? ':memory:');
  const labFleet = config.testRealms ? new FleetRepository(':memory:', Date.now, true) : null;
  class ConfiguredRoom extends StarSystemRoom {
    onCreate(options: unknown) {
      const { realmId } = joinSchema.parse(options);
      this.initialize(
        options,
        config,
        tickets,
        rooms,
        realmId === FLEET_LAB_ID && labFleet ? labFleet : fleet,
      );
    }
  }
  const http = createHttpServer();
  const transport = new WebSocketTransport({
    server: http,
    maxPayload: 4096,
    perMessageDeflate: false,
  });
  const server = new Server({ transport, gracefullyShutdown: false, greet: false });
  server.define(ROOM_NAME, ConfiguredRoom).filterBy(['realmId', 'systemId', 'instanceId']);
  await server.listen(port, config.host);
  const address = http.address();
  if (!address || typeof address === 'string') throw new Error('Server did not bind a TCP port.');
  return {
    server,
    rooms,
    port: address.port,
    close: async () => {
      await server.gracefullyShutdown(false);
      labFleet?.close();
      fleet.close();
    },
  };
}
