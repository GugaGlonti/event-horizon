import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { CombatEvent, WeaponSlot } from '@/engine/combat/combatTypes';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { Vector3 as EngineVector } from '@/engine/math/linear';
import type {
  AudioEffect,
  AudioProjectile,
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
  const player = {
    ...ship('player'),
    health: { destroyed: false, shields: PLAYER_SHIP.defense.shields },
    controller: {
      enginePower: 0.6,
      isBoosting: false,
      shieldsEnabled: true,
      surface: { phase: 'flying' },
    },
    weapon: 1 as WeaponSlot,
    railgunCharge: 0,
    config: PLAYER_SHIP,
  };
  const ships = new Map<string, AudioShip>([[player.id, player]]),
    effects: AudioEffect[] = [],
    projectiles: AudioProjectile[] = [],
    events: CombatEvent[] = [];
  const frame = { time: 0, player, ships, projectiles, effects, events } satisfies CombatAudioFrame;
  return { frame, ships, projectiles, effects, events };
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
async function unlockRecorded(mix?: FlightAudioMix) {
  const lengths = {
    shot: 140,
    'missile-launch': 155,
    'missile-flight': 300,
    'railgun-charge': 800,
    'railgun-shot': 1230,
    'flak-shot': 255,
  };
  const audio = new CombatAudio(mix, async (name) => new ArrayBuffer(lengths[name]));
  audio.unlock();
  const context = ContextStub.instances[0];
  if (!context) throw new Error('Missing context.');
  context.decodeAudioData.mockImplementation(async (bytes) => ({
    id: bytes.byteLength,
    duration: bytes.byteLength / 1000,
  }));
  await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(6));
  return { audio, context };
}
beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => vi.unstubAllGlobals());

describe('combat mix and nearby traffic', () => {
  it('prepares impacts once after unlock and ignores a retired worker after reconnect', () => {
    const workers: CueWorker[] = [];
    class CueWorker {
      postMessage = vi.fn();
      terminate = vi.fn();
      onmessage?: (event: { data: Record<string, Float32Array> }) => void;
      constructor() {
        workers.push(this);
      }
      complete(length: number) {
        const samples = new Float32Array(length);
        this.onmessage?.({
          data: {
            explosion: samples,
            reveal: samples,
            shield: samples,
            impact: samples,
            detonation: samples,
          },
        });
      }
    }
    vi.stubGlobal('Worker', CueWorker);
    const audio = new CombatAudio();
    const { frame } = scene();
    audio.update(frame, true);
    expect(workers).toHaveLength(0);
    audio.unlock();
    audio.update(frame, false);
    expect(workers).toHaveLength(0);
    audio.update(frame, true);
    audio.update(frame, true);
    expect(workers).toHaveLength(1);
    expect(workers[0]?.postMessage).toHaveBeenCalledWith(8000);
    const mix = new FlightAudioMix();
    audio.connect(mix);
    expect(workers[0]?.terminate).toHaveBeenCalledOnce();
    audio.unlock();
    audio.update(frame, true);
    workers[0]?.complete(800);
    workers[1]?.complete(4000);
    expect(workers[1]?.terminate).toHaveBeenCalledOnce();
    const context = ContextStub.instances.at(-1);
    expect(context?.sources).toHaveLength(0);
    audio.playDestructionCue('reveal');
    expect(context?.sources[0]?.buffer?.duration).toBe(0.5);
    audio.dispose();
    mix.dispose();
  });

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

  it('plays every confirmed recorded attack centered, including the first shot during unlock', async () => {
    const mix = new FlightAudioMix();
    const { audio, context } = await unlockRecorded(mix);
    const { frame, effects, events } = scene();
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
    for (const [index, duration] of [0.14, 0.155, 1.23, 0.255].entries())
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

  it('starts the railgun at the live charge offset and ends the buildup on discharge or release', async () => {
    const { audio, context } = await unlockRecorded();
    const { frame, events } = scene();
    frame.player.weapon = 3;
    frame.player.railgunCharge = 0.2;
    context.currentTime = 1;
    audio.update(frame, true);
    const charge = context.sources[0];
    expect(charge?.start).toHaveBeenCalledWith(1, 0.2);
    expect(charge?.playbackRate.value).toBe(1);

    frame.player.railgunCharge = 0.5;
    context.currentTime = 1.3;
    audio.update(frame, true);
    expect(context.sources).toHaveLength(1);

    context.currentTime = 1.5;
    frame.player.railgunCharge = 0.54;
    audio.update(frame, true);
    const resynced = context.sources[1];
    expect(charge?.stop).toHaveBeenCalledOnce();
    expect(resynced?.start).toHaveBeenCalledWith(1.5, 0.54);

    frame.player.railgunCharge = 0;
    frame.time = 0.8;
    events.push(fire(1, 3, 'player', 0, 0.8));
    audio.update(frame, true);
    expect(resynced?.stop).toHaveBeenCalledOnce();
    expect(context.sources[2]?.buffer?.duration).toBeCloseTo(1.23);

    frame.player.railgunCharge = 0.05;
    audio.update(frame, true);
    const interrupted = context.sources[3];
    audio.update(frame, true, 1 / 60, false, null, 'player', false);
    expect(interrupted?.stop).toHaveBeenCalledOnce();
    expect(context.sources).toHaveLength(4);
    audio.dispose();
  });

  it('pans and attenuates the live missile across snapshots, then stops the scream at impact', async () => {
    const { audio, context } = await unlockRecorded();
    const { frame, projectiles, events } = scene();
    const missile = {
      id: 8,
      kind: 'missile',
      position: new EngineVector(0, 0, -12),
      velocity: new EngineVector(0, 0, -320),
    } satisfies AudioProjectile;
    events.push(fire(1, 2));
    projectiles.push(missile);
    audio.update(frame, true);
    const [attack, scream] = context.sources;
    const gain = scream?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    const nearGain = gain?.gain.setTargetAtTime.mock.lastCall?.[0] ?? 0;
    expect(attack?.loop).toBe(false);
    expect(scream?.loop).toBe(true);
    expect(scream?.start).toHaveBeenCalledOnce();
    expect(nearGain).toBeGreaterThan(0.5);
    projectiles[0] = { ...missile, position: new EngineVector(180, 0, -640) };
    audio.update(frame, true);
    expect(context.sources).toHaveLength(2);
    expect(context.panners[0]?.positionX.setTargetAtTime.mock.lastCall?.[0]).toBe(180);
    expect(scream?.playbackRate.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(1);
    expect(gain?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(nearGain * 0.2);
    projectiles.length = 0;
    audio.update(frame, true);
    expect(scream?.stop).toHaveBeenCalledOnce();
    context.finishStopped();
    expect(scream?.disconnect).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it('tracks only the three nearest missiles and stops their loops on mute', async () => {
    const { audio, context } = await unlockRecorded();
    const { frame, projectiles } = scene();
    for (const distance of [21, 350, 60, 2000, 110, 30]) {
      projectiles.push({
        id: distance,
        kind: 'missile',
        position: new EngineVector(0, 0, -distance),
        velocity: new EngineVector(0, 0, -320),
      });
    }
    audio.update(frame, true);
    expect(context.panners.map((node) => node.positionZ.value)).toEqual([-21, -30, -60]);
    audio.update(frame, false);
    context.finishStopped();
    expect(context.sources).toHaveLength(3);
    expect(context.sources.every((source) => source.onended === null)).toBe(true);
    audio.dispose();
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
