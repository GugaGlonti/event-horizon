// Offline mastering for the original source reels. No runtime tooling or dependencies.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const sourceDirectory = process.argv[2];
if (!sourceDirectory) throw new Error('Pass the directory containing the source WAVs.');
const rate = 32000;
const tau = 2 * Math.PI;
const rms = (samples) =>
  Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const reels = {};
for (const name of [
  'idle-and-spool',
  'boost-and-release',
  'braking-jets',
  'airflow',
  'hyperdrive',
  'hyperdrive-entry',
  'hyperdrive-exit',
]) {
  const bytes = await readFile(join(sourceDirectory, `${name}.wav`));
  let channels = 0;
  let sampleRate = 0;
  let pcm;
  for (let offset = 12; offset + 8 <= bytes.length; ) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    if (type === 'fmt ') {
      if (bytes.readUInt16LE(offset + 8) !== 1 || bytes.readUInt16LE(offset + 22) !== 16)
        throw new Error(`${name} must be PCM16 WAV.`);
      channels = bytes.readUInt16LE(offset + 10);
      sampleRate = bytes.readUInt32LE(offset + 12);
    }
    if (type === 'data') pcm = bytes.subarray(offset + 8, offset + 8 + size);
    offset += 8 + size + (size % 2);
  }
  if (!pcm || channels !== 2 || !sampleRate) throw new Error(`${name} must be stereo PCM16 WAV.`);
  reels[name] = { pcm, sampleRate, frames: pcm.length / 4, sha256: digest(bytes) };
}

function filter(samples, highpass, lowpass) {
  const high = 1 - Math.exp((-tau * highpass) / rate);
  const low = 1 - Math.exp((-tau * lowpass) / rate);
  let dc = 0;
  let previous = 0;
  for (let index = 0; index < samples.length; index++) {
    const value = samples[index];
    dc += (value - dc) * high;
    previous += (value - dc - previous) * low;
    samples[index] = previous;
  }
  return samples;
}

function sourceWindow(reel, start, seconds, channel) {
  const frames = Math.round(seconds * rate);
  if ((start + seconds) * reel.sampleRate >= reel.frames)
    throw new Error('A stem window extends beyond its source reel.');
  const samples = new Float64Array(frames);
  for (let index = 0; index < frames; index++) {
    const position = (start + index / rate) * reel.sampleRate;
    const frame = Math.floor(position);
    const a = reel.pcm.readInt16LE(frame * 4 + channel * 2);
    const b = reel.pcm.readInt16LE((frame + 1) * 4 + channel * 2);
    samples[index] = (a + (b - a) * (position - frame)) / 32768;
  }
  return samples;
}

function osc(time, frequency) {
  return Math.sin(tau * frequency * time);
}

// Structure-borne layers place the Foley in the same airframe.
const chassis = {
  spool: (t) => osc(t, 103) * 0.054 + Math.sin(tau * 251 * t + osc(t, 103) * 0.23) * 0.025,
  transit: (t) => (osc(t, 48) * 0.082 + osc(t, 75) * 0.038) * (0.91 + osc(t, 6.6) * 0.09),
};

function wave(left, right) {
  const bytes = Buffer.alloc(44 + left.length * 4);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let index = 0; index < left.length; index++) {
    bytes.writeInt16LE(Math.round(left[index] * 32767), 44 + index * 4);
    bytes.writeInt16LE(Math.round(right[index] * 32767), 46 + index * 4);
  }
  return bytes;
}

const flight = {
  idle: {
    reel: 'idle-and-spool',
    mastered: true,
    start: 0.18,
    seconds: 0.74,
    loop: true,
    pass: [28, 2550],
    level: 0.13,
  },
  turbine: {
    reel: 'idle-and-spool',
    mastered: true,
    start: 4.35,
    seconds: 1.63,
    loop: true,
    pass: [28, 3650],
    level: 0.154,
  },
  boost: {
    reel: 'boost-and-release',
    mastered: true,
    start: 1.17,
    seconds: 1.49,
    loop: true,
    pass: [30, 3750],
    level: 0.176,
  },
  jets: {
    reel: 'braking-jets',
    mastered: true,
    start: 0.75,
    seconds: 0.71,
    loop: true,
    pass: [36, 3800],
    level: 0.151,
  },
  airflow: {
    reel: 'airflow',
    start: 0.61,
    seconds: 4.25,
    loop: true,
    pass: [43, 3600],
    level: 0.153,
  },
  engage: {
    reel: 'boost-and-release',
    mastered: true,
    start: 0.85,
    seconds: 0.32,
    pass: [35, 3600],
    level: 0.109,
    attack: 0.025,
  },
  release: {
    reel: 'boost-and-release',
    mastered: true,
    start: 3.55,
    seconds: 0.91,
    pass: [42, 3200],
    level: 0.104,
    attack: 0.041,
    decay: 0.37,
  },
};
const hyperdrive = {
  spool: {
    reel: 'hyperdrive',
    start: 0.23,
    seconds: 3.48,
    loop: true,
    pass: [64, 4200],
    level: 0.154,
  },
  transit: {
    reel: 'hyperdrive',
    start: 4.13,
    seconds: 3.6,
    loop: true,
    pass: [35, 1550],
    level: 0.173,
  },
  entry: {
    reel: 'hyperdrive-entry',
    start: 0.305,
    seconds: 1.15,
    pass: [31, 6200],
    level: 0.147,
  },
  exit: {
    reel: 'hyperdrive-exit',
    start: 0.298,
    seconds: 1.27,
    pass: [34, 5000],
    level: 0.12,
    attack: 0.022,
    decay: 0.63,
  },
};

