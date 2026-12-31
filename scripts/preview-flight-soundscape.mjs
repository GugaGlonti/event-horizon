// Offline approximation of the flight mix.
// npm exec -- tsx scripts/preview-flight-soundscape.mjs /path/to/preview.wav
import { readFile, writeFile } from 'node:fs/promises';
import { renderWeaponTimbre } from '../src/features/combat/audio/weaponTimbres.ts';

const output = process.argv[2];
if (!output) throw new Error('Pass an output WAV path.');
const rate = 32000,
  seconds = 19;
const missileLaunchTime = 8.4;
const missileDetonationTime = 12.5;
const stems = {};
async function loadStem(feature, name, loop = false) {
  const bytes = await readFile(
    new URL(`../src/features/${feature}/audio/assets/${name}.wav`, import.meta.url),
  );
  const channels = bytes.readUInt16LE(22);
  if (
    bytes.toString('ascii', 36, 40) !== 'data' ||
    bytes.readUInt16LE(20) !== 1 ||
    bytes.readUInt32LE(24) !== rate ||
    bytes.readUInt16LE(34) !== 16 ||
    (channels !== 1 && channels !== 2)
  ) {
    throw new Error(`Expected a 32 kHz PCM16 stem with a standard WAV header for ${name}.`);
  }
  stems[name] = { bytes, channels, frames: bytes.readUInt32LE(40) / (channels * 2), loop };
}
await Promise.all([
  ...['idle', 'turbine', 'boost', 'jets', 'airflow'].map((name) => loadStem('flight', name, true)),
  ...['engage', 'release'].map((name) => loadStem('flight', name)),
  ...['gun', 'missile-launch', 'railgun-charge', 'railgun-shot', 'flak'].map((name) =>
    loadStem('combat', name),
  ),
  loadStem('combat', 'missile-flight', true),
  ...['shield', 'collapse', 'armor', 'explosion'].map((name) => loadStem('combat', name)),
]);

function sample(name, time, channel) {
  const stem = stems[name];
  if (time < 0 || (!stem.loop && time * rate >= stem.frames)) return 0;
  const track = stem.channels === 1 ? 0 : channel;
  const frame = (time * rate) % stem.frames,
    index = Math.floor(frame),
    next = stem.loop ? (index + 1) % stem.frames : Math.min(index + 1, stem.frames - 1);
  const a = stem.bytes.readInt16LE(44 + (index * stem.channels + track) * 2) / 32768;
  const b = stem.bytes.readInt16LE(44 + (next * stem.channels + track) * 2) / 32768;
  return a + (b - a) * (frame - index);
}
const attacks = [
  ...[5.2, 5.34, 5.48, 5.62, 7.2, 7.34, 7.48, 7.62].map((time) => [time, 'gun', 0.34]),
  [missileLaunchTime, 'missile-launch', 0.45],
  [9.1, 'railgun-charge', 0.53],
  [9.9, 'railgun-shot', 0.62],
  [7.9, 'shield', 0.43],
  [10.1, 'collapse', 0.42],
  [10.155, 'armor', 0.48],
  [11.5, 'flak', 0.46],
  [11.8, 'armor', 0.48],
  [13.4, 'explosion', 0.58],
];
const impacts = [
  [missileDetonationTime, 'detonation', 0.5],
  [16.4, 'impact', 0.48],
].map(([time, kind, level]) => ({ time, level, samples: renderWeaponTimbre(kind, rate) }));
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
const outputBytes = Buffer.alloc(44 + seconds * rate * 4);
outputBytes.write('RIFF');
outputBytes.writeUInt32LE(outputBytes.length - 8, 4);
outputBytes.write('WAVEfmt ', 8);
outputBytes.writeUInt32LE(16, 16);
outputBytes.writeUInt16LE(1, 20);
outputBytes.writeUInt16LE(2, 22);
outputBytes.writeUInt32LE(rate, 24);
outputBytes.writeUInt32LE(rate * 4, 28);
outputBytes.writeUInt16LE(4, 32);
outputBytes.writeUInt16LE(16, 34);
outputBytes.write('data', 36);
outputBytes.writeUInt32LE(outputBytes.length - 44, 40);
let power = 0,
  boost = 0,
  jets = 0,
  activity = 0,
  left = 0,
  right = 0.31,
  boostPosition = 0,
  peak = 0;
