import { z } from 'zod';
import { stations, TernDeck } from '@/engine/characters/ternDeck';
import { Timeline } from '../timeline';
import { chapterId, draft, wreck } from './bindings';
import { axis, dt, Run, Sortie } from './combat';
import { lines } from './lines';
import { Pursuit } from './pursuit';

export const checkpoints = [
  'credits',
  'pin',
  'forest',
  'aft',
  'turret',
  'attack',
  'retreat',
  'black',
] as const;
export type Checkpoint = (typeof checkpoints)[number];
export type Phase =
  | Checkpoint
  | 'clearing'
  | 'counter'
  | 'boarding'
  | 'climb'
  | 'tunnel'
  | 'arrival'
  | 'failure';
const cuts: Partial<Record<Phase, [number, Phase]>> = {
  credits: [6, 'clearing'],
  clearing: [126, 'pin'],
  counter: [7.6, 'forest'],
  boarding: [17, 'climb'],
  climb: [13, 'aft'],
  tunnel: [140, 'arrival'],
  arrival: [43, 'attack'],
  failure: [53, 'black'],
};
export const openingCuts = [
  0, 4, 10, 14, 19, 23, 27, 33, 38, 44, 53, 67, 70, 73, 79, 83, 86, 89, 91, 95, 99, 104, 108, 114,
  115, 116, 118, 120, 122, 124,
];
export const receipt = {
  mission: chapterId,
  draft,
  panel: 126,
  system: 'solara',
  body: wreck.body,
  latitude: wreck.latitude,
  longitude: wreck.longitude,
  roll: 1.55,
  player: 'unconscious',
  bear: 'injured',
  pilot: 'kl-9',
  packet: 'hold-deck',
} as const;
export const saveSchema = z
  .strictObject({
    version: z.literal(1),
    mission: z.literal(chapterId),
    draft: z.literal(draft),
    checkpoint: z.enum(checkpoints),
    scars: z.int().min(0).max(18),
    receipt: z
      .strictObject({
        mission: z.literal(chapterId),
        draft: z.literal(draft),
        panel: z.literal(126),
        system: z.literal('solara'),
        body: z.literal(wreck.body),
        latitude: z.literal(wreck.latitude),
        longitude: z.literal(wreck.longitude),
        roll: z.literal(1.55),
        player: z.literal('unconscious'),
        bear: z.literal('injured'),
        pilot: z.literal('kl-9'),
        packet: z.literal('hold-deck'),
      })
      .optional(),
  })
  .refine((s) => (s.checkpoint === 'black') === !!s.receipt);
export type Save = z.infer<typeof saveSchema>;
export const chapterKey = 'event-horizon:offline:mission-01:v1';
export const trialKey = 'event-horizon:story-lab:mission-01:v1';
export function record(checkpoint: Checkpoint, scars = 0): Save {
  return {
    version: 1,
    mission: chapterId,
    draft,
    checkpoint,
    scars,
    ...(checkpoint === 'black' ? { receipt } : {}),
  };
}

type Caption = (typeof lines)[number];
function track(phase: Phase, window: number, say: (line: Caption) => void) {
  const at = Math.round((cuts[phase]?.[0] ?? 0) * 120);
  const cues = lines.filter((l) => l.phase === phase).map((line) => ({ at: line.at * 120, line }));
  const scene = { cues, prompt: { at, key: 'KeyE', window }, exit: { at: at + 1 } };
  const director = new Timeline<(typeof cues)[number], typeof scene>(scene, (cue) => say(cue.line));

  return director;
}

