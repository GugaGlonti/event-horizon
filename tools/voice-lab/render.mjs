// One short-lived process per take. This releases the native model and isolates
// the phonemizer's global state when switching between voice families.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sherpa from 'sherpa-onnx-node';

const { dir, file, model, voice, sid, pace, speech, output } = JSON.parse(readFileSync(0, 'utf8'));
const config = {
  model: join(dir, file),
  tokens: join(dir, 'tokens.txt'),
  dataDir: join(dir, 'espeak-ng-data'),
};
if (model !== 'piper') config.voices = join(dir, 'voices.bin');
if (model === 'kokoro') config.lang = voice.startsWith('b') ? 'en-gb' : 'en-us';
const start = performance.now();
const tts = new sherpa.OfflineTts({
  model: { [model === 'piper' ? 'vits' : model]: config, numThreads: 2 },
});
const loaded = performance.now();
if (sid < 0 || sid >= tts.numSpeakers) throw new Error('Invalid voice slot');
const { samples, sampleRate } = tts.generate({ text: speech, sid, speed: pace });
const end = performance.now();
// Apply one constant gain per take for comparison, preserving dynamics.
let energy = 0;
let peak = 0;
for (const value of samples) {
  energy += value * value;
  peak = Math.max(peak, Math.abs(value));
}
if (!Number.isFinite(energy) || energy <= 0 || !sampleRate)
  throw new Error('Invalid or silent take');
const gain = Math.min(0.9 / peak, 0.075 / Math.sqrt(energy / samples.length));
const peaks = Array(112).fill(0);
for (let i = 0; i < samples.length; ++i) {
  samples[i] *= gain;
  const slot = Math.floor((i * peaks.length) / samples.length);
  peaks[slot] = Math.max(peaks[slot], Math.round(Math.abs(samples[i]) * 100));
}
sherpa.writeWave(output, { samples, sampleRate });
console.log(
  JSON.stringify({
    sampleRate,
    peaks,
    duration: samples.length / sampleRate,
    loadMs: Math.round(loaded - start),
    generateMs: Math.round(end - loaded),
    peakKiB: process.resourceUsage().maxRSS,
  }),
);
