import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { noiseBands, normalizeSound, ring } from '@/engine/audio/soundSynthesis';
import type { GroundArsenal, Handling, ImpactMaterial } from '@/engine/characters/groundArsenal';
import { type Firearm, firearms } from '@/engine/characters/groundWeapons';
import type { Throwable } from '@/engine/characters/throwableTypes';

const tone: Record<Firearm, number> = {
  pistol: 470,
  patrol: 1270,
  outlaw: 162,
  wasp: 740,
  nova: 211,
  rifle: 95,
  scout: 810,
  raptor: 353,
  cerberus: 83,
  tempest: 548,
  vulcan: 136,
};
const tones: Record<Throwable, number> = {
  he: 65,
  fire: 131,
  smoke: 370,
  gravity: 94,
  emp: 1360,
  flash: 2690,
};
type Cue =
  | 'bounce'
  | 'detonate'
  | Handling
  | ImpactMaterial
  | 'shot'
  | 'charge'
  | 'click'
  | 'growl'
  | 'inject'
  | 'empty';
function sample(ctx: AudioContext, cue: Cue, id: Firearm, inside: boolean, type?: Throwable) {
  const shot = cue === 'shot',
    spec = firearms[id],
    base = tone[id];
  const fast = spec.action === 'Auto' || spec.action === 'Burst';
  const impact = cue === 'metal' || cue === 'concrete' || cue === 'ground';
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(
    1,
    Math.floor(
      rate *
        (cue === 'detonate'
          ? 0.75
          : cue === 'growl'
            ? 0.6
            : cue === 'charge'
              ? spec.charge
              : shot
                ? fast
                  ? 0.18
                  : 0.46
                : 0.19),
    ),
    rate,
  );
  const channel = buffer.getChannelData(0);
  const noise = noiseBands(rate, 783);
  const pitch =
    cue === 'metal'
      ? 1820
      : cue === 'click'
        ? 2550
        : cue === 'ready'
          ? 620
          : cue === 'drawing'
            ? 1340
            : 360;
  for (let i = 0; i < channel.length; i++) {
    const t = i / rate;
    noise.next();
    const snap = noise.detail + 0.6 * noise.body;
    if (type) {
      const f = tones[type];
      const bright = type === 'flash' || type === 'emp';
      const fizz = type === 'fire' || type === 'smoke';
      channel[i] =
        cue === 'bounce'
          ? ring(t, f * 0.36 + 430, 0.044) + snap * 1.7 * Math.exp(-90 * t)
          : (fizz
              ? noise.detail * 1.3 + noise.body
              : bright
                ? noise.detail
                : noise.bass * 4 + noise.body) *
              Math.exp(-t * (fizz ? 3 : 7)) +
            Math.sin(2 * Math.PI * f * t * (1 + 0.19 * Math.sin(13 * t))) *
              Math.exp(-t * (bright ? 6 : 9)) *
              (fizz ? 0.18 : 1);
      continue;
    }
    if (cue === 'inject') {
      channel[i] = ring(t, 1650, 0.009) + snap * 0.44 * Math.sin((Math.PI * t) / 0.19);
      continue;
    }
    if (cue === 'growl') {
      const phase = t * 2 * Math.PI * 86 + 0.6 * Math.sin(47 * t);
      channel[i] =
        (0.28 * noise.bass + Math.sin(phase) + 0.4 * Math.sin(phase * 2)) *
        Math.sin((Math.PI * t) / 0.6) *
        (0.8 + 0.2 * Math.sin(130 * t));
      continue;
    }
    if (cue === 'charge') {
      channel[i] =
        Math.sin(2 * Math.PI * t * (base + 840 * t)) * Math.min(1, t * 9) * (1 - t / spec.charge);
    } else if (cue === 'empty') {
      channel[i] = ring(t, 1120, 0.023) + (t > 0.075 ? ring(t - 0.075, 750, 0.03) : 0);
    } else if (shot) {
      const oscillator = Math.sin(2 * Math.PI * base * t * (1.9 - 0.83 * Math.min(1, t * 14)));
      const pulse =
        spec.energy === 'Laser'
          ? oscillator * 0.9 + snap * 0.07
          : spec.energy === 'Plasma'
            ? noise.bass * 4 + noise.body * 1.4 + oscillator * 0.68
            : snap * 0.85 + noise.body * 1.22 + oscillator;
      // Reflections and the mechanical return are baked into the bounded voice.
      const cycle = fast ? 0.043 : Math.min(0.31, spec.interval * 0.49);
      channel[i] =
        pulse * Math.exp(-t * (fast ? 45 : 24)) +
        ring(t, base, 0.043) +
        snap * 0.51 * Math.exp(-Math.abs(t - cycle) * 152) +
        (inside && t > 0.034
          ? ring(t - 0.034, base * 0.74, 0.067) * 0.53 +
            noise.body * 0.68 * Math.exp(-Math.abs(t - 0.084) * 19)
          : 0);
    } else {
      channel[i] =
        snap * Math.exp(-t * (impact ? 45 : 130)) +
        ring(t, impact ? pitch : pitch + base * 0.49, 0.009) * (cue === 'ground' ? 0 : 0.28) +
        (impact || cue === 'click' ? 0 : 0.5 * snap * Math.exp(-Math.abs(t - 0.07) * 130));
    }
  }
  if (type) {
    normalizeSound(channel, cue === 'bounce' ? 0.02 : 0.065, cue === 'bounce' ? 0.15 : 0.47);
    return buffer;
  }
  normalizeSound(
    channel,
    shot ? (id === 'patrol' ? 0.024 : fast ? 0.046 : 0.078) : 0.023,
    shot ? (id === 'patrol' ? 0.17 : 0.52) : 0.19,
  );
  return buffer;
}

