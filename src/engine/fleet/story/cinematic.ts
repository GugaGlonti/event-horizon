import { z } from 'zod';
import { radioContacts } from '@/engine/characters/crewDialogue';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { portModels } from '@/engine/stations/portModules';
import { dialogue, lineId } from './dialogue';
import type { Mission } from './schedule';
import { Timeline } from './timeline';

// Bind only at an admitted departure. A staged failure never emits onDepart.
export function crossingCamera(
  mission: Mission | undefined,
  active: { beat: string; attempt: number } | null | undefined,
  source: string,
  destination: string | null | undefined,
) {
  if (
    !mission?.crossing ||
    !active ||
    active.beat !== mission.beat ||
    source !== mission.site.system ||
    destination !== mission.crossing.destination
  )
    return undefined;
  return { attempt: active.attempt, beat: active.beat, camera: mission.crossing.camera };
}
const id = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const tick = z
  .int()
  .nonnegative()
  .max(120 * 120);
const xyz = z
  .tuple([z.number(), z.number(), z.number()])
  .refine((p) => p.every((n) => Math.abs(n) <= 4000));
const role = z.enum(['socket', 'pilot']);
const lens = z.tuple([
  z.number().min(20).max(85),
  z.number().positive().max(5000),
  z.number().min(0.25).max(2),
]);
const shot = z.strictObject({
  id,
  at: tick,
  anchor: z.enum(['mark', 'Head', 'ForePawL']),
  eye: xyz,
  end: xyz,
  target: xyz,
  lens,
  endLens: lens,
  blend: tick,
  shake: z.number().min(0).max(0.04),
});
const cue = z.strictObject({ id, at: tick });
const event = z.discriminatedUnion('kind', [
  cue.extend({ kind: z.literal('title'), text: z.string().min(1).max(80), duration: tick }),
  cue.extend({
    kind: z.literal('line'),
    line: lineId,
    duration: tick,
    space: z.enum(['lounge', 'pa']),
  }),
  cue.extend({
    kind: z.literal('sound'),
    sound: z.enum(['pulse', 'score', 'report', 'silence']),
    gain: z.number().min(0).max(1),
  }),
  cue.extend({ kind: z.literal('light'), power: z.number().min(0).max(5), dust: z.boolean() }),
  cue.extend({
    kind: z.literal('attach'),
    role,
    bone: z.enum(['Jaw', 'Head', 'ForePawL']),
    offset: xyz,
  }),
  cue.extend({ kind: z.literal('release'), position: xyz, velocity: xyz, damaged: z.boolean() }),
  cue.extend({
    kind: z.literal('pose'),
    role,
    clip: z.enum(['Idle', 'Listen', 'Talk', 'Stressed', 'Happy']),
    look: z.enum(['partner', 'relay']),
    pitch: z.number().min(-0.6).max(0.6),
  }),
]);
export const sceneSchema = z.strictObject({
  version: z.literal(1),
  id,
  revision: z.int().positive(),
  beat: id,
  station: id,
  prop: z.literal('Parts case'),
  // Small lateral marks stay inside the clear patch around each rehearsal anchor.
  blocking: z
    .strictObject({
      pilot: z.number().min(-0.24).max(0.24),
      socket: z.number().min(-0.24).max(0.24),
    })
    .optional(),
  shots: z.array(shot).min(1).max(32),
  cues: z.array(event).max(128),
  prompt: z.strictObject({
    id,
    at: tick,
    window: tick,
    key: z.literal('KeyE'),
    text: z.string().min(1).max(60),
    retry: z.literal('prompt'),
  }),
  exit: z.strictObject({
    at: tick,
    control: z.literal('walking'),
    objective: z.literal('briefing'),
    attachment: z.literal('clear'),
    skip: z.literal('next-action'),
    node: lineId,
  }),
});
export type Scene = z.infer<typeof sceneSchema>;
export type SceneCue = Scene['cues'][number];
export type Role = z.infer<typeof role>;
export type SceneCast = Record<Role, { clips: readonly string[]; bones: readonly string[] }>;
export function sceneLine(cue: Extract<SceneCue, { kind: 'line' }>) {
  if (cue.space === 'lounge') return dialogue.get(cue.line);
  const intercom = radioContacts.find((c) => c.greeting.id === cue.line);
  if (!intercom) throw Error('Missing intercom take');
  return { ...intercom.greeting, speaker: intercom.speaker };
}
export function readScene(input: unknown, mission: Mission) {
  const s = sceneSchema.parse(input);
  const { prompt, exit } = s;
  if (
    mission.beat !== s.beat ||
    mission.site.station !== s.station ||
    s.station !== walkingPorts.helios.station ||
    mission.entry?.kind !== 'contact' ||
    mission.entry.actor !== 'socket' ||
    mission.dialogue?.briefing !== exit.node ||
    !dialogue.get(exit.node).next ||
    !Object.hasOwn(portModels, s.prop)
  )
    throw Error('Unbound scene');
  if (
    !prompt.at ||
    !prompt.window ||
    prompt.window > 3600 ||
    prompt.at >= exit.at ||
    s.shots[0]?.at !== 0
  )
    throw Error('Invalid interactive window');
  const keys = new Set([prompt.id]);
  let previous = -1,
    blendEnd = 0;
  for (const shot of s.shots) {
    if (
      keys.has(shot.id) ||
      shot.at <= previous ||
      shot.at < blendEnd ||
      shot.at >= exit.at ||
      shot.at + shot.blend > exit.at ||
      (!shot.at && shot.blend)
    )
      throw Error('Conflicting shots');
    keys.add(shot.id);
    previous = shot.at;
    blendEnd = shot.at + shot.blend;
  }
  previous = -1;
  const owners = new Set<string>();
  let lineEnd = 0,
    titleEnd = 0,
    attached = false;
  for (const cue of s.cues) {
    const owner =
      cue.kind === 'pose'
        ? cue.role
        : cue.kind === 'attach' || cue.kind === 'release'
          ? 'prop'
          : cue.kind;
    const claim = `${cue.at}/${owner}`;
    if (keys.has(cue.id) || owners.has(claim) || cue.at < previous || cue.at >= exit.at)
      throw Error('Conflicting cues');
    keys.add(cue.id);
    owners.add(claim);
    previous = cue.at;
    if (cue.kind === 'line' || cue.kind === 'title') {
      const end = cue.at + cue.duration;
      if (!cue.duration || end > exit.at || (cue.at < prompt.at && end > prompt.at))
        throw Error('Invalid duration');
      if (cue.kind === 'line') {
        if (
          cue.at < lineEnd ||
          sceneLine(cue).speaker !== (cue.space === 'pa' ? 'juniper' : 'socket')
        )
          throw Error('Invalid speaker');
        lineEnd = end;
      } else {
        if (cue.at < titleEnd) throw Error('Overlapping titles');
        titleEnd = end;
      }
    }
    if (cue.kind === 'attach') {
      if (Math.hypot(...cue.offset) > 0.35) throw Error('Grip outside reach');
      attached = true;
    }
    if (cue.kind === 'release') {
      if (
        !attached ||
        cue.position[1] < 0.052 ||
        cue.position[1] > 0.8 ||
        Math.hypot(cue.position[0], cue.position[2]) > 0.8 ||
        Math.hypot(...cue.velocity) > 2 ||
        Math.hypot(cue.velocity[0], cue.velocity[2]) > 1
      )
        throw Error('Invalid release');
      attached = false;
    }
    if (cue.kind === 'pose' && cue.role === 'socket' && cue.clip === 'Idle')
      throw Error('Expected facial clip');
    if (cue.kind === 'pose' && cue.role === 'pilot' && cue.clip !== 'Idle')
      throw Error('Pilot needs planted paws');
  }
  if (!s.cues.some((c) => c.kind === 'line' && c.line === s.exit.node && c.at < s.prompt.at))
    throw Error('The briefing must play before the input window');
  return s;
}
export function checkCast(scene: Scene, cast: SceneCast) {
  for (const shot of scene.shots)
    if (shot.anchor !== 'mark' && !cast.socket.bones.includes(shot.anchor))
      throw Error('Missing shot bone');
  for (const c of scene.cues) {
    if (c.kind === 'pose' && !cast[c.role].clips.includes(c.clip))
      throw Error('Missing action clip');
    if (c.kind === 'attach' && !cast[c.role].bones.includes(c.bone))
      throw Error('Missing attachment bone');
  }
}

export type Phase = 'playing' | 'prompt' | 'miss' | 'reaction' | 'gameplay';

export class Director extends Timeline<SceneCue, Scene> {}
