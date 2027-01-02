import { z } from 'zod';
import { type CombatEvent, IMPACT_WEAPONS } from '@/engine/combat/combatTypes';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import {
  fitSchema,
  fleetRequestSchema,
  fleetTokenSchema,
  type ShipFit,
  type ShipSystems,
  shipSystemsSchema,
} from '@/engine/fleet/fleetTypes';
import {
  AUTOPILOT_MAX_POINTS,
  type AutopilotReadout,
  GUIDANCE_STAGES,
} from '@/engine/navigation/Autopilot';
import { INSTANCE_PATTERN, isRealmId, type RealmId } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { MAX_SUBLIGHT_THROTTLE } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { GameplayAction } from '@/engine/simulation/shipActions';
import { MAX_SYSTEM_PORTS } from '@/engine/stations/config';
import type { GateClock } from '@/engine/stations/OrbitalTrafficControl';
import {
  type MissedApproach,
  type PadLease,
  STATION_SERVICES,
} from '@/engine/stations/stationTypes';
import { NETWORK_TICK_RATE } from './config';
import { socialOperation } from './social';
import { pilotActions, type WalkState, walkingInputSchema, walkSchema } from './walking';

// Career, fleet action, radio and capital damage wire contracts.
export const PROTOCOL_VERSION = 34;
export const ROOM_NAME = 'star-system';
const axis = z.number().finite().min(-1).max(1);
const id = z.string().min(1).max(80);
const systemIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z][a-z0-9-]*$/);
const realmIdSchema = z.custom<RealmId>((value) => typeof value === 'string' && isRealmId(value));
export const joinSchema = z
  .strictObject({
    v: z.literal(PROTOCOL_VERSION),
    name: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .regex(/^[\p{L}\p{N} _-]+$/u),
    systemId: systemIdSchema,
    realmId: realmIdSchema,
    instanceId: z.string().regex(INSTANCE_PATTERN),
    ticket: z.string().uuid().optional(),
    fleet: z.literal(true).optional(),
    walking: z.literal(true).optional(),
    orbitalTraffic: z.literal(true).optional(),
    fleetToken: fleetTokenSchema.optional(),
  })
  .refine(
    ({ realmId, systemId }) =>
      resolveRealm(realmId, true)?.systems.some((system) => system.id === systemId),
    'Unknown star system in this realm.',
  );
export const flightInputSchema = z.strictObject({
  pitch: axis,
  yaw: axis,
  roll: axis,
  throttle: z.number().min(0).max(1),
  throttleAdjust: axis.nullable(),
  throttlePreset: z.enum(['min', 'max']).nullable(),
  boost: z.boolean(),
  brake: z.boolean(),
  strafe: axis,
  lift: axis,
  reverse: z.boolean(),
});
export const inputSchema = z.strictObject({
  walk: walkingInputSchema.optional(),
  seq: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  flight: flightInputSchema,
  fire: z.boolean(),
  weapon: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  targetId: id.nullable(),
  paused: z.boolean(),
  flightMode: z.enum(['travel', 'combat']),
  autopilot: z
    .strictObject({
      kind: z.enum(['contact', 'departure', 'ship']),
      hold: z.boolean().optional(),
      // Earlier version 31 clients sent this preference. Accept it but always start cruise.
      autoCruise: z.boolean().optional(),
      id,
      revision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
    })
    .optional(),
});
export const gameplayActionSchemas = [
  z.strictObject({ kind: z.literal('takeoff') }),
  z.strictObject({
    kind: z.literal('dock'),
    manual: z.literal(true).optional(),
    stationId: id,
    portId: id.optional(),
  }),
  z.strictObject({
    kind: z.literal('approach-control'),
    stationId: id,
    portId: id,
    manual: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('capture') }),
  z.strictObject({ kind: z.literal('cancel-docking') }),
  z.strictObject({ kind: z.literal('undock') }),
  z.strictObject({ kind: z.literal('service'), service: z.enum(STATION_SERVICES) }),
] as const;
export const actionSchema = z.discriminatedUnion('kind', [
  ...gameplayActionSchemas,
  ...pilotActions,
  z.strictObject({
    kind: z.literal('travel'),
    destination: systemIdSchema,
    contactId: id.optional(),
  }),
  z.strictObject({ kind: z.literal('cancel-travel') }),
  z.strictObject({ kind: z.literal('ready') }),
  z.strictObject({ kind: z.literal('respawn') }),
  z.strictObject({ kind: z.literal('sortie'), count: z.int().min(2).max(7) }),
  z.strictObject({ kind: z.literal('encounter'), practice: z.boolean() }),
  z.strictObject({ kind: z.literal('directory') }),
  z.strictObject({
    kind: z.literal('social'),
    revision: z.int().nonnegative(),
    request: socialOperation,
  }),
  z.strictObject({ kind: z.literal('fleet-view') }),
  z.strictObject({ kind: z.literal('fleet'), request: fleetRequestSchema }),
  z.strictObject({ kind: z.literal('ping'), nonce: z.number().int().min(0).max(1e12) }),
]);
export type JoinOptions = z.infer<typeof joinSchema>;
export type NetworkInput = z.infer<typeof inputSchema>;
export type ClientAction = z.infer<typeof actionSchema>;

