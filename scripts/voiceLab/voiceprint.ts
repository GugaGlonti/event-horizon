import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { z } from 'zod';
import { readJson, saveJson } from './files';
import { installed, modelById, modelPath } from './models';
import { type Take, takeFile, validKey } from './takes';

const worker = fileURLToPath(new URL('../../tools/voice-lab/embed.mjs', import.meta.url));
const model = modelById('campplus');
const vector = z.array(z.number()).length(512);
export const embeddingRevision = `v1-${model.sha256}`;

export function unit(values: number[]) {
  const norm = Math.hypot(...values);
  if (!Number.isFinite(norm) || norm < 1e-8) throw new Error('Empty speaker embedding.');
  return values.map((v) => v / norm);
}

// Only called on verified local takes. No voiceprint enters a WAV export or browser response.
export async function voiceprint(home: string, take: Take) {
  if (!installed(home, model)) throw new Error('Download CAM++ under Casting & batch first.');
  if (!validKey.test(take.checksum)) throw new Error('Invalid recording checksum.');
  const folder = join(home, 'voiceprints', embeddingRevision);
  const target = join(folder, `${take.checksum}.json`);
  const cached = vector.safeParse(await readJson(target).catch(() => undefined));
  if (cached.success && Math.abs(Math.hypot(...cached.data) - 1) < 1e-5) return cached.data;
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [worker, join(modelPath(home, model), model.file), takeFile(home, take.key, 'wav')],
    { timeout: 30_000 },
  );
  const data = unit(vector.parse(JSON.parse(stdout)));
  await mkdir(folder, { recursive: true });
  await saveJson(target, data);
  return data;
}
