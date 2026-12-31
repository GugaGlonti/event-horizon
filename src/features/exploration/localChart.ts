import type { NavigationContact } from '@/engine/navigation/contacts';
import type { Position3 } from '@/engine/world/worldTypes';

/** Shared X/Z chart with schematic station and moon separation for legibility. */
export function localChart(bodies: readonly { id: string; position: Position3 }[]) {
  const range =
    Math.max(1, ...bodies.map((body) => Math.hypot(body.position[0], body.position[2]))) * 1.2;
  const project = (position: Position3) =>
    [50 + (position[0] / range) * 42, 50 + (position[2] / range) * 42] as const;
  const marker = (body: NavigationContact) => {
    const position = bodies.find((candidate) => candidate.id === body.id)?.position ?? [0, 0, 0];
    const direct = project(position);
    if (body.kind === 'station') {
      const parent = bodies.find((p) => p.id === body.parentId);
      const base = project(parent?.position ?? position);
      return [base[0] + 8, base[1] + 7] as const;
    }
    if (body.kind !== 'moon') return direct;
    const parent = bodies.find((candidate) => candidate.id === body.parentId)?.position ?? [
      0, 0, 0,
    ];
    const base = project(parent);
    const dx = position[0] - parent[0],
      dz = position[2] - parent[2];
    const length = Math.max(1, Math.hypot(dx, dz));
    return [base[0] + (dx / length) * 7, base[1] + (dz / length) * 7] as const;
  };
  return { project, marker };
}