// One-shot cues follow committed transitions, including snapshots that span multiple ticks.
export class PistolAudio {
  private cache = new Map<string, AudioBuffer>();
  private voices = new Set<AudioBufferSourceNode>();
  private state: Handling = 'holstered';
  private shots = 0;
  private charging = false;
  private treating = false;
  private clicks = 0;
  private impact = -10;
  private time = -1;
  private readonly impacts = new Map<number, number>();

  sync(gun: GroundArsenal, mix: FlightAudioMix, enabled: boolean, inside: boolean, distance = 0) {
    if (gun.time < this.time) return;
    this.time = gun.time;
    enabled &&= distance < 110;
    const play = (cue: Cue, type?: Throwable) => {
      const ctx = mix.context;
      if (!enabled || !ctx || ctx.state !== 'running' || !mix.weapons || this.voices.size >= 6)
        return;
      const voice = ctx.createBufferSource();
      const id = cue === 'shot' ? gun.lastModel : gun.model === 'melee' ? 'pistol' : gun.model;
      const key = (type ?? id) + cue + (inside ? 'room' : 'open');
      voice.buffer = this.cache.get(key) ?? sample(ctx, cue, id, inside, type);
      this.cache.set(key, voice.buffer);
      const gain = distance > 0 ? ctx.createGain() : null;
      if (gain) {
        gain.gain.value = 1 / (1 + (distance / 8) ** 2);
        voice.connect(gain);
        gain.connect(mix.weapons);
      } else voice.connect(mix.weapons);
      this.voices.add(voice);
      voice.onended = () => {
        voice.disconnect();
        gain?.disconnect();
        this.voices.delete(voice);
      };
      voice.start();
    };
    for (const id of this.impacts.keys())
      if (!gun.throws.pool.some((b) => b.serial === id)) this.impacts.delete(id);
    for (const b of gun.throws.pool) {
      if (!b.serial) continue;
      const last = this.impacts.get(b.serial) ?? 0;
      const count = b.active ? Infinity : b.bounces;
      if (count > last && (!b.active || b.age < 0.2))
        play(b.active ? 'detonate' : 'bounce', b.kind);
      this.impacts.set(b.serial, count);
    }
    if (gun.shots > this.shots && gun.time - gun.lastShot < 0.2) {
      play('shot');
      if (!gun.loaded) play('empty');
    }
    if (!this.treating && gun.injection) play('inject');
    this.treating = !!gun.injection;
    const charging = gun.model === 'nova' ? gun.charge > 0 : gun.charge > 0.14;
    if (!this.charging && charging) play(gun.model === 'nova' ? 'charge' : 'growl');
    this.charging = charging;
    if (gun.clicks > this.clicks) play('click');
    if (gun.impactTime > this.impact && gun.time - gun.impactTime < 0.2) play(gun.impactKind);
    if (
      this.state !== gun.state &&
      gun.state !== 'holstered' &&
      (gun.state !== 'ready' || this.state === 'reloading')
    )
      play(gun.state);
    this.shots = gun.shots;
    this.clicks = gun.clicks;
    this.impact = gun.impactTime;
    this.state = gun.state;
    if (!enabled && this.voices.size) this.stop();
  }
  stop() {
    for (const v of this.voices) {
      v.stop();
      v.disconnect();
    }
    this.voices.clear();
  }
}
