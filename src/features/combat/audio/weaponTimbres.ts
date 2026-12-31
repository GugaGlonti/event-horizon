import {
  burst,
  crossfadeLoop,
  noiseBands,
  normalizeSound,
  ring,
} from '@/engine/audio/soundSynthesis';

export const WEAPON_TIMBRES = [
  'shot',
  'missile-launch',
  'railgun-shot',
  'flak-shot',
  'shield',
  'impact',
  'detonation',
  'explosion',
  'collapse',
] as const;
export type WeaponTimbre = (typeof WEAPON_TIMBRES)[number];

type Bands = ReturnType<typeof noiseBands>;
const cues: Record<
  WeaponTimbre,
  { seconds: number; render: (time: number, noise: Bands) => number }
> = {
  shot: {
    seconds: 0.16,
    render: (t, n) =>
      (n.detail * 1.15 + n.body * 0.65) * burst(t, 0.001, 0.013) +
      ring(t, 139, 0.026) * 0.35 +
      (n.detail * burst(t - 0.029, 0.001, 0.007) + ring(t - 0.029, 716, 0.011)) * 0.17,
  },
  'missile-launch': {
    seconds: 0.56,
    render: (t, n) =>
      ring(t, 217, 0.022) * 0.23 +
      n.detail * burst(t, 0.001, 0.012) * 0.46 +
      (n.bass * 2.4 + n.body * 1.55 + n.detail * 0.42) *
        burst(t - 0.023, 0.018, 0.14) *
        (0.82 + Math.sin(t * 283) * 0.18),
  },
  'railgun-shot': {
    seconds: 0.46,
    render: (t, n) =>
      n.detail * burst(t, 0.0015, 0.014) * 1.8 +
      ring(t, 71, 0.079) * 0.52 +
      (ring(t, 437, 0.076) + ring(t, 632, 0.041) * 0.47) * 0.28 +
      (n.body * burst(t - 0.058, 0.004, 0.023) + ring(t - 0.058, 166, 0.034)) * 0.24,
  },
  'flak-shot': {
    seconds: 0.32,
    render: (t, n) =>
      (n.bass * 1.5 + n.body * 1.2 + n.detail * 0.68) * burst(t, 0.003, 0.046) +
      (ring(t, 94, 0.044) + ring(t - 0.048, 119, 0.032) * 0.65) * 0.44,
  },
  shield: {
    seconds: 0.22,
    render: (t, n) =>
      (n.detail * 1.5 + n.body) * (burst(t, 0.002, 0.028) + burst(t - 0.021, 0.002, 0.018) * 0.55) +
      (ring(t, 311, 0.051) + ring(t, 482, 0.036) * 0.62) * 0.23,
  },
  collapse: {
    seconds: 0.72,
    render: (t, n) =>
      (n.detail + n.body) * burst(t, 0.002, 0.08) +
      Math.sin(2 * Math.PI * (86 * t + 112 * (1 - Math.exp(-6 * t)))) * burst(t, 0.01, 0.21),
  },
  impact: {
    seconds: 0.28,
    render: (t, n) =>
      (n.body + n.detail * 0.66) * burst(t, 0.001, 0.024) +
      (ring(t, 115, 0.05) + ring(t, 541, 0.025) * 0.52) * 0.48 +
      (n.body * burst(t - 0.039, 0.003, 0.027) + ring(t - 0.071, 363, 0.024)) * 0.21,
  },
  detonation: {
    seconds: 0.48,
    render: (t, n) =>
      (n.body + n.detail * 1.3) * burst(t, 0.002, 0.026) +
      (n.bass * 2.1 + ring(t, 66, 0.079)) * burst(t, 0.006, 0.087) +
      n.body * burst(t - 0.047, 0.003, 0.073) * 0.53,
  },
  explosion: {
    seconds: 1.12,
    render: (t, n) =>
      (n.detail + n.body) * burst(t, 0.004, 0.032) +
      (n.bass * 2.4 + n.body * 0.72) *
        (burst(t, 0.009, 0.16) + burst(t - 0.13, 0.008, 0.1) * 0.77) +
      (ring(t, 52, 0.21) + ring(t - 0.16, 83, 0.115) * 0.68) * 0.45 +
      (n.detail * burst(t - 0.081, 0.003, 0.105) + n.body * burst(t - 0.278, 0.006, 0.08)) * 0.51,
  },
};

/** Separate mechanical, electrical and structural sources for each combat cue. */
export function renderWeaponTimbre(kind: WeaponTimbre, sampleRate: number) {
  const { seconds, render } = cues[kind];
  const samples = new Float32Array(Math.ceil(seconds * sampleRate));
  const noise = noiseBands(sampleRate, 927 + WEAPON_TIMBRES.indexOf(kind) * 1933);
  for (let index = 0; index < samples.length; index++) {
    noise.next();
    samples[index] = Math.tanh(render(index / sampleRate, noise));
  }
  normalizeSound(samples, 0.135, 0.7);
  const attack = Math.max(1, Math.round(sampleRate * 0.0015));
  const tail = Math.max(1, Math.round(sampleRate * 0.035));
  for (let index = 0; index < samples.length; index++) {
    samples[index] =
      (samples[index] ?? 0) * Math.min(1, index / attack, (samples.length - 1 - index) / tail);
  }
  return samples;
}

/** The remote engine remains directional when the local turbine sample is unavailable. */
export function renderTrafficTexture(sampleRate: number) {
  const overlap = Math.round(sampleRate * 0.14);
  const samples = new Float32Array(sampleRate * 2 + overlap);
  const noise = noiseBands(sampleRate, 3197);
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    noise.next();
    const shaft = Math.sin(time * 2 * Math.PI * 77);
    const blades = Math.sin(time * 2 * Math.PI * 309 + shaft * 0.21);
    samples[index] =
      (noise.bass * 0.85 + noise.body * 0.42) * (0.85 + shaft * 0.15) +
      shaft * 0.058 +
      blades * 0.026;
  }
  return normalizeSound(crossfadeLoop(samples, overlap), 0.14, 0.7);
}
