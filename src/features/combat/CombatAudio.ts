import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { WeaponSlot } from '@/engine/combat/combatTypes';
import { Vector3 } from '@/engine/math/linear';
import type {
  AudioProjectile,
  AudioShip,
  CombatAudioFrame,
} from '@/features/combat/audio/combatAudioTypes';
import { renderDestructionCue } from '@/features/combat/audio/destructionCue';
import { SpatialAudioProjection } from '@/features/combat/audio/SpatialAudioProjection';
import {
  type WeaponRecordingLoader,
  WeaponRecordings,
} from '@/features/combat/audio/weaponRecordings';
import {
  renderTrafficTexture,
  renderWeaponTimbre,
  type WeaponTimbre,
} from '@/features/combat/audio/weaponTimbres';
import type { ImpactCues } from './audio/combatCueWorker';

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: PannerNode | null;
  filter: BiquadFilterNode | null;
  priority: number;
  releasing: boolean;
}
interface ChargeVoice {
  voice: Voice;
  startTime: number;
  startCharge: number;
  charge: number;
}

const levels: Record<WeaponTimbre, number> = {
  shot: 0.34,
  'missile-launch': 0.45,
  'railgun-shot': 0.62,
  'flak-shot': 0.46,
  shield: 0.43,
  impact: 0.48,
  detonation: 0.5,
  explosion: 0.58,
};
const firingTimbres = {
  1: 'shot',
  2: 'missile-launch',
  3: 'railgun-shot',
  4: 'flak-shot',
} as const satisfies Record<WeaponSlot, WeaponTimbre>;

const CUE_MAX_AGE = 0.25;
const MISSILE_AUDIO_RANGE = 1900;
const MAX_MISSILE_VOICES = 3;

function hashId(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++)
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  return hash >>> 0;
}

/** Bounded spatial weapons/traffic; composition supplies one shared normal-flight mix. */
export class CombatAudio {
  private mix: FlightAudioMix;
  private ownsMix: boolean;
  private readonly projection = new SpatialAudioProjection();
  private readonly firingPosition = new Vector3();
  private readonly recordings: WeaponRecordings;
  private readonly buffers = new Map<WeaponTimbre, AudioBuffer>();
  private fallback: AudioBuffer | null = null;
  private destructionBuffer: AudioBuffer | null = null;
  private cueWorker: Worker | null = null;
  private preparationStarted = false;
  private destructionVoice: AudioBufferSourceNode | null = null;
  private readonly voices = new Map<AudioBufferSourceNode, Voice>();
  private readonly enemies = new Map<string, Voice>();
  private readonly candidates: AudioShip[] = [];
  private readonly missiles = new Map<number, Voice>();
  private readonly missileCandidates: AudioProjectile[] = [];
  private charge: ChargeVoice | null = null;
  private shieldPilot: string | null = null;
  private shieldCapacity = 0;
  private lastShields = 0;
  // Single-frame announcements share the event cursor and charge transitions with the effects.
  recoveryCue: 'online' | 'restored' | null = null;
  neutralized = false;
  private frame: CombatAudioFrame | null = null;
  private cursor = 0;
  private fireCursor = 0;
  activity = 0;