// Keep protocol 34 action names at the transport boundary.
type ShipIntention = z.infer<(typeof gameplayActionSchemas)[number]>;
export function encodeShipAction(action: GameplayAction): ShipIntention {
  switch (action.kind) {
    case 'request-pad':
      return { ...action, kind: 'dock' };
    case 'cancel-landing':
      return { kind: 'cancel-docking' };
    case 'final-descent':
      return { kind: 'capture' };
    default:
      return action;
  }
}

export function decodeShipAction(action: ShipIntention): GameplayAction {
  switch (action.kind) {
    case 'dock':
      return { ...action, kind: 'request-pad' };
    case 'cancel-docking':
      return { kind: 'cancel-landing' };
    case 'capture':
      return { kind: 'final-descent' };
    case 'undock':
      return { kind: 'takeoff' };
    default:
      return action;
  }
}
export type FlightState = ReturnType<FlightController['snapshot']>;
export interface ShipState {
  walk?: WalkState | undefined;
  id: string;
  name: string;
  /** Friendly hull archetype, including ambient couriers; snapshot.players counts guests. */
  player: boolean;
  stationary: boolean;
  fit?: ShipFit | undefined;
  sections?: import('@/engine/combat/capital').Sections | undefined;
  systems?: ShipSystems | undefined;
  flight: FlightState;
  docking: z.infer<typeof dockingStateSchema>;
  shields: number;
  hull: number;
  protection: number;
  transferring: boolean;
  weapon: 1 | 2 | 3 | 4;
  cooldown: number;
  charge: number;
  firing: boolean;
  hitFlash: number;
  shieldHit: boolean;
}
export interface ShotState {
  id: number;
  owner: string;
  team: 'player' | 'hostile';
  kind: 'gun' | 'missile' | 'flak';
  position: [number, number, number];
  velocity: [number, number, number];
  life: number;
}
export interface EffectState {
  id: number;
  kind:
    | 'shield'
    | 'impact'
    | 'explosion'
    | 'shot'
    | 'missile-launch'
    | 'detonation'
    | 'railgun-shot'
    | 'flak-shot';
  position: [number, number, number];
  team: 'player' | 'hostile';
  age: number;
  lifetime: number;
}
export interface WorldSnapshot {
  v: typeof PROTOCOL_VERSION;
  tick: number;
  time: number;
  systemId: string;
  realmId: RealmId;
  poolId: string;
  instanceId: string;
  playerId: string;
  ack: number;
  autopilot?: AutopilotReadout | undefined;
  tickRate: number;
  players: number;
  kills: number;
  deaths: number;
  tickMs: number;
  overruns: number;
  roster: string[];
  gateClocks?: GateClock[] | undefined;
  ports: { stationId: string; portId: string; occupant: string | null }[];
  ships: ShipState[];
  projectiles: ShotState[];
  effects: EffectState[];
  events: CombatEvent[];
  tracers: {
    id: number;
    owner: string;
    team: 'player' | 'hostile';
    start: [number, number, number];
    end: [number, number, number];
    age: number;
    lifetime: number;
  }[];
}
export interface TravelPermit {
  destination: JoinOptions['systemId'];
  ticket: string;
  expiresIn: number;
}
export interface Welcome {
  v: typeof PROTOCOL_VERSION;
  playerId: string;
  systemId: string;
  realmId: RealmId;
  poolId: string;
  instanceId: string;
  tickRate: number;
}
export interface NetworkError {
  code: string;
  message: string;
}