async function master(feature, stems) {
  const output = new URL(`../src/features/${feature}/audio/assets/`, import.meta.url);
  const files = [];
  for (const [name, profile] of Object.entries(stems)) {
    const reel = reels[profile.reel];
    const lead = profile.loop ? 0.16 : 0;
    const length = Math.round(profile.seconds * rate);
    const overlap = Math.round(lead * rate);
    const left = filter(
      sourceWindow(reel, profile.start, profile.seconds + lead, 0),
      ...profile.pass,
    );
    const right = filter(
      sourceWindow(reel, profile.start, profile.seconds + lead, 1),
      ...profile.pass,
    );
    const sourceRms = Math.hypot(rms(left), rms(right)) / Math.sqrt(2);
    if (sourceRms < 0.00006) throw new Error(`The source window for ${name} is silent.`);
    if (!profile.mastered) {
      const mid = left.map((sample, index) => (sample + right[index]) * 0.5);
      const detail = filter(mid.slice(), 240, 4200);
      const delay = Math.round(rate * 0.008);
      const amp = 0.19 / sourceRms;
      for (let index = 0; index < left.length; index++) {
        const body = chassis[name]?.(index / rate) ?? 0;
        const width = (detail[index] - (detail[index - delay] ?? 0)) * 0.16;
        left[index] = Math.tanh((left[index] + width) * amp + body);
        right[index] = Math.tanh((right[index] - width) * amp + body);
      }
    }
    const channels = [left, right].map((samples) => {
      if (overlap) {
        for (let index = 0; index < overlap; index++) {
          const mix = (1 - Math.cos((index / overlap) * Math.PI)) * 0.5;
          samples[index] = samples[length + index] * (1 - mix) + samples[index] * mix;
        }
        // Blend a sub-millisecond seam correction into the already crossfaded loop.
        const edge = (samples[0] - samples[length - 1]) * 0.5;
        const seam = Math.round(rate * 0.0007);
        for (let index = 0; index < seam; index++) {
          const correction = edge * (0.5 + 0.5 * Math.cos((index * Math.PI) / seam));
          samples[index] -= correction;
          samples[length - 1 - index] += correction;
        }
      }
      const cooked = samples.subarray(0, length);
      const dc = cooked.reduce((sum, value) => sum + value, 0) / length;
      if (profile.loop) return cooked.map((sample) => sample - dc);

      const attack = rate * (profile.attack ?? 0.003);
      const decay = profile.decay ? Math.exp(-1 / (rate * profile.decay)) : 1;
      const envelope = (index) =>
        Math.min(1, index / attack, (length - 1 - index) / (rate * 0.11)) * decay ** index;
      // Center the mastered shots through the fade so the cut cannot leave a DC bias.
      const center = profile.mastered
        ? cooked.reduce((sum, sample, index) => sum + sample * envelope(index), 0) /
          cooked.reduce((sum, _, index) => sum + envelope(index), 0)
        : dc;
      return cooked.map((sample, index) => (sample - center) * envelope(index));
    });
    const peak = channels.reduce(
      (max, samples) =>
        samples.reduce((channelMax, sample) => Math.max(channelMax, Math.abs(sample)), max),
      0,
    );
    const average = Math.hypot(...channels.map(rms)) / Math.sqrt(2);
    const gain = Math.min(profile.level / average, 0.79 / peak);
    for (const samples of channels) {
      for (let index = 0; index < samples.length; index++) samples[index] *= gain;
    }
    const bytes = wave(...channels);
    await writeFile(new URL(`${name}.wav`, output), bytes);
    files.push({
      name,
      source: profile.reel,
      start: profile.start,
      seconds: profile.seconds,
      loop: Boolean(profile.loop),
      peak: Number((peak * gain).toFixed(4)),
      rms: Number((average * gain).toFixed(4)),
      sha256: digest(bytes),
    });
  }
  await writeFile(
    new URL('manifest.json', output),
    `${JSON.stringify(
      {
        format: '32000 Hz stereo PCM16',
        sources: Object.fromEntries(
          [...new Set(files.map((file) => file.source))].map((name) => [
            `${name}.wav`,
            reels[name].sha256,
          ]),
        ),
        files,
      },
      null,
      2,
    )}\n`,
  );
}

await master('flight', flight);
await master('exploration', hyperdrive);
