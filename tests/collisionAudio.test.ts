import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { FlightAlertAudio } from '@/features/flight/audio/FlightAlertAudio';
import { ContextStub } from './helpers/audioStubs';

function fixture() {
  const mix = new FlightAudioMix();
  const audio = new FlightAlertAudio(mix);
  return { audio, mix, update: (seconds: number) => audio.update({ name: 'Station', seconds }) };
}

function pulseStarts(samples: Float32Array, sampleRate: number) {
  const starts: number[] = [];
  let lastActiveSample = -Infinity;
  samples.forEach((sample, index) => {
    if (Math.abs(sample) < 0.02) return;
    if (index - lastActiveSample > sampleRate * 0.015) starts.push(index / sampleRate);
    lastActiveSample = index;
  });
  return starts;
}

function firstPulseCycles(samples: Float32Array, sampleRate: number) {
  let cycles = 0;
  const start = Math.round(sampleRate * 0.015);
  const end = Math.round(sampleRate * 0.065);
  for (let index = start; index < end; index++) {
    if ((samples[index - 1] ?? 0) <= 0 && (samples[index] ?? 0) > 0) cycles++;
  }
  return cycles;
}

beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => vi.unstubAllGlobals());

describe('fuel audio', () => {
  it('plays two pulses once per shortfall and yields to collision cues', () => {
    const { audio, mix, update } = fixture();
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    const buffers = vi.spyOn(context, 'createBuffer');
    audio.update(null, true);
    audio.update(null, true);
    expect(context.sources).toHaveLength(1);
    const fuel = context.sources[0];
    expect(fuel?.loop).toBe(false);
    expect(fuel?.connect).toHaveBeenCalledWith(mix.alerts);
    const samples = buffers.mock.results[0]?.value.getChannelData(0);
    expect(pulseStarts(samples, context.sampleRate)).toHaveLength(2);
    audio.update({ name: 'Station', seconds: 6 }, true);
    expect(fuel?.stop).toHaveBeenCalledOnce();
    expect(context.sources).toHaveLength(2);
    audio.update(null, true);
    expect(context.sources).toHaveLength(2);
    audio.update(null, false);
    audio.update(null, true);
    expect(context.sources[2]?.buffer).toBe(fuel?.buffer);
    update(2);
    expect(context.sources[2]?.stop).toHaveBeenCalledOnce();
    expect(context.sources[3]?.loop).toBe(true);
    audio.dispose();
    mix.dispose();
  });

  it('does not replay a missed fuel warning on unmute or after a collision alert', () => {
    const { audio, mix } = fixture();
    mix.unlock();
    const context = ContextStub.instances[0];
    audio.update(null, true, false);
    audio.update(null, true);
    expect(context?.sources).toHaveLength(0);
    audio.update(null, false);
    audio.update({ name: 'Station', seconds: 2 }, true);
    audio.update(null, true);
    expect(context?.sources).toHaveLength(1);
    expect(context?.sources[0]?.stop).toHaveBeenCalledOnce();
    audio.dispose();
    mix.dispose();
  });
});