  constructor(mix?: FlightAudioMix, loader?: WeaponRecordingLoader) {
    this.mix = mix ?? new FlightAudioMix();
    this.ownsMix = !mix;
    this.recordings = new WeaponRecordings(loader);
  }
  connect(mix: FlightAudioMix) {
    this.dispose();
    this.mix = mix;
    this.ownsMix = false;
  }
  unlock() {
    this.mix.unlock();
    if (this.mix.context) this.recordings.decode(this.mix.context);
  }
  prepare() {
    this.recordings.prepare();
  }
  private prepareImpacts(context: AudioContext) {
    this.preparationStarted = true;
    if (typeof Worker === 'undefined') return;
    // The usual synchronous path remains available for an immediate hit,
    // or when a browser cannot start a worker. Never postpone a sound.
    try {
      const worker = new Worker(new URL('./audio/combatCueWorker.ts', import.meta.url), {
        type: 'module',
      });
      this.cueWorker = worker;
      const finish = () => {
        if (this.cueWorker !== worker) return;
        this.cueWorker = null;
        worker.terminate();
      };
      worker.onerror = worker.onmessageerror = finish;
      worker.onmessage = ({ data }: MessageEvent<ImpactCues>) => {
        if (this.cueWorker !== worker) return;
        finish();
        if (this.mix.context !== context || context.state === 'closed') return;
        try {
          this.destructionBuffer ??= this.buffer(() => data.reveal);
          for (const kind of ['explosion', 'detonation', 'shield', 'impact'] as const) {
            if (!this.buffers.has(kind))
              this.buffers.set(
                kind,
                this.buffer(() => data[kind]),
              );
          }
        } catch {
          // A failed allocation can be retried on first use.
        }
      };
      worker.postMessage(Math.min(32000, context.sampleRate));
    } catch {
      this.cueWorker?.terminate();
      this.cueWorker = null;
    }
  }
  private buffer(render: (sampleRate: number) => Float32Array) {
    const context = this.mix.context;
    if (!context) throw new Error('No audio context.');
    const sampleRate = Math.min(32000, context.sampleRate);
    const samples = render(sampleRate);
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);
    return buffer;
  }
  private weaponBuffer(kind: WeaponTimbre) {
    const recorded = this.recordings.get(kind);
    if (recorded) return recorded;
    const cached = this.buffers.get(kind);
    if (cached) return cached;
    const buffer = this.buffer((sampleRate) => renderWeaponTimbre(kind, sampleRate));
    this.buffers.set(kind, buffer);
    return buffer;
  }
  playDestructionCue(kind: 'explosion' | 'reveal') {
    const context = this.mix.context;
    const output = this.mix.weapons;
    if (context?.state !== 'running' || !output || this.destructionVoice) return;
    try {
      let buffer: AudioBuffer;
      if (kind === 'explosion') buffer = this.weaponBuffer('explosion');
      else {
        this.destructionBuffer ??= this.buffer(renderDestructionCue);
        buffer = this.destructionBuffer;
      }
      const source = context.createBufferSource();
      this.destructionVoice = source;
      source.buffer = buffer;
      source.onended = () => {
        source.disconnect();
        this.destructionVoice = null;
      };
      source.connect(output);
      source.start();
    } catch {
      this.stopDestructionCue();
    }
  }
  private stopDestructionCue() {
    const source = this.destructionVoice;
    if (!source) return;
    this.destructionVoice = null;
    source.onended = null;
    source.disconnect();
    try {
      source.stop();
    } catch {
      // Starting the voice can fail when the audio context becomes unavailable.
    }
  }
  private disconnect(voice: Voice) {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
    voice.panner?.disconnect();
    voice.filter?.disconnect();
    this.voices.delete(voice.source);
    for (const [id, enemy] of this.enemies) if (enemy === voice) this.enemies.delete(id);
    for (const [id, missile] of this.missiles) if (missile === voice) this.missiles.delete(id);
  }
  private release(voice: Voice, immediate = false) {
    if (!this.voices.has(voice.source) || (voice.releasing && !immediate)) return;
    voice.releasing = true;
    const time = this.mix.context?.currentTime ?? 0;
    try {
      voice.gain.gain.cancelScheduledValues(time);
      voice.gain.gain.setTargetAtTime(0, time, 0.018);
      voice.source.stop(immediate ? time : time + 0.08);
    } catch {
      this.disconnect(voice);
      return;
    }
    if (immediate) this.disconnect(voice);
  }
  private createVoice(buffer: AudioBuffer, traffic: boolean, priority: number, centered = false) {
    const context = this.mix.context,
      output = traffic ? this.mix.traffic : this.mix.weapons;
    if (!context || !output) return null;
    if (this.voices.size >= 24) {
      const oldest = this.voices.values().next().value;
      if (oldest) this.release(oldest, true);
    }
    const source = context.createBufferSource(),
      gain = context.createGain();
    const panner = centered ? null : context.createPanner();
    const filter = centered ? null : context.createBiquadFilter();
    source.buffer = buffer;
    source.loop = traffic;
    gain.gain.value = 0;
    if (panner && filter) {
      panner.panningModel = 'HRTF';
      panner.rolloffFactor = 0;
      filter.type = 'lowpass';
      filter.Q.value = 0.5;
      source.connect(filter).connect(gain).connect(panner).connect(output);
    } else source.connect(gain).connect(output);
    const voice = { source, gain, panner, filter, priority, releasing: false };
    this.voices.set(source, voice);
    source.onended = () => this.disconnect(voice);
    return voice;
  }
  private position(voice: Voice, cabin: boolean, immediate = !voice.source.loop) {
    const { panner, filter } = voice;
    if (!panner || !filter) return;
    const { position, cutoff } = this.projection;
    const frequency = cutoff * (cabin ? 0.74 : 1);
    if (immediate) {
      panner.positionX.value = position.x;
      panner.positionY.value = position.y;
      panner.positionZ.value = position.z;
      filter.frequency.value = frequency;
      return;
    }
    const time = this.mix.context?.currentTime ?? 0;
    panner.positionX.setTargetAtTime(position.x, time, 0.045);
    panner.positionY.setTargetAtTime(position.y, time, 0.045);
    panner.positionZ.setTargetAtTime(position.z, time, 0.045);
    filter.frequency.setTargetAtTime(frequency, time, 0.08);
  }
  private weaponVoice(
    buffer: AudioBuffer,
    priority: number,
    centered: boolean,
    replaceEqualPriority = true,
  ) {
    let effectCount = 0;
    let weakest: Voice | null = null;
    for (const voice of this.voices.values()) {
      if (voice.priority === 0) continue;
      effectCount++;
      if (!weakest || voice.priority < weakest.priority) weakest = voice;
    }
    if (effectCount >= 10) {
      if (!weakest || weakest.priority > priority) return null;
      if (!replaceEqualPriority && weakest.priority === priority) return null;
      this.release(weakest, true);
    }
    return this.createVoice(buffer, false, priority, centered);
  }
  private playCue(
    player: AudioShip,
    kind: WeaponTimbre,
    position: Readonly<Vector3>,
    id: number,
    cabin: boolean,
    centered: boolean,
  ) {
    if (!centered) {
      this.projection.project(
        position,
        player.velocity,
        player.position,
        player.velocity,
        player.orientation,
        kind === 'explosion' ? 2200 : 1600,
      );
      if (this.projection.level < 0.008) return;
    }
    const ownHit = centered && (kind === 'shield' || kind === 'impact');
    const priority = ownHit || kind === 'explosion' ? 3 : centered ? 2 : 1;
    const voice = this.weaponVoice(this.weaponBuffer(kind), priority, centered);
    if (!voice) return;
    this.position(voice, cabin);
    voice.gain.gain.value = levels[kind] * (centered ? 1 : this.projection.level * 0.72);
    voice.source.playbackRate.value = 0.94 + ((Math.imul(id, 0x9e3779b9) >>> 0) % 13) * 0.01;
    voice.source.start();
    this.activity = Math.max(
      this.activity,
      ownHit ? 1 : centered ? 0.8 : this.projection.level * 0.5,
    );
  }
  private updateShieldRecovery(player: CombatAudioFrame['player'], playerId: string, hit: boolean) {
    const { health, controller } = player;
    const capacity = player.config.defense.shields;
    const shields = health.shields;
    const active =
      !health.destroyed &&
      controller.shieldsEnabled &&
      controller.surface.phase !== 'landed' &&
      capacity > 0;
    const continuous = active && this.shieldPilot === playerId && this.shieldCapacity === capacity;
    const previous = this.lastShields;
    this.shieldPilot = active ? playerId : null;
    this.shieldCapacity = capacity;
    this.lastShields = shields;

    if (!continuous || hit || shields < previous) return;
    // Both solo flight and multiplayer expose the pilot's actual charge. A direct
    // empty-to-full restore is a reset, not a pair of regeneration transitions.
    if (shields <= previous || (previous === 0 && shields >= capacity)) return;
    const online = previous === 0;
    if (!online && (previous >= capacity || shields < capacity)) return;
    this.recoveryCue = online ? 'online' : 'restored';
  }
  private updateRailgunCharge(player: CombatAudioFrame['player'], held: boolean) {
    const context = this.mix.context;
    const buffer = this.recordings.get('railgun-charge');
    const duration = player.config.railgun.chargeTime;
    const elapsed = player.railgunCharge;
    const current = this.charge;
    if (
      !context ||
      !buffer ||
      !held ||
      player.health.destroyed ||
      player.weapon !== 3 ||
      elapsed <= 0 ||
      elapsed >= duration
    ) {
      if (current) this.release(current.voice);
      this.charge = null;
      return;
    }
    const now = context.currentTime;
    // Let Web Audio bridge snapshot/frame gaps. Re-seek if the live charge clock falls behind.
    if (
      current &&
      !current.voice.releasing &&
      elapsed >= current.charge &&
      Math.abs(current.startCharge + now - current.startTime - elapsed) < 0.07
    ) {
      current.charge = elapsed;
      return;
    }
    if (current) this.release(current.voice);
    this.charge = null;
    const voice = this.weaponVoice(buffer, 2, true);
    if (!voice) return;
    voice.gain.gain.setTargetAtTime(0.53, now, 0.008);
    voice.source.playbackRate.value = buffer.duration / duration;
    voice.source.start(now, (elapsed / duration) * buffer.duration);
    this.charge = { voice, startTime: now, startCharge: elapsed, charge: elapsed };
  }

  private updateMissiles(frame: CombatAudioFrame, cabin: boolean, time: number) {
    const buffer = this.recordings.get('missile-flight');
    if (!buffer) return;
    const { player } = frame;
    const candidates = this.missileCandidates;
    candidates.length = 0;
    for (const shot of frame.projectiles) {
      if (shot.kind !== 'missile') continue;
      const distance = shot.position.distanceToSquared(player.position);
      if (distance >= MISSILE_AUDIO_RANGE ** 2) continue;
      let index = 0;
      for (const candidate of candidates) {
        if (distance < candidate.position.distanceToSquared(player.position)) break;
        index++;
      }
      if (index >= MAX_MISSILE_VOICES) continue;
      candidates.splice(index, 0, shot);
      candidates.length = Math.min(candidates.length, MAX_MISSILE_VOICES);
    }
    for (const [id, voice] of this.missiles) {
      if (candidates.some((shot) => shot.id === id)) continue;
      this.release(voice);
      this.missiles.delete(id);
    }
    for (const shot of candidates) {
      this.projection.project(
        shot.position,
        shot.velocity,
        player.position,
        player.velocity,
        player.orientation,
        MISSILE_AUDIO_RANGE,
      );
      let voice = this.missiles.get(shot.id);
      if (!voice) {
        voice = this.weaponVoice(buffer, 1, false, false) ?? undefined;
        if (!voice) continue;
        this.missiles.set(shot.id, voice);
        voice.source.loop = true;
        this.position(voice, cabin, true);
        voice.source.start(0, ((shot.id % 17) / 17) * buffer.duration);
      }
      this.position(voice, cabin);
      voice.gain.gain.setTargetAtTime(this.projection.level * 0.59, time, 0.055);
      voice.source.playbackRate.setTargetAtTime(this.projection.pitch, time, 0.08);
    }
  }
  private updateEnemies(frame: CombatAudioFrame, cabin: boolean, engine: AudioBuffer | null) {
    this.candidates.length = 0;
    for (const ship of frame.ships.values()) {
      if (ship === frame.player || ship.stationary || ship.health.destroyed) continue;
      const distance = ship.position.distanceToSquared(frame.player.position);
      if (distance >= 1100 ** 2) continue;
      const score = distance * (this.enemies.has(ship.id) ? 0.85 : 1);
      let index = 0;
      while (index < this.candidates.length) {
        const other = this.candidates[index];
        if (
          !other ||
          score <
            other.position.distanceToSquared(frame.player.position) *
              (this.enemies.has(other.id) ? 0.85 : 1)
        )
          break;
        index++;
      }
      if (index < 3) {
        this.candidates.splice(index, 0, ship);
        this.candidates.length = Math.min(3, this.candidates.length);
      }
    }
    for (const [id, voice] of this.enemies) {
      if (!this.candidates.some((ship) => ship.id === id)) {
        this.release(voice);
        this.enemies.delete(id);
      }
    }
    for (const ship of this.candidates) {
      let voice = this.enemies.get(ship.id);
      if (voice && engine && voice.source.buffer !== engine) {
        this.release(voice);
        this.enemies.delete(ship.id);
        voice = undefined;
      }
      if (!voice) {
        let buffer = engine;
        if (!buffer) {
          this.fallback ??= this.buffer(renderTrafficTexture);
          buffer = this.fallback;
        }
        const created = this.createVoice(buffer, true, 0);
        if (!created) continue;
        voice = created;
        this.enemies.set(ship.id, voice);
        voice.source.start(0, ((hashId(ship.id) % 100) / 100) * buffer.duration);
      }
      this.projection.project(
        ship.position,
        ship.velocity,
        frame.player.position,
        frame.player.velocity,
        frame.player.orientation,
        1100,
      );
      this.position(voice, cabin);
      const time = this.mix.context?.currentTime ?? 0;
      const load =
        0.08 + ship.controller.enginePower * 0.17 + (ship.controller.isBoosting ? 0.04 : 0);
      voice.gain.gain.setTargetAtTime(this.projection.level * load, time, 0.09);
      voice.source.playbackRate.setTargetAtTime(
        (0.72 + ship.controller.enginePower * 0.22 + (hashId(ship.id) % 7) * 0.007) *
          this.projection.pitch,
        time,
        0.1,
      );
    }
  }
  update(
    frame: CombatAudioFrame,
    enabled: boolean,
    delta = 1 / 60,
    cabin = false,
    engine: AudioBuffer | null = null,
    playerId = frame.player.id,
    chargeHeld = true,
  ) {
    this.frame = frame;
    this.recoveryCue = null;
    this.neutralized = false;
    this.activity = Math.max(0, this.activity - Math.max(0, Math.min(delta, 0.1)) * 3);
    try {
      const context = this.mix.context;
      const audible = enabled && context?.state === 'running';
      // The gesture can start flight before the browser finishes resuming the audio context.
      if (enabled && context?.state === 'suspended') {
        this.stopSpatialVoices();
        return;
      }
      if (audible) {
        this.recordings.decode(context);
        if (!this.preparationStarted) this.prepareImpacts(context);
        this.updateRailgunCharge(frame.player, chargeHeld);
      }
      let playerHit = false;
      for (const event of frame.events) {
        if (event.id <= this.fireCursor) continue;
        this.fireCursor = event.id;
        if (!enabled || frame.time - event.time > CUE_MAX_AGE) continue;
        if (event.kind === 'destroyed' && event.sourceId === playerId && event.shipId !== playerId)
          this.neutralized = true;
        if (event.kind === 'damage' && event.shipId === playerId) playerHit = true;
        if (!audible || event.kind !== 'fired') continue;
        this.playCue(
          frame.player,
          firingTimbres[event.weapon],
          this.firingPosition.fromArray(event.position),
          event.id,
          cabin,
          event.shipId === playerId,
        );
      }
      for (const effect of frame.effects) {
        if (effect.id <= this.cursor) continue;
        this.cursor = effect.id;
        if (!audible || effect.age > CUE_MAX_AGE) continue;
        const { kind } = effect;
        if (kind !== 'shield' && kind !== 'impact' && kind !== 'detonation' && kind !== 'explosion')
          continue;
        const ownHit =
          effect.team === 'player' &&
          (kind === 'shield' || kind === 'impact') &&
          effect.position.distanceToSquared(frame.player.position) <= 12 ** 2;
        this.playCue(frame.player, kind, effect.position, effect.id, cabin, ownHit);
      }
      if (enabled) this.updateShieldRecovery(frame.player, playerId, playerHit);
      else this.shieldPilot = null;
      if (audible) {
        this.updateMissiles(frame, cabin, context.currentTime);
        this.updateEnemies(frame, cabin, engine);
      } else this.stopSpatialVoices();
    } catch {
      this.stop();
    }
  }
  resetEvents() {
    this.stop();
    this.cursor = 0;
    this.fireCursor = 0;
    this.frame = null;
  }
  stop() {
    this.shieldPilot = null;
    this.recoveryCue = null;
    this.neutralized = false;
    if (this.frame) {
      this.fireCursor = Math.max(this.fireCursor, this.frame.events.at(-1)?.id ?? 0);
      this.cursor = Math.max(this.cursor, this.frame.effects.at(-1)?.id ?? 0);
    }
    this.stopSpatialVoices();
    this.stopDestructionCue();
  }
  private stopSpatialVoices() {
    for (const voice of this.voices.values()) this.release(voice);
    this.enemies.clear();
    this.candidates.length = 0;
    this.missiles.clear();
    this.missileCandidates.length = 0;
    this.charge = null;
    this.activity = 0;
  }
  dispose() {
    this.stop();
    for (const voice of this.voices.values()) this.release(voice, true);
    this.recordings.dispose();
    this.cueWorker?.terminate();
    this.cueWorker = null;
    this.preparationStarted = false;
    this.buffers.clear();
    this.fallback = null;
    this.destructionBuffer = null;
    this.frame = null;
    if (this.ownsMix) this.mix.dispose();
  }
}
