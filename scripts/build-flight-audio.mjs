// Offline mastering for the airflow and hyperdrive reels.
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
const includeAirflow = process.argv[3] !== '--hyperdrive-only';
for (const name of includeAirflow ? ['airflow', 'Redshift-drive'] : ['Redshift-drive']) {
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
  airflow: {
    reel: 'airflow',
    start: 0.61,
    seconds: 4.25,
    loop: true,
    pass: [43, 3600],
    level: 0.153,
  },
};
// The Redshift master excludes the preview's Perihelion crossfades. The live ship
// supplies those at its actual departure and arrival speeds.
const hyperdrive = {
  spool: {
    reel: 'Redshift-drive',
    start: 0.65,
    seconds: 3.3,
    pass: [28, 9500],
    level: 0.145,
    tail: 0.055,
  },
  transit: {
    reel: 'Redshift-drive',
    start: 6.05,
    seconds: 7.1,
    loop: true,
    overlap: 0.76,
    pass: [26, 10500],
    level: 0.14,
  },
  entry: {
    reel: 'Redshift-drive',
    start: 3.955,
    seconds: 2.15,
    pass: [24, 11500],
    level: 0.145,
  },
  exit: {
    reel: 'Redshift-drive',
    start: 15.11,
    seconds: 2.62,
    pass: [24, 11500],
    level: 0.145,
    tail: 0.38,
  },
};

async function master(feature, stems) {
  const output = new URL(`../src/features/${feature}/audio/assets/`, import.meta.url);
  const files = [];
  for (const [name, profile] of Object.entries(stems)) {
    const reel = reels[profile.reel];
    const lead = profile.loop ? (profile.overlap ?? 0.16) : 0;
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
    const mid = left.map((sample, index) => (sample + right[index]) * 0.5);
    const detail = filter(mid.slice(), 240, 4200);
    const delay = Math.round(rate * 0.008);
    const amp = 0.19 / sourceRms;
    for (let index = 0; index < left.length; index++) {
      const width = (detail[index] - (detail[index - delay] ?? 0)) * 0.16;
      left[index] = Math.tanh((left[index] + width) * amp);
      right[index] = Math.tanh((right[index] - width) * amp);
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
      const tail = rate * (profile.tail ?? 0.11);
      const envelope = (index) => Math.min(1, index / attack, (length - 1 - index) / tail);
      return cooked.map((sample, index) => (sample - dc) * envelope(index));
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
  const manifestUrl = new URL('manifest.json', output);
  const sources = Object.fromEntries(
    [...new Set(files.map((file) => file.source))].map((name) => [
      `${name}.wav`,
      reels[name].sha256,
    ]),
  );
  const manifest = { format: '32000 Hz stereo PCM16', sources, files };
  if (feature === 'flight') {
    // Regenerate airflow in place while preserving the separately mastered machinery.
    const existing = JSON.parse(await readFile(manifestUrl, 'utf8'));
    manifest.sources = { ...existing.sources, ...sources };
    manifest.files = existing.files.map(
      (file) => files.find((stem) => stem.name === file.name) ?? file,
    );
  }
  await writeFile(manifestUrl, `${JSON.stringify(manifest, null, 2)}\n`);
}

if (includeAirflow) await master('flight', flight);
await master('exploration', hyperdrive);