export class Chapter {
  phase: Phase = 'credits';
  checkpoint: Checkpoint = 'credits';
  ticks = 0;
  clock = 0;
  failed = '';
  paused = true;
  extended = false;
  quiet = false;
  reduced = false;
  presented = false;
  private destinationReady = false;
  private skipArrival = false;
  get covered() {
    return this.phase === 'arrival' && !this.destinationReady;
  }
  destinationFrame() {
    if (!this.covered) return;
    this.destinationReady = true;
    if (this.skipArrival) this.enter('attack');
  }
  keys = new Set<string>();
  blocked = new Set<string>();
  run = new Run();
  crew = new TernDeck();
  chase = new Pursuit();
  get aftDistance() {
    const p = this.crew.walker('player')?.pose.position;
    return p ? Math.hypot(p.x - stations.gunner.x, p.z - stations.gunner.z) : 0;
  }
  flight = new Sortie();
  private director!: ReturnType<typeof track>;
  private caption: Caption | undefined;
  private persist: (save: Save) => void;
  constructor(start: Phase = 'credits', persist: (save: Save) => void = () => {}, scars = 0) {
    this.persist = persist;
    this.enter(start, false);
    if (start === 'retreat') this.flight.scars = scars;
  }
  get time() {
    return this.ticks / 120;
  }
  get skippable() {
    return !!cuts[this.phase];
  }
  get window() {
    return this.extended ? 12 : 4;
  }
  get marks() {
    return this.phase === 'credits'
      ? 0
      : this.phase !== 'clearing' || this.time >= 120
        ? 2
        : this.time >= 116
          ? 1
          : 0;
  }
  get line() {
    const rush = this.phase === 'turret' && this.chase.wave === 2;
    const t = rush ? this.chase.elapsed : this.time;
    const line = cuts[this.phase]
      ? this.caption
      : lines.findLast((l) => l.phase === (rush ? 'rush' : this.phase) && l.at <= t);
    return line && t - line.at < Math.max(2.6, line.text.length / 14 + 0.6) ? line : null;
  }
  get objective() {
    switch (this.phase) {
      case 'pin':
        return 'Counter';
      case 'forest':
        return this.run.wave === 3
          ? this.run.companion < 48
            ? 'Cover the boarding crew'
            : 'Board the shuttle'
          : this.run.wave === 1
            ? 'Break through the ambush'
            : 'Clear the ramp';
      case 'aft':
        return 'Reach the rear guns';
      case 'turret':
        return this.chase.wave === 1
          ? 'Stop the three fighters'
          : this.chase.wave === 0
            ? 'Stand by'
            : 'Hold them off until launch';
      case 'attack':
        return 'Destroy the tracking array';
      case 'retreat':
        return 'Break away and jump';
      default:
        return '';
    }
  }
  private enter(next: Phase, save = true) {
    const previous = this.phase;
    this.release();
    this.phase = next;
    this.ticks = 0;
    this.failed = '';
    this.presented = false;
    this.caption = undefined;
    this.director = track(next, this.window * 120, (line) => {
      this.caption = line;
    });
    if (next === 'arrival') this.destinationReady = false;
    if (next === 'forest') this.run = new Run();
    if (
      next === 'boarding' ||
      (next === 'climb' && previous !== 'boarding') ||
      (next === 'aft' && previous !== 'climb') ||
      (next === 'turret' && previous !== 'aft')
    ) {
      this.crew = new TernDeck();
      this.crew.board('kl-9', 'pilot');
      this.crew.board('player', next === 'turret' ? 'gunner' : 'copilot');
    }
    if (next === 'aft') {
      this.crew.stand('player');
      this.chase = new Pursuit();
    }
    if (next === 'turret') {
      if (previous !== 'aft') this.chase = new Pursuit();
      this.chase.engage();
    }
    if (next === 'attack') this.flight = new Sortie();
    if (next === 'retreat') {
      if (!save) this.flight = new Sortie(true);
      this.flight.shield = 0;
      this.flight.hull = 28;
      this.flight.aligned = false;
    }
    if (checkpoints.some((id) => id === next)) {
      this.checkpoint = next as Checkpoint;
      if (save) this.persist(record(this.checkpoint, this.flight.scars));
    }
  }
  release() {
    this.run.pending = undefined;
    this.run.pistol.cancelTrigger();
    for (const key of this.keys) this.blocked.add(key);
    this.keys.clear();
  }
  pause() {
    this.release();
    this.paused = true;
  }
  up(key: string) {
    if (
      this.phase === 'forest' &&
      key === 'Space' &&
      this.keys.has(key) &&
      this.run.pistol.model === 'nova'
    )
      this.run.pending = 'release';
    this.keys.delete(key);
    this.blocked.delete(key);
  }
  down(key: string) {
    if (this.paused || this.blocked.has(key) || this.keys.has(key)) return;
    if (this.failed) {
      if (key === 'KeyR') this.enter(this.checkpoint);
      return;
    }
    this.keys.add(key);
    if (this.phase === 'forest') {
      if (key === 'Space') this.run.pending = 'fire';
      if (key === 'KeyR') this.run.pending = 'reload';
    }
    if (key === 'Enter') {
      if (this.covered) {
        this.skipArrival = true;
        return;
      }
      const cut = cuts[this.phase];
      if (cut) {
        this.director.input(key);
        this.director.step();
        this.enter(cut[1]);
      } else if (this.phase === 'retreat' && this.time >= 11 && this.flight.aligned)
        this.enter('failure');
    }
    if (key === 'KeyE' && this.phase === 'pin' && this.presented) {
      this.director.visible = true;
      this.director.input(key);
      this.director.step();
      if (this.director.phase === 'reaction') this.enter('counter');
    }
    if (key === 'KeyC' && (this.phase === 'attack' || this.phase === 'retreat'))
      this.flight.cockpit = !this.flight.cockpit;
  }
  step = () => {
    if (
      this.paused ||
      this.failed ||
      this.phase === 'black' ||
      this.covered ||
      (this.phase === 'pin' && !this.presented)
    )
      return;
    this.clock++;
    this.ticks++;
    const cut = cuts[this.phase];
    if (cut) {
      this.director.step();
      if (this.director.phase === 'prompt') this.enter(cut[1]);
      return;
    }
    switch (this.phase) {
      case 'pin':
        this.director.visible = true;
        if (this.ticks === 1) this.director.remaining = this.window * 120;
        this.director.step();
        if (this.director.phase === 'miss') this.failed = 'Counter missed';
        break;
      case 'aft':
        this.chase.cruise();
        this.crew.step(
          'player',
          dt,
          axis(this.keys, 'KeyW', 'KeyS'),
          axis(this.keys, 'KeyD', 'KeyA'),
          axis(this.keys, 'ArrowLeft', 'ArrowRight'),
        );
        if (this.crew.nearest('player') === 'gunner' && this.crew.sit('player'))
          this.enter('turret');
        break;
      case 'forest':
        if (this.run.step(this.keys)) this.enter('boarding');
        else if (this.run.health <= 0) this.failed = 'Caught in the crossfire';
        break;
      case 'turret':
        if (this.crew.station('player') === 'gunner' && this.chase.step(this.keys))
          this.enter('tunnel');
        else if (this.chase.shield <= 0) this.failed = 'Rear shield lost';
        break;
      case 'attack':
      case 'retreat':
        this.flight.step(this.keys, this.time, this.phase === 'retreat');
        if (this.flight.hull <= 0) this.failed = 'Shuttle lost';
        else if (
          this.phase === 'attack' &&
          (this.flight.hull <= 32 ||
            this.time >= 30 ||
            (this.flight.scars >= 12 && this.time >= 12))
        )
          this.enter('retreat');
    }
    if (this.failed) this.release();
  };
}
