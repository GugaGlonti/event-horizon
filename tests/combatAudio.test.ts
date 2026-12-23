import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { CombatEvent, WeaponSlot } from '@/engine/combat/combatTypes';
import type {
  AudioEffect,
  AudioShip,
  CombatAudioFrame,
} from '@/features/combat/audio/combatAudioTypes';
import { CombatAudio } from '@/features/combat/CombatAudio';
import { EngineAudio } from '@/features/flight/audio/EngineAudio';
import { createEngineSoundInput } from '@/features/flight/audio/EngineSoundModel';
import { ContextStub } from './helpers/audioStubs';

function ship(id: string, distance = 0): AudioShip {
  return {
    id,
    team: id === 'player' ? 'player' : 'hostile',
    position: new Vector3(0, 0, -distance),
    velocity: new Vector3(),
    orientation: new Quaternion(),
    stationary: false,
    health: { destroyed: false },
    controller: { enginePower: 0.6, isBoosting: false },
  };
}
function scene() {
  const player = ship('player');
  const ships = new Map<string, AudioShip>([[player.id, player]]),
    effects: AudioEffect[] = [],
    events: CombatEvent[] = [];
  const frame = { time: 0, player, ships, effects, events } satisfies CombatAudioFrame;
  return { frame, ships, effects, events };
}
function effect(id: number, kind: string, distance = 0, team = 'player'): AudioEffect {
  return { id, kind, team, age: 0, position: new Vector3(0, 0, -distance) };
}
function fire(
  id: number,
  weapon: WeaponSlot = 1,
  shipId = 'player',
  distance = 0,
  time = 0,
): CombatEvent {
  return { id, kind: 'fired', weapon, shipId, time, position: [0, 0, -distance] };
}
beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => vi.unstubAllGlobals());

