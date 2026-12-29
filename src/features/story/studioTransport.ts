import {
  checkCast,
  readScene,
  type Scene,
  type SceneCue,
  sceneLine,
} from '@/engine/fleet/story/cinematic';
import { productions } from '@/engine/fleet/story/productions';
import { compileSchedule } from '@/engine/fleet/story/schedule';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import type { CinematicSession, Preview } from './CinematicSession';
import { SceneSound } from './sceneSound';
import type { SceneView } from './sceneView';

export const catalogue = Object.values(productions);
export type Clip = Scene['shots'][number] | SceneCue | Scene['prompt'];
export function clips(scene: Scene): Clip[] {
  return [...scene.shots, ...scene.cues, scene.prompt];
}
export function bounds(scene: Scene, tick: number) {
  const index = scene.shots.findLastIndex((s) => s.at <= tick);
  return [scene.shots[index]?.at ?? 0, scene.shots[index + 1]?.at ?? scene.exit.at] as const;
}

// Only the final grip matters. Rebuild its ballistic tail at the same fixed
// tick as playback, with no passage through the audio or mission adapters.
export function reconstruct(view: SceneView, scene: Scene, tick: number, reduced: boolean) {
  view.clear();
  for (const cue of scene.cues) {
    if (cue.at > tick) break;
    view.apply(cue);
  }
  const grip = view.grip;
  if (grip?.kind === 'release') for (let t = grip.at; t <= tick; t++) view.step();
  view.sampleAt(scene, tick, reduced);
}
type Meter = {
  frames: number;
  seconds: number;
  worst: number;
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  stalls: number;
  longFrames: number;
};
export function decodeDraft(input: unknown, session: CinematicSession) {
  const entry = catalogue.find((c) => c.scene.id === (input as { id?: unknown } | null)?.id);
  if (!entry) throw Error('Unknown production ID');
  const mission = compileSchedule(entry.schedule, session.rehearsal.systems).find(
    (m) => m.beat === entry.scene.beat,
  );
  if (!mission) throw Error('Unscheduled mission');
  const scene = readScene(input, mission);
  const { pilot, socket } = session.view.rigs;
  if (!pilot || !socket) throw Error('Waiting for cast');
  checkCast(scene, { pilot, socket });
  session.checkStaging(scene);
  return scene;
}

export class StudioTransport implements Preview {
  readonly session: CinematicSession;
  scene: Scene;
  tick = 0;
  playing = false;
  handoff = false;
  loop = false;
  reduced = false;
  low = false;
  muted = false;
  readonly records = new Map<string, Meter>();
  readonly peaks = new Map<string, number[]>();
  private readonly sound: SceneSound;
  private readonly clock = new FixedStepLoop(1 / 120, 0.1, 12);
  private audioEnd = 0;
  private loaded?: AbortController;

