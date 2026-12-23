import { burst, noiseBands, normalizeSound, ring } from '@/engine/audio/soundSynthesis';

const TAU = 2 * Math.PI;

function fallingTone(time: number) {
  if (time < 0) return 0;
  // Integrate an exponential pitch drop so the tone stays continuous as it falls.
  const phase = TAU * (54 * time + (132 * -Math.expm1(-time * 5)) / 5);
  const tone = Math.sin(phase + Math.sin(phase * 2.01) * Math.exp(-time * 3));
  return (tone + Math.sin(phase * 1.49) * 0.32) * burst(time, 0.018, 0.28);
}

/** A muted impact, detuned falling tone and two short echoes for the destruction reveal. */
export function renderDestructionCue(sampleRate: number) {
  const samples = new Float32Array(Math.ceil(sampleRate * 1.8));
  const noise = noiseBands(sampleRate, 6293);
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    noise.next();
    const impact =
      ring(time, 51, 0.11) * Math.min(1, time / 0.009) +
      (noise.bass * 2 + noise.body * 0.45) * burst(time, 0.006, 0.07);
    const tone =
      fallingTone(time - 0.04) + fallingTone(time - 0.24) * 0.31 + fallingTone(time - 0.46) * 0.14;
    samples[index] = Math.tanh(impact * 0.85 + tone * 0.62);
  }
  normalizeSound(samples, 0.105, 0.58);
  const attack = sampleRate * 0.004;
  const tail = sampleRate * 0.08;
  for (let index = 0; index < samples.length; index++) {
    samples[index] =
      (samples[index] ?? 0) * Math.min(1, index / attack, (samples.length - 1 - index) / tail);
  }
  return samples;
}
