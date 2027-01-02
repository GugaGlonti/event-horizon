import { z } from 'zod';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import type { GroundEnemy } from '@/engine/characters/groundEnemy';
import {
  actions,
  attacks,
  firearms,
  models,
  pistol,
  rifle,
} from '@/engine/characters/groundWeapons';
import { inventorySchema } from '@/engine/characters/inventorySchema';
import { suitIds } from '@/engine/characters/surfacePilot';
import { fieldLimit } from '@/engine/characters/throwables';
import { types } from '@/engine/characters/throwableTypes';

const axis = z.number().min(-1).max(1);
export const walkingInputSchema = z.strictObject({
  forward: axis,
  right: axis,
  orbit: axis,
  pitch: axis,
  run: z.boolean(),
  jump: z.boolean(),
  recenter: z.boolean(),
  aim: z.boolean().optional(),
  weapon: z.enum(actions).optional(),
  triggerHeld: z.boolean().optional(),
  autoReload: z.boolean().optional(),
  steady: z.boolean().optional(),
  leftShoulder: z.boolean().optional(),
  lookYaw: z.number().min(-Math.PI).max(Math.PI).optional(),
  lookPitch: z.number().min(-Math.PI).max(Math.PI).optional(),
});
export const pilotActions = [
  z.strictObject({
    kind: z.literal('pilot'),
    op: z.enum(['exit', 'reverse', 'board', 'door', 'refill']),
  }),
  z.strictObject({ kind: z.literal('suit'), suit: z.enum(suitIds) }),
] as const;
export type PilotAction = z.infer<(typeof pilotActions)[number]>;
const scalar = z.number().finite();
const vec = z.tuple([scalar, scalar, scalar]);
const quat = z
  .tuple([scalar, scalar, scalar, scalar])
  .refine((q) => Math.abs(Math.hypot(...q) - 1) < 1e-6);
const poseSchema = z.strictObject({
  position: vec,
  yaw: scalar,
  orbit: scalar,
  pitch: scalar,
  aiming: z.boolean().optional(),
  strideRight: axis.optional(),
  strideForward: axis.optional(),
  incline: scalar,
  bank: scalar,
  speed: scalar,
  turn: scalar,
  travel: scalar,
  airborneHeight: scalar,
  jumpSpeed: scalar,
  gravity: scalar,
  landing: scalar,
  time: scalar,
});
const equipment = z.enum(['pistol', 'rifle', 'melee']);
// Keep the protocol 34 pistol fields for the original magazine.
const pistolState = z.strictObject({
  inventory: inventorySchema,
  throws: z
    .strictObject({
      warning: z.enum(types).optional(),
      ready: z.enum(types).optional(),
      since: scalar.min(0).max(10),
      serial: scalar.int().nonnegative(),
      strength: scalar.min(0).max(1),
      emp: scalar.min(0).max(6),
      flash: scalar.min(0).max(4),
      glare: scalar.min(0).max(1),
      shake: scalar.min(0).max(1),
      pool: z
        .array(
          z.strictObject({
            kind: z.enum(types),
            serial: scalar.int().positive(),
            point: vec,
            velocity: vec,
            age: scalar.min(0).max(13),
            bounces: scalar.int().min(0).max(150),
            active: z.boolean(),
            duration: scalar.min(0).max(12),
          }),
        )
        .max(fieldLimit),
    })
    .optional(),
  lastModel: z.enum(models),
  burst: scalar.int().min(0).max(2),
  traces: z
    .array(z.tuple([z.enum(models), vec]))
    .max(24)
    .optional(),
  beam: vec,
  direction: vec,
  injection: z.enum(['medshot', 'adrenaline']).optional(),
  applying: scalar.min(0).max(1),
  active: equipment,
  selected: equipment,
  pending: equipment.optional(),
  rifleLoaded: scalar.int().min(0).max(rifle.capacity),
  rifleReserve: scalar.int().min(0).max(rifle.reserve),
  attack: z.enum(['bite', 'scratch', 'charged', 'leap']),
  charge: scalar.min(0).max(1),
  lastAttack: scalar,
  swings: scalar.int().nonnegative(),
  state: z.enum(['holstered', 'drawing', 'ready', 'holstering', 'reloading']),
  remaining: scalar.min(0).max(firearms.vulcan.reload),
  loaded: z.number().int().min(0).max(pistol.capacity),
  reserve: z.number().int().min(0).max(pistol.reserve),
  shots: scalar.int().nonnegative(),
  clicks: scalar.int().nonnegative(),
  time: scalar.nonnegative(),
  lastShot: scalar,
  recoil: scalar.min(0).max(2),
  cooldown: scalar.min(0).max(attacks.leap.cooldown),
  impactTime: scalar,
  impactEnergy: z.enum(['melee', 'Laser', 'Pulse', 'Plasma']),
  impact: vec,
  impactKind: z.enum(['metal', 'ground', 'concrete']),
  muzzle: vec,
  hitTime: scalar,
  lastHit: z
    .strictObject({
      shooter: z.string().max(128),
      weapon: z.enum([
        ...models.map((id) => firearms[id].id),
        'bite',
        'scratch',
        'charged',
        'leap',
      ]),
      shot: scalar.int(),
      target: z.string().max(128),
      damage: scalar.min(0).max(rifle.damage),
      destroyed: z.boolean(),
    })
    .optional(),
});

