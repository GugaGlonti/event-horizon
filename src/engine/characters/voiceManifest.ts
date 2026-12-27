import { z } from 'zod';
import type { voiceFor } from './dialogueContent';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
export function validWordEnds(text: string, duration: number, ends: readonly number[]) {
  return (
    ends.length === text.trim().split(/\s+/u).length &&
    ends.every((end, i) => end > (ends[i - 1] ?? 0) && end <= duration)
  );
}

export const clipSchema = z
  .strictObject({
    line: z.string(),
    speaker: z.string(),
    language: z.literal('en'),
    text: z.string(),
    mood: z.string(),
    file: z.string().regex(/^[a-f0-9]{64}\.wav$/),
    checksum: hash,
    duration: z.number().positive().max(30),
    caption: z.strictObject({
      start: z.literal(0),
      end: z.number().positive(),
      wordEnds: z.array(z.number()).max(360).optional(),
    }),
    source: hash,
    recipe: hash,
    reference: hash,
    model: z.string(),
    revision: hash,
  })
  .refine(
    ({ caption, duration, text, file, checksum }) =>
      file === `${checksum}.wav` &&
      caption.end === duration &&
      (!caption.wordEnds || validWordEnds(text, duration, caption.wordEnds)),
    'Invalid recording file or caption timing',
  );
export type Clip = z.infer<typeof clipSchema>;
export const manifest = z
  .strictObject({ version: z.literal(1), clips: z.array(clipSchema) })
  .refine(
    ({ clips }) => new Set(clips.map((c) => c.line)).size === clips.length,
    'Duplicate voice line',
  );

// The lab and player must agree on exactly which edit a clip represents.
export function voiceSource(
  line: { id: string; text: string; mood: string },
  speaker: string,
  profile: ReturnType<typeof voiceFor>,
) {
  return JSON.stringify([line.id, speaker, line.text, line.mood, profile]);
}
