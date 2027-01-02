import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EngineAudio } from '@/features/flight/audio/EngineAudio';
import { createEngineSoundInput } from '@/features/flight/audio/EngineSoundModel';
import type { EncodedEngine } from '@/features/flight/audio/engineAssets';
import { ContextStub } from './helpers/audioStubs';

const bytes = (): EncodedEngine => ({
  ironclad: new ArrayBuffer(1),
  eclipse: new ArrayBuffer(2),
  caldera: new ArrayBuffer(3),
  simmer: new ArrayBuffer(5),
  turbine: new ArrayBuffer(6),
  jets: new ArrayBuffer(4),
  jetMist: new ArrayBuffer(8),
  jetHull: new ArrayBuffer(9),
  jetCinder: new ArrayBuffer(10),
  jetFoundry: new ArrayBuffer(11),
  airflow: new ArrayBuffer(7),
});
beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => vi.unstubAllGlobals());

describe('player engine audio lifetime', () => {
  it('ramps the first hiss on the valve frame, then releases safely if the hull disappears', async () => {
    const audio = new EngineAudio(async () => bytes());
    const input = createEngineSoundInput();
    audio.unlock();
    audio.update(input, 1 / 60, true);
    const context = ContextStub.instances[0];
    if (!context) throw Error('Missing context');
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    const gain = (id: number) =>
      context.sources.find((source) => source.buffer?.id === id)?.connect.mock.lastCall?.[0]?.gain
        .setTargetAtTime;
    audio.update(input, 1 / 60, true);
    context.currentTime = 0.02;
    audio.updateJetPressure(1, 'nomad', 0.67, true);
    expect(gain(4)).toHaveBeenCalledWith(expect.any(Number), 0.02, 0.004);
    expect(gain(4)?.mock.lastCall?.[0]).toBeGreaterThan(0.15);
    expect(gain(8)).toHaveBeenCalledWith(expect.any(Number), 0.02, 0.005);
    expect(gain(9)).toHaveBeenCalledWith(expect.any(Number), 0.02, 0.04);
    for (let i = 0; i < 120; i++) audio.update(input, 1 / 60, true);
    expect(gain(4)?.mock.lastCall?.[0]).toBeCloseTo(0, 4);
    audio.dispose();
  });

  it('reuses gas and hull loops as thrusters pulse in chase and cockpit views', async () => {
    const audio = new EngineAudio(async () => bytes());
    const input = createEngineSoundInput();
    audio.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    audio.update(input, 0.05, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    const jets = context.sources.find((source) => source.buffer?.id === 4);
    expect(jets?.loop).toBe(true);
    const gain = jets?.connect.mock.lastCall?.[0]?.gain;
    const sources = [...context.sources];
    for (const cockpit of [false, true]) {
      input.cockpit = cockpit;
      for (let i = 0; i < 40; i++) {
        const pressure = i % 2 === 0 ? 1 : 0;
        context.currentTime += 0.1;
        audio.update(input, 0.1, true);
        const calls = gain?.setTargetAtTime.mock.calls.length ?? 0;
        audio.updateJetPressure(pressure, 'peregrine', 1, true);
        expect(gain?.setTargetAtTime).toHaveBeenCalledTimes(calls + 1);
        const level = gain?.setTargetAtTime.mock.lastCall?.[0];
        if (pressure) expect(level).toBeGreaterThan(0);
        else expect(level).toBeLessThan(gain?.setTargetAtTime.mock.calls.at(-2)?.[0] ?? 0);
      }
      expect(jets?.playbackRate.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(1.04);
      expect(context.sources).toEqual(sources);
      expect(jets?.start).toHaveBeenCalledOnce();
    }
    audio.stop();
    context.finishStopped();
    audio.updateJetPressure(1, 'peregrine', 1, true);
    expect(context.sources).toEqual(sources);
    expect(jets?.disconnect).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it.each([
    ['bastion', 10],
    ['mule', 11],
  ] as const)(
    'plays one pressure surge on %s and none for automatic trim',
    async (model, buffer) => {
      const audio = new EngineAudio(async () => bytes());
      const input = createEngineSoundInput();
      audio.unlock();
      audio.update(input, 0.1, true);
      const context = ContextStub.instances[0];
      if (!context) throw new Error('Missing context');
      await vi.waitFor(() => expect(context.sources).toHaveLength(9));
      const vent = () => context.sources.filter((source) => source.buffer?.id === buffer);
      const pulse = (commanded: boolean) => {
        for (let i = 0; i < 20; i++) {
          context.currentTime += 0.08;
          audio.update(input, 0.08, true);
          audio.updateJetPressure(i % 2, model, 0.85, commanded);
        }
      };
      pulse(false);
      expect(vent()).toHaveLength(0);
      pulse(true);
      expect(vent()).toHaveLength(1);
      expect(vent()[0]?.loop).toBe(false);
      pulse(false);
      expect(vent()).toHaveLength(1);
      pulse(true);
      expect(vent()).toHaveLength(2);
      audio.stop();
      context.finishStopped();
      expect(vent().every((v) => v.onended === null)).toBe(true);
      audio.dispose();
      expect(context.filters.every((f) => f.disconnect.mock.calls.length === 1)).toBe(true);
    },
  );

  it('owns one bounded airflow loop, fades it with the engines and reuses its buffer', async () => {
    const audio = new EngineAudio(async () => bytes()),
      input = { ...createEngineSoundInput(), density: 1, atmosphericSpeed: 700 };
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('context');
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    audio.update(input, 0.1, true);
    const wind = context.sources.find((source) => source.buffer?.id === 7);
    expect(wind?.loop).toBe(true);
    for (let i = 0; i < 300; i++) audio.update(input, 1 / 60, true);
    expect(context.sources).toHaveLength(10);
    const gain = wind?.connect.mock.lastCall?.[0];
    const outsideGain = gain?.gain.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    expect(outsideGain).toBeGreaterThan(0.1);
    input.cockpit = true;
    for (let tick = 0; tick < 30; tick++) audio.update(input, 0.1, true);
    expect(gain?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(outsideGain * 0.35);
    expect(context.sources).toHaveLength(10);
    audio.stop();
    context.finishStopped();
    expect(wind?.stop).toHaveBeenCalled();
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(19));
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
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    audio.update(input, 0.1, true);
    const exhaust = context.sources.find((source) => source.buffer?.id === 3);
    const exhaustGain = exhaust?.connect.mock.lastCall?.[0];
    expect(exhaustGain?.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    expect(audio.trafficBuffer).toMatchObject({ id: 6 });
    expect(context.sources.some((source) => source.buffer === audio.trafficBuffer)).toBe(false);
    audio.stop();
    for (const source of context.sources) expect(source.stop).toHaveBeenCalledWith(0.1);
    context.finishStopped();
    for (const source of context.sources) expect(source.disconnect).toHaveBeenCalledOnce();
    audio.unlock();
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(18));
    expect(loader).toHaveBeenCalledOnce();
    expect(context.decodeAudioData).toHaveBeenCalledTimes(11);
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
    expect(loader.mock.calls[0]?.[0].aborted).toBe(true);
  });

  it('crossfades Caldera to Eclipse in the cockpit without retuning or restarting', async () => {
    const audio = new EngineAudio(async () => bytes());
    const input = {
      ...createEngineSoundInput(),
      throttle: 1,
      requestedThrottle: 1,
      driveEffort: 1,
      maxSpeed: 100000,
      speed: 75000,
    };
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    const eclipse = context.sources.find((source) => source.buffer?.id === 2);
    const caldera = context.sources.find((source) => source.buffer?.id === 3);
    const note = () => eclipse?.connect.mock.lastCall?.[0]?.gain.setTargetAtTime.mock.lastCall?.[0];
    const exhaust = () =>
      caldera?.connect.mock.lastCall?.[0]?.gain.setTargetAtTime.mock.lastCall?.[0];
    const pitch = () => eclipse?.playbackRate.setTargetAtTime.mock.lastCall?.[0];
    for (let tick = 0; tick < 40; tick++) audio.update(input, 0.1, true);
    const outsideNote = note();
    const outsideExhaust = exhaust();
    const outsidePitch = pitch();
    expect(outsideExhaust).toBeGreaterThan(outsideNote);
    input.cockpit = true;
    audio.update(input, 1 / 60, true);
    expect(note()).toBeGreaterThan(outsideNote);
    expect(exhaust()).toBeLessThan(outsideExhaust);
    expect(exhaust()).toBeGreaterThan(note());
    for (let tick = 0; tick < 20; tick++) audio.update(input, 0.1, true);
    expect(note()).toBeGreaterThan(exhaust());
    expect(pitch()).toBeCloseTo(outsidePitch, 4);
    expect(context.sources).toHaveLength(9);
    const cutoff = context.filters.find((filter) => filter.frequency.value === 4700)?.frequency
      .setTargetAtTime.mock.lastCall?.[0];
    expect(cutoff).toBeLessThan(1620);
    expect(cutoff).toBeGreaterThan(1550);
    input.driveEffort = 0;
    input.requestedThrottle = 0;
    audio.update(input, 0.1, true);
    audio.update(input, 0.1, true);
    audio.update(input, 0.1, false);
    context.finishStopped();
    input.throttle = 0;
    audio.update(input, 0.1, true);
    await vi.waitFor(() => expect(context.sources).toHaveLength(18));
    audio.dispose();
  });

  it('tracks throttle pitch and brings in the jet loop when the drive applies braking', async () => {
    const audio = new EngineAudio(async () => bytes());
    const input = createEngineSoundInput();
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    const eclipse = context.sources.find((source) => source.buffer?.id === 2);
    const jets = context.sources.find((source) => source.buffer?.id === 4);
    const jetGain = jets?.connect.mock.lastCall?.[0]?.gain;
    input.maxSpeed = 100000;
    input.speed = 200;
    input.driveEffort = 0.3;
    input.throttle = input.requestedThrottle = 0.3;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    const lowPitch = eclipse?.playbackRate.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    input.driveEffort = 0.85;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    expect(eclipse?.playbackRate.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(lowPitch);
    expect(jetGain?.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    input.driveEffort = 0;
    input.braking = 0.6;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    expect(jetGain?.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(0);
    input.speed = 0;
    input.braking = 0;
    for (let tick = 0; tick < 24; tick++) audio.update(input, 0.1, true);
    expect(jetGain?.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(0);
    audio.dispose();
  });

  it('keeps climbing beyond orbital speed and pitches down through a continuous stop', async () => {
    const audio = new EngineAudio(async () => bytes());
    const input = { ...createEngineSoundInput(), maxSpeed: 100000 };
    audio.unlock();
    audio.update(input, 0.1, true);
    const context = ContextStub.instances[0];
    if (!context) throw Error('Missing context');
    await vi.waitFor(() => expect(context.sources).toHaveLength(9));
    const eclipse = context.sources.find((source) => source.buffer?.id === 2);
    const roar = context.sources.find((source) => source.buffer?.id === 3);
    const gain = roar?.connect.mock.lastCall?.[0]?.gain;
    const pitchAt = (speed: number) => {
      input.speed = speed;
      for (let i = 0; i < 30; i++) audio.update(input, 0.1, true);
      return eclipse?.playbackRate.setTargetAtTime.mock.lastCall?.[0];
    };
    input.throttle = input.requestedThrottle = input.driveEffort = 1;
    const low = pitchAt(100);
    const orbital = pitchAt(5000);
    expect(orbital).toBeGreaterThan(low);
    const orbitalGain = gain?.setTargetAtTime.mock.lastCall?.[0];
    expect(orbitalGain).toBeGreaterThan(0);
    const high = pitchAt(95000);
    expect(high).toBeGreaterThan(orbital);
    expect(pitchAt(100000)).toBeGreaterThan(high);
    expect(gain?.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(orbitalGain);
    input.throttle = input.requestedThrottle = input.driveEffort = 0;
    input.braking = 1;
    const falling = pitchAt(60000);
    expect(falling).toBeLessThan(high);
    expect(pitchAt(5000)).toBeLessThan(falling);
    expect(gain?.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(0);
    pitchAt(0);
    expect(gain?.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(0);
    expect(context.sources).toHaveLength(9);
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
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(11));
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
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(11));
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
