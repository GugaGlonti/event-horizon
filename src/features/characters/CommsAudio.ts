import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { exposureRate, suits } from '@/engine/characters/surfacePilot';
import type { PortSite } from '@/engine/characters/walkingPorts';
import type { DialogueAudio } from './DialogueAudio';
import type { HangarVisit } from './hangarVisit';
import { VoicePath } from './voiceAcoustics';

function warning(text: string, priority: number, channel = 'Flight computer') {
  return { text, priority, channel, kind: 'warning' } as const;
}
function announcement(text: string) {
  return { text, priority: 0, channel: 'Station PA', kind: 'station' } as const;
}

const gateCalls = ['gate1', 'gate2', 'gate3', 'gate4'] as const;
const messages = {
  gate1: announcement('Attention please. An inbound flight has docked at Gate 01.'),
  gate2: announcement('Attention please. An inbound flight has docked at Gate 02.'),
  gate3: announcement('Attention please. An inbound flight has docked at Gate 03.'),
  gate4: announcement('Attention please. An inbound flight has docked at Gate 04.'),
  collision: warning('Collision alert!', 5),
  exposure: warning('Hazardous exposure. Return to shelter.', 5, 'Suit'),
  hull: warning('Hull integrity critical!', 4),
  shields: warning('Shields down!', 3),
  fuel: warning('Insufficient fuel for this route.', 2),
  seal: { text: 'Suit sealed. Life support online.', priority: 1, channel: 'Suit', kind: 'suit' },
  hangar: announcement('Welcome to Survey Hangar One. Please keep the service lane clear.'),
  port: announcement(
    'Attention, arriving pilots. Check your protective gear before leaving the terminal.',
  ),
} as const;
type Message = keyof typeof messages;
const root = `${import.meta.env.BASE_URL}assets/comms/`;

/** One system voice, one expiring arrival notice, and one resumable conversation. */
export class CommsAudio {
  private readonly mix: FlightAudioMix;
  private readonly dialogue: DialogueAudio;
  private readonly clips = new Map<Message, AudioBuffer>();
  private loading: AbortController | null = null;
  private readonly listeners = new Set<() => void>();
  private active: Message | null = null;
  private source: AudioBufferSourceNode | null = null;
  private path: VoicePath | null = null;
  private until = 0;
  private site: PortSite | null = null;
  private arrivalUntil = 0;
  private readonly last = new Map<Message, number>();
  private collision = false;
  private fuel = false;
  private hull = false;
  private shields = false;
  private exposed = false;

  // FlightSession writes this reusable projection before each update.
  enabled = false;
  volume = 0;
  busy = false;
  danger = false;
  lowFuel = false;
  criticalHull = false;
  shieldsDown = false;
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

  private publish(id: Message | null) {
    if (this.active === id) return;
    this.active = id;
    for (const listener of this.listeners) listener();
  }

  private gatePack = false;
  private preload(context: AudioContext, gates = false) {
    this.loading ??= new AbortController();
    const { signal } = this.loading;
    for (const id of Object.keys(messages) as Message[]) {
      if (id.startsWith('gate') !== gates) continue;
      void fetch(`${root}${id}.wav`, { signal })
        .then(async (response) => {
          if (!response.ok) return;
          const bytes = await response.arrayBuffer();
          if (signal.aborted || bytes.byteLength > 400000) return;
          const clip = await context.decodeAudioData(bytes);
          if (!signal.aborted && clip.duration <= 8) this.clips.set(id, clip);
        })
        .catch(() => {}); // Chimes and text remain available without this pack.
    }
  }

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
  private play(id: Message, now: number) {
    const clip = this.clips.get(id);
    this.stopVoice();
    this.publish(id);
    this.last.set(id, now);
    const pa = messages[id].kind === 'station';
    // Never queue a late warning when its download completes.
    this.until = now + (clip?.duration ?? (pa ? 6 : 2.5)) + (pa ? 0.4 : 0.06);
    if (clip) this.playClip(clip, pa ? 'pa' : id === 'seal' || id === 'exposure' ? 'suit' : null);
  }

  private playClip(clip: AudioBuffer, space: 'pa' | 'suit' | null) {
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
      } else source.connect(speech);
      source.start();
    } catch {
      this.stopVoice();
    }
  }

  update(visit?: HangarVisit, now = performance.now() / 1000) {
    const context = this.mix.context;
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
    if (this.danger && !this.collision && this.alertSound) warning = 'collision';
    else if (exposed && !this.exposed) warning = 'exposure';
    else if (this.criticalHull && !this.hull && this.combatSound) warning = 'hull';
    else if (this.shieldsDown && !this.shields && this.combatSound) warning = 'shields';
    else if (this.lowFuel && !this.fuel && this.alertSound) warning = 'fuel';
    this.collision = this.danger;
    this.exposed = exposed;
    this.hull = this.criticalHull;
    this.shields = this.shieldsDown;
    this.fuel = this.lowFuel;
    if (site !== this.site) {
      this.arrivalUntil = site ? now + 6 : 0;
      this.site = site;
      if (this.notice()?.kind === 'station') this.clear();
    }
    this.dialogue.setHelmet(sealed);
    if (!this.enabled) {
      this.stop();
      return;
    }

    const busy = this.busy || !!this.dialogue.current;
    const danger = this.danger && this.alertSound;
    if (
      this.active &&
      (now >= this.until ||
        (this.notice()?.kind !== 'warning' && (busy || this.chime || danger || exposed)) ||
        (this.active === 'seal' && !sealed) ||
        (this.active === 'exposure' && !exposed) ||
        (this.active === 'fuel' && !this.lowFuel))
    )
      this.clear();

    if (
      warning &&
      (!this.active || messages[warning].priority > messages[this.active].priority) &&
      (warning === 'collision' || !danger) &&
      now - (this.last.get(warning) ?? -Infinity) >= 5
    ) {
      this.play(warning, now);
    } else if (!busy && !this.chime && !danger && !exposed) {
      if (seal && (!this.active || this.notice()?.kind === 'station')) {
        this.play('seal', now);
      } else if (!this.active && site && now < this.arrivalUntil) {
        const id = site === 'orbital' && visit?.station?.pad === 'hangar-1' ? 'hangar' : 'port';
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
  }
  private clear() {
    this.stopVoice();
    this.publish(null);
  }
  stop() {
    this.arrivalUntil = 0;
    this.clear();
    this.dialogue.interrupt(false);
  }
  dispose() {
    this.stop();
    this.loading?.abort();
    this.gatePack = false;
    this.loading = null;
    this.site = null;
    this.last.clear();
    this.clips.clear();
    this.listeners.clear();
  }
}
