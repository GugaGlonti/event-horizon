import { z } from 'zod';
import roster from './roster.json';

export type Face = keyof typeof roster;
export const faces = Object.keys(roster) as Face[];
export const face = z.enum(faces);
export { roster };
export const affiliations = ['accord', 'foundry', 'survey'] as const;
export type Faction = (typeof affiliations)[number];
export const factions = {
  accord: {
    name: 'Meridian Accord',
    color: '#5efce2',
    interest: 'Protection and relief',
    agent: 'voss',
  },
  foundry: {
    name: 'Foundry Cooperative',
    color: '#ffb85a',
    interest: 'Ore and precision parts',
    agent: 'bramble',
  },
  survey: {
    name: 'Aster Survey',
    color: '#96baff',
    interest: 'Charting and field medicine',
    agent: 'juniper',
  },
} as const;
export const partners = ['crosswind', 'miso', 'north', 'corkscrew'] as const;
export const orders = ['escort', 'intercept', 'guard', 'regroup'] as const;
export type Order = (typeof orders)[number];
export const goods = ['ore', 'grain', 'circuits', 'medicine'] as const;
export type Good = (typeof goods)[number];
export const jobs = [
  'courier',
  'survey',
  'bounty',
  'salvage',
  'defense',
  'assault',
  'rescue',
] as const;
export type Job = (typeof jobs)[number];
export const board = {
  courier: {
    title: 'Cold chain',
    provider: 'pip',
    faction: 'accord',
    reward: 1800,
    goal: 1,
    brief: 'Deliver a sealed tonne of vaccines to a port in the marked system.',
  },
  survey: {
    title: 'Chart the relay',
    provider: 'juniper',
    faction: 'survey',
    reward: 900,
    goal: 1,
    brief: 'Jump to the marked system and transmit your survey from flight.',
  },
  bounty: {
    title: 'Clear the lane',
    provider: 'latch',
    faction: 'accord',
    reward: 1400,
    goal: 2,
    brief: 'Destroy two hostile patrol or raid ships. Practice targets never count.',
  },
  salvage: {
    title: 'Reclaim the wreck',
    provider: 'crowbar',
    faction: 'foundry',
    reward: 850,
    goal: 1,
    brief: 'Recover alloy from a fresh kill and turn in a tonne of ore at any port.',
  },
  defense: {
    title: 'Daybreak escort',
    provider: 'voss',
    faction: 'accord',
    reward: 2600,
    goal: 1,
    brief: 'Answer the fleet call. Protect Daybreak until the enemy destroyer falls.',
  },
  rescue: {
    title: 'Lifeboat run',
    provider: 'patch',
    faction: 'survey',
    reward: 1300,
    goal: 1,
    brief:
      'After a victory, board Daybreak and collect a wounded pilot in a one-tonne medical pod. Deliver to a permanent port in the same system.',
  },
  assault: {
    title: 'Cut the spear',
    provider: 'sable',
    faction: 'foundry',
    reward: 3200,
    goal: 1,
    brief: 'Join the defense and personally destroy the Halberd before losing Daybreak.',
  },
} as const;
const system = z.string().regex(/^[a-z0-9-]{1,60}$/);
const count = z.int().min(0).max(100000000);
export const callsign = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .regex(/^[\p{L}\p{N} _-]+$/u);
export const inventory = z.partialRecord(z.enum(goods), z.int().min(0).max(100));
export type Inventory = z.infer<typeof inventory>;
export const careerSchema = z.strictObject({
  name: callsign,
  face,
  affiliation: z.enum(affiliations),
  reputation: z.strictObject({ accord: count, foundry: count, survey: count }),
  discoveries: z.array(system).max(64),
  kills: count,
  losses: count,
  jumps: count,
  completed: count,
  victories: count,
  wing: z.enum(partners).nullable(),
  order: z.enum(orders),
  contract: z.strictObject({ job: z.enum(jobs), destination: system, progress: count }).nullable(),
  history: z
    .array(
      z.strictObject({
        sequence: count,
        job: z.enum(jobs),
        result: z.enum(['paid', 'lost', 'cancelled']),
        system,
      }),
    )
    .max(12),
  ledger: z
    .array(
      z.strictObject({
        sequence: count,
        label: z.string().max(100),
        delta: z.int(),
        balance: count,
      }),
    )
    .max(16),
  freightSystem: system.optional(),
  evacuation: system.optional(),
});
export type Career = z.infer<typeof careerSchema>;
export function newCareer(): Career {
  return {
    name: 'Rookie',
    face: 'fetch',
    affiliation: 'accord',
    reputation: { accord: 0, foundry: 0, survey: 0 },
    discoveries: [],
    kills: 0,
    losses: 0,
    jumps: 0,
    completed: 0,
    victories: 0,
    wing: null,
    order: 'escort',
    contract: null,
    history: [],
    ledger: [],
  };
}
export function rank(c: Career) {
  const xp = c.kills + c.jumps + c.completed * 3 + c.victories * 5;
  return xp >= 45 ? 'Captain' : xp >= 18 ? 'Lieutenant' : xp >= 5 ? 'Ensign' : 'Cadet';
}
export const careerCommands = [
  z.strictObject({
    kind: z.literal('identity'),
    name: callsign,
    face,
    affiliation: z.enum(affiliations),
  }),
  z.strictObject({ kind: z.literal('wing'), pilot: z.enum(partners).nullable() }),
  z.strictObject({ kind: z.literal('order'), order: z.enum(orders) }),
  z.strictObject({
    kind: z.literal('trade'),
    side: z.enum(['buy', 'sell']),
    good: z.enum(goods),
    units: z.int().min(1).max(32),
  }),
  z.strictObject({ kind: z.literal('contract'), job: z.enum(jobs) }),
  z.strictObject({ kind: z.literal('settle') }),
  z.strictObject({ kind: z.literal('abandon') }),
] as const;
export function weight(items?: Inventory) {
  let tonnes = 0;
  for (const good of goods) tonnes += items?.[good] ?? 0;
  return tonnes;
}
