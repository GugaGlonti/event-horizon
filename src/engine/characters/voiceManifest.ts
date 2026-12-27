import { z } from 'zod';
import type { voiceFor } from './dialogueContent';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const clipSchema = z.strictObject({
  line: z.string(),
  speaker: z.string(),
  language: z.literal('en'),
  text: z.string(),
  mood: z.string(),
  file: z.string().regex(/^[a-f0-9]{64}\.wav$/),
  checksum: hash,
  duration: z.number().positive(),
  caption: z.strictObject({ start: z.literal(0), end: z.number().positive() }),
  source: hash,
  recipe: hash,
  reference: hash,
  model: z.string(),
  revision: hash,
});
export type Clip = z.infer<typeof clipSchema>;
export const manifest = z.strictObject({ version: z.literal(1), clips: z.array(clipSchema) });

// The lab and player must agree on exactly which edit a clip represents.
export function voiceSource(
  line: { id: string; text: string; mood: string },
  speaker: string,
  profile: ReturnType<typeof voiceFor>,
) {
  return JSON.stringify([line.id, speaker, line.text, line.mood, profile]);
}