// Remote streaks show the latest discharge. Slower plasma orbs and every
// independently occluded fragment remain visible until the authority stops them.
// Only visual offsets are quantized. Simulation and world positions stay doubles.
function visibleTraces(gun: GroundArsenal) {
  let traces: z.infer<typeof pistolState>['traces'];
  for (const r of gun.rounds) {
    if (!r.id || (r.spec.energy === 'Pulse' && r.id !== gun.shots)) continue;
    const dx = Math.round((r.point.x - gun.muzzle.x) * 100);
    const dy = Math.round((r.point.y - gun.muzzle.y) * 100);
    const dz = Math.round((r.point.z - gun.muzzle.z) * 100);
    traces ??= [];
    traces.push([models.find((id) => firearms[id] === r.spec) ?? 'pistol', [dx, dy, dz]]);
  }
  return traces;
}

export function encodePistol(gun: GroundArsenal): z.infer<typeof pistolState> {
  const {
    state,
    remaining,
    loadout,
    shots,
    clicks,
    time,
    lastShot,
    recoil,
    cooldown,
    impactTime,
    impactKind,
    hitTime,
    lastHit,
  } = gun;
  const t = gun.throws;
  return {
    throws:
      t.ready || t.warning || t.live || t.emp || t.flash || t.since < 0.6
        ? {
            warning: t.warning,
            ready: t.ready,
            since: t.since,
            serial: t.serial,
            strength: t.strength,
            emp: t.emp,
            flash: t.flash,
            glare: t.glare,
            shake: t.shake,
            pool: t.pool
              .filter((b) => b.serial)
              .map((b) => ({
                kind: b.kind,
                serial: b.serial,
                point: b.point.toArray(),
                velocity: b.velocity.toArray(),
                age: b.age,
                bounces: b.bounces,
                active: b.active,
                duration: b.duration,
              })),
          }
        : undefined,
    state,
    remaining,
    traces: visibleTraces(gun),
    ...loadout.pistol,
    lastModel: gun.lastModel,
    burst: gun.burst,
    beam: gun.beamEnd.toArray(),
    direction: gun.direction.toArray(),
    inventory: {
      ...gun.bag,
      grenades: { ...gun.bag.grenades },
      carried: { ...gun.bag.carried },
      cooldowns: { ...gun.cooldowns },
      medshot: { ...gun.bag.medshot },
      adrenaline: { ...gun.bag.adrenaline },
    },
    injection: gun.injection,
    applying: gun.applying,
    active: gun.active,
    selected: loadout.selected,
    pending: gun.pending,
    rifleLoaded: loadout.rifle.loaded,
    rifleReserve: loadout.rifle.reserve,
    attack: gun.attack,
    charge: gun.charge,
    lastAttack: gun.lastAttack,
    swings: gun.swings,
    shots,
    clicks,
    time,
    lastShot,
    recoil,
    cooldown,
    impactTime,
    impact: gun.impact.toArray(),
    impactEnergy: gun.impactEnergy,
    impactKind,
    muzzle: gun.muzzle.toArray(),
    hitTime,
    lastHit: lastHit && { ...lastHit },
  };
}

