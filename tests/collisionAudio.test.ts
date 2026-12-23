import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { CollisionAudio } from '@/features/flight/audio/CollisionAudio';
import { ContextStub } from './helpers/audioStubs';

function fixture() {
  const mix = new FlightAudioMix();
  const audio = new CollisionAudio(mix);
  return { audio, mix, update: (seconds: number) => audio.update({ name: 'Station', seconds }) };
}

beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => vi.unstubAllGlobals());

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
});
