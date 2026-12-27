import type { Room } from '@colyseus/sdk';
import { type FleetReply, fleetReplySchema, fleetTokenSchema } from '@/engine/fleet/fleetTypes';
import {
  type ClientAction,
  errorSchema,
  type JoinOptions,
  type NetworkInput,
  PROTOCOL_VERSION,
  ROOM_NAME,
  snapshotSchema,
  type TravelPermit,
  travelSchema,
  type WorldSnapshot,
  welcomeSchema,
} from '@/engine/network/protocol';
import { directorySchema, radioSchema } from '@/engine/network/social';
import { FLEET_LAB_ID, MAIN_REALM_ID, type RealmId } from '@/engine/realms/realmDirectory';
import {
  fleetCredentialKey,
  readFleetStorage,
  writeFleetStorage,
} from '@/features/fleet/PilotFleet';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useRadio } from '@/stores/radioStore';

export function guestStorageKey(endpoint: string, realmId: RealmId, poolId: string) {
  return `event-horizon-guest:${encodeURIComponent(endpoint)}:${realmId}:${poolId}`;
}
const guestStorage = {
  get(storageKey: string) {
    try {
      return globalThis.sessionStorage?.getItem(storageKey) ?? null;
    } catch {
      return null;
    }
  },
  set(storageKey: string, token: string) {
    try {
      globalThis.sessionStorage?.setItem(storageKey, token);
    } catch {
      /* Storage is optional. */
    }
  },
  clear(storageKey: string) {
    try {
      globalThis.sessionStorage?.removeItem(storageKey);
    } catch {
      /* Storage is optional. */
    }
  },
};
export class NetworkSession {
  room: Room<unknown> | null = null;
  latest: WorldSnapshot | null = null;
  onTravelExpired: (() => void) | null = null;
  onFleet: ((reply: FleetReply) => void) | null = null;
  onFleetError: ((message: string) => void) | null = null;
  private persistent = false;
  private generation = 0;
  private connectionEpoch = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private pendingTravel: {
    resolve: (permit: TravelPermit) => void;
    reject: (error: Error) => void;
  } | null = null;
  private pingSent = new Map<number, number>();
  private lastPing = 0;
  private readonly endpoint: string;
  private readonly realmId: RealmId;
  private readonly startSystemId: string;
  private poolId = 'public';
  private get storageKey() {
    return (
      guestStorageKey(this.endpoint, this.realmId, this.poolId) + (this.persistent ? ':fleet' : '')
    );
  }
  private cancelArrivalWait: (() => void) | null = null;
  private readonly onSnapshot: (snapshot: WorldSnapshot, first: boolean) => void;
  constructor(
    onSnapshot: (snapshot: WorldSnapshot, first: boolean) => void,
    endpoint?: string,
    realmId: RealmId = MAIN_REALM_ID,
    startSystemId = 'solara',
  ) {
    this.realmId = realmId;
    this.startSystemId = startSystemId;
    this.onSnapshot = onSnapshot;
    this.endpoint = endpoint || import.meta.env.VITE_MULTIPLAYER_URL || 'ws://127.0.0.1:43172';
  }
  get connected() {
    return this.room !== null;
  }
  get active() {
    return useMultiplayerStore.getState().status === 'online';
  }
  private delayed(callback: () => void, lossy = false) {
    const debug = useMultiplayerStore.getState();
    if (
      !import.meta.env.DEV ||
      this.realmId === MAIN_REALM_ID ||
      (!debug.latency && !debug.jitter && !debug.loss)
    ) {
      callback();
      return;
    }
    if (lossy && Math.random() * 100 < debug.loss) return;
    if (this.timers.size >= 256) return;
    const epoch = this.connectionEpoch;
    const timer = setTimeout(
      () => {
        this.timers.delete(timer);
        if (epoch === this.connectionEpoch) callback();
      },
      Math.max(0, debug.latency + (Math.random() * 2 - 1) * debug.jitter),
    );
    this.timers.add(timer);
  }
  async connect(
    name: string,
    systemId: JoinOptions['systemId'],
    instanceId = 'public',
    persistent = false,
  ) {
    if (this.room || useMultiplayerStore.getState().status === 'connecting') return;
    const generation = ++this.generation;
    this.poolId = instanceId;
    this.persistent =
      persistent && (this.realmId === MAIN_REALM_ID || this.realmId === FLEET_LAB_ID);
    const storageKey = this.storageKey;
    useMultiplayerStore.setState({ status: 'connecting', name, error: null });
    try {
      const { Client } = await import('@colyseus/sdk');
      if (generation !== this.generation) return;
      const client = new Client(this.endpoint);
      let room: Room<unknown> | null = null;
      const token = guestStorage.get(storageKey);
      if (token) {
        try {
          room = await client.reconnect(token);
        } catch {
          if (generation === this.generation) guestStorage.clear(storageKey);
        }
      }
      if (generation !== this.generation) {
        if (room) await room.leave();
        return;
      }
      const fleetToken =
        this.persistent && this.realmId === MAIN_REALM_ID
          ? fleetTokenSchema.safeParse(readFleetStorage(fleetCredentialKey(this.endpoint))).data
          : undefined;
      room ??= await client.joinOrCreate(ROOM_NAME, {
        v: PROTOCOL_VERSION,
        orbitalTraffic: true,
        ...(this.realmId === MAIN_REALM_ID ? { walking: true as const } : {}),
        name,
        systemId,
        realmId: this.realmId,
        instanceId: this.poolId,
        ...(this.persistent ? { fleet: true as const, ...(fleetToken ? { fleetToken } : {}) } : {}),
      } satisfies JoinOptions);
      if (generation !== this.generation) {
        await room.leave();
        return;
      }
      this.bind(room);
    } catch (error) {
      if (generation === this.generation)
        useMultiplayerStore.setState({
          status: 'error',
          error: error instanceof Error ? error.message : 'Connection failed.',
        });
    }
  }
  private bind(room: Room<unknown>) {
    this.room = room;
    this.latest = null;
    guestStorage.set(this.storageKey, room.reconnectionToken);
    useMultiplayerStore.setState({ status: 'online', roomId: room.roomId, error: null });
    room.onMessage('welcome', (value: unknown) => {
      const parsed = welcomeSchema.safeParse(value);
      if (!parsed.success || this.room !== room || !this.checkScope(parsed.data)) return;
      useMultiplayerStore.setState({
        playerId: parsed.data.playerId,
        systemId: parsed.data.systemId,
        tickRate: parsed.data.tickRate,
      });
    });
    room.onMessage('snapshot', (value: unknown) =>
      this.delayed(() => {
        if (this.room !== room) return;
        const parsed = snapshotSchema.safeParse(value);
        if (!parsed.success) {
          useMultiplayerStore.setState({ error: 'Invalid server snapshot.' });
          return;
        }
        const snapshot = parsed.data;
        if (!this.checkScope(snapshot)) return;
        if (this.latest && snapshot.tick <= this.latest.tick) return;
        const first = !this.latest;
        this.latest = snapshot;
        const reconnecting = first && useMultiplayerStore.getState().status === 'reconnecting';
        useMultiplayerStore.setState({
          ...(reconnecting && { status: 'online', error: null }),
          players: snapshot.players,
          kills: snapshot.kills,
          deaths: snapshot.deaths,
          systemId: snapshot.systemId,
          playerId: snapshot.playerId,
          tickRate: snapshot.tickRate,
        });
        this.onSnapshot(snapshot, first);
      }, true),
    );
    room.onMessage('directory', (value: unknown) => {
      if (this.room !== room || !this.persistent) return;
      const parsed = directorySchema.safeParse(value);
      if (parsed.success) useRadio.setState({ directory: parsed.data });
    });
    room.onMessage('radio', (value: unknown) => {
      if (this.room !== room || !this.persistent) return;
      const parsed = radioSchema.safeParse(value);
      if (parsed.success)
        useRadio.setState((state) => ({
          messages: [
            ...state.messages.slice(-39),
            { ...parsed.data, receivedAt: performance.now() },
          ],
        }));
    });
    room.onMessage('fleet', (value: unknown) => {
      if (!this.persistent || this.room !== room) return;
      const parsed = fleetReplySchema.safeParse(value);
      if (!parsed.success) return;
      if (parsed.data.token && this.realmId === MAIN_REALM_ID)
        writeFleetStorage(fleetCredentialKey(this.endpoint), parsed.data.token);
      this.onFleet?.(parsed.data);
    });
    room.onMessage('error', (value: unknown) => {
      const parsed = errorSchema.safeParse(value);
      if (!parsed.success || this.room !== room) return;
      useMultiplayerStore.setState({ error: parsed.data.message });
      if (parsed.data.code === 'RADIO') useRadio.setState({ error: parsed.data.message });
      if (parsed.data.code === 'FLEET') this.onFleetError?.(parsed.data.message);
      if (parsed.data.code === 'TRAVEL_EXPIRED') this.onTravelExpired?.();
      if (parsed.data.code === 'TRAVEL') {
        this.pendingTravel?.reject(new Error(parsed.data.message));
        this.pendingTravel = null;
      }
    });
    room.onMessage('travel', (value: unknown) => {
      const parsed = travelSchema.safeParse(value);
      if (!parsed.success || this.room !== room) return;
      useMultiplayerStore.setState({ error: null });
      this.pendingTravel?.resolve(parsed.data);
      this.pendingTravel = null;
    });
    room.onMessage('pong', (value: { nonce?: unknown }) => {
      if (typeof value.nonce !== 'number') return;
      const sent = this.pingSent.get(value.nonce);
      if (sent === undefined) return;
      this.pingSent.delete(value.nonce);
      useMultiplayerStore.setState({ rtt: performance.now() - sent });
    });
    room.onDrop(() => {
      if (this.room === room) {
        // Delayed packets from the old socket must not satisfy the reconnect.
        this.connectionEpoch++;
        this.latest = null;
        useMultiplayerStore.setState({ status: 'reconnecting' });
      }
    });
    room.onReconnect(() => {
      if (this.room === room) guestStorage.set(this.storageKey, room.reconnectionToken);
    });
    room.onLeave((code) => {
      if (this.room !== room) return;
      this.room = null;
      this.latest = null;
      guestStorage.clear(this.storageKey);
      const state = useMultiplayerStore.getState();
      useMultiplayerStore.setState({
        status: 'error',
        error: 'Session ended. Joining a fresh guest session…',
      });
      if (code !== 4000) {
        void this.connect(
          state.name,
          state.systemId || this.startSystemId,
          this.poolId,
          this.persistent,
        );
      }
    });
    room.onError((_code, message) => {
      if (this.room === room) useMultiplayerStore.setState({ error: message ?? 'Network error.' });
    });
    this.ping();
    if (this.persistent) {
      this.action({ kind: 'fleet-view' });
      this.action({ kind: 'directory' });
    }
  }
  private checkScope(identity: { realmId: RealmId; poolId: string }) {
    if (identity.realmId === this.realmId && identity.poolId === this.poolId) return true;
    this.disconnect();
    useMultiplayerStore.setState({
      status: 'error',
      error: 'Server returned a different realm or instance.',
    });
    return false;
  }
  ping() {
    if (!this.room || performance.now() - this.lastPing < 1000) return;
    this.lastPing = performance.now();
    const nonce = Math.floor(this.lastPing);
    this.pingSent.clear();
    this.pingSent.set(nonce, this.lastPing);
    this.action({ kind: 'ping', nonce });
  }
  send(input: NetworkInput) {
    const room = this.room;
    if (room && this.active)
      this.delayed(() => {
        if (this.room === room && this.active) room.send('input', input);
      }, true);
  }
  action(action: ClientAction) {
    if (this.active && action.kind !== 'ping') useMultiplayerStore.setState({ error: null });
    this.room?.send('action', action);
  }
  travel(destination: JoinOptions['systemId'], contactId?: string) {
    if (!this.active || this.pendingTravel)
      return Promise.reject(new Error('Connection is not ready for travel.'));
    return new Promise<TravelPermit>((resolve, reject) => {
      this.pendingTravel = { resolve, reject };
      this.action({ kind: 'travel', destination, ...(contactId !== undefined && { contactId }) });
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        if (this.pendingTravel?.resolve === resolve) {
          this.pendingTravel = null;
          reject(new Error('Travel request timed out.'));
        }
      }, 5000);
      this.timers.add(timer);
    });
  }
  async transfer(permit: TravelPermit) {
    const source = this.room,
      generation = this.generation;
    if (!source) throw new Error('Source connection lost.');
    useMultiplayerStore.setState({ status: 'transferring' });
    try {
      const { Client } = await import('@colyseus/sdk');
      const room = await new Client(this.endpoint).joinOrCreate<unknown>(ROOM_NAME, {
        v: PROTOCOL_VERSION,
        orbitalTraffic: true,
        ...(this.realmId === MAIN_REALM_ID ? { walking: true as const } : {}),
        name: useMultiplayerStore.getState().name,
        systemId: permit.destination,
        realmId: this.realmId,
        instanceId: this.poolId,
        ticket: permit.ticket,
      } satisfies JoinOptions);
      if (generation !== this.generation) {
        await room.leave();
        throw new Error('Transfer cancelled.');
      }
      this.bind(room);
      useMultiplayerStore.setState({ status: 'transferring' });
      void source.leave();
      await new Promise<void>((resolve, reject) => {
        this.cancelArrivalWait = () => reject(new Error('Transfer cancelled.'));
        const start = performance.now();
        const poll = () => {
          if (this.room !== room) {
            reject(new Error('Destination connection lost.'));
            return;
          }
          if (this.latest) {
            resolve();
            return;
          }
          if (performance.now() - start > 5000) {
            reject(new Error('Destination state timed out.'));
            return;
          }
          const timer = setTimeout(() => {
            this.timers.delete(timer);
            poll();
          }, 25);
          this.timers.add(timer);
        };
        poll();
      }).finally(() => {
        this.cancelArrivalWait = null;
      });
    } catch (error) {
      if (this.room === source && this.latest) {
        useMultiplayerStore.setState({ status: 'online' });
        this.action({ kind: 'cancel-travel' });
      }
      throw error;
    }
  }
  ready() {
    if (!this.room || !this.latest) return;
    this.action({ kind: 'ready' });
    useMultiplayerStore.setState({ status: 'online' });
  }
  cancelTravel() {
    this.pendingTravel?.reject(new Error('Travel cancelled.'));
    this.pendingTravel = null;
    this.action({ kind: 'cancel-travel' });
    if (this.room && this.latest) useMultiplayerStore.setState({ status: 'online' });
  }
  disconnect() {
    useRadio.setState({ directory: null, messages: [], error: undefined });
    this.generation++;
    this.cancelArrivalWait?.();
    this.cancelArrivalWait = null;
    const room = this.room;
    this.room = null;
    this.latest = null;
    this.pendingTravel?.reject(new Error('Disconnected.'));
    this.pendingTravel = null;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.pingSent.clear();
    if (room || useMultiplayerStore.getState().status !== 'offline')
      guestStorage.clear(this.storageKey);
    if (room) void room.leave();
    useMultiplayerStore.setState({
      status: 'offline',
      players: 0,
      playerId: '',
      roomId: '',
      systemId: '',
      kills: 0,
      deaths: 0,
      rtt: 0,
      error: null,
    });
  }
}
