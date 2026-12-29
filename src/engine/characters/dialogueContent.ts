import { z } from 'zod';
import { face } from '@/engine/fleet/career';
import pipFile from './dialogue/pip.json';
import residentFile from './dialogue/resident.json';
import voicesFile from './dialogue/voices.json';
import { clockLabel } from './residentDay';
import type { Round } from './residentRoutine';

export const mood = z.enum(['neutral', 'serious', 'happy', 'angry', 'stressed']);
export type SpeechMood = z.infer<typeof mood>;
const caption = z.string().trim().min(1);
const plain = caption.regex(/^[^{}]+$/, 'Unexpected placeholder');
const key = z.string().regex(/^[a-z][a-z0-9-]*$/);
const line = {
  text: plain,
  mood,
  audio: key.optional(),
};
const replyId = z.templateLiteral(['pip.', key]);
const pipSchema = z.strictObject({
  speaker: z.literal('pip'),
  radio: z.strictObject({
    ...line,
    id: z.literal('pip.radio'),
    replies: z.tuple([replyId, replyId]),
  }),
  hangar: z.strictObject({ ...line, id: z.literal('pip.hangar'), replies: z.tuple([replyId]) }),
  helios: z.strictObject({ ...line, id: z.literal('pip.helios'), replies: z.tuple([replyId]) }),
  replies: z.array(z.strictObject({ ...line, id: replyId, question: plain })),
});

const shiftSchema = z.strictObject({
  ...line,
  speaker: z.literal('resident'),
  id: z.literal('resident.shift'),
  text: caption.refine((text) => {
    const rest = text.replace('{start}', '').replace('{end}', '').replace('{meal}', '');
    return (
      !/[{}]/.test(rest) && ['{start}', '{end}', '{meal}'].every((slot) => text.includes(slot))
    );
  }, 'resident.shift requires {start}, {end} and {meal} exactly once each'),
});

const speaker = z.union([face, z.literal('resident')]);
const voicesSchema = z.strictObject({
  speakers: z.partialRecord(speaker, key.nullable()),
  profiles: z.array(
    z.strictObject({
      id: key,
      delivery: caption,
      pace: z.number().positive(),
      pronunciations: z.record(caption, caption),
    }),
  ),
});

function parse<T>(filename: string, schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error(`${filename}: ${z.prettifyError(result.error)}`);
  return result.data;
}

export function readVoices(input: unknown) {
  const { profiles, speakers } = parse('voices.json', voicesSchema, input);
  const byId = new Map<string, (typeof profiles)[number]>();
  for (const profile of profiles) {
    if (byId.has(profile.id)) throw new Error(`voices.json: duplicate profile ${profile.id}`);
    byId.set(profile.id, profile);
  }
  for (const [name, id] of Object.entries(speakers)) {
    if (id && !byId.has(id)) throw new Error(`voices.json: ${name} has unknown profile ${id}`);
  }
  const lookup = (name: z.infer<typeof speaker>) => byId.get(speakers[name] ?? '') ?? null;
  return Object.assign(lookup, { profiles });
}

export function readPip(input: unknown) {
  const { speaker, radio, hangar, helios, replies } = parse('pip.json', pipSchema, input);
  const ids = new Set<string>();
  for (const line of [radio, hangar, helios, ...replies]) {
    if (ids.has(line.id)) throw new Error(`pip.json: duplicate line ${line.id}`);
    ids.add(line.id);
  }
  function resolve(id: z.infer<typeof replyId>) {
    const reply = replies.find((line) => line.id === id);
    if (!reply) throw new Error(`pip.json: missing reply ${id}`);
    return reply;
  }
  const {
    replies: [first, second],
    ...radioGreeting
  } = radio;
  const {
    replies: [local],
    ...hangarGreeting
  } = hangar;
  const {
    replies: [arrival],
    ...heliosGreeting
  } = helios;
  if (first === second) throw new Error(`pip.radio: duplicate choice ${first}`);
  if (local !== first && local !== second)
    throw new Error(`pip.radio: missing hangar reply ${local}`);
  const exchanges = {
    radio: { speaker, greeting: radioGreeting, replies: [resolve(first), resolve(second)] },
    hangar: { speaker, greeting: hangarGreeting, replies: [resolve(local)] },
    helios: { speaker, greeting: heliosGreeting, replies: [resolve(arrival)] },
  } as const;
  const unused = replies.find(({ id }) => id !== first && id !== second && id !== arrival);
  if (unused) throw new Error(`pip.json: unused reply ${unused.id}`);
  return exchanges;
}

export function readShift(input: unknown) {
  const line = parse('resident.json', shiftSchema, input);
  return {
    ...line,
    format({ starts, meal }: Pick<Round, 'starts' | 'meal'>) {
      return line.text
        .replace('{start}', clockLabel(starts))
        .replace('{end}', clockLabel(starts + 12))
        .replace('{meal}', clockLabel(starts + meal));
    },
  };
}

export const voiceFor = readVoices(voicesFile);
export const pipDialogue = readPip(pipFile);
export const residentShift = readShift(residentFile);
