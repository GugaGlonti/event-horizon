import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatEvent, WeaponSlot } from '@/engine/combat/combatTypes';
import { AI_CONFIG, PLAYER_SHIP, PRACTICE_TARGET } from '@/engine/combat/config';
import { Quaternion as EngineRotation, Vector3 as EngineVector } from '@/engine/math/linear';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import type {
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
    projectiles: AudioProjectile[] = [],
    events: CombatEvent[] = [];
  const frame = { time: 0, player, ships, projectiles, events } satisfies CombatAudioFrame;
  return { frame, ships, projectiles, events };
}
function shieldHit(id: number, shipId = 'player'): CombatEvent {
  return {
    id,
    kind: 'damage',
    shipId,
    sourceId: 'hostile',
    time: 0,
    position: [0, 0, 0],
    shields: 5,
    hull: 0,
  };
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
    shield: 560,
    armor: 770,
    collapse: 1410,
    'shield-online': 1960,
    'shield-full': 1490,
    explosion: 4410,
  };
  const audio = new CombatAudio(mix, async (name) => new ArrayBuffer(lengths[name]));
  audio.unlock();
  const context = ContextStub.instances[0];
  if (!context) throw new Error('Missing context.');
  context.decodeAudioData.mockImplementation(async (bytes) => ({
    id: bytes.byteLength,
    duration: bytes.byteLength / 1000,
  }));
  await vi.waitFor(() =>
    expect(context.decodeAudioData).toHaveBeenCalledTimes(Object.keys(lengths).length),
  );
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
            collapse: samples,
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
    await vi.waitFor(() => expect(context?.sources).toHaveLength(9));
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
    const { frame, events } = scene();
    context.state = 'suspended';
    events.push(fire(1, 1, 'guest', 26));
    audio.update(frame, true, 1 / 60, true, null, 'guest');
    expect(context.sources).toHaveLength(0);
    context.state = 'running';
    frame.time = 0.1;
    events.push(fire(2, 2, 'guest'), fire(3, 3, 'guest'), fire(4, 4, 'guest'));
    audio.update(frame, true, 1 / 60, true, null, 'guest');
    expect(context.sources).toHaveLength(4);
    for (const [index, duration] of [0.14, 0.155, 1.23, 0.255].entries())
      expect(context.sources[index]?.buffer?.duration).toBeCloseTo(duration, 3);
    expect(context.panners).toHaveLength(0);
    const perspective = context.sources[0]?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    expect(perspective?.type).toBe('lowpass');
    for (const source of context.sources) {
      const gain = source.connect.mock.lastCall?.[0];
      expect(gain?.gain.value).toBeGreaterThan(0.3);
      expect(gain?.connect).toHaveBeenCalledWith(perspective);
    }
    audio.dispose();
    mix.dispose();
  });

  it('changes perspective mid-charge without retriggering and keeps shield resonance separate', async () => {
    const mix = new FlightAudioMix();
    const { audio, context } = await unlockRecorded(mix);
    const { frame, events } = scene();
    frame.player.weapon = 3;
    frame.player.railgunCharge = 0.1;
    audio.update(frame, true);
    const charge = context.sources[0];
    const filter = charge?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    const hull = filter?.connect.mock.lastCall?.[0];
    const stereo = hull?.connect.mock.calls[0]?.[0];
    const mono = hull?.connect.mock.calls[1]?.[0];
    if (!filter || !hull || !stereo || !mono) throw new Error('Missing local weapon mix.');
    expect(stereo.connect).toHaveBeenCalledWith(mix.weapons);
    expect(mono.connect).toHaveBeenCalledWith(mix.weapons);
    expect(mono.gain.value).toBe(0);

    frame.player.railgunCharge = 0.3;
    context.currentTime = 0.2;
    audio.update(frame, true, 1 / 60, true);
    expect(context.sources).toHaveLength(1);
    expect(charge?.stop).not.toHaveBeenCalled();
    expect(filter.frequency.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(
      filter.frequency.value,
    );
    expect(hull.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(hull.gain.value);
    expect(stereo.gain.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(1);
    expect(mono.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(0);

    frame.player.railgunCharge = 0;
    events.push(fire(1, 3));
    events.push(shieldHit(2));
    audio.update(frame, true, 1 / 60, true);
    expect(context.sources[1]?.connect.mock.lastCall?.[0]?.connect).toHaveBeenCalledWith(filter);
    const canopy = context.sources[2]?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    expect(canopy?.type).toBe('peaking');
    expect(canopy?.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(0);
    expect(canopy?.connect).toHaveBeenCalledWith(mix.weapons);
    audio.update(frame, true);
    expect(context.sources).toHaveLength(3);
    expect(filter.frequency.setTargetAtTime.mock.lastCall?.[0]).toBe(filter.frequency.value);
    expect(mono.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    audio.dispose();
    for (const node of [filter, hull, stereo, mono]) expect(node.disconnect).toHaveBeenCalledOnce();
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
    expect(charge?.connect.mock.lastCall?.[0]?.gain.setTargetAtTime).toHaveBeenCalledWith(
      0.53,
      1,
      0.008,
    );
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
    expect(interrupted?.connect.mock.lastCall?.[0]?.gain.setTargetAtTime).toHaveBeenCalledWith(
      0.53,
      context.currentTime,
      0.004,
    );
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
      { frame, events } = scene();
    audio.unlock();
    for (let id = 1; id <= 40; id++) events.push(fire(id, 1, 'hostile', 90));
    events.push(shieldHit(41));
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
    const { frame, events } = scene();
    mix.unlock();
    const contact = {
      kind: 'impact',
      shipId: 'player',
      sourceId: 'player',
      targetId: null,
      position: [0, 0, -240],
    } as const;
    events.push({ ...contact, id: 1, time: 0 });
    audio.update(frame, true);
    expect(audio.activity).toBeLessThan(0.25);
    frame.time = 0.31;
    events.push(
      { ...contact, id: 2, time: 0.1, missile: true },
      {
        kind: 'destroyed',
        shipId: 'hostile',
        sourceId: 'player',
        position: [0, 0, -40],
        id: 3,
        time: 0.1,
      },
      { ...contact, id: 4, time: 0 },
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

  it('plays only confirmed gun damage, including penetration and a removed enemy', async () => {
    const { audio, context } = await unlockRecorded();
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    const target = world.spawn(
      PRACTICE_TARGET,
      new EngineVector(0, 0, -260),
      new EngineRotation(),
      true,
    );
    if (!target) throw new Error('Missing target');
    const flight = createFlightInput();
    for (let i = 0; i < 120 && !target.health.destroyed; i++) {
      world.step({ flight, fire: true }, 1 / 120);
      audio.update(world, true);
    }
    const sounds = context.sources.map((s) => s.buffer?.id).filter((id) => id !== 140);
    expect(world.ships.has(target.id)).toBe(false);
    expect(world.effects.some((f) => f.kind === 'impact')).toBe(true);
    expect(sounds).toEqual([560, 1410, 770, 770, 770, 770, 4410]);
    expect(context.panners).toHaveLength(sounds.length);
    expect(context.panners[0]?.positionZ.value).toBeCloseTo(-260);
    audio.update(world, true);
    expect(context.panners).toHaveLength(sounds.length);
    audio.dispose();
  });

  it.each([2, 3] as const)('keeps ship contact sparks silent for weapon %i', async (weapon) => {
    const { audio, context } = await unlockRecorded();
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    const target = world.spawn(
      PLAYER_SHIP,
      new EngineVector(0, 0, -260),
      new EngineRotation(),
      true,
    );
    if (!target) throw new Error('Missing target');
    // A weakened screen can stop a missile but the charged rail will break through.
    target.health.shields = 20;
    world.targetId = target.id;
    const flight = createFlightInput();
    for (let i = 0; i < 120; i++) {
      world.step({ flight, fire: weapon === 3 || i === 0, weapon }, 1 / 120);
    }
    audio.update(world, true);
    const cues = context.sources.map((s) => s.buffer?.duration);
    expect(cues).toEqual(weapon === 2 ? [0.48, 0.56] : [1.23, 1.41, 0.77]);
    if (weapon === 3) expect(context.sources[2]?.start).toHaveBeenCalledWith(0.055);
    audio.dispose();
  });

  it('distinguishes exact depletion from armor and coalesces flak on the same target', async () => {
    const { audio, context } = await unlockRecorded();
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    world.damage(world.player, 100);
    for (let pellet = 0; pellet < 10; pellet++) world.damage(world.player, 1);
    audio.update(world, true, 1 / 60, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410, 770]);
    expect(context.panners).toHaveLength(0);
    const filter = context.sources[1]?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    if (!filter) throw new Error('Missing armor perspective');
    audio.update(world, true, 1 / 60, false);
    expect(filter.frequency.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(
      filter.frequency.value,
    );
    world.player.health.step(20);
    world.damage(world.player, 100);
    audio.update(world, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410, 770, 1410]);
    audio.dispose();
  });

  it('plays Dynamo on first restored charge and Tide once at fitted capacity', async () => {
    const { audio, context } = await unlockRecorded();
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    const { health } = world.player;
    audio.update(world, true);
    world.damage(world.player, health.shields);
    audio.update(world, true);
    health.step(health.config.regenerationDelay);
    audio.update(world, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410]);
    health.step(0.1);
    audio.update(world, true);
    health.step(9.8);
    audio.update(world, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410, 1960]);
    health.step(0.2);
    audio.update(world, true);
    audio.update(world, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410, 1960, 1490]);
    expect(context.panners).toHaveLength(0);
    audio.dispose();
  });

  it('retunes a live restart in cockpit, fades on damage and resumes partial recovery silently', async () => {
    const { audio, context } = await unlockRecorded();
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    world.damage(world.player, 100);
    audio.update(world, true);
    world.player.health.step(4.5);
    audio.update(world, true);
    const restart = context.sources.at(-1);
    const shelf = restart?.connect.mock.lastCall?.[0]?.connect.mock.lastCall?.[0];
    const field = shelf?.connect.mock.calls[0]?.[0];
    const relay = shelf?.connect.mock.calls[1]?.[0];
    if (!shelf || !field || !relay) throw new Error('Missing shield recovery mix');
    expect(shelf.type).toBe('highshelf');
    audio.update(world, true, 1 / 60, true);
    expect(shelf.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(shelf.gain.value);
    expect(field.gain.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(field.gain.value);
    expect(relay.gain.setTargetAtTime.mock.lastCall?.[0]).toBeGreaterThan(relay.gain.value);
    expect(restart?.stop).not.toHaveBeenCalled();
    world.damage(world.player, 2);
    audio.update(world, true);
    expect(restart?.stop).toHaveBeenCalledOnce();
    world.player.health.step(13.6);
    audio.update(world, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410, 1960, 560]);
    world.player.health.step(0.2);
    audio.update(world, true);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([1410, 1960, 560, 1490]);
    expect(context.sources.at(-1)?.connect.mock.lastCall?.[0]?.connect).toHaveBeenCalledWith(shelf);
    audio.dispose();
    expect(shelf.disconnect).toHaveBeenCalledOnce();
  });

  it('waits for actual full charge after interrupted partial damage', async () => {
    const { audio, context } = await unlockRecorded();
    const defense = { ...PLAYER_SHIP.defense, shields: 145 };
    const world = new CombatSimulation({ ...PLAYER_SHIP, defense }, AI_CONFIG);
    const flight = createFlightInput();
    const advance = (seconds: number) => {
      for (let tick = 0; tick < seconds * 120; tick++) {
        world.step({ flight, fire: false }, 1 / 120);
        audio.update(world, true, 1 / 120);
      }
    };
    audio.update(world, true);
    world.damage(world.player, 10);
    advance(4.5);
    world.damage(world.player, 3);
    advance(0.6);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([560, 560]);
    advance(4.5);
    expect(world.player.health.shields).toBe(145);
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([560, 560, 1490]);
    world.damage(world.player, 5);
    audio.update(world, true);
    expect(context.sources[2]?.stop).toHaveBeenCalledOnce();
    audio.dispose();
  });

  it('does not announce spawn, restored, muted, disabled or landed shield snapshots', async () => {
    const { audio, context } = await unlockRecorded();
    const { frame } = scene();
    const { health, controller } = frame.player;
    const sample = (value: number, enabled = true, id = 'guest') => {
      health.shields = value;
      audio.update(frame, enabled, 1 / 60, false, null, id);
    };
    sample(100);
    sample(0);
    sample(100);
    sample(30);
    frame.player.config = { ...PLAYER_SHIP, defense: { ...PLAYER_SHIP.defense, shields: 80 } };
    sample(80);
    frame.player.config = PLAYER_SHIP;
    sample(30);
    sample(100, false);
    sample(100);
    sample(0);
    sample(1, true, 'new-pilot');
    sample(12);
    audio.resetEvents();
    sample(100);
    sample(0);
    controller.shieldsEnabled = false;
    sample(0);
    controller.shieldsEnabled = true;
    sample(10);
    controller.surface.phase = 'landed';
    sample(100);
    controller.surface.phase = 'flying';
    sample(10);
    health.destroyed = true;
    sample(0);
    health.destroyed = false;
    sample(100);
    expect(context.sources).toHaveLength(0);
    audio.dispose();
  });

  it('uses the network recipient id and consumes muted damage without replay', async () => {
    const { audio, context } = await unlockRecorded();
    const { frame, events } = scene();
    events.push(shieldHit(1, 'guest'));
    audio.update(frame, false, 1 / 60, false, null, 'guest');
    events.push(shieldHit(2, 'guest'), {
      kind: 'damage',
      id: 3,
      time: 0,
      position: [85, 0, -100],
      shipId: 'other',
      sourceId: 'guest',
      shields: 0,
      hull: 8,
    });
    audio.update(frame, true, 1 / 60, false, null, 'guest');
    expect(context.sources.map((s) => s.buffer?.id)).toEqual([560, 770]);
    expect(context.panners).toHaveLength(1);
    expect(context.panners[0]?.positionX.value).toBe(85);
    audio.dispose();
  });

  it('keeps the reveal audible over the reactor tail and clears both on stop', async () => {
    const { audio, context } = await unlockRecorded();
    audio.playDestructionCue('explosion');
    audio.playDestructionCue('explosion');
    audio.playDestructionCue('reveal');
    expect(context.sources.map((s) => s.buffer?.duration)).toEqual([4.41, 1.8]);
    audio.stop();
    for (const source of context.sources) expect(source.disconnect).toHaveBeenCalledOnce();
    audio.dispose();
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
