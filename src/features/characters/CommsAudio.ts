import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { exposureRate, suits } from '@/engine/characters/surfacePilot';
import type { PortSite } from '@/engine/characters/walkingPorts';
import type { ProximityCall } from '@/features/flight/proximity';
import { type ComputerVoice, ComputerVoicePath, defaultComputerVoice } from './computerVoice';
import type { DialogueAudio } from './DialogueAudio';
import type { HangarVisit } from './hangarVisit';
import { VoicePath } from './voiceAcoustics';

function warning(text: string, priority: number, channel = 'Flight computer') {
  return { text, priority, channel, kind: 'warning' } as const;
}
function announcement(text: string) {
  return { text, priority: 0, channel: 'Station PA', kind: 'station' } as const;
}
function confirmation(text: string) {
  return { text, priority: 1, channel: 'Flight computer', kind: 'confirmation' } as const;
}

function altitude(metres: number) {
  return {
    text: `${metres} m`,
    priority: 1,
    channel: 'Flight computer',
    kind: 'altitude',
  } as const;
}

const proximityCalls = {
  collision: warning('Collision!', 7),
  terrain: warning('Terrain ahead.', 7),
  pullUp: warning('Pull up!', 8),
  sinkRate: warning('Sink rate.', 5),
  bankAngle: warning('Bank angle.', 4),
  height500: altitude(500),
  height200: altitude(200),
  height100: altitude(100),
  height50: altitude(50),
  height20: altitude(20),
  height10: altitude(10),
} satisfies Record<ProximityCall, unknown>;

const gateCalls = ['gate1', 'gate2', 'gate3', 'gate4'] as const;
const messages = {
  gate1: announcement('Attention please. An inbound flight has docked at Gate 01.'),
  gate2: announcement('Attention please. An inbound flight has docked at Gate 02.'),
  gate3: announcement('Attention please. An inbound flight has docked at Gate 03.'),
  gate4: announcement('Attention please. An inbound flight has docked at Gate 04.'),
  ...proximityCalls,
  exposure: warning('Hazardous exposure. Return to shelter.', 5, 'Suit'),
  hull: warning('Hull critical.', 6),
  missile: warning('Missile inbound.', 5),
  half: warning('Hull integrity at fifty percent.', 4),
  shields: warning('Shields down.', 3),
  online: confirmation('Shields online.'),
  restored: confirmation('Shields restored.'),
  neutralized: confirmation('Target neutralized.'),
  fuel: warning('Insufficient fuel.', 2),
  seal: { text: 'Suit sealed. Life support online.', priority: 1, channel: 'Suit', kind: 'suit' },
  port: announcement(
    'Attention, arriving pilots. Check your protective gear before leaving the terminal.',
  ),
} as const;
type Message = keyof typeof messages;
// Leave space for the attack of the associated impact, relay or reactor blast.
const callDelay: Partial<Record<Message, number>> = {
  terrain: 0.18,
  shields: 0.38,
  half: 0.48,
  hull: 0.32,
  online: 0.38,
  restored: 0.38,
  neutralized: 0.85,
};
const root = `${import.meta.env.BASE_URL}assets/comms/`;
const computerCalls = (Object.keys(messages) as Message[]).filter(
  (id) => messages[id].channel === 'Flight computer',
);

/** One system voice, one expiring arrival notice, and one resumable conversation. */
export class CommsAudio {
  private readonly mix: FlightAudioMix;
  private readonly dialogue: DialogueAudio;
  private readonly clips = new Map<Message, AudioBuffer>();
  private loading: AbortController | null = null;
  private pack: AbortController | null = null;
  private selected: ComputerVoice | null = null;
  private computerPath: ComputerVoicePath | null = null;
  private previewClip: Promise<void> | null = null;
  private previewing: symbol | null = null;
  private readonly listeners = new Set<() => void>();
  private active: Message | null = null;
  private source: AudioBufferSourceNode | null = null;
  private path: VoicePath | null = null;
  private until = 0;
  private site: PortSite | null = null;
  private arrivalUntil = 0;
  private readonly last = new Map<Message, number>();
  private readonly impactCalls = new Set<ProximityCall>();
  private previous: ProximityCall | null = null;
  private fuel = false;
  private hull = false;
  private half: boolean | undefined;
  private missile = false;
  private shields = false;
  private exposed = false;

  // FlightSession writes this reusable projection before each update.
  enabled = false;
  volume = 0;
  busy = false;
  proximity: ProximityCall | null = null;
  get danger() {
    return (
      this.proximity === 'collision' || this.proximity === 'pullUp' || this.proximity === 'terrain'
    );
  }
  get speakingAlert() {
    return !!this.source && this.active !== null && this.active in proximityCalls;
  }
  lowFuel = false;
  criticalHull = false;
  halfHull = false;
  inbound = false;
  recovery: 'online' | 'restored' | null = null;
  neutralized = false;
  cockpit = false;
  voice: ComputerVoice = defaultComputerVoice;
  shieldsDown = false;
  shieldsFull = false;
  chime = false;
  alertSound = true;
  combatSound = true;

