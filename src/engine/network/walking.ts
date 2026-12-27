import { z } from 'zod';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import { suitIds } from '@/engine/characters/surfacePilot';

const axis = z.number().min(-1).max(1);
export const walkingInputSchema = z.strictObject({
  forward: axis,
  right: axis,
  orbit: axis,
  pitch: axis,
  run: z.boolean(),
  jump: z.boolean(),
  recenter: z.boolean(),
});
export const pilotActions = [
  z.strictObject({ kind: z.literal('pilot'), op: z.enum(['exit', 'reverse', 'board', 'door']) }),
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
export const walkSchema = z
  .strictObject({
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
  out.position.fromArray(position);
  return out;
}
