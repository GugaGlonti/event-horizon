import { useMemo } from 'react';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { streetLink } from '@/engine/characters/settlementWalk';
import type { PelagosTerminal } from '@/engine/stations/pelagosTerminals';
import { installation, serviceFit, streetFit } from '@/engine/stations/portModules';
import type { rime } from '@/engine/stations/rime';
import { concoursePanels } from './ConcourseScene';
import { createPanels, HangarPanels } from './HangarPanels';
import { PortInserts } from './PortInserts';
import { install } from './portParts';

// Ship equipment and actors are visit-owned. Every permanent part is in
// station coordinates, including public rooms shared by all pad frames.
export function gates(port: PelagosTerminal | typeof rime, owners?: string[]) {
  const site = new Concourse(port.site);
  site.floor.push(...streetLink);
  const { panel, pieces } = createPanels();
  const level = 8 + surveyDeckY;
  const paint = port.site === 'rime' ? '#657487' : port.site === 'haven' ? '#466368' : '#505e6d';
  for (const x of port.padX)
    for (const slab of site.plan.floor)
      panel(x + slab.x, (level + 2) / 2, slab.z, slab.width, level - 2, slab.depth, paint);
  if (owners) while (owners.length < pieces.length) owners.push('TerminalGates/Terminal apron');
  for (const x of port.padX) {
    const local: string[] = [];
    const key = String(x);
    for (const piece of concoursePanels(site, owners ? local : undefined, key)) {
      piece.matrix.elements[12] += x;
      piece.matrix.elements[13] += 8;
      pieces.push(piece);
    }
    owners?.push(...local);
    for (const part of streetFit(port.site, x)) install(pieces, port.site, part, owners);
    for (const slab of streetLink) {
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
      for (const s of [-1, 1]) {
        const across = slab.z === 26;
        panel(
          x + slab.x + (across ? 0 : s * 1.77),
          8 + slab.height + 0.005,
          slab.z + (across ? s * 1.77 : 0),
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
    if (owners)
      while (owners.length < pieces.length) owners.push(`TerminalGates/Street connection#${x}`);
  }
  for (const part of serviceFit(port.site)) {
    if (part.model === 'Diagnostic bed') continue;
    part.at[1] += level;
    install(pieces, port.site, part, owners);
  }
  if (port.site !== 'rime')
    for (const x of port.waitingRows)
      install(
        pieces,
        port.site,
        installation('Waiting bank', String(x), x, port.waitingZ, 0, level),
        owners,
      );
  return pieces;
}
export function TerminalGates({
  port,
  supply,
  inspect = false,
}: {
  port: PelagosTerminal | typeof rime;
  supply?: { value: number };
  inspect?: boolean;
}) {
  const { items, owners } = useMemo(() => {
    const owners = inspect ? ([] as string[]) : null;
    return { items: gates(port, owners ?? undefined), owners };
  }, [port, inspect]);
  return (
    <>
      <HangarPanels supply={supply} items={items} deck owners={owners} />
      <PortInserts site={port.site} />
    </>
  );
}
