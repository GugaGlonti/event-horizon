import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { z } from 'zod';
import { type Clip, validWordEnds } from '../../src/engine/characters/voiceManifest';
import { mlxPython, mlxReady } from './mlx';
import { installed, modelById, modelPath } from './models';

const worker = fileURLToPath(new URL('../../tools/voice-lab/align.py', import.meta.url));

// Run once per publish, never in the polling production scan or in the game.
export async function alignClips(home: string, dir: string, clips: Clip[]) {
  const pending = clips.filter((c) => !c.caption.wordEnds);
  const model = modelById('whisper');
  if (!pending.length || !mlxReady(home) || !installed(home, model)) return;
  const inputs = pending.map((c) => [join(dir, c.file), c.text]);
  try {
    const { stdout } = await promisify(execFile)(
      mlxPython(home),
      ['-I', worker, modelPath(home, model), JSON.stringify(inputs)],
      { timeout: 120_000 },
    );
    const timings = z.array(z.array(z.number())).length(pending.length).parse(JSON.parse(stdout));
    for (const [i, clip] of pending.entries()) {
      const ends = timings[i];
      if (ends && validWordEnds(clip.text, clip.duration, ends)) clip.caption.wordEnds = ends;
    }
  } catch {
    // The player can always derive timing from the verified waveform.
    console.warn('Whisper alignment unavailable. Using recording activity for subtitle timing.');
  }
}