describe('collision audio', () => {
  it('uses the gesture-unlocked mix and plays one centered caution chime per encounter', () => {
    const { audio, mix, update } = fixture();
    update(7);
    expect(ContextStub.instances).toHaveLength(0);
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    context.state = 'suspended';
    update(7);
    expect(context.sources).toHaveLength(0);
    context.state = 'running';
    update(7);
    const caution = context.sources[0];
    expect(caution?.connect).toHaveBeenCalledWith(mix.alerts);
    expect(caution?.loop).toBe(false);
    expect(caution?.start).toHaveBeenCalledOnce();
    expect(audio.activity).toBeGreaterThan(0);
    caution?.onended?.();
    update(6);
    update(5);
    expect(context.sources).toHaveLength(1);
    expect(caution?.disconnect).toHaveBeenCalledOnce();
    expect(audio.activity).toBe(0);

    audio.update(null);
    update(8);
    expect(context.sources).toHaveLength(2);
    expect(context.sources[1]?.buffer).toBe(caution?.buffer);
    audio.dispose();
    expect(context.sources[1]?.stop).toHaveBeenCalledOnce();
    expect(context.close).not.toHaveBeenCalled();
    mix.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it('consumes muted and paused cautions while keeping a live alarm available', () => {
    const { audio, mix, update } = fixture();
    mix.unlock();
    const context = ContextStub.instances[0];
    audio.update({ name: 'Rime', seconds: 5 }, false, false);
    update(4);
    expect(context?.sources).toHaveLength(0);
    audio.update(null);
    update(6);
    audio.stop();
    update(5);
    expect(context?.sources).toHaveLength(1);
    update(2);
    expect(context?.sources[1]?.loop).toBe(true);
    mix.duckAlerts(true);
    expect(mix.alerts?.gain.setTargetAtTime).toHaveBeenCalledWith(0.27, 0, 0.035);
    mix.duckAlerts(false);
    expect(mix.alerts?.gain.setTargetAtTime).toHaveBeenCalledWith(0.9, 0, 0.035);
    expect(context?.sources[1]?.start).toHaveBeenCalledOnce();
    audio.dispose();
    mix.dispose();
  });

  it('replaces caution with a single looping warning and stops cleanly when danger falls', () => {
    const { audio, mix, update } = fixture();
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    update(6);
    update(3);
    const [caution, imminent] = context.sources;
    expect(caution?.stop).toHaveBeenCalledOnce();
    expect(imminent?.loop).toBe(true);
    expect(imminent?.start).toHaveBeenCalledOnce();
    expect(imminent?.buffer?.duration).toBeGreaterThan(caution?.buffer?.duration ?? 0);
    update(2);
    update(1);
    expect(context.sources).toHaveLength(2);
    expect(audio.activity).toBe(1);
    update(4);
    expect(imminent?.stop).toHaveBeenCalledOnce();
    expect(imminent?.disconnect).toHaveBeenCalledOnce();
    expect(context.sources).toHaveLength(2);
    expect(audio.activity).toBe(0);
    update(1);
    expect(context.sources[2]?.buffer).toBe(imminent?.buffer);
    audio.update(null);
    expect(context.sources[2]?.stop).toHaveBeenCalledOnce();
    audio.dispose();
    mix.dispose();
  });

  it('switches to the faster brace alarm and back to imminent when a route opens', () => {
    const { audio, mix, update } = fixture();
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    update(2);
    audio.update({ name: 'Station', seconds: 1.8, critical: true });
    audio.update({ name: 'Station', seconds: 1.5, critical: true });
    const [imminent, brace] = context.sources;
    expect(context.sources).toHaveLength(2);
    expect(imminent?.stop).toHaveBeenCalledOnce();
    expect(brace?.loop).toBe(true);
    expect(brace?.connect).toHaveBeenCalledWith(mix.alerts);
    expect(brace?.start).toHaveBeenCalledOnce();
    expect(brace?.buffer?.duration).toBeLessThan(imminent?.buffer?.duration ?? 0);
    expect(audio.activity).toBe(1);

    update(1.4);
    expect(brace?.stop).toHaveBeenCalledOnce();
    expect(context.sources[2]?.buffer).toBe(imminent?.buffer);
    audio.update(null);
    expect(context.sources[2]?.stop).toHaveBeenCalledOnce();
    expect(audio.activity).toBe(0);
    audio.dispose();
    mix.dispose();
  });

  it('raises the chime pitch across all three levels and tightens the three-pulse pattern for brace', () => {
    const { audio, mix, update } = fixture();
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context');
    const buffers = vi.spyOn(context, 'createBuffer');
    update(6);
    update(2);
    audio.update({ name: 'Station', seconds: 1.8, critical: true });

    const [caution, imminent, brace] = buffers.mock.results.map(({ value }) =>
      value.getChannelData(0),
    );
    if (!caution || !imminent || !brace) throw new Error('Missing chime samples');
    const rate = context.sampleRate;
    const imminentPulses = pulseStarts(imminent, rate);
    const bracePulses = pulseStarts(brace, rate);
    expect(pulseStarts(caution, rate)).toHaveLength(1);
    expect(imminentPulses).toHaveLength(3);
    expect(bracePulses).toHaveLength(3);
    expect(bracePulses.at(-1)).toBeLessThan(imminentPulses.at(-1) ?? 0);
    expect(firstPulseCycles(imminent, rate)).toBeGreaterThan(firstPulseCycles(caution, rate));
    expect(firstPulseCycles(brace, rate)).toBeGreaterThan(firstPulseCycles(imminent, rate));
    expect(Math.max(...brace.map(Math.abs))).toBeGreaterThan(Math.max(...imminent.map(Math.abs)));
    audio.dispose();
    mix.dispose();
  });
});