export function readPistol(gun: GroundArsenal, sample: WalkState['pistol']) {
  if (!sample) {
    for (const b of gun.throws.pool) b.serial = 0;
    gun.throws.flash = gun.throws.glare = gun.throws.emp = gun.throws.shake = 0;
    gun.throws.warning = undefined;
    return gun.stow();
  }
  const {
    inventory,
    throws: throwState,
    injection,
    loaded,
    reserve,
    rifleLoaded,
    rifleReserve,
    selected,
    pending,
    cooldown,
    impact,
    muzzle,
    beam,
    direction,
    traces,
    ...values
  } = sample;
  Object.assign(gun, values);
  gun.lastHit = sample.lastHit;
  gun.pending = pending;
  gun.injection = injection;
  const bag = gun.bag;
  Object.assign(bag.grenades, inventory.grenades);
  bag.throwable = inventory.throwable;
  const t = gun.throws;
  t.warning = throwState?.warning;
  t.ready = throwState?.ready;
  t.emp = throwState?.emp ?? 0;
  t.flash = throwState?.flash ?? 0;
  t.glare = throwState?.glare ?? 0;
  t.shake = throwState?.shake ?? 0;
  t.since = throwState?.since ?? 10;
  t.strength = throwState?.strength ?? 0;
  t.serial = throwState?.serial ?? 0;
  for (const [i, b] of t.pool.entries()) {
    const src = throwState?.pool[i];
    if (!src) {
      b.serial = 0;
      continue;
    }
    const { point, velocity, ...data } = src;
    Object.assign(b, data);
    b.point.fromArray(point);
    b.velocity.fromArray(velocity);
  }
  for (const [i, r] of gun.rounds.entries()) {
    const trace = traces?.[i];
    r.id = trace ? sample.shots : 0;
    if (trace) {
      r.spec = firearms[trace[0]];
      r.point.fromArray(trace[1]).multiplyScalar(0.01);
      r.velocity.fromArray(direction).multiplyScalar(r.spec.speed);
      r.point.x += muzzle[0];
      r.point.y += muzzle[1];
      r.point.z += muzzle[2];
    }
  }
  gun.beamEnd.fromArray(beam);
  gun.direction.fromArray(direction);
  for (const key of models) if (key !== 'pistol' && key !== 'rifle') bag[key] = inventory[key];
  bag.boost = inventory.boost;
  Object.assign(bag.carried, inventory.carried);
  Object.assign(bag.cooldowns, inventory.cooldowns);
  Object.assign(bag.medshot, inventory.medshot);
  Object.assign(bag.adrenaline, inventory.adrenaline);
  gun.loadout.selected = selected;
  Object.assign(gun.loadout.pistol, { loaded, reserve });
  Object.assign(gun.loadout.rifle, { loaded: rifleLoaded, reserve: rifleReserve });
  gun.impact.fromArray(impact);
  gun.muzzle.fromArray(muzzle);
}

export const walkSchema = z
  .strictObject({
    pistol: pistolState.optional(),
    patrol: z
      .strictObject({
        pose: poseSchema,
        health: scalar.min(0).max(100),
        hit: scalar,
        downAt: scalar,
        state: z.enum(['Patrol', 'Investigate', 'Engage', 'Search', 'Cover', 'Down']),
        gun: pistolState,
      })
      .optional(),
    mode: z.enum(['seated', 'exiting', 'walking', 'entering']),
    progress: scalar.min(0).max(8),
    returning: z.boolean(),
    suit: z.enum(suitIds),
    health: scalar.min(0).max(100),
    blocked: z.string().max(128),
    door: scalar.min(0).max(1),
    shutter: scalar.min(0).max(1).optional(),
    attendant: z
      .strictObject({
        offset: scalar.min(-3.21).max(3.01),
        yaw: scalar,
        speed: scalar.min(0).max(1.36),
        travel: scalar.nonnegative(),
        yielding: z.boolean(),
      })
      .optional(),
    recovered: z.boolean(),
    actor: z
      .strictObject({
        pose: poseSchema,
        grounded: z.boolean(),
        body: z.string().min(1).max(80),
        rotating: z.boolean(),
        roaming: z.boolean(),
        center: vec,
        rotation: quat,
        anchor: z.strictObject({ x: scalar, z: scalar, yaw: scalar, orbit: scalar, pitch: scalar }),
      })
      .optional(),
  })
  .refine((w) => (w.mode === 'seated') === !w.actor);
export type WalkState = z.infer<typeof walkSchema>;
export function readPatrol(
  out: Pick<GroundEnemy, 'pose' | 'hp' | 'hit' | 'downAt' | 'state' | 'gun' | 'body'>,
  patrol: NonNullable<WalkState['patrol']>,
) {
  readPose(out.pose, patrol.pose);
  readPistol(out.gun, patrol.gun);
  out.body.center.copy(out.pose.position).y += out.body.half.y;
  out.hp = patrol.health;
  out.hit = patrol.hit;
  out.downAt = patrol.downAt;
  out.state = patrol.state;
}
export type WalkActor = NonNullable<WalkState['actor']>;
export function encodePose(p: WalkingPose): WalkActor['pose'] {
  const {
    yaw,
    orbit,
    pitch,
    incline,
    bank,
    speed,
    turn,
    travel,
    airborneHeight,
    jumpSpeed,
    gravity,
    landing,
    time,
  } = p;
  return {
    position: p.position.toArray(),
    ...(p.aiming
      ? { aiming: true, strideRight: p.strideRight, strideForward: p.strideForward }
      : {}),
    yaw,
    orbit,
    pitch,
    incline,
    bank,
    speed,
    turn,
    travel,
    airborneHeight,
    jumpSpeed,
    gravity,
    landing,
    time,
  };
}
export function readPose(out: WalkingPose, p: WalkActor['pose']) {
  const { position, ...scalars } = p;
  Object.assign(out, scalars);
  out.aiming = !!p.aiming;
  out.strideRight = p.strideRight ?? 0;
  out.strideForward = p.strideForward ?? 1;
  out.position.fromArray(position);
  return out;
}
