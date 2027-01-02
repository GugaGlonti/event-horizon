import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { Chapter, Phase } from '@/engine/fleet/story/chapterOne/mission';

import { PistolAudio } from '@/features/characters/pistolAudio';

const hits: Partial<Record<Phase, number[]>> = {
  clearing: [2.8, 5.1, 7.23, 9.95, 10.36, 12, 67.1, 85.21, 86.9, 115, 116, 120, 124.4],
  counter: [0.35, 1.52, 4.29],
  boarding: [7.72, 11.8],
  arrival: [5.33],
  failure: [8, 9.6, 10.22, 23, 39, 39.61, 41, 42],
};
export class ChapterSound {
  mix = new FlightAudioMix();
  private prev: Chapter | undefined;
  private phase: Phase | undefined;
  private time = 0;
  private shot = 0;
  private weapon = new PistolAudio();
  private noise: AudioBuffer | undefined;
  private voices = new Set<AudioScheduledSourceNode>();
  private cue(hz: number, duration: number, level: number, rough = false) {
    const c = this.mix.context,
      out = this.mix.alerts;
    if (!c || !out || this.voices.size >= 12) return;
    const gain = c.createGain(),
      now = c.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + Math.min(0.08, duration * 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    const filter = c.createBiquadFilter();
    filter.frequency.value = hz;
    let source: AudioScheduledSourceNode;
    if (rough) {
      if (!this.noise) {
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const n = c.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      n.connect(filter).connect(gain);
      source = n;
    } else {
      const s = c.createOscillator();
      s.frequency.value = hz;
      if (duration < 1.6) s.frequency.exponentialRampToValueAtTime(38, now + duration);
      s.connect(gain);
      source = s;
    }
    gain.connect(out);
    this.voices.add(source);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      filter.disconnect();
      this.voices.delete(source);
    };
    source.start();
    source.stop(now + duration);
  }
  play(m: Chapter) {
    const changed = this.prev !== m || this.phase !== m.phase || m.time < this.time;
    const muted = m.paused || m.failed || m.quiet || m.phase === 'black';
    if (muted || changed) this.stop();
    if (changed && m.phase === 'forest') this.weapon = new PistolAudio();
    if (m.phase === 'forest') this.weapon.sync(m.run.pistol, this.mix, !muted && !changed, false);
    const shot = m.run.fired + m.chase.fired + m.flight.fired;
    if (!muted) {
      if (changed || Math.floor(m.time / 2) > Math.floor(this.time / 2)) {
        if (m.phase === 'clearing' || m.phase === 'forest') this.cue(850, 4, 0.09, true);
        else if (m.phase === 'failure' && m.time >= 46) this.cue(2190, 5, 0.018);
        else if (m.phase !== 'credits' && !(m.phase === 'failure' && m.time > 11 && m.time < 18))
          this.cue(m.phase === 'tunnel' ? 63 : 47, 4, 0.055);
      }
      if (!changed && hits[m.phase]?.some((t) => t > this.time && t <= m.time)) {
        this.cue(m.time < 12 ? 1400 : 2700, 0.84, 0.48, true);
        this.cue(124, 1.2, 0.26);
      }
      if (m.phase !== 'forest' && !changed && shot > this.shot) {
        this.cue(255, 0.22, 0.11);
        this.cue(2600, 0.17, 0.22, true);
      }
    }
    this.shot = shot;
    this.prev = m;
    this.time = m.time;
    this.phase = m.phase;
  }
  stop() {
    this.weapon.stop();
    for (const source of this.voices) source.stop();
    this.voices.clear();
  }
  dispose() {
    this.stop();
    this.mix.dispose();
    this.noise = undefined;
  }
}
