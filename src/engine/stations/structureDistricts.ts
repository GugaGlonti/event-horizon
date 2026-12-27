import { box } from '@/engine/characters/boardingLayout';
import { type Assembly, joinKits, type KitPlan, kitPlan, tread } from './structureKit';

// A transverse transfer hall owns the single uninterrupted floor between district entrances.
export const laneWidth = 20;
export function districtAssembly(
  approach: KitPlan[],
  branches: { label: string; plans: KitPlan[] }[],
): Assembly {
  if (branches.length % 2 !== 1 || branches.length > 5 || !branches.length)
    throw Error('Centre the terminal on an odd number of districts');
  const used = new Set<string>();
  for (const p of [...approach, ...branches.flatMap((b) => b.plans)]) {
    if (used.has(p.id) || p.id === 'hub') throw Error('Duplicate section');
    used.add(p.id);
  }
  const terminal = joinKits(approach);
  const { sections, seams } = terminal;
  const exit = seams.pop();
  if (exit?.y !== 0) throw Error('Terminal must dock at ground level');
  const width = branches.length * laneWidth;
  const hub = kitPlan('hub', 'Grand interchange', width, 5.6, 12);
  hub.spawn = [0, 0, -3];
  hub.floor.push(tread(0, 0, -4, width, 12));
  hub.obstacles.push(box(0, 5.5, -4, width, 0.2, 12));
  for (const side of [-1, 1])
    hub.obstacles.push(box(side * (width / 2 - 0.07), 2.75, -4, 0.14, 5.5, 12));
  hub.pieces.push(
    { model: 'Hall', at: [0, 0, 0] },
    { model: 'Roof', at: [0, 0, 0], layer: 'roof' },
    { model: 'Floor', at: [0, 0, 0], layer: 'deck' },
  );
  const z = -terminal.length;
  sections.push({ plan: hub, x: 0, y: 0, z });
  const districts = [{ start: 0, label: 'Terminal / Berths' }];
  let length = 0,
    height = hub.height;
  for (const [i, { label, plans }] of branches.entries()) {
    if (plans.some((p) => p.width > laneWidth)) throw Error('District crosses its boundary');
    const branch = joinKits(plans);
    districts.push({ start: sections.length, label });
    const x = (i - (branches.length - 1) / 2) * laneWidth;
    for (const s of branch.sections) sections.push({ ...s, x, z: s.z + z - hub.length });
    for (const [j, s] of branch.seams.entries()) {
      seams.push({
        ...s,
        x,
        z: s.z + z - hub.length,
        ...(j === 0 ? { cap: false, width: laneWidth, height: hub.height } : {}),
      });
    }
    seams.push({ ...exit, x, width: laneWidth, height: hub.height, cap: x !== 0 });
    hub.signs.push({ text: label, at: [x, 3.8, -9.8], width: 4.7 });
    for (const side of [-1, 1]) {
      const neighbor = branches[i + side];
      if (neighbor)
        hub.signs.push({
          text: side < 0 ? `← ${neighbor.label}` : `${neighbor.label} →`,
          at: [x + side * 5, 2.52, -9.66],
          width: 4.22,
        });
    }
    if (x === 0)
      hub.signs.push({ text: 'TERMINAL  /  BERTHS', at: [0, 3.8, 1.8], turn: Math.PI, width: 4.7 });
    length = Math.max(length, branch.length);
    height = Math.max(height, branch.height);
  }
  return {
    sections,
    seams,
    length: length + terminal.length + hub.length,
    width,
    height: Math.max(height, terminal.height),
    districts,
  };
}
