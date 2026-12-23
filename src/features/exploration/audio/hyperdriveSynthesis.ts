import { burst, crossfadeLoop, noiseBands, normalizeSound } from '@/engine/audio/soundSynthesis';

export function renderHyperdriveBed(kind: 'converter' | 'field', rate: number) {
  const overlap = Math.round(rate * 0.16);
  const samples = new Float32Array(rate * 2 + overlap);
  const converter = kind === 'converter';
  const noise = noiseBands(rate, converter ? 5141 : 2167);
  for (let index = 0; index < samples.length; index++) {
    const phase = (2 * Math.PI * index) / rate;
    noise.next();
    if (converter) {
      const shaft = Math.sin(phase * 91);
      samples[index] =
        shaft * 0.22 +
        Math.sin(phase * 183 + shaft * 0.34) * 0.14 +
        Math.sin(phase * 573) * (0.03 + noise.body * 0.06) +
        noise.body * 0.25;
    } else {
      const flutter = 0.75 + Math.sin(phase * 11.5) * 0.14 + Math.cos(phase * 17) * 0.11;
      samples[index] =
        (noise.bass * 0.92 + noise.body * 0.18 + Math.sin(phase * 48) * 0.12) * flutter +
        Math.sin(phase * 69.5) * 0.075;
    }
  }
  return normalizeSound(crossfadeLoop(samples, overlap), 0.14, 0.68);
}

export function renderHyperdriveStrike(exiting: boolean, rate: number) {
  const samples = new Float32Array(Math.ceil(rate * (exiting ? 1.27 : 1.15)));
  const noise = noiseBands(rate, exiting ? 6843 : 2497);
  const floorHz = exiting ? 46 : 68;
  const sweepHz = exiting ? 168 : 274;
  const sweepTime = exiting ? 0.2 : 0.085;
  const attack = exiting ? 0.028 : 0.009;
  for (let index = 0; index < samples.length; index++) {
    const time = index / rate;
    noise.next();
    // Integrate an exponentially falling frequency to keep the pitch sweep continuous.
    const phase =
      2 * Math.PI * (floorHz * time + sweepHz * sweepTime * -Math.expm1(-time / sweepTime));
    const pressure = burst(time, attack, exiting ? 0.28 : 0.18);
    const air = burst(time, attack, exiting ? 0.16 : 0.08);
    samples[index] =
      (Math.sin(phase) * 0.55 + Math.sin(phase * 2) * 0.12 + noise.bass * 0.65) * pressure +
      (noise.body * 0.5 + noise.detail * (exiting ? 0.12 : 0.58)) * air;
  }
  normalizeSound(samples, 0.13, 0.7);
  for (let index = 0; index < samples.length; index++)
    samples[index] =
      (samples[index] ?? 0) *
      Math.min(1, index / (rate * 0.003), (samples.length - 1 - index) / (rate * 0.06));
  return samples;
}
