const TAU = 2 * Math.PI;

/** Reuse the same band state for a burst or continuous mechanical texture. */
export function noiseBands(sampleRate: number, seed: number) {
  const bass = 1 - Math.exp((-TAU * 115) / sampleRate);
  const body = 1 - Math.exp((-TAU * 720) / sampleRate);
  const detail = 1 - Math.exp((-TAU * 3600) / sampleRate);
  let low = 0;
  let mid = 0;
  let high = 0;
  return {
    bass: 0,
    body: 0,
    detail: 0,
    next() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1;
      low += bass * (white - low);
      mid += body * (white - mid);
      high += detail * (white - high);
      this.bass = low;
      this.body = mid - low;
      this.detail = high - mid;
    },
  };
}

export function burst(time: number, attack: number, decay: number) {
  return time < 0 ? 0 : Math.min(1, time / attack) * Math.exp(-time / decay);
}

/** A short mechanical excitation ringing at a fixed structural mode. */
export function ring(time: number, frequency: number, decay: number) {
  return time < 0 ? 0 : Math.sin(TAU * frequency * time) * Math.exp(-time / decay);
}

export function crossfadeLoop(samples: Float32Array, overlap: number) {
  const end = samples.length - overlap;
  for (let index = 0; index < overlap; index++) {
    const mix = (1 - Math.cos((index / overlap) * Math.PI)) * 0.5;
    samples[index] = (samples[end + index] ?? 0) * (1 - mix) + (samples[index] ?? 0) * mix;
  }
  return samples.subarray(0, end);
}

export function normalizeSound(samples: Float32Array, rms: number, ceiling: number) {
  let peak = 0;
  let energy = 0;
  let sum = 0;
  for (const sample of samples) sum += sample;
  const dc = sum / Math.max(1, samples.length);
  for (const sample of samples) {
    const centered = sample - dc;
    peak = Math.max(peak, Math.abs(centered));
    energy += centered * centered;
  }
  if (!peak) return samples;
  const gain = Math.min(rms / Math.sqrt(energy / samples.length), ceiling / peak);
  for (let index = 0; index < samples.length; index++)
    samples[index] = ((samples[index] ?? 0) - dc) * gain;
  return samples;
}
