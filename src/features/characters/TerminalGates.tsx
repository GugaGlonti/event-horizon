import { useMemo } from 'react';
import { apronY, Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { streetLink } from '@/engine/characters/settlementWalk';
import type { PelagosTerminal } from '@/engine/stations/pelagosTerminals';
import { concoursePanels } from './ConcourseScene';
import { createPanels, HangarPanels } from './HangarPanels';
import { wingShell } from './PublicWingScene';
import { deckPanels } from './SurveyDeck';

// One immutable instance batch for all berths, including unoccupied ones.
// Active visits add only moving equipment, signage, actors and room contents.
function gates(port: PelagosTerminal) {
  const site = new Concourse(port.site);
  site.floor.push(...streetLink);
  const items = concoursePanels(site);
  const deck = deckPanels();
  const wing = site.wing ? wingShell(site.wing, false) : [];
  const { panel, pieces } = createPanels();
  for (const x of port.padX) {
    for (const [batch, height] of [
      [items, 0],
      [deck, surveyDeckY],
      [wing, apronY],
    ] as const) {
      for (const piece of batch) {
        const matrix = piece.matrix.clone();
        matrix.elements[12] += x;
        matrix.elements[13] += 8 + height;
        pieces.push({ ...piece, matrix });
      }
    }
    if (port.site === 'haven') {
      // Carry the clinic's trim and illuminated cross onto the wall facing arriving ships.
      const cx = x + 18;
      panel(cx, 6.14, 37, 12.46, 0.34, 11.44, '#e7e5d7');
      panel(cx, 6.37, 37, 10, 0.19, 9.3, '#3f5b62');
      for (const s of [-1, 1]) {
        panel(cx + 4.4 * s, 4.2, 42.57, 3.05, 2.1, 0.15, '#2c4354');
        for (let i = 0; i < 5; i++)
          panel(cx + 4.4 * s, 3.51 + i * 0.34, 42.66, 2.85, 0.13, 0.14, '#68858a');
        panel(cx + s * 5.87, 4.2, 42.56, 0.36, 3.77, 0.25, '#ede7d7');
        panel(cx + s * 5.87, 5.6, 42.7, 0.29, 0.47, 0.12, '#ffc585', true);
        panel(cx + s * 6.16, 4.3, 37, 0.19, 2.1, 10.65, '#30424f');
        for (let i = 0; i < 7; i++)
          panel(cx + s * 6.29, 4.6, 32.55 + i * 1.48, 0.11, 0.98, 1.31, '#ffb964', true);
        panel(x + port.gate + s * 2.88, 8.1, -8.44, 0.27, 2.5, 0.21, '#ffd899', true);
        panel(x + 6.6 * s, 4.08, 7.63, 1.49, 3.55, 0.24, '#748e94');
        panel(x + 6.6 * s, 5.11, 7.78, 1.13, 0.37, 0.09, '#fdb958', true);
      }
      panel(cx, 4.2, 42.57, 2.36, 0.74, 0.1, '#73ffe1', true);
      panel(cx, 4.2, 42.57, 0.74, 2.36, 0.1, '#73ffe1', true);
      for (let i = 0; i < 5; i++) panel(cx, 6.48, 33.6 + i * 1.7, 8, 0.13, 1.32, '#23384a');
      for (let i = -3; i <= 3; i++) panel(x + i * 1.6, 4.23, 7.57, 0.12, 3.5, 0.13, '#6e868e');
    }
    for (const slab of site.floor) {
      if (!streetLink.includes(slab) && !slab.grade) continue;
      const length = slab.depth * Math.hypot(1, slab.grade);
      const pitch = Math.atan(slab.grade);
      panel(
        x + slab.x,
        8 + slab.height - 0.09,
        slab.z,
        slab.width,
        0.18,
        length,
        '#364960',
        false,
        0,
        pitch,
      );
      for (const side of [-1, 1]) {
        const across = slab.z === 26;
        const px = x + slab.x + (across ? 0 : side * 1.77),
          pz = slab.z + (across ? side * 1.77 : 0);
        panel(
          px,
          8 + slab.height + 0.005,
          pz,
          across ? slab.width : 0.08,
          0.01,
          across ? 0.08 : length,
          '#73ffd2',
          true,
          0,
          pitch,
        );
      }
    }
  }
  return pieces;
}
export function TerminalGates({ port }: { port: PelagosTerminal }) {
  const items = useMemo(() => gates(port), [port]);
  return <HangarPanels items={items} deck />;
}
