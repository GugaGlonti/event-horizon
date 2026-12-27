import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, open, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import chatterbox from './chatterbox.json';
import { mlxReady, prepareMlx } from './mlx';
import qwen3 from './qwen3.json';
import baseBF16 from './qwen3BaseBF16.json';
import custom from './qwen3Custom.json';
import customBF16 from './qwen3CustomBF16.json';
import design from './qwen3Design.json';
import designBF16 from './qwen3DesignBF16.json';

import whisper from './whisper.json';

type Snapshot = typeof qwen3;
interface Download {
  bytes: number;
  sha256: string;
}
export interface Model extends Download {
  id: string;
  name: string;
  archive: string;
  card: string;
  notes: string;
  file: string;
  voices: string[];
  snapshot?: Snapshot;
  direction?: 'design' | 'custom';
  role?: 'reference' | 'screen' | 'identity';
}

function mlxModel(
  snapshot: Snapshot,
  id: string,
  name: string,
  voices: string[],
  notes: string,
  direction?: Model['direction'],
): Model {
  return {
    id,
    name,
    voices,
    notes,
    ...(direction && { direction }),
    snapshot,
    archive: `${snapshot.repo.split('/').at(-1)}-${snapshot.revision.slice(0, 12)}`,
    bytes: snapshot.files.reduce((sum, file) => sum + file.bytes, 0),
    sha256: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
    file: 'model.safetensors',
    card: `https://huggingface.co/${snapshot.repo}`,
  };
}

const qwenSpeakers = [
  'aiden',
  'ryan',
  'serena',
  'vivian',
  'uncle_fu',
  'ono_anna',
  'sohee',
  'eric',
  'dylan',
];

export const models: Model[] = [
  {
    id: 'campplus',
    role: 'identity',
    name: 'CAM++ speaker check',
    archive: 'campplus-en-voxceleb-98daf9bc',
    card: 'https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models',
    notes: '3D-Speaker · English VoxCeleb · 16 kHz. Local speaker similarity checks.',
    file: '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx',
    sha256: '98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5',
    bytes: 29596979,
    voices: [],
  },
  {
    id: 'kokoro',
    name: 'Kokoro 82M',
    archive: 'kokoro-int8-multi-lang-v1_0',
    bytes: 132371493,
    sha256: '986f8279096a8feeba7debbb229c9d878cb52caed46ad53279b2a0557bf121d7',
    card: 'https://huggingface.co/hexgrad/Kokoro-82M',
    notes:
      'English voices · v1.0 · INT8. Review the model card and voice credits before distribution.',
    file: 'model.int8.onnx',
    // Preserve the model's speaker table order. Only expose English voices here.
    voices: [
      'af_alloy',
      'af_aoede',
      'af_bella',
      'af_heart',
      'af_jessica',
      'af_kore',
      'af_nicole',
      'af_nova',
      'af_river',
      'af_sarah',
      'af_sky',
      'am_adam',
      'am_echo',
      'am_eric',
      'am_fenrir',
      'am_liam',
      'am_michael',
      'am_onyx',
      'am_puck',
      'am_santa',
      'bf_alice',
      'bf_emma',
      'bf_isabella',
      'bf_lily',
      'bm_daniel',
      'bm_fable',
      'bm_george',
      'bm_lewis',
    ],
  },
  {
    id: 'kitten',
    name: 'KittenTTS Nano',
    archive: 'kitten-nano-en-v0_8-int8',
    bytes: 31220690,
    sha256: '6fa5be852612ce761094ba74ee6123b4fc4acfefa79bf64dc63acae4a83af2fd',
    card: 'https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8',
    notes: 'English voices · v0.8 · INT8. Apache 2.0 license included in the archive.',
    file: 'model.int8.onnx',
    voices: ['2-m', '2-f', '3-m', '3-f', '4-m', '4-f', '5-m', '5-f'],
  },
  {
    id: 'piper',
    name: 'Piper Ryan',
    archive: 'vits-piper-en_US-ryan-medium-int8',
    bytes: 21083446,
    sha256: '376eb489d42e98cb49f0e13a633e8d88580bd247ed8aacc298a733210404f771',
    card: 'https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ryan/medium/MODEL_CARD',
    notes: 'US English · medium · INT8. Research only here. The dataset is marked CC BY-NC-SA 4.0.',
    file: 'en_US-ryan-medium.onnx',
    voices: ['ryan'],
  },
  mlxModel(
    qwen3,
    'qwen3',
    'Qwen3-TTS 0.6B',
    qwenSpeakers,
    'CustomVoice 0.6B · 4-bit MLX. English prompts. Try Aiden or Ryan first.',
  ),
  mlxModel(
    design,
    'qwen3-design',
    'VoiceDesign 1.7B',
    ['design'],
    'Qwen3-TTS · 8-bit MLX. Describe the speaker and how they should deliver the line.',
    'design',
  ),
  mlxModel(
    custom,
    'qwen3-custom',
    'CustomVoice 1.7B',
    qwenSpeakers,
    'Qwen3-TTS · 8-bit MLX. Choose a recurring speaker and direct each performance.',
    'custom',
  ),
  mlxModel(
    designBF16,
    'qwen3-design-bf16',
    'VoiceDesign BF16',
    ['design'],
    'Qwen3-TTS 1.7B · BF16. Describe the speaker and the performance.',
    'design',
  ),
  mlxModel(
    customBF16,
    'qwen3-custom-bf16',
    'CustomVoice BF16',
    qwenSpeakers,
    'Qwen3-TTS 1.7B · BF16. Direct one of nine preset speakers.',
    'custom',
  ),
  {
    ...mlxModel(
      baseBF16,
      'qwen3-base',
      'Qwen3 Base BF16',
      ['cast'],
      'Qwen3-TTS 1.7B · BF16. Uses the cast recording and its transcript.',
    ),
    role: 'reference',
  },
  {
    ...mlxModel(
      whisper,
      'whisper',
      'Whisper small.en',
      [],
      'English transcription for offline review.',
    ),
    role: 'screen',
  },
  mlxModel(
    chatterbox,
    'chatterbox',
    'Chatterbox Turbo',
    ['default'],
    'English · 4-bit MLX. Uses the supplied default voice. Review the upstream model terms before sharing.',
  ),
];

