import type { Speaker } from '@/engine/characters/arrivalsCast';
import { surveyDeckY } from '@/engine/characters/deck';
import {
  checkCast,
  Director,
  type Role,
  readScene,
  type Scene,
  type SceneCue,
  sceneLine,
} from '@/engine/fleet/story/cinematic';
import type { Line } from '@/engine/fleet/story/dialogue';

import type { Mission } from '@/engine/fleet/story/schedule';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import type { HangarVisit } from '@/features/characters/hangarVisit';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';
import { SceneSound } from './sceneSound';
import { type Binding, checkRelease, SceneView } from './sceneView';

// The studio owns this transport only while mounted in its disposable realm.
// No preview command can reach mission settlement or the live Director.
export type Preview = {
  tick: number;
  playing: boolean;
  handoff: boolean;
  low: boolean;
  advance: (dt: number) => void;
  stop: () => void;
  measure: (calls: number, triangles: number, textures: number, geometries: number) => void;
};
type State = 'loading' | 'ready' | 'running' | 'failed' | 'gameplay' | 'done';
type Card = {
  phase: State | 'prompt' | 'miss' | 'reaction' | 'playing';
  title: string;
  caption: string;
  tenths: number;
  held: boolean;
};
const empty: Card = { phase: 'done', title: '', caption: '', tenths: 0, held: false };
export class CinematicSession {
  readonly scene: Scene;
  readonly name: string;
  readonly studio: boolean;
  preview?: Preview | undefined;
  get rehearsal() {
    if (!this.studio || !import.meta.env.DEV) throw Error('Preview unavailable');
    return {
      speech: this.flight.speech,
      mix: this.flight.audioMix,
      systems: this.flight.realm.systems,
    };
  }
  readonly view = new SceneView();
  renderedFov: number | null = null;
  private readonly loop = new FixedStepLoop(1 / 120, 0.1, 12);
  private readonly sound: SceneSound;
  private readonly flight: FlightSession;
  private readonly mission: Mission;
  private readonly complete: () => boolean;
  private readonly listeners = new Set<() => void>();
  private card: Card = { ...empty, phase: 'loading' };
  private state: State = 'loading';
  private hold = false;
  private requested = false;
  private preparing = false;
  private elapsed = 0;
  private visit: HangarVisit | undefined;
  private actor: Speaker | undefined;
  private attempt = 0;
  private load: AbortController | undefined;
  private line: Line | undefined;
  private lineEnd = 0;
  private title = '';
  private titleEnd = 0;
  private warm = 0;
  private loaded = false;
  private clock: Director | undefined;
  private failure = '';
  constructor(
    flight: FlightSession,
    mission: Mission,
    production: { scene: Scene; title: string },
    studio: boolean,
    complete: () => boolean,
  ) {
    this.flight = flight;
    this.mission = mission;
    this.complete = complete;
    this.sound = new SceneSound(flight.audioMix);
    this.scene = readScene(production.scene, mission);
    this.name = production.title;
    this.studio = studio;
  }
  get owns() {
    return this.state !== 'gameplay' && this.state !== 'done';
  }
  get directing() {
    return (
      this.state === 'running' ||
      this.preparing ||
      (this.studio && this.state === 'ready' && !this.preview?.handoff)
    );
  }
  get time() {
    return this.preview?.tick ?? this.clock?.time ?? 0;
  }
  get paused() {
    return this.hold;
  }
  get speaker() {
    return this.actor;
  }
  get status() {
    return {
      ...this.card,
      preview: this.preview
        ? {
            prop: this.view.prop.toArray(),
            eye: this.view.eye.toArray(),
            target: this.view.target.toArray(),
            handoff: this.preview.handoff,
            playing: this.preview.playing,
          }
        : null,
      tick: this.time,
      shot: this.view.shot,
      fov: this.renderedFov,
      grip: this.view.grip?.kind ?? null,
      playback: this.flight.speech.current?.state ?? null,
      canAnswer: !!this.clock?.visible && this.clock?.phase === 'prompt',
      reduced: this.view.reduced,
      cues: this.sound.count,
      mix: this.flight.audioMix.context?.state ?? null,
      captioned: !!this.line,
      owner: this.directing
        ? 'director'
        : this.owns
          ? 'loading'
          : (this.visit?.access.mode ?? 'player'),
    };
  }
  snapshot = () => this.card;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  private publish() {
    const phase = this.preparing ? 'loading' : (this.clock?.phase ?? this.state);
    const tenths = Math.ceil((this.clock?.remaining ?? 0) / 12);
    const title = this.failure || this.title,
      caption = this.line
        ? `${this.line.speaker === 'socket' ? 'SOCKET' : 'JUNIPER · PA'}　${this.line.text}`
        : '';
    if (
      this.card.phase === phase &&
      this.card.title === title &&
      this.card.caption === caption &&
      this.card.tenths === tenths &&
      this.card.held === this.hold
    )
      return;
    this.card = { phase, title, caption, tenths, held: this.hold };
    for (const fn of this.listeners) fn();
  }
  bind(role: Role, binding: Binding) {
    this.view.rigs[role] = binding;
    return () => {
      if (this.view.rigs[role] === binding) delete this.view.rigs[role];
    };
  }
  // Both near and distant cuts must have traversed the live renderer under cover.
  presented() {
    if (this.preparing && !this.hold) this.warm++;
  }
  shown(clock: number) {
    if (this.clock?.phase === 'prompt' && this.time === clock && !this.hold)
      this.clock.visible = true;
  }
  key(code: string, repeat: boolean) {
    if (this.hold || repeat) return;
    if (this.state === 'failed' && code === 'KeyR') {
      this.failure = '';
      this.state = 'loading';
      this.elapsed = 0;
      const visit = this.flight.visit;
      if (visit?.crew.socket === 'failed') visit.crew.socket = 'loading';
      visit?.retry?.();
      this.publish();
      return;
    }
    if (this.state === 'ready' && code === 'Enter') this.requested = true;
    else this.clock?.input(code);
  }
  pause(value: boolean) {
    if (value === this.hold || !this.owns) return;
    this.hold = value;
    if (value) this.preview?.stop();
    if (this.clock?.phase === 'prompt') this.clock.visible = false;
    this.flight.speech.setPaused(value);
    this.sound.pause(value, this.view);
    this.publish();
  }
  private silence() {
    this.sound.stop();
    this.flight.speech.stop();
    this.line = undefined;
    this.title = '';
  }
  private release() {
    this.preview?.stop();
    this.load?.abort();
    this.load = undefined;
    this.silence();
    this.flight.speech.setPaused(false);
    if (this.actor) this.visit?.station?.cast?.release(this.actor);
    this.visit = undefined;
    this.actor = undefined;
    this.requested = false;
    this.preparing = false;
    this.loaded = false;
    this.warm = 0;
    this.clock = undefined;
    this.loop.reset();
    this.view.clear();
  }
  private fail(reason: string) {
    this.release();
    this.failure = reason;
    this.state = 'failed';
    this.publish();
  }
  reset() {
    this.release();
    this.failure = '';
    this.elapsed = 0;
    this.hold = false;
    this.state = 'loading';
    this.publish();
  }
  private valid() {
    const s = this.flight;
    return (
      this.actor &&
      this.visit &&
      this.visit === s.visit &&
      this.view.rigs.pilot &&
      this.view.rigs.socket &&
      this.visit.rig === 'ready' &&
      this.visit.crew.socket === 'ready' &&
      this.visit.reachable(this.actor) &&
      this.visit.station?.cast?.reserved === this.actor.id &&
      s.fleet.story?.attempts === this.attempt &&
      !s.fleet.story.active &&
      !s.fleet.story.pending &&
      !s.boardingBlocker &&
      !s.exploration.jump.busy &&
      s.atStorySite(this.mission.site)
    );
  }
  checkStaging(scene: Scene) {
    const visit = this.flight.visit;
    const player = visit?.access.walker?.pose.position;
    const room = visit?.station;
    if (!player || !room) throw Error('Missing rehearsal deck');
    checkRelease(scene, this.view.mark, player, room.obstacles);
  }
  private prepare(dt: number) {
    const visit = this.flight.visit;
    this.elapsed += Math.min(dt, 0.1);
    if (this.elapsed > 15 || visit?.rig === 'failed' || visit?.crew.socket === 'failed') {
      this.fail('Relay crew or berth unavailable');
      return;
    }
    const { pilot, socket } = this.view.rigs;
    if (
      !visit ||
      !pilot ||
      !socket ||
      visit.rig !== 'ready' ||
      visit.crew.socket !== 'ready' ||
      !visit.access.walker
    )
      return;
    const cast = visit.station?.cast;
    const actor = cast?.speakers.find((a) => a.id === 'socket');
    if (!actor || !cast || !visit.reachable(actor)) return;
    this.view.mark.set(actor.body.center.x, surveyDeckY, actor.body.center.z);
    try {
      checkCast(this.scene, { pilot, socket });
      this.checkStaging(this.scene);
    } catch (err) {
      this.fail(err instanceof Error ? err.message : 'Missing performance or attachment');
      return;
    }
    if (!cast.reserve(actor)) {
      this.fail('Contact occupied');
      return;
    }
    this.actor = actor;
    this.visit = visit;
    this.attempt = this.flight.fleet.story?.attempts ?? 0;
    if (this.studio) this.view.sampleAt(this.scene, 0, false);
    this.state = 'ready';
    this.publish();
  }
  private preload() {
    this.preparing = true;
    this.publish();
    const token = new AbortController();
    this.load = token;
    const state = useFlightStore.getState();
    const promises = this.scene.cues.flatMap((c) =>
      c.kind === 'line' && state.speechEnabled && state.speechVolume > 0
        ? [this.flight.speech.prepare(sceneLine(c).speaker, sceneLine(c), token.signal)]
        : [],
    );
    const timer = setTimeout(() => token.abort(), 1200);
    const ready = () => {
      clearTimeout(timer);
      if (this.load === token && this.valid()) this.loaded = true;
    };
    token.signal.addEventListener('abort', ready, { once: true });
    void Promise.allSettled(promises).then(ready);
  }
  private emit = (cue: SceneCue, seek: boolean) => {
    this.view.apply(cue);
    if (seek) return;
    const settings = useFlightStore.getState();
    if (cue.kind === 'line') {
      this.line = sceneLine(cue);
      this.lineEnd = cue.at + cue.duration;
      this.flight.speech.play(
        this.line.speaker,
        this.line,
        settings.speechEnabled ? settings.speechVolume : 0,
        cue.space,
      );
    } else if (cue.kind === 'title') {
      this.title = cue.text;
      this.titleEnd = cue.at + cue.duration;
    } else if (
      cue.kind === 'sound' &&
      (cue.sound === 'silence' || cue.sound === 'score' || settings.collisionSound)
    )
      this.sound.play(cue, this.view);
  };
  private tick = () => {
    const clock = this.clock;
    if (!clock) return;
    const before = clock.time;
    clock.step();
    if (clock.time !== before) {
      if (clock.time > before + 1) this.silence();
      if (clock.time >= this.lineEnd && this.line) {
        this.flight.speech.stop();
        this.line = undefined;
      }
      if (clock.time >= this.titleEnd) this.title = '';
      this.view.step();
    }
  };
  advance(dt: number, reduced: boolean, active: boolean) {
    if (this.state === 'gameplay') {
      const story = this.flight.fleet.story;
      if (story?.active?.beat === this.scene.beat || !story?.pending) {
        this.state = 'done';
        this.publish();
      }
      return false;
    }
    if (!this.owns) return false;
    this.pause(!active);
    if (this.hold || this.state === 'failed') return true;
    if (this.state === 'loading') {
      this.prepare(dt);
      return true;
    }
    if (!this.valid()) {
      this.fail('Return to the Port Helios checkpoint');
      return true;
    }
    if (this.studio) {
      this.preview?.advance(dt);
      return true;
    }
    if (this.state === 'ready') {
      if (!this.requested) return true;
      if (!this.preparing) this.preload();
      if (this.warm < 10 || !this.loaded) {
        this.view.sampleAt(this.scene, this.warm < 4 ? 490 : 0, reduced);
        return true;
      }
      this.preparing = false;
      this.state = 'running';
      this.clock = new Director(this.scene, this.emit);
    }
    this.loop.advance(dt, this.tick);
    if (this.clock?.phase === 'gameplay') {
      if (!this.valid() || !this.complete()) {
        this.fail('Relay checkpoint changed');
        return true;
      }
      this.release();
      this.state = 'gameplay';
      this.publish();
      return false;
    }
    this.view.sampleAt(this.scene, this.time, reduced);
    this.publish();
    return true;
  }
}