  constructor(mix: FlightAudioMix, dialogue: DialogueAudio) {
    this.mix = mix;
    this.dialogue = dialogue;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  notice = () => (this.active ? messages[this.active] : null);

  get impactCall() {
    return this.active === 'collision' || this.active === 'terrain' || this.active === 'pullUp'
      ? this.active
      : null;
  }

  private publish(id: Message | null) {
    if (this.active === id) return;
    this.active = id;
    for (const listener of this.listeners) listener();
  }

  private gatePack = false;
  private async load(context: AudioContext, id: Message, folder: string, signal: AbortSignal) {
    try {
      const response = await fetch(`${root}${folder}${id}.wav`, { signal });
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      if (signal.aborted || bytes.byteLength > 400000) return;
      const clip = await context.decodeAudioData(bytes);
      if (!signal.aborted && clip.duration <= 8) this.clips.set(id, clip);
    } catch {
      // Chimes and text remain available without this pack.
    }
  }

  private preload(context: AudioContext, gates = false) {
    this.loading ??= new AbortController();
    for (const id of gates ? gateCalls : (['seal', 'exposure', 'port'] as const))
      void this.load(context, id, '', this.loading.signal);
  }

  private selectPack(context: AudioContext) {
    if (this.selected === this.voice) return;
    this.pack?.abort();
    this.pack = new AbortController();
    this.selected = this.voice;
    for (const id of computerCalls) {
      this.clips.delete(id);
      const loading = this.load(context, id, `${this.voice.toLowerCase()}/`, this.pack.signal);
      if (id === 'online') this.previewClip = loading;
    }
  }

  // Only an explicit menu preview may wait for a download. Combat always consumes the edge.
  async preview(voice: ComputerVoice, cockpit: boolean, volume: number) {
    this.stop();
    if (!volume) return;
    this.mix.unlock();
    const context = this.mix.context;
    if (!context) return;
    this.voice = voice;
    this.cockpit = cockpit;
    this.volume = volume;
    this.selectPack(context);
    const request = Symbol();
    this.previewing = request;
    await this.previewClip;
    if (this.previewing !== request) return;
    const buffer = this.clips.get('online');
    if (buffer) this.playClip(buffer, null);
    if (!this.source) this.stopPreview();
  }

  stopPreview = () => {
    if (this.previewing) this.stop();
  };

  gateArrival(index: number) {
    const id = gateCalls[index];
    if (
      !id ||
      this.site !== 'orbital' ||
      !this.enabled ||
      this.busy ||
      this.chime ||
      this.danger ||
      this.active ||
      this.dialogue.current
    )
      return false;
    this.play(id, performance.now() / 1000);
    return true;
  }
  private play(id: Message, now: number, audible = true) {
    const clip = this.clips.get(id);
    this.stopVoice();
    this.publish(id);
    this.last.set(id, now);
    const pa = messages[id].kind === 'station';
    const delay = callDelay[id] ?? 0;
    // Never queue a late warning when its download completes.
    this.until = now + delay + (clip?.duration ?? (pa ? 6 : 2.5)) + (pa ? 0.4 : 0.06);
    if (clip && audible)
      this.playClip(clip, pa ? 'pa' : id === 'seal' || id === 'exposure' ? 'suit' : null, delay);
  }

  private playClip(clip: AudioBuffer, space: 'pa' | 'suit' | null, delay = 0) {
    const { context, speech } = this.mix;
    if (!speech || !this.volume || context?.state !== 'running') return;
    try {
      const source = context.createBufferSource();
      this.source = source;
      source.buffer = clip;
      speech.gain.value = this.volume;
      if (space) {
        this.path = new VoicePath(space);
        source.connect(
          this.path.connect(context, speech, this.dialogue.impulses, this.dialogue.helmet),
        );
      } else {
        this.computerPath = new ComputerVoicePath(context, speech);
        this.computerPath.setPerspective(this.cockpit, context.currentTime);
        source.connect(this.computerPath.input);
      }
      if (this.previewing) source.onended = this.stopPreview;
      source.start(context.currentTime + delay);
    } catch {
      this.stopVoice();
    }
  }

  update(visit?: HangarVisit, now = performance.now() / 1000) {
    const context = this.mix.context;
    if (this.enabled || !this.volume) this.stopPreview();
    if (context && this.volume > 0) this.selectPack(context);
    if (context) this.computerPath?.setPerspective(this.cockpit, context.currentTime);
    if (context && !this.loading && this.volume > 0) this.preload(context);
    const walking = visit?.access.mode === 'walking';
    const outside =
      walking && visit.outdoors?.conditions && !visit.sheltered ? visit.outdoors : null;
    const site = walking && !visit.outdoors?.roaming ? (visit.station?.site ?? null) : null;
    if (site === 'orbital' && context && this.volume && !this.gatePack) {
      this.gatePack = true;
      this.preload(context, true);
    }
    const sealed = !!outside && suits[outside.pilot.suit].sealed;
    const exposed =
      !!outside?.conditions && exposureRate(outside.conditions, outside.pilot.suit) > 0;
    const seal = sealed && !this.dialogue.helmet;

    // Consume every edge, including simultaneous, muted and superseded ones.
    let warning: Message | null = null;
    const call = this.proximity;
    const crossing = call && messages[call].kind === 'altitude';
    // A maneuver can alternate at the escape threshold. Restore its caption
    // immediately but spend each spoken call only once per continuous encounter.
    const repeated = call && this.impactCalls.has(call);
    if (this.danger && call) this.impactCalls.add(call);
    else if (this.enabled && this.impactCalls.size) this.impactCalls.clear();
    const changed = call !== this.previous;
    const downgrade =
      call === 'terrain' && (this.previous === 'pullUp' || this.previous === 'collision');
    const busy = this.busy || !!this.dialogue.current;
    if (this.danger) warning = call;
    else if (exposed && !this.exposed) warning = 'exposure';
    else if (this.criticalHull && !this.hull && this.combatSound) warning = 'hull';
    else if (this.inbound && !this.missile && this.combatSound) warning = 'missile';
    else if (call && !crossing) warning = call;
    else if (this.halfHull && this.half === false && !this.criticalHull && this.combatSound)
      warning = 'half';
    else if (this.shieldsDown && !this.shields && this.combatSound) warning = 'shields';
    else if (this.lowFuel && !this.fuel && this.alertSound) warning = 'fuel';
    else if (!busy && !this.chime) {
      if (crossing && changed) warning = call;
      else if (this.combatSound)
        warning = this.recovery ?? (this.neutralized ? 'neutralized' : null);
    }
    // Preserve the encounter across a paused forecast. A muted crossing is still spent.
    if (this.enabled || call) this.previous = call;
    this.exposed = exposed;
    this.hull = this.criticalHull;
    this.half = this.halfHull;
    this.missile = this.inbound;
    this.shields = this.shieldsDown;
    this.fuel = this.lowFuel;
    if (site !== this.site) {
      this.arrivalUntil = site ? now + 6 : 0;
      this.site = site;
      if (this.notice()?.kind === 'station') this.clear();
    }
    this.dialogue.setHelmet(sealed);
    if (!this.enabled) {
      if (!this.previewing) this.stop();
      return;
    }

    const danger = this.danger;
    // A warning stays visible for the hazard's lifetime. Heights expire with the clip.
    const sustained = call && call === this.active && !crossing;
    if (
      this.active &&
      this.active in proximityCalls &&
      this.source &&
      (!this.volume || !this.alertSound || now >= this.until)
    )
      this.stopVoice();
    if (
      this.active &&
      ((this.active in proximityCalls && this.active !== call) ||
        (now >= this.until && !sustained) ||
        (this.notice()?.kind !== 'warning' && (busy || this.chime || danger || exposed)) ||
        (this.active === 'seal' && !sealed) ||
        (this.active === 'exposure' && !exposed) ||
        (this.active === 'online' && this.shieldsDown) ||
        (this.active === 'restored' && !this.shieldsFull) ||
        (this.active === 'fuel' && !this.lowFuel))
    )
      this.clear();

    const ready = warning && now - (this.last.get(warning) ?? -Infinity) >= 5;
    if (
      warning &&
      (!this.active || messages[warning].priority > messages[this.active].priority) &&
      (warning === call || ready)
    ) {
      const speak =
        warning !== call ||
        (changed && !repeated && !downgrade && this.alertSound && !!(crossing || ready));
      this.play(warning, now, speak);
    } else if (!busy && !this.chime && !danger && !exposed) {
      if (seal && (!this.active || this.notice()?.kind === 'station')) {
        this.play('seal', now);
      } else if (!this.active && site && now < this.arrivalUntil) {
        const id = 'port';
        if (!this.volume || this.clips.has(id) || now >= this.arrivalUntil - 5) {
          this.arrivalUntil = 0;
          this.play(id, now);
        }
      }
    }
    this.dialogue.interrupt(this.chime || danger || this.notice()?.kind === 'warning');
  }

  get activity() {
    const cue = this.dialogue.current;
    return this.source || (cue?.state === 'playing' && !cue.interrupted) ? 0.8 : 0;
  }
  private stopVoice() {
    if (this.source) {
      this.source.onended = null;
      this.source.disconnect();
      try {
        this.source.stop();
      } catch {
        // Playback may have failed before start.
      }
      this.source = null;
    }
    this.path?.disconnect();
    this.path = null;
    this.computerPath?.disconnect();
    this.computerPath = null;
  }
  private clear() {
    this.stopVoice();
    this.publish(null);
  }
  stop() {
    this.previewing = null;
    this.arrivalUntil = 0;
    this.clear();
    this.dialogue.interrupt(false);
  }
  dispose() {
    this.stop();
    this.loading?.abort();
    this.pack?.abort();
    this.pack = null;
    this.previewClip = null;
    this.selected = null;
    this.half = undefined;
    this.gatePack = false;
    this.loading = null;
    this.site = null;
    this.last.clear();
    this.impactCalls.clear();
    this.clips.clear();
    this.listeners.clear();
  }
}