const scalar = z.number().finite();
const vec = z.tuple([scalar, scalar, scalar]);
const quat = z.tuple([scalar, scalar, scalar, scalar]);
const flightStateSchema = z.strictObject({
  position: vec,
  velocity: vec,
  driveAcceleration: vec,
  orientation: quat,
  angularVelocity: vec,
  throttle: scalar,
  fuel: scalar.min(0).max(1),
  boosting: z.boolean(),
  assistance: z.boolean(),
  flightMode: z.enum(['travel', 'combat']),
  selectedThrottle: scalar.min(-MAX_SUBLIGHT_THROTTLE).max(MAX_SUBLIGHT_THROTTLE),
  distance: scalar,
  surface: z.strictObject({
    phase: z.enum(['flying', 'landing', 'landed', 'taking-off']),
    bodyId: id.nullable(),
    timer: scalar,
    anchor: vec.nullable(),
    orientation: quat.nullable(),
  }),
  travelMode: z.enum(['normal', 'transit', 'surface']),
  flightLocked: z.boolean(),
});
const team = z.enum(['player', 'hostile']);
const slot = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const eventBase = { id: scalar, time: scalar, shipId: id, position: vec };
const eventSchema = z.discriminatedUnion('kind', [
  z.object({ ...eventBase, kind: z.enum(['spawned', 'destroyed']), sourceId: id.nullable() }),
  z.object({ ...eventBase, kind: z.literal('fired'), weapon: slot }),
  z.object({
    ...eventBase,
    kind: z.literal('impact'),
    sourceId: id,
    targetId: id.nullable(),
    missile: z.literal(true).optional(),
    armament: z.enum(IMPACT_WEAPONS).optional(),
    hullRay: z.tuple([scalar, scalar, scalar, scalar, scalar, scalar]).optional(),
  }),
  z.object({
    ...eventBase,
    kind: z.literal('damage'),
    sourceId: id.nullable(),
    shields: scalar,
    shieldCollapsed: z.literal(true).optional(),
    hull: scalar,
  }),
]);
const dockingStateSchema = z.strictObject({
  manual: z.literal(true).optional(),
  turns: z.array(vec).max(8).optional(),
  missed: z
    .strictObject({
      stationId: id,
      portId: id,
      manual: z.boolean(),
      exit: vec.nullable(),
      elapsed: scalar,
    })
    .optional(),
  phase: z.enum([
    'undocked',
    'requested',
    'approaching',
    'aligning',
    'docking',
    'docked',
    'undocking',
  ]),
  stationId: id.nullable(),
  portId: id.nullable(),
  timer: scalar,
  start: vec.nullable(),
  orientation: quat.nullable(),
});
/** Protocol 34 retains the old pad labels. They are derived from flight, never
 * used to drive a second landing state machine. */
export function padSnapshot(
  lease: PadLease | undefined,
  surface: Pick<FlightState['surface'], 'phase' | 'timer'>,
  missed?: MissedApproach,
): ShipState['docking'] {
  const phase = !lease
    ? 'undocked'
    : lease.approach === 'final'
      ? 'docking'
      : (lease.approach ??
        (surface.phase === 'landed'
          ? 'docked'
          : surface.phase === 'taking-off'
            ? 'undocking'
            : 'docking'));
  return {
    phase,
    ...(lease?.manual && { manual: lease.manual }),
    ...(lease?.turns?.length && {
      turns: lease.turns.map((point): [number, number, number] => [...point]),
    }),
    ...(missed &&
      !lease && {
        missed: { ...missed, exit: missed.exit && ([...missed.exit] as [number, number, number]) },
      }),
    stationId: lease?.stationId ?? null,
    portId: lease?.portId ?? null,
    timer: lease?.approach ? lease.elapsed : surface.timer,
    start: lease?.offset ? [...lease.offset] : null,
    orientation: null,
  };
}

export function readPadLease(ship: ShipState): PadLease | null {
  const { stationId, portId, phase, timer, start } = ship.docking;
  if (!stationId || !portId || phase === 'undocked') return null;
  const approach =
    phase === 'requested' || phase === 'approaching' || phase === 'aligning'
      ? phase
      : ship.flight.surface.phase === 'flying'
        ? 'final'
        : null;
  return {
    stationId,
    portId,
    approach,
    elapsed: timer,
    offset: start && [...start],
    ...(ship.docking.manual && { manual: true }),
    ...(ship.docking.turns && { turns: ship.docking.turns.map((p) => [...p]) }),
  };
}

