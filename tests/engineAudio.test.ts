import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EngineAudio } from '@/features/flight/audio/EngineAudio';
import { createEngineSoundInput } from '@/features/flight/audio/EngineSoundModel';
import type { EncodedEngine } from '@/features/flight/audio/engineAssets';
import { ContextStub } from './helpers/audioStubs';

const bytes = (): EncodedEngine => ({
  idle: new ArrayBuffer(1),
  turbine: new ArrayBuffer(2),
  boost: new ArrayBuffer(3),
  jets: new ArrayBuffer(4),
  engage: new ArrayBuffer(5),
  release: new ArrayBuffer(6),
  airflow: new ArrayBuffer(7),
});
beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => vi.unstubAllGlobals());

describe('player engine audio lifetime', () => {
  it('owns one bounded airflow loop, fades it with the engines and reuses its buffer', async () => {
    const audio = new EngineAudio(async () => bytes()),
      input = { ...createEngineSoundInput(), density: 1, atmosphericSpeed: 700 };
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('context');
    await vi.waitFor(() => expect(context.sources).toHaveLength(7));
    audio.update(input, 0.1, true);
    const wind = context.sources.find((source) => source.buffer?.id === 7);
    expect(wind?.loop).toBe(true);
    for (let i = 0; i < 300; i++) audio.update(input, 1 / 60, true);
    expect(context.sources).toHaveLength(8);
    const gain = wind?.connect.mock.lastCall?.[0];
    const outsideGain = gain?.gain.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    expect(outsideGain).toBeGreaterThan(0.1);
    input.cockpit = true;
    for (let tick = 0; tick < 30; tick++) audio.update(input, 0.1, true);
    expect(gain?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(outsideGain * 0.35);
    expect(context.sources).toHaveLength(8);
    audio.stop();
    context.finishStopped();
    expect(wind?.stop).toHaveBeenCalled();
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(15));
    audio.update(input, 0.1, true);
    expect(context.sources.filter((source) => source.buffer === wind?.buffer)).toHaveLength(2);
    audio.dispose();
    expect(context.sources.every((source) => source.onended === null)).toBe(true);
  });
  it('requires a gesture, keeps idle quiet, reuses decoding and fades every voice on pause', async () => {
    const loader = vi.fn(async (_signal: AbortSignal) => bytes());
    const audio = new EngineAudio(loader),
      input = createEngineSoundInput();
    audio.prepare();
    audio.update(input, 0.1, true);
    expect(ContextStub.instances).toHaveLength(0);
    audio.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    expect(context.sources).toHaveLength(0);
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(7));
    audio.update(input, 0.1, true);
    // Two turbine channels stay at zero on idle; only the restrained machinery/reactor bed runs.
    const turbine = context.sources.find((source) => source.buffer?.id === 2);
    const turbineGain = turbine?.connect.mock.lastCall?.[0];
    expect(turbineGain?.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    audio.stop();
    for (const source of context.sources) expect(source.stop).toHaveBeenCalledWith(0.1);
    context.finishStopped();
    for (const source of context.sources) expect(source.disconnect).toHaveBeenCalledOnce();
    audio.unlock();
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(14));
    expect(loader).toHaveBeenCalledOnce();
    expect(context.decodeAudioData).toHaveBeenCalledTimes(7);
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
    expect(loader.mock.calls[0]?.[0].aborted).toBe(true);
  });

  it('fires boost/release once, blends camera acoustics and never queues paused events', async () => {
    const audio = new EngineAudio(async () => bytes()),
      input = createEngineSoundInput();
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await vi.waitFor(() => expect(context.sources).toHaveLength(7));
    input.throttle = input.requestedThrottle = 1;
    input.boost = 1;
    audio.update(input, 0.1, true);
    expect(context.sources.filter((source) => source.buffer?.id === 5)).toHaveLength(1);
    audio.update(input, 0.1, true);
    expect(context.sources).toHaveLength(8);
    input.cockpit = true;
    for (let tick = 0; tick < 20; tick++) audio.update(input, 0.1, true);
    const cutoff = context.filters.at(-1)?.frequency.setTargetAtTime.mock.lastCall?.[0];
    expect(cutoff).toBeLessThan(1620);
    expect(cutoff).toBeGreaterThan(1550);
    input.boost = 0;
    input.requestedThrottle = 0;
    audio.update(input, 0.1, true);
    audio.update(input, 0.1, true);
    expect(context.sources.filter((source) => source.buffer?.id === 6)).toHaveLength(1);
    audio.update(input, 0.1, false);
    context.finishStopped();
    input.throttle = 0;
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(16));
    expect(context.sources.filter((source) => source.buffer?.id === 6)).toHaveLength(1);
    audio.dispose();
  });

  it('tracks throttle pitch and brings in the jet loop when the drive applies braking', async () => {
    const audio = new EngineAudio(async () => bytes());
    const input = createEngineSoundInput();
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await vi.waitFor(() => expect(context.sources).toHaveLength(7));
    const turbine = context.sources.find((source) => source.buffer?.id === 2);
    const jets = context.sources.find((source) => source.buffer?.id === 4);
    const jetGain = jets?.connect.mock.lastCall?.[0]?.gain;
    input.throttle = input.requestedThrottle = 0.3;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    const lowPitch = turbine?.playbackRate.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    input.throttle = input.requestedThrottle = 0.85;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    expect(turbine?.playbackRate.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(lowPitch);
    expect(jetGain?.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    input.speed = 200;
    input.braking = 0.6;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    expect(jetGain?.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(0.24);
    input.speed = 0;
    input.braking = 0;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    expect(jetGain?.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(0);
    audio.dispose();
  });

  it('ignores late preparation after cancellation/disposal and can mount again', async () => {
    let finish: ((value: EncodedEngine) => void) | undefined;
    const audio = new EngineAudio(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const input = createEngineSoundInput();
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await vi.waitFor(() => expect(finish).toBeDefined());
    audio.stop();
    context.finishStopped();
    finish?.(bytes());
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(7));
    expect(context.sources).toHaveLength(2);
    expect(context.resume).toHaveBeenCalledOnce();
    audio.dispose();
    audio.unlock();
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(ContextStub.instances).toHaveLength(2));
    audio.dispose();
  });

  it('bounds fading voices during rapid pause/resume even when ended events are delayed', async () => {
    const audio = new EngineAudio(async () => bytes()),
      input = createEngineSoundInput();
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(7));
    for (let attempt = 0; attempt < 50; attempt++) {
      audio.update(input, 0.1, true);
      await Promise.resolve();
      await Promise.resolve();
      audio.stop();
      expect(
        context.sources.filter((source) => source.onended !== null).length,
      ).toBeLessThanOrEqual(24);
    }
    audio.dispose();
    expect(context.sources.every((source) => source.onended === null)).toBe(true);
  });

  it('keeps optional synthesis available on fetch/decode failure and tolerates missing Web Audio', async () => {
    const audio = new EngineAudio(async () => {
      throw new Error('Offline');
    });
    audio.unlock();
    audio.update(createEngineSoundInput(), 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(context.sources).toHaveLength(2);
    audio.dispose();
    vi.stubGlobal('AudioContext', undefined);
    expect(() => {
      audio.unlock();
      audio.update(createEngineSoundInput(), 0.1, true);
      audio.stop();
      audio.dispose();
    }).not.toThrow();
  });
});
