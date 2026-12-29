import { z } from 'zod';
import type { profileFor } from './reports';

export type Profile = NonNullable<ReturnType<typeof profileFor>>;
const counts = z.object({ triangles: z.number(), calls: z.number() });
const frame = z.object({
  id: z.number(),
  start: z.number(),
  pad: z.string(),
  pilot: z.string(),
  resources: counts,
  groups: z.record(z.string(), counts),
});
const trace = z.object({
  truncated: z.literal(false),
  mode: z.literal('frame'),
  collectedAt: z.number(),
  frames: z.array(frame).min(2).max(16384),
});
export type Frame = z.infer<typeof frame>;
export function parseTrace(data: unknown, pick: Pick<Profile, 'n' | 'collectedAt' | 'stages'>) {
  const result = trace.safeParse(data);
  if (!result.success) return;
  const { frames, collectedAt } = result.data;
  // A local capture can be replaced while the published report stays the same.
  if (frames.length !== pick.n || Math.abs(collectedAt - pick.collectedAt) > 0.001) return;
  let index = 0;
  for (const stage of pick.stages) {
    for (let i = 0; i < stage.n; i++) {
      const f = frames[index],
        prev = frames[index - 1];
      if (
        !f ||
        `${f.pad}/${f.pilot}` !== stage.label ||
        (prev && (f.id !== prev.id + 1 || f.start <= prev.start))
      )
        return;
      index++;
    }
  }
  return index === frames.length ? frames : undefined;
}

export function intervals(frames: Frame[]) {
  const points = frames.slice(1).map((current, i) => ({
    frame: current,
    // Remove binary subtraction noise at the strict 33.4 ms boundary.
    ms: Math.round(1000 * (current.start - (frames[i]?.start ?? current.start))) / 1000,
  }));
  return { points, ...intervalStats(points) };
}

export function intervalStats(points: { ms: number }[]) {
  const sorted = points.map((p) => p.ms).sort((a, b) => a - b);
  return {
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    long: points.filter((p) => p.ms > 33.4).length,
  };
}

export function byStage(profile: Profile, frames: Frame[] | undefined) {
  let offset = 0;
  return profile.stages.map((stage) => {
    const slice = frames?.slice(offset, offset + stage.n);
    offset += stage.n;
    return { ...stage, frames: slice, stats: slice ? intervals(slice) : undefined };
  });
}
export function geometryGroups(frames: Frame[], metric: 'triangles' | 'calls') {
  const sums = new Map<string, number>();
  for (const f of frames)
    for (const [name, counts] of Object.entries(f.groups)) {
      sums.set(name, (sums.get(name) ?? 0) + counts[metric]);
    }
  return Array.from(sums, ([name, total]) => ({ name, amount: total / frames.length })).sort(
    (a, b) => b.amount - a.amount,
  );
}