const integrity = z.number().min(0).max(100);
export const snapshotSchema: z.ZodType<WorldSnapshot> = z.strictObject({
  v: z.literal(PROTOCOL_VERSION),
  tick: scalar,
  time: scalar,
  systemId: id,
  realmId: realmIdSchema,
  poolId: z.string().regex(INSTANCE_PATTERN),
  instanceId: id,
  playerId: id,
  ack: scalar,
  autopilot: z
    .strictObject({
      revision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
      phase: z.enum(['flying', 'arrived', 'blocked']),
      path: z.array(vec).max(AUTOPILOT_MAX_POINTS),
      stage: z.enum(GUIDANCE_STAGES),
      seconds: scalar.nonnegative().nullable(),
      brakeIn: scalar.nonnegative().nullable(),
      port: id.nullable(),
      reason: z.string().max(160).nullable(),
    })
    .optional(),
  tickRate: scalar.min(NETWORK_TICK_RATE.min).max(NETWORK_TICK_RATE.max),
  players: scalar,
  kills: scalar,
  deaths: scalar,
  tickMs: scalar,
  overruns: scalar,
  roster: z.array(id).max(COMBAT_ENTITY_LIMITS.ships),
  gateClocks: z
    .array(
      z.strictObject({
        stationId: id,
        delays: z.array(scalar.nonnegative()).min(1).max(4),
        held: z.number().int().min(0).max(15),
      }),
    )
    .max(3)
    .optional(),
  ports: z
    .array(z.strictObject({ stationId: id, portId: id, occupant: id.nullable() }))
    .max(MAX_SYSTEM_PORTS),
  ships: z
    .array(
      z.strictObject({
        id,
        name: z.string().max(24),
        player: z.boolean(),
        stationary: z.boolean(),
        walk: walkSchema.optional(),
        fit: fitSchema.optional(),
        systems: shipSystemsSchema.optional(),
        sections: z
          .strictObject({ battery: integrity, drive: integrity, generator: integrity })
          .optional(),
        flight: flightStateSchema,
        docking: dockingStateSchema,
        shields: scalar,
        hull: scalar,
        protection: scalar,
        transferring: z.boolean(),
        weapon: slot,
        cooldown: scalar,
        charge: scalar,
        firing: z.boolean(),
        hitFlash: scalar,
        shieldHit: z.boolean(),
      }),
    )
    .max(COMBAT_ENTITY_LIMITS.ships),
  projectiles: z
    .array(
      z.strictObject({
        id: scalar,
        owner: id,
        team,
        kind: z.enum(['gun', 'missile', 'flak']),
        position: vec,
        velocity: vec,
        life: scalar,
      }),
    )
    .max(COMBAT_ENTITY_LIMITS.projectiles),
  effects: z
    .array(
      z.strictObject({
        id: scalar,
        kind: z.enum([
          'shield',
          'impact',
          'explosion',
          'shot',
          'missile-launch',
          'detonation',
          'railgun-shot',
          'flak-shot',
        ]),
        position: vec,
        team,
        age: scalar,
        lifetime: scalar,
      }),
    )
    .max(COMBAT_ENTITY_LIMITS.effects),
  events: z.array(eventSchema).max(COMBAT_ENTITY_LIMITS.events),
  tracers: z
    .array(
      z.strictObject({
        id: scalar,
        owner: id,
        team,
        start: vec,
        end: vec,
        age: scalar,
        lifetime: scalar,
      }),
    )
    .max(COMBAT_ENTITY_LIMITS.tracers),
});
export const welcomeSchema: z.ZodType<Welcome> = z.strictObject({
  v: z.literal(PROTOCOL_VERSION),
  playerId: id,
  systemId: id,
  realmId: realmIdSchema,
  poolId: z.string().regex(INSTANCE_PATTERN),
  instanceId: id,
  tickRate: scalar.min(10).max(60),
});
export const travelSchema: z.ZodType<TravelPermit> = z.strictObject({
  destination: systemIdSchema,
  ticket: z.string().uuid(),
  expiresIn: scalar,
});
export const errorSchema: z.ZodType<NetworkError> = z.strictObject({
  code: z.string().max(32),
  message: z.string().max(200),
});
