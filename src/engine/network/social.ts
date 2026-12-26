import { z } from 'zod';
import { callsign, face, jobs } from '@/engine/fleet/career';

export const ranks = ['recruit', 'pilot', 'officer', 'commander'] as const;
export type Rank = (typeof ranks)[number];
const role = z.enum(ranks);
export const channels = ['system', 'squad', 'global', 'direct'] as const;
const channel = z.enum(channels);
const text = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);
const target = z.uuid();
const marker = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9-]+$/);
const tag = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,5}$/);
const policy = z.enum(['open', 'contacts', 'quiet']);
export const socialOperation = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('create'), name: callsign, tag }),
  z.strictObject({ op: z.literal('invite'), target }),
  z.strictObject({ op: z.literal('respond'), target, accept: z.boolean() }),
  z.strictObject({ op: z.literal('rank'), target, role }),
  z.strictObject({ op: z.literal('leave') }),
  z.strictObject({ op: z.literal('rally'), system: marker, station: marker.optional() }),
  z.strictObject({ op: z.literal('contact'), target, add: z.boolean() }),
  z.strictObject({ op: z.literal('policy'), policy }),
  z.strictObject({ op: z.literal('send'), channel, text, target: target.optional() }),
]);
export type SocialOperation = z.infer<typeof socialOperation>;
const member = z.strictObject({
  id: target,
  name: callsign,
  face,
  role: role.nullable(),
  system: marker.nullable(),
  ship: z.string().max(80).nullable(),
});
const squad = z.strictObject({ id: target, name: callsign, tag });
export const directorySchema = z.strictObject({
  me: target,
  revision: z.int().nonnegative(),
  pilots: z.array(member).max(128),
  contacts: z.array(target).max(32),
  policy,
  invites: z.array(squad).max(12),
  squad: squad
    .extend({
      system: marker.nullable(),
      station: marker.nullable(),
      mission: z.enum(jobs).nullable(),
    })
    .nullable(),
});
export const radioSchema = z.strictObject({
  id: target,
  from: target,
  name: callsign,
  face,
  channel,
  text,
});
export type Directory = z.infer<typeof directorySchema>;
export type Radio = z.infer<typeof radioSchema>;
export type SocialAction = { kind: 'social'; revision: number; request: SocialOperation };
