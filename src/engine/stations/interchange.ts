import { box } from '@/engine/characters/boardingLayout';
import { kitPlan, tread } from './structureKit';

// Four-sided room and shared entrance module. Openings own their surrounding
// bulkhead so the same bay can be a corner, a T junction or a crossroads.
export function crossroads(name: string, span = 12) {
  const p = kitPlan('cross', name, span, 5, span);
  const center = 2 - span / 2;
  p.spawn = [0, 0, center];
  p.floor.push(tread(0, 0, center, span, span));
  p.obstacles.push(box(0, 4.87, center, span, 0.26, span));
  p.pieces.push(
    { model: 'Hall', at: [0, 0, 0] },
    { model: 'Roof', at: [0, 0, 0], layer: 'roof' },
    { model: 'Floor', at: [0, 0, 0], layer: 'deck' },
  );
  for (const x of [-1, 1])
    for (const d of [-1, 1])
      p.obstacles.push(
        box(x * (span / 2 - 0.36), 2.4, center + d * (span / 2 - 0.36), 0.86, 4.8, 0.86),
      );
  p.site = {
    masses: [{ id: 'pavilion', at: [0, 2.5, center], size: [span, 5, span] }],
    openings: ['entry', 'east', 'exit', 'west'].map((id, i) => {
      const turn = (i * Math.PI) / 2;
      return {
        id,
        turn,
        at: [(span / 2) * Math.sin(turn), 0, center + (span / 2) * Math.cos(turn)],
        span,
        height: 5,
      };
    }),
    marks: [
      { id: 'center', kind: 'route', at: p.spawn },
      { id: 'view', kind: 'camera', at: [0, 2.3, 1] },
    ],
  };
  return p;
}