  private clipStart = 0;
  private clipEnd = 0;
  private lastFrame = 0;
  constructor(session: CinematicSession) {
    this.session = session;
    this.scene = decodeDraft(session.scene, session);
    this.sound = new SceneSound(session.rehearsal.mix);
  }
  get key() {
    return [
      this.session.view.shot,
      this.low ? 'half' : 'full',
      this.reduced ? 'still' : 'motion',
    ].join('/');
  }
  get playingText() {
    const active = this.scene.cues.filter(
      (c) =>
        (c.kind === 'title' || c.kind === 'line') &&
        c.at <= this.tick &&
        this.tick < c.at + c.duration,
    );
    return active
      .map((cue) =>
        cue.kind === 'line' ? sceneLine(cue).text : cue.kind === 'title' ? cue.text : '',
      )
      .join('　·　');
  }
  get meter() {
    return this.records.get(this.key);
  }
  measure(calls: number, triangles: number, textures: number, geometries: number) {
    const now = performance.now();
    const dt = this.lastFrame ? now - this.lastFrame : 0;
    this.lastFrame = now;
    const key = this.key;
    let m = this.records.get(key);
    if (!m) {
      m = {
        frames: 0,
        seconds: 0,
        worst: 0,
        calls: 0,
        triangles: 0,
        textures: 0,
        geometries: 0,
        stalls: 0,
        longFrames: 0,
      };
      this.records.set(key, m);
    }
    if (dt) {
      m.frames++;
      if (dt > 50) m.longFrames++;
      m.seconds += dt / 1000;
      m.worst = Math.max(dt, m.worst);
    }
    m.calls = Math.max(m.calls, calls);
    m.triangles = Math.max(m.triangles, triangles);
    m.geometries = Math.max(m.geometries, geometries);
    m.textures = Math.max(m.textures, textures);
  }
  open(input: unknown, at = 0) {
    const scene = decodeDraft(input, this.session);
    this.scene = scene;
    this.records.clear();
    this.seek(at);
  }
  seek(t: number) {
    this.stop();
    this.handoff = false;
    this.tick = Math.min(this.scene.exit.at - 1, Math.max(0, Math.round(t)));
    reconstruct(this.session.view, this.scene, this.tick, this.reduced);
  }
  stop() {
    this.playing = false;
    this.clock.reset();
    this.silence();
    this.lastFrame = 0;
  }
  private silence() {
    this.session.rehearsal.speech.stop();
    this.sound.stop();
  }
  dispose() {
    this.stop();
    this.loaded?.abort();
  }
  exit() {
    this.stop();
    this.handoff = true;
    this.session.view.clear();
  }
  play() {
    if (this.playing) {
      this.stop();
      return;
    }
    this.session.rehearsal.mix.unlock();
    this.handoff = false;
    const [a, b] = bounds(this.scene, this.tick);
    this.clipStart = this.loop ? a : 0;
    this.clipEnd = this.loop ? b : this.scene.exit.at;
    if (this.tick >= this.clipEnd - 1) this.seek(this.clipStart);
    this.playing = true;
    this.trigger();
  }
  audition(cue: SceneCue) {
    if (this.muted) return;
    const { mix, speech } = this.session.rehearsal;
    mix.unlock();
    if (cue.kind === 'line') {
      const line = sceneLine(cue);
      this.audioEnd = cue.at + cue.duration;
      speech.play(line.speaker, line, 0.85, cue.space);
    } else if (cue.kind === 'sound') this.sound.play(cue, this.session.view);
  }
  private trigger() {
    for (const cue of this.scene.cues) if (cue.at === this.tick) this.audition(cue);
  }
  private step = () => {
    if (!this.playing) return;
    if (this.tick + 1 >= this.clipEnd) {
      this.silence();
      if (!this.loop) {
        this.playing = false;
        return;
      }
      this.tick = this.clipStart;
      reconstruct(this.session.view, this.scene, this.tick, this.reduced);
    } else {
      this.tick++;
      if (this.tick === this.audioEnd) this.session.rehearsal.speech.stop();
      for (const cue of this.scene.cues) if (cue.at === this.tick) this.session.view.apply(cue);
      this.session.view.step();
    }
    this.trigger();
  };
  advance(dt: number) {
    if (this.session.paused) return;
    if (this.playing) this.clock.advance(dt, this.step);
    if (this.handoff) return;
    this.session.view.sampleAt(this.scene, this.tick, this.reduced);
    const sound = this.session.rehearsal.speech.current;
    if (this.meter && sound?.state === 'loading') this.meter.stalls += dt;
  }
  // Decode once after a user gesture, using the same verified takes as gameplay.
  async waveforms() {
    this.loaded?.abort();
    const token = new AbortController();
    this.loaded = token;
    const { mix, speech } = this.session.rehearsal;
    mix.unlock();
    for (const cue of this.scene.cues) {
      if (cue.kind !== 'line' || this.peaks.has(cue.line)) continue;
      const line = sceneLine(cue);
      try {
        const buffer = await speech.prepare(line.speaker, line, token.signal);
        if (token.signal.aborted) return;
        if (!buffer) throw Error('Audio unavailable');
        const data = buffer.getChannelData(0);
        const bars = Array.from({ length: 100 }, () => 0);
        for (let i = 0; i < data.length; i++) {
          const k = Math.floor((i * bars.length) / data.length);
          bars[k] = Math.max(bars[k] ?? 0, Math.abs(data[i] ?? 0));
        }
        this.peaks.set(cue.line, bars);
      } catch {
        if (token.signal.aborted) return;
        this.peaks.set(cue.line, []);
      }
    }
  }
}
