import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { SceneCue } from '@/engine/fleet/story/cinematic';
import type { SceneView } from './sceneView';

type Note = Extract<SceneCue, { kind: 'sound' }>;
// Scene voices connect to the existing music and effects buses. No context or
// global listener is replaced. An interruption discards transients.
export class SceneSound {
  private readonly voices = new Set<OscillatorNode>();
  private score: Note | undefined;
  private readonly mix: FlightAudioMix;
  get count() {
    return this.voices.size;
  }
  constructor(mix: FlightAudioMix) {
    this.mix = mix;
  }
  play(cue: Note, view: SceneView) {
    if (cue.sound === 'silence') {
      this.stop();
      return;
    }
    const { context, music, alerts } = this.mix;
    const bed = cue.sound === 'score';
    if (bed) this.score = cue;
    const bus = bed ? music : alerts;
    if (!bus || !context || context.state !== 'running') return;
    const report = cue.sound === 'report';
    const duration = bed ? 8 : report ? 0.46 : 0.21;
    for (const hz of bed ? [55, 82.4, 110.6] : report ? [147, 73, 340] : [680, 1020]) {
      if (this.voices.size >= 9) return;
      const voice = context.createOscillator(),
        gain = context.createGain(),
        pan = context.createStereoPanner();
      const now = context.currentTime;
      voice.type = bed ? 'sine' : report ? 'sawtooth' : 'triangle';
      voice.frequency.setValueAtTime(hz, now);
      if (report) voice.frequency.exponentialRampToValueAtTime(29, now + duration);
      const dx = view.eye.x - view.target.x,
        dz = view.eye.z - view.target.z;
      const distance = Math.max(0.1, Math.hypot(dx, dz));
      pan.pan.value = bed
        ? 0
        : Math.max(
            -1,
            Math.min(
              1,
              ((view.prop.x - view.target.x) * dz - (view.prop.z - view.target.z) * dx) / distance,
            ),
          );
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(cue.gain * (bed ? 0.08 : 0.11), now + (bed ? 0.65 : 0.008));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      voice.connect(gain).connect(pan).connect(bus);
      this.voices.add(voice);
      voice.onended = () => {
        this.voices.delete(voice);
        voice.disconnect();
        gain.disconnect();
        pan.disconnect();
      };
      voice.start();
      voice.stop(now + duration);
    }
  }
  pause(value: boolean, view: SceneView) {
    if (value) this.stop(true);
    else if (this.score) this.play(this.score, view);
  }
  stop(hold = false) {
    if (!hold) this.score = undefined;
    for (const voice of this.voices) {
      voice.disconnect();
      voice.stop();
    }
    this.voices.clear();
  }
}
