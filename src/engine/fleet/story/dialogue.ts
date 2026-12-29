import { z } from 'zod';
import script from '@/engine/characters/dialogue/missions.json';
import { mood } from '@/engine/characters/dialogueContent';
import { face, roster } from '../career';

export const lineId = z
  .string()
  .regex(/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/)
  .max(64);
const key = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const line = z.strictObject({
  id: lineId,
  speaker: face,
  mood,
  audio: lineId.optional(),
  laugh: z.boolean().optional(),
  text: z
    .string()
    .trim()
    .min(1)
    .max(144)
    .refine((t) => !/[{}]/.test(t.replace('{pilot}', '')), 'Unknown or repeated slot'),
});
const choice = z
  .strictObject({
    id: key,
    label: z.string().trim().min(1).max(64),
    next: lineId.optional(),
    result: key.optional(),
    fact: key.optional(),
  })
  .refine((c) => !!c.next !== !!c.result, 'Choice requires one destination');
const node = line.extend({
  next: lineId.optional(),
  choices: z.array(choice).min(1).max(6).optional(),
});
const hail = line.extend({ priority: z.enum(['story', 'banter']) });
export const routes = z.strictObject({
  briefing: lineId.optional(),
  terminal: lineId,
  hail: z.array(lineId).min(1).max(6),
});
export type Routes = z.infer<typeof routes>;
export type Node = z.infer<typeof node>;
export type Hail = z.infer<typeof hail>;
export type Line = z.infer<typeof line>;
export type Reply = NonNullable<Node['choices']>[number];

export function readDialogue(input: unknown) {
  const data = z
    .strictObject({ nodes: z.array(node).max(256), radio: z.array(hail).max(128) })
    .parse(input);
  const all = [...data.nodes, ...data.radio];
  if (new Set(all.map((l) => l.id)).size !== all.length) throw Error('Duplicate mission line');
  for (const l of all) {
    if (!l.id.startsWith(`${l.speaker}.`)) throw Error(`${l.id} speaker mismatch`);
    if (l.audio && (!l.audio.startsWith(`${l.speaker}.`) || l.text.includes('{pilot}')))
      throw Error(`${l.id} invalid recording`);
  }
  const byId = new Map(data.nodes.map((l) => [l.id, l]));
  function get(id: string) {
    const value = byId.get(id);
    if (!value) throw Error(`Missing dialogue node ${id}`);
    return value;
  }
  const done = new Set<string>();
  function visit(n: Node, path: Set<string>) {
    if (path.has(n.id)) throw Error(`Cycle at ${n.id}`);
    if (done.has(n.id)) return;
    if (!!n.next === !!n.choices) throw Error(`${n.id} requires a next line or choices`);
    path.add(n.id);
    if (n.next) visit(get(n.next), path);
    const ids = new Set<string>();
    for (const c of n.choices ?? []) {
      if (ids.has(c.id)) throw Error(`${n.id} duplicate choice`);
      ids.add(c.id);
      if (c.next) visit(get(c.next), path);
    }
    path.delete(n.id);
    done.add(n.id);
  }
  for (const n of data.nodes) visit(n, new Set());
  function route(
    root: string,
    results: string[],
    actor?: string,
    hasFact?: (fact: string) => boolean,
  ) {
    const reachable = new Set<string>();
    function walk(id: string) {
      if (reachable.has(id)) return;
      reachable.add(id);
      if (reachable.size > 24) throw Error(`${root} exceeds conversation budget`);
      const n = get(id);
      if (actor && n.speaker !== actor) throw Error(`${id} wrong local speaker`);
      if (n.next) walk(n.next);
      if (n.choices) {
        for (const c of n.choices) {
          if (c.next && (!c.fact || !hasFact || hasFact(c.fact))) walk(c.next);
          if (c.result && !results.includes(c.result)) throw Error(`${id} unknown outcome`);
        }
        for (const r of results)
          if (!n.choices.some((c) => c.result === r && !c.fact))
            throw Error(`${id} missing required branch ${r}`);
      }
    }
    walk(root);
    return reachable;
  }
  function radio(id: string) {
    const line = data.radio.find((l) => l.id === id);
    if (!line) throw Error(`Missing hail ${id}`);
    return line;
  }
  function validate(
    r: Routes,
    results: string[],
    actor: string | undefined,
    facts: ReadonlySet<string>,
  ) {
    if (!!r.briefing !== !!actor) throw Error('Missing or unexpected contact briefing');
    const reachable = [
      ...route(r.terminal, results),
      ...(r.briefing ? route(r.briefing, ['accept'], actor) : []),
    ];
    for (const id of reachable) {
      for (const c of get(id).choices ?? []) {
        if (c.fact && !facts.has(c.fact)) throw Error(`${id} unknown fact ${c.fact}`);
      }
    }
    if (new Set(r.hail).size !== r.hail.length) throw Error('Duplicate hail');
    for (const id of r.hail) radio(id);
  }
  return { all, get, radio, route, validate };
}
export const dialogue = readDialogue(script);
export function personalize<T extends Line>(line: T, pilot: string) {
  return { ...line, text: line.text.replace('{pilot}', () => pilot) };
}
export function transcript(line: Line, pilot: string) {
  return `${roster[line.speaker].name} / ${personalize(line, pilot).text}`;
}