for (let index = 0; index < seconds * rate; index++) {
  const t = index / rate,
    demand = t >= 3 && t < 10 ? clamp((t - 3) * 0.35, 0, 1) : 0;
  const boosting = t >= 7 && t < 10;
  power += (demand - power) * (1 - Math.exp(-1 / rate / (demand > power ? 0.26 : 0.54)));
  boost += ((boosting ? 1 : 0) - boost) * (1 - Math.exp(-1 / rate / (boosting ? 0.12 : 0.35)));
  jets += ((t >= 12 && t < 14 ? 1 : 0) - jets) * (1 - Math.exp(-1 / rate / 0.1));
  let impact = 0,
    targetActivity = 0;
  for (const event of impacts) {
    const age = t - event.time;
    if (age < 0) continue;
    impact += (event.samples[Math.floor(age * rate)] ?? 0) * event.level;
    targetActivity = Math.max(targetActivity, Math.max(0, 0.8 - age * 3));
  }
  for (const [time, name] of attacks) {
    const age = t - time;
    if (age >= 0 && name !== 'railgun-charge')
      targetActivity = Math.max(targetActivity, Math.max(0, 0.8 - age * 3));
  }
  activity +=
    (targetActivity - activity) *
    (1 - Math.exp(-1 / rate / (targetActivity > activity ? 0.018 : 0.24)));
  const flybyX = (t - 8.3) * 160,
    distance = Math.hypot(flybyX, 65);
  const trafficLevel = t > 5.5 && t < 11 ? 0.22 / (1 + (distance / 90) ** 2) ** 0.6 : 0;
  const pan = clamp(flybyX / 250, -1, 1);
  const missileAge = t - missileLaunchTime;
  const motorLevel =
    missileAge < 0
      ? 0
      : (0.59 * Math.min(missileAge / 0.055, 1) * clamp((missileDetonationTime - t) / 0.25, 0, 1)) /
        (1 + ((320 * missileAge) / 90) ** 2) ** 0.6;
  for (let channel = 0; channel < 2; channel++) {
    let weapon = impact + sample('missile-flight', missileAge * 0.88, channel) * motorLevel;
    for (const [time, name, level] of attacks) weapon += sample(name, t - time, channel) * level;
    const engine =
      sample('idle', t * 0.97, channel) * (0.095 + power * 0.018) +
      (sample('turbine', left, channel) + sample('turbine', right, channel)) * power * 0.24 +
      sample('boost', boostPosition, channel) * boost * 0.49 +
      sample('jets', t * 1.03, channel) *
        jets *
        0.31 *
        (0.86 + Math.sin(t * 23) ** 2 * 0.1 + Math.sin(t * 41) ** 2 * 0.04) +
      sample('airflow', t * 1.12, channel) * clamp((t - 14) / 3, 0, 1) * 0.32 +
      sample('engage', t - 7, channel) * 0.32 +
      sample('release', t - 10, channel) * 0.24;
    const traffic =
      sample('turbine', t * 0.94 + 0.37, channel) *
      trafficLevel *
      Math.sqrt((1 + (channel ? pan : -pan)) / 2);
    const mixed =
      (engine * 0.55 * (0.8 - activity * 0.38) +
        weapon * 0.75 +
        traffic * (0.65 - activity * 0.4)) *
      0.82;
    const fade = Math.min(1, t / 0.06, (seconds - t) / 0.2);
    const value = Math.tanh(mixed) * fade;
    peak = Math.max(peak, Math.abs(value));
    outputBytes.writeInt16LE(
      Math.round(clamp(value, -1, 1) * 32767),
      44 + (index * 2 + channel) * 2,
    );
  }
  left += (0.69 + power * 0.51 + boost * 0.08) / rate;
  right += (0.711 + power * 0.502 + boost * 0.085) / rate;
  boostPosition += (0.86 + power * 0.19) / rate;
}
await writeFile(output, outputBytes);
console.log(JSON.stringify({ output, seconds, peak }));