describe('combat mix and nearby traffic', () => {
  it('shares one context with player engines and keeps the two mute paths independent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) })),
    );
    const mix = new FlightAudioMix(),
      engine = new EngineAudio(undefined, mix),
      combat = new CombatAudio(mix);
    engine.unlock();
    combat.unlock();
    expect(ContextStub.instances).toHaveLength(1);
    const context = ContextStub.instances[0];
    engine.update(createEngineSoundInput(), 0.1, true);
    await vi.waitFor(() => expect(context?.sources).toHaveLength(7));
    const { frame, events } = scene();
    events.push(fire(1));
    combat.update(frame, true);
    const shot = context?.sources.at(-1);
    engine.stop();
    expect(shot?.stop).not.toHaveBeenCalled();
    engine.dispose();
    combat.dispose();
    expect(context?.close).not.toHaveBeenCalled();
    mix.dispose();
    expect(context?.close).toHaveBeenCalledOnce();
  });
  it('plays each cue once, ducks the engine bed, and gives the mix a smooth release', () => {
    const mix = new FlightAudioMix(),
      audio = new CombatAudio(mix);
    const { frame, events } = scene();
    expect(ContextStub.instances).toHaveLength(0);
    audio.unlock();
    events.push(fire(1));
    audio.update(frame, true);
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    expect(context?.sources).toHaveLength(1);
    for (let tick = 0; tick < 5; tick++) mix.update(audio.activity, 1 / 60);
    expect(mix.engine?.gain.setTargetAtTime).toHaveBeenCalledWith(expect.any(Number), 0, 0.025);
    const engineGain = context?.gains[1]?.gain.setTargetAtTime.mock.lastCall?.[0];
    expect(engineGain).toBeLessThan(0.6);
    for (let tick = 0; tick < 120; tick++) mix.update(0, 1 / 60);
    expect(context?.gains[1]?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(0.79);
    audio.dispose();
    expect(context?.close).not.toHaveBeenCalled();
    mix.dispose();
    expect(context?.close).toHaveBeenCalledOnce();
  });

  it('plays the local explosion and reveal through the shared mix while flight audio is paused', () => {
    const mix = new FlightAudioMix();
    const audio = new CombatAudio(mix);
    const { frame } = scene();
    audio.playDestructionCue('explosion');
    expect(ContextStub.instances).toHaveLength(0);
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    context.state = 'suspended';
    audio.playDestructionCue('explosion');
    expect(context.sources).toHaveLength(0);
    context.state = 'running';
    audio.playDestructionCue('explosion');
    audio.playDestructionCue('explosion');
    audio.update(frame, false);
    expect(context.sources).toHaveLength(1);
    const explosion = context.sources[0];
    expect(explosion?.buffer?.duration).toBeCloseTo(1.12);
    expect(explosion?.connect).toHaveBeenCalledWith(mix.weapons);
    expect(explosion?.start).toHaveBeenCalledOnce();
    expect(explosion?.stop).not.toHaveBeenCalled();
    explosion?.onended?.();
    expect(explosion?.disconnect).toHaveBeenCalledOnce();

    audio.playDestructionCue('reveal');
    const reveal = context.sources[1];
    expect(reveal?.buffer?.duration).toBeCloseTo(1.8);
    expect(reveal?.start).toHaveBeenCalledOnce();
    audio.stop();
    expect(reveal?.stop).toHaveBeenCalledOnce();
    expect(reveal?.disconnect).toHaveBeenCalledOnce();
    audio.playDestructionCue('explosion');
    expect(context.sources[2]?.buffer).toBe(explosion?.buffer);
    audio.dispose();
    expect(context.close).not.toHaveBeenCalled();
    mix.dispose();
  });

  it('selects only the nearest three moving enemies and removes culled/destroyed voices', () => {
    const audio = new CombatAudio(),
      { frame, ships } = scene();
    audio.unlock();
    for (const distance of [800, 50, 300, 100, 1300])
      ships.set(`ship-${distance}`, ship(`ship-${distance}`, distance));
    ships.set('practice', { ...ship('practice', 20), stationary: true });
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    expect(context.sources).toHaveLength(3);
    expect(
      context.panners.map((node) => node.positionZ.setTargetAtTime.mock.lastCall?.[0]),
    ).toEqual([-50, -100, -300]);
    ships.clear();
    ships.set(frame.player.id, frame.player);
    audio.update(frame, true);
    context.finishStopped();
    expect(context.sources.every((node) => node.disconnect.mock.calls.length === 1)).toBe(true);
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it('crossfades early fallback engines to decoded recordings exactly once', () => {
    const mix = new FlightAudioMix(),
      audio = new CombatAudio(mix),
      { frame, ships } = scene();
    ships.set('near', ship('near', 80));
    audio.unlock();
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    const buffer = mix.context?.createBuffer(2, 320, 32000);
    if (!buffer || !context) throw new Error('Missing context.');
    audio.update(frame, true, 1 / 60, false, buffer);
    expect(context.sources).toHaveLength(2);
    expect(context.sources[0]?.stop).toHaveBeenCalled();
    expect(context.sources[1]?.buffer).toBe(buffer);
    context.finishStopped();
    audio.update(frame, true, 1 / 60, false, buffer);
    expect(context.sources).toHaveLength(2);
    audio.dispose();
    mix.dispose();
  });

  it('attenuates engines with distance and pans relative to the player heading', () => {
    const audio = new CombatAudio(),
      { frame, ships } = scene();
    const near = ship('near', 60);
    ships.set(near.id, near);
    audio.unlock();
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    const source = context?.sources[0];
    const gain = source?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    const nearGain = gain?.gain.setTargetAtTime.mock.lastCall?.[0];
    ships.set('near', { ...near, position: new Vector3(0, 0, -600) });
    audio.update(frame, true);
    expect(gain?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(nearGain * 0.2);
    (frame.player.orientation as Quaternion).setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    audio.update(frame, true);
    expect(context?.panners[0]?.positionX.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(600);
    audio.stop();
    context?.finishStopped();
    expect(source?.disconnect).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it('does not replay muted, old or pre-unlock shots and stops every voice on pause', () => {
    const audio = new CombatAudio(),
      { frame, events } = scene();
    events.push(fire(1));
    audio.update(frame, true);
    audio.unlock();
    audio.update(frame, true);
    events.push(fire(2));
    audio.update(frame, false);
    audio.update(frame, true);
    frame.time = 0.3;
    events.push(fire(3));
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    expect(context?.sources).toHaveLength(0);
    events.push(fire(4, 2, 'player', 0, 0.3));
    audio.update(frame, true);
    expect(context?.sources).toHaveLength(1);
    audio.stop();
    context?.finishStopped();
    for (const source of context?.sources ?? []) {
      expect(source.onended).toBeNull();
      expect(source.disconnect).toHaveBeenCalledOnce();
    }
    audio.dispose();
  });

  it('plays every confirmed weapon with a centered attack, including the first shot during unlock', () => {
    const mix = new FlightAudioMix();
    const audio = new CombatAudio(mix);
    const { frame, effects, events } = scene();
    mix.unlock();
    const context = ContextStub.instances[0];
    if (!context) throw new Error('Missing context.');
    context.state = 'suspended';
    events.push(fire(1, 1, 'guest', 26));
    audio.update(frame, true, 1 / 60, true, null, 'guest');
    expect(context.sources).toHaveLength(0);
    context.state = 'running';
    frame.time = 0.1;
    events.push(fire(2, 2, 'guest'), fire(3, 3, 'guest'), fire(4, 4, 'guest'));
    effects.push(effect(1, 'railgun-shot'));
    audio.update(frame, true, 1 / 60, true, null, 'guest');
    expect(context.sources).toHaveLength(4);
    for (const [index, duration] of [0.16, 0.56, 0.46, 0.32].entries())
      expect(context.sources[index]?.buffer?.duration).toBeCloseTo(duration, 3);
    expect(context.panners).toHaveLength(0);
    for (const source of context.sources) {
      const gain = source.connect.mock.lastCall?.[0];
      expect(gain?.gain.value).toBeGreaterThan(0.3);
      expect(gain?.connect).toHaveBeenCalledWith(mix.weapons);
    }
    audio.dispose();
    mix.dispose();
  });

  it('bounds weapon voices, prioritizes player hits, and culls inaudible remote events', () => {
    const audio = new CombatAudio(),
      { frame, effects, events } = scene();
    audio.unlock();
    for (let id = 1; id <= 40; id++) events.push(fire(id, 1, 'hostile', 90));
    effects.push(effect(41, 'shield'));
    events.push(fire(42, 1, 'hostile', 5000));
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    const live = context?.sources.filter((source) => source.onended !== null) ?? [];
    expect(live).toHaveLength(10);
    expect(live.some((source) => source.buffer?.duration === 0.22)).toBe(true);
    expect(context?.panners[0]?.positionZ.value).toBe(-90);
    expect(context?.filters.at(-1)?.frequency.value).toBeGreaterThan(3000);
    expect(audio.activity).toBe(1);
    audio.dispose();
    expect(context?.sources.every((source) => source.onended === null)).toBe(true);
  });

  it('plays distant hits, detonations and explosions when engines unlock the shared context', () => {
    const mix = new FlightAudioMix();
    const audio = new CombatAudio(mix);
    const { frame, effects } = scene();
    mix.unlock();
    effects.push(effect(1, 'impact', 240, 'player'));
    audio.update(frame, true);
    expect(audio.activity).toBeLessThan(0.25);
    effects.push(
      { ...effect(2, 'detonation', 40, 'hostile'), age: 0.21 },
      { ...effect(3, 'explosion', 40, 'hostile'), age: 0.21 },
      { ...effect(4, 'impact', 40, 'hostile'), age: 0.31 },
    );
    audio.update(frame, true);
    const context = ContextStub.instances[0];
    expect(context?.sources[1]?.buffer?.duration).toBeCloseTo(0.48);
    expect(context?.sources[2]?.buffer?.duration).toBeCloseTo(1.12);
    audio.update(frame, true);
    expect(context?.sources).toHaveLength(3);
    audio.dispose();
    mix.dispose();
  });

  it('continues gameplay without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    const audio = new CombatAudio(),
      { frame } = scene();
    expect(() => {
      audio.unlock();
      audio.update(frame, true);
      audio.stop();
      audio.dispose();
    }).not.toThrow();
  });
});
