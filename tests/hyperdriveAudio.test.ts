import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  HyperspaceController,
} from '@/engine/navigation/HyperspaceController';
import { HyperdriveRecordings } from '@/features/exploration/audio/HyperdriveRecordings';
import type { EncodedHyperdrive } from '@/features/exploration/audio/hyperdriveAssets';
import { HyperdriveAudio } from '@/features/exploration/HyperdriveAudio';

class Parameter {
  value = 0;
  setTargetAtTime = vi.fn();
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

class AudioNodeStub {
  gain = new Parameter();
  frequency = new Parameter();
  pan = new Parameter();
  loop = false;
  playbackRate = new Parameter();
  Q = new Parameter();
  threshold = new Parameter();
  knee = new Parameter();
  ratio = new Parameter();
  attack = new Parameter();
  release = new Parameter();
  connect = vi.fn((node: AudioNodeStub) => node);
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class AudioContextStub {
  static instances: AudioContextStub[] = [];
  currentTime = 0;
  sampleRate = 32;
  destination = new AudioNodeStub();
  sources: AudioNodeStub[] = [];
  gains: AudioNodeStub[] = [];
  filters: AudioNodeStub[] = [];
  panners: AudioNodeStub[] = [];
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {});
  decodeAudioData = vi.fn(async (_bytes: ArrayBuffer) => ({ duration: 3.3 }));
  constructor() {
    AudioContextStub.instances.push(this);
  }
  createGain() {
    const node = new AudioNodeStub();
    this.gains.push(node);
    return node;
  }
  createOscillator() {
    const node = new AudioNodeStub();
    this.sources.push(node);
    return node;
  }
  createBufferSource() {
    return this.createOscillator();
  }
  createBiquadFilter() {
    const node = new AudioNodeStub();
    this.filters.push(node);
    return node;
  }
  createStereoPanner() {
    const node = new AudioNodeStub();
    this.panners.push(node);
    return node;
  }
  createDynamicsCompressor() {
    return new AudioNodeStub();
  }
  createBuffer(channels: number, length: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { getChannelData: (index: number) => data[index] };
  }
}

beforeEach(() => {
  AudioContextStub.instances = [];
  vi.stubGlobal('AudioContext', AudioContextStub);
});

function assetBytes(): EncodedHyperdrive {
  return {
    spool: new ArrayBuffer(1),
    transit: new ArrayBuffer(2),
    entry: new ArrayBuffer(3),
    exit: new ArrayBuffer(4),
  };
}

describe('recorded hyperdrive layers', () => {
  it('prefetches without unlocking audio, caches decoding across jumps and releases every voice', async () => {
    const loader = vi.fn(async (_signal: AbortSignal) => assetBytes());
    const recordings = new HyperdriveRecordings(loader);
    recordings.prepare();
    await vi.waitFor(() => expect(loader).toHaveBeenCalledOnce());
    expect(AudioContextStub.instances).toHaveLength(0);
    const context = new AudioContext();
    const stub = AudioContextStub.instances[0];
    if (!stub) throw new Error('Missing context.');
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    expect(stub.decodeAudioData).toHaveBeenCalledTimes(4);
    expect(recordings.impact(false)).toBe(true);
    expect(recordings.impact(true)).toBe(true);
    const sources = [...stub.sources];
    recordings.stop();
    for (const source of sources) {
      expect(source.stop).toHaveBeenCalledOnce();
      expect(source.disconnect).toHaveBeenCalledOnce();
    }
    expect(recordings.impact(false)).toBe(false);
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    expect(loader).toHaveBeenCalledOnce();
    expect(stub.decodeAudioData).toHaveBeenCalledTimes(4);
    recordings.dispose();
    expect(loader.mock.calls[0]?.[0].aborted).toBe(true);
  });

  it('never starts a cancelled generation when loading finishes, and never replays missed impacts', async () => {
    let finish: ((assets: EncodedHyperdrive) => void) | undefined;
    const recordings = new HyperdriveRecordings(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const context = new AudioContext();
    const stub = AudioContextStub.instances[0];
    if (!stub) throw new Error('Missing context.');
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(finish).toBeDefined());
    expect(recordings.impact(false)).toBe(false);
    recordings.stop();
    finish?.(assetBytes());
    await vi.waitFor(() => expect(stub.decodeAudioData).toHaveBeenCalledTimes(4));
    expect(recordings.ready).toBe(false);
    expect(stub.sources).toHaveLength(0);
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    // Only the tunnel loops. The charge must wait for the current departure clock.
    expect(stub.sources[0]?.start).not.toHaveBeenCalled();
    expect(stub.sources[1]?.start).toHaveBeenCalledOnce();
    expect(stub.sources).toHaveLength(2);
    recordings.dispose();
  });

  it('invalidates pending decoding on teardown and supports a fresh Strict Mode mount', async () => {
    const recordings = new HyperdriveRecordings(async () => assetBytes());
    const context = new AudioContext();
    const stub = AudioContextStub.instances[0];
    if (!stub) throw new Error('Missing context.');
    let finish: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    stub.decodeAudioData.mockImplementation(async () => {
      await pending;
      return { duration: 3.3 };
    });
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(stub.decodeAudioData).toHaveBeenCalledTimes(4));
    recordings.dispose();
    finish?.();
    await Promise.resolve();
    expect(stub.sources).toHaveLength(0);
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    expect(stub.sources).toHaveLength(2);
    recordings.dispose();
  });

  it('fails silently to synthesis when local fetch or browser decoding is unavailable', async () => {
    for (const decodeFails of [false, true]) {
      const recordings = new HyperdriveRecordings(async () => {
        if (!decodeFails) throw new Error('Offline');
        return assetBytes();
      });
      const context = new AudioContext();
      const stub = AudioContextStub.instances.at(-1);
      if (!stub) throw new Error('Missing context.');
      stub.decodeAudioData.mockRejectedValue(new Error('Unsupported audio'));
      recordings.start(context, context.destination);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(recordings.ready).toBe(false);
      expect(recordings.impact(false)).toBe(false);
      expect(stub.sources).toHaveLength(0);
      recordings.dispose();
    }
  });

  it('waits through long turns and skips a charge that loads after the departure hit', async () => {
    const recordings = new HyperdriveRecordings(async () => assetBytes());
    const context = new AudioContext();
    const stub = AudioContextStub.instances[0];
    if (!stub) throw Error('Missing context');
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['solara', 'vesper'], 48.5, 12);
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    const charge = stub.sources[0];
    jump.elapsed = 8;
    recordings.update(jump);
    expect(charge?.start).not.toHaveBeenCalled();
    jump.elapsed = 10;
    recordings.update(jump);
    expect(charge?.start.mock.lastCall?.[1]).toBeCloseTo(0.55);
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    jump.phase = 'ACCELERATING';
    jump.elapsed = 1.9;
    recordings.update(jump);
    expect(stub.sources[2]?.start).not.toHaveBeenCalled();
    recordings.dispose();
  });

