import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { Hail } from '@/engine/fleet/story/dialogue';
import type { DialogueAudio, SpeechCue } from '@/features/characters/DialogueAudio';

type Delivery = { line: Hail; cue: SpeechCue };
type Entry = { line: Hail; expires: number };
/** Essential instructions are checkpointed by the drive transition before dispatch. */
export class MissionRadio {
  private queue: Entry[] = [];
  private recent = new Set<string>();
  private listeners = new Set<() => void>();
  private current: Delivery | null = null;
  private clock = 0;
  private started = 0;
  private speech: DialogueAudio;
  private music: OscillatorNode[] = [];
  private mix: FlightAudioMix;
  private visible: Delivery | null = null;
  constructor(speech: DialogueAudio, mix: FlightAudioMix) {
    this.mix = mix;
    this.speech = speech;
  }
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  get active() {
    return !!this.current;
  }
  snapshot = () => this.visible;
  private publish(next: Delivery | null) {
    if (this.visible === next) return;
    this.visible = next;
    for (const notify of this.listeners) notify();
  }
  enqueue(attempt: number, line: Hail) {
    const key = `${attempt}/${line.id}`;
    if (this.recent.has(key)) return;
    if (this.recent.size >= 24) this.recent.delete(this.recent.values().next().value ?? '');
    this.recent.add(key);
    const essential = line.priority === 'story';
    if (essential && this.current?.line.priority === 'banter') this.stop();
    this.queue.push({ line, expires: this.clock + (essential ? 60 : 28) });
    this.queue.sort(
      (a, b) => Number(b.line.priority === 'story') - Number(a.line.priority === 'story'),
    );
    if (this.queue.length > 6) this.queue.pop();
  }
  // A quiet two-note figure beneath the recorded reply. The shared mix ducks it
  // during speech. Disconnect immediately on a warning or cancellation.
  private underscore(volume: number) {
    const { context, music } = this.mix;
    if (!music || !context || !volume) return;
    try {
      for (const frequency of [146.83, 220]) {
        const source = context.createOscillator();
        const level = context.createGain();
        const start = context.currentTime + this.music.length * 0.35;
        source.frequency.value = frequency;
        level.gain.value = 0;
        level.gain.setTargetAtTime(0.023 * volume, start, 0.12);
        level.gain.setTargetAtTime(0, start + 1.6, 0.43);
        source.connect(level).connect(music);
        source.onended = () => {
          source.disconnect();
          level.disconnect();
        };
        this.music.push(source);
        source.start(start);
        source.stop(start + 3.6);
      }
    } catch {
      this.silence();
    }
  }
  private silence() {
    for (const note of this.music) {
      note.disconnect();
      try {
        note.stop();
      } catch {
        /* Already ended or failed to start. */
      }
    }
    this.music.length = 0;
  }
  stop(flush = false) {
    if (flush) this.queue.length = 0;
    if (!this.current) return;
    if (this.speech.current === this.current.cue) {
      this.speech.stop();
      this.speech.setPaused(false);
    }
    this.silence();
    this.current = null;
    this.publish(null);
  }
  update(delta: number, hold: boolean, volume: number) {
    this.clock += Math.max(0, Math.min(delta, 0.1));
    while (this.queue[0] && this.queue[0].expires <= this.clock) this.queue.shift();
    if (this.current) {
      const { cue } = this.current;
      if (cue !== this.speech.current || this.clock - this.started > 28) this.stop();
      else {
        this.speech.setPaused(hold);
        if (hold || cue.interrupted) {
          this.silence();
          this.publish(null);
          return;
        }
        this.publish(this.current);
        if (
          cue.state !== 'ended' &&
          !(cue.state === 'captions' && cue.elapsed >= cue.captionSeconds + 1.4)
        )
          return;
        this.stop();
      }
    }
    if (hold || this.speech.current) return;
    const entry = this.queue.shift();
    if (!entry) return;
    const { line } = entry;
    this.speech.play(line.speaker, line, volume, 'radio');
    const cue = this.speech.current;
    this.started = this.clock;
    if (cue) {
      this.current = { line, cue };
      this.publish(this.current);
      if (line.audio) this.underscore(volume);
    }
  }
}