export function modelById(id: string) {
  const model = models.find((entry) => entry.id === id);
  if (!model) throw new Error('Unknown voice model.');
  return model;
}

export function source(model: Model) {
  if (model.role === 'identity')
    return `https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/${model.file}`;
  if (model.snapshot) return `${model.card}/resolve/${model.snapshot.revision}`;
  return `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${model.archive}.tar.bz2`;
}
export function modelPath(home: string, model: Model) {
  return join(home, 'models', model.archive);
}

export function installed(home: string, model: Model) {
  const dir = modelPath(home, model);
  if (model.role === 'identity')
    return (
      existsSync(join(dir, model.sha256)) &&
      statSync(join(dir, model.file), { throwIfNoEntry: false })?.size === model.bytes
    );
  if (model.snapshot) {
    return (
      mlxReady(home) &&
      existsSync(join(dir, model.sha256)) &&
      model.snapshot.files.every(
        (file) => statSync(join(dir, file.path), { throwIfNoEntry: false })?.size === file.bytes,
      )
    );
  }
  return [
    model.file,
    'espeak-ng-data/phontab',
    'tokens.txt',
    model.sha256,
    ...(model.id === 'piper' ? [] : ['voices.bin']),
  ].every((file) => existsSync(join(dir, file)));
}

async function verifiedFile(
  url: string,
  target: string,
  expected: Download,
  progress: (bytes: number) => void,
) {
  const response = await fetch(url, { signal: AbortSignal.timeout(1_200_000) });
  if (!response.ok || !response.body)
    throw new Error(`Model download failed (HTTP ${response.status}).`);
  const hash = createHash('sha256');
  let bytes = 0;
  const file = await open(target, 'wx');
  try {
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > expected.bytes) throw new Error('Unexpected download size.');
      hash.update(chunk);
      await file.writeFile(chunk);
      progress(bytes);
    }
  } finally {
    await file.close();
  }
  if (bytes !== expected.bytes || hash.digest('hex') !== expected.sha256)
    throw new Error('Model checksum mismatch. The download was discarded.');
}

export async function download(
  home: string,
  model: Model,
  progress: (bytes: number, stage?: string) => void,
) {
  if (installed(home, model)) return;
  if (model.snapshot && !mlxReady(home)) {
    progress(0, 'Installing the shared MLX runtime');
    await prepareMlx(home);
  }
  const root = join(home, 'models');
  await mkdir(root, { recursive: true });
  const temp = await mkdtemp(join(root, '.fetch-'));
  try {
    const extracted = join(temp, model.archive);
    if (model.role === 'identity') {
      await mkdir(extracted);
      await verifiedFile(source(model), join(extracted, model.file), model, progress);
    } else if (model.snapshot) {
      let completed = 0;
      for (const file of model.snapshot.files) {
        const path = join(extracted, file.path);
        await mkdir(dirname(path), { recursive: true });
        await verifiedFile(`${source(model)}/${file.path}`, path, file, (bytes) =>
          progress(completed + bytes),
        );
        completed += file.bytes;
      }
    } else {
      const archive = join(temp, 'archive.tar.bz2');
      await verifiedFile(source(model), archive, model, progress);
      await promisify(execFile)('tar', ['-xjf', archive, '-C', temp]);
    }
    await writeFile(join(extracted, model.sha256), source(model));
    if (installed(home, model)) return;
    const target = modelPath(home, model);
    if (existsSync(target)) await rename(target, `${target}.incomplete-${Date.now()}`);
    await rename(extracted, target);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
