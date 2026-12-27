import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { z } from 'zod';
import { saveJson } from './files';
import { mlxPython } from './mlx';
import { modelById, modelPath } from './models';
import { type Take, takeFile } from './takes';

const transcribe = fileURLToPath(new URL('../../tools/voice-lab/transcribe.py', import.meta.url));
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .match(/[a-z0-9]+/g) ?? [];

export function reviewFlags(
  take: Pick<Take, 'text' | 'speech' | 'duration' | 'peaks'>,
  transcript: string,
) {
  const flags: string[] = [];
  const heard = words(transcript).join(' ');
  if (!heard || ![take.text, take.speech].some((t) => words(t).join(' ') === heard))
    flags.push('Check wording or pronunciation');
  if (/\b(\w+(?: \w+){0,4}) \1\b/.test(heard)) flags.push('Possible repetition');
  const rate = words(take.text).length / take.duration;
  if (rate < 1 || rate > 5) flags.push('Unusual duration');
  if (
    Math.max(...take.peaks) < 4 ||
    take.peaks.filter((p) => p <= 1).length > take.peaks.length * 0.6
  )
    flags.push('Low level or long silence');
  if ((take.peaks.at(-1) ?? 0) > 35) flags.push('Check ending');
  return flags;
}

export async function screen(home: string, take: Take) {
  const model = modelById('whisper');
  if (take.review?.revision === model.sha256) return take.review;
  const { stdout } = await promisify(execFile)(
    mlxPython(home),
    ['-I', transcribe, modelPath(home, model), takeFile(home, take.key, 'wav')],
    { timeout: 120_000 },
  );
  const transcript = z.string().max(8000).parse(JSON.parse(stdout));
  const review = { transcript, flags: reviewFlags(take, transcript), revision: model.sha256 };
  await saveJson(takeFile(home, take.key, 'json'), { ...take, review });
  return review;
}