  it('matches the late alignment spool to acceleration onset and releases after arrival reveal', async () => {
    const recordings = new HyperdriveRecordings(async () => assetBytes());
    const context = new AudioContext();
    const stub = AudioContextStub.instances[0];
    if (!stub) throw new Error('Missing context.');
    recordings.start(context, context.destination);
    await vi.waitFor(() => expect(recordings.ready).toBe(true));
    const jump = new HyperspaceController();
    jump.phase = 'ALIGNMENT';
    jump.elapsed = HYPERSPACE_TIMING.ALIGNMENT;
    recordings.update(jump);
    const alignmentGain = stub.gains[0]?.gain.setTargetAtTime.mock.lastCall?.[0];
    expect(alignmentGain).toBeGreaterThan(0);
    jump.phase = 'ACCELERATING';
    const spool = stub.sources[0];
    expect(spool?.loop).toBe(false);
    expect(spool?.start).toHaveBeenCalledOnce();
    expect(spool?.start.mock.lastCall?.[1]).toBeCloseTo(3.3 + 0.05 - 1.8);
    recordings.setSuspended(true);
    expect(spool?.playbackRate.setValueAtTime).toHaveBeenLastCalledWith(0, 0);
    recordings.setSuspended(false);
    expect(spool?.playbackRate.setValueAtTime).toHaveBeenLastCalledWith(1, 0);
    let previousGain = 0;
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.ignitionStart * progress;
      recordings.update(jump);
      const gain = stub.gains[0]?.gain.setTargetAtTime.mock.lastCall?.[0];
      if (progress === 0) expect(gain).toBe(alignmentGain);
      expect(spool?.start).toHaveBeenCalledOnce();
      expect(gain).toBeGreaterThan(previousGain);
      previousGain = gain;
    }
    jump.elapsed = 1.79;
    recordings.update(jump);
    expect(stub.gains[0]?.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    jump.phase = 'HYPERSPACE';
    jump.elapsed = 0;
    recordings.update(jump);
    const transitGain = stub.gains[1]?.gain.setTargetAtTime.mock.lastCall?.[0];
    expect(transitGain).toBeGreaterThan(0);
    expect(transitGain).toBeLessThan(previousGain);
    jump.phase = 'EXITING';
    jump.elapsed = 0;
    recordings.update(jump);
    expect(stub.gains[1]?.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(transitGain);
    jump.elapsed = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.settle;
    recordings.update(jump);
    expect(stub.gains[1]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.06);
    recordings.dispose();
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('hyperdrive audio lifecycle', () => {
  it('mutes a background crossing without replaying the impact on return', () => {
    const audio = new HyperdriveAudio();
    audio.start();
    const context = AudioContextStub.instances[0];
    if (!context) throw new Error('Audio context did not start.');
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart + 0.01;
    audio.muted = true;
    audio.update(jump, false);
    expect(context.gains[0]?.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    const voices = context.sources.length;
    audio.muted = false;
    audio.update(jump, false);
    expect(context.gains[0]?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(0);
    expect(context.sources).toHaveLength(voices);
    audio.dispose();
  });

  it.each([false, true])(
    'fades in the converter through alignment and keeps its pitch across engagement (recordings: %s)',
    async (recorded) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: recorded,
          arrayBuffer: async () => new ArrayBuffer(16),
        })),
      );
      const audio = new HyperdriveAudio();
      audio.start();
      const context = AudioContextStub.instances[0];
      if (!context) throw new Error('Audio context did not start.');
      if (recorded) await vi.waitFor(() => expect(context.sources).toHaveLength(4));
      const voices = context.sources.length;
      const jump = new HyperspaceController();
      expect(jump.request('solara', 'vesper', ['solara', 'vesper'])).toBe(true);
      expect(jump.phase).toBe('ALIGNMENT');
      expect(context.gains[0]?.gain.value).toBe(0);
      let level = -1;
      for (const progress of [0, 0.5, 1]) {
        jump.elapsed = HYPERSPACE_TIMING.ALIGNMENT * progress;
        audio.update(jump, false);
        const current = context.gains[0]?.gain.setTargetAtTime.mock.lastCall?.[0];
        expect(current).toBeGreaterThan(level);
        level = current;
        if (!progress) expect(level).toBe(0);
        expect(context.sources).toHaveLength(voices);
      }
      expect(level).toBe(0.75);
      const alignmentPitch = context.sources[0]?.playbackRate.setTargetAtTime.mock.lastCall?.[0];
      jump.phase = 'ACCELERATING';
      jump.elapsed = 0;
      audio.update(jump, false);
      expect(context.gains[0]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.75, 0, 0.04);
      const initialPitch = context.sources[0]?.playbackRate.setTargetAtTime.mock.lastCall?.[0];
      expect(initialPitch).toBe(alignmentPitch);
      jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.ignitionStart * 0.9;
      audio.update(jump, false);
      expect(context.sources[0]?.playbackRate.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(
        initialPitch,
      );
      expect(context.sources).toHaveLength(voices);
      audio.dispose();
    },
  );

  it('plays recorded impacts once at visual thresholds and mutes them while a journey is held', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) })),
    );
    const audio = new HyperdriveAudio();
    audio.prepare();
    audio.start();
    const context = AudioContextStub.instances[0];
    if (!context) throw new Error('Audio context did not start.');
    await vi.waitFor(() => expect(context.sources).toHaveLength(4));
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    jump.elapsed = 1.79;
    audio.update(jump, true);
    expect(context.sources).toHaveLength(4);
    audio.update(jump, false);
    expect(context.sources).toHaveLength(4);
    jump.elapsed = 1.8;
    audio.update(jump, false);
    expect(context.sources).toHaveLength(5);
    audio.update(jump, false);
    expect(context.sources).toHaveLength(5);
    jump.phase = 'EXITING';
    jump.elapsed = 0;
    audio.update(jump, false);
    expect(context.sources).toHaveLength(5);
    jump.elapsed = HYPERSPACE_TIMING.EXITING * (HYPERSPACE_EXIT.brakingStart + 0.01);
    audio.update(jump, true);
    expect(context.sources).toHaveLength(5);
    expect(context.gains[0]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.04);
    audio.update(jump, false);
    audio.update(jump, false);
    expect(context.sources).toHaveLength(6);
    audio.dispose();
    for (const voice of context.sources) expect(voice.disconnect).toHaveBeenCalledOnce();
  });

  it('fires one crossing cue at the departure burst and one at the arrival braking beat', () => {
    const audio = new HyperdriveAudio();
    audio.start();
    const context = AudioContextStub.instances[0];
    if (!context) throw new Error('Audio context did not start.');
    const continuousVoices = context.sources.length;
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    jump.elapsed = 1.79;
    audio.update(jump, false);
    expect(context.sources).toHaveLength(continuousVoices);
    jump.elapsed = 1.8;
    audio.update(jump, false);
    const afterIgnition = context.sources.length;
    expect(afterIgnition).toBeGreaterThan(continuousVoices);
    audio.update(jump, false);
    expect(context.sources).toHaveLength(afterIgnition);
    jump.phase = 'EXITING';
    jump.elapsed = 0;
    audio.update(jump, false);
    expect(context.sources).toHaveLength(afterIgnition);
    jump.elapsed = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.revealStart;
    audio.update(jump, false);
    expect(context.sources).toHaveLength(afterIgnition);
    jump.elapsed = HYPERSPACE_TIMING.EXITING * (HYPERSPACE_EXIT.brakingStart + 0.01);
    audio.update(jump, true);
    expect(context.sources).toHaveLength(afterIgnition);
    expect(context.gains[0]?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.04);
    audio.update(jump, false);
    const afterExit = context.sources.length;
    expect(afterExit).toBeGreaterThan(afterIgnition);
    audio.update(jump, false);
    expect(context.sources).toHaveLength(afterExit);
    audio.dispose();
  });

  it('narrows the moving tunnel and brings the hull forward inside the cockpit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(16),
      })),
    );
    const audio = new HyperdriveAudio();
    audio.start();
    const context = AudioContextStub.instances[0];
    if (!context) throw Error('Missing context');
    await vi.waitFor(() => expect(context.sources).toHaveLength(4));
    const jump = new HyperspaceController();
    jump.phase = 'HYPERSPACE';
    jump.elapsed = jump.flightElapsed = 1.5;
    const pan = () => Math.abs(context.panners[0]?.pan.setTargetAtTime.mock.lastCall?.[0]);
    const cutoff = () => context.filters[0]?.frequency.setTargetAtTime.mock.lastCall?.[0];
    const hull = () => context.gains[2]?.gain.setTargetAtTime.mock.lastCall?.[0];
    audio.update(jump, false);
    const outsidePan = pan();
    const outsideCutoff = cutoff();
    const outsideHull = hull();
    expect(outsidePan).toBeGreaterThan(0);
    audio.update(jump, false, true);
    expect(pan()).toBeLessThan(outsidePan);
    expect(cutoff()).toBeLessThan(outsideCutoff);
    expect(hull()).toBeGreaterThan(outsideHull);
    expect(context.sources).toHaveLength(5);
    audio.dispose();
    expect(context.panners[0]?.disconnect).toHaveBeenCalledOnce();
    expect(context.filters[0]?.disconnect).toHaveBeenCalledOnce();
  });

  it('deepens the existing field bed as the first luminous bank passes', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false })),
    );
    const audio = new HyperdriveAudio();
    audio.start();
    const context = AudioContextStub.instances[0];
    const field = context?.sources[1];
    const gain = context?.gains[2]?.gain;
    if (!context || !field || !gain) throw new Error('Missing field bed.');
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['solara', 'vesper'], 67.2);
    jump.phase = 'HYPERSPACE';
    audio.update(jump, false);
    const voices = context.sources.length;
    const cruise = gain.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    const cruisePitch = field.playbackRate.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    let peak = 0;
    let lowestPitch = cruisePitch;
    let inPulse = false;
    let pulses = 0;
    for (let frame = 0; frame < 360; frame++) {
      jump.elapsed = frame / 120;
      jump.flightElapsed = jump.journeyElapsed;
      audio.update(jump, false);
      const level = gain.setTargetAtTime.mock.lastCall?.[0] ?? 0;
      peak = Math.max(peak, level);
      const pulsing = level > cruise + 0.06;
      if (pulsing && !inPulse) pulses++;
      inPulse = pulsing;
      lowestPitch = Math.min(
        lowestPitch,
        field.playbackRate.setTargetAtTime.mock.lastCall?.[0] ?? 0,
      );
    }
    expect(pulses).toBe(1);
    expect(peak).toBeGreaterThan(cruise + 0.15);
    expect(peak).toBeLessThan(cruise + 0.2);
    expect(lowestPitch).toBeLessThan(cruisePitch - 0.1);
    expect(gain.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(cruise, 3);
    expect(context.sources).toHaveLength(voices);
    audio.dispose();
  });

  it('disconnects every voice on abort, reuses the context, and closes it on disposal', () => {
    const audio = new HyperdriveAudio();
    audio.start();
    const context = AudioContextStub.instances[0];
    if (!context) throw new Error('Audio context did not start.');
    const oldVoices = [...context.sources];
    audio.stop();
    for (const voice of oldVoices) {
      expect(voice.stop).toHaveBeenCalled();
      expect(voice.disconnect).toHaveBeenCalled();
    }
    audio.update(new HyperspaceController(), false);
    expect(context.sources).toHaveLength(oldVoices.length);
    audio.start();
    expect(AudioContextStub.instances).toHaveLength(1);
    expect(context.sources.length).toBeGreaterThan(oldVoices.length);
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });
});
