import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { boardingLabel } from '@/engine/characters/boardingLayout';
import type { Concourse } from '@/engine/characters/concourse';
import {
  destinations,
  type WalkingDestination,
  walkingRoute,
} from '@/engine/characters/portDirectory';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { WorkshopFocus } from './hangarVisit';

const details = {
  juniper: 'Night relay',
  'night-shift': 'Café menu',
  clinic: 'Receiving',
  supply: 'Dispatch',
  relay: 'Communications',
  power: 'Local circuit',
  pip: 'Courier',
  socket: 'Mechanic',
  maintenance: 'Repair and refuel',
  ship: 'Return to ship',
  apron: 'Outdoor walkway',
};

// The same local bends used for guidance, with the long outdoor ramp compressed.
function DeckPlan({ site, selected }: { site: Concourse; selected: WalkingDestination }) {
  const scaleX = (x: number) => 141 + x * 14;
  const scaleZ = (z: number) => 101 + (site.surface && z > 0 ? z * 1.94 : z * 9);
  const start = site.service.center;
  const path = [start, ...walkingRoute(site, selected, start)];
  const end = path.at(-1) ?? start;
  const points = path.map((p) => `${scaleX(p.x)},${scaleZ(p.z)}`).join(' ');
  return (
    <svg
      viewBox="0 0 472 188"
      className="w-full bg-space text-[12px] tracking-wider"
      aria-hidden="true"
    >
      <defs>
        <pattern id="deck-grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0H0V12" fill="none" stroke="currentColor" opacity=".09" />
        </pattern>
      </defs>
      <rect width="472" height="188" fill="url(#deck-grid)" />
      <g className="fill-line/20 stroke-line" strokeWidth="1.5">
        <path d="M22 40L38 24H240L260 44V148L240 166H191L172 136H56L22 108Z" />
        <path d="M260 44H323V18H436L449 31V101H323V75H260Z" />
        {site.surface && <path d="M368 101V139H302V162H309V185H458V139H420V101" />}
      </g>
      <path
        d="M122 44L131 57L142 84L173 101V108L143 102L148 118H96L101 102L71 108V101L102 84L113 57Z"
        className="fill-line/50 stroke-subtle"
      />
      <g className="fill-copy">
        <text x="35" y="58">
          {site.surface ? 'PAD' : 'BAY'} 0{site.surface ? site.pad.at(-1) : 1}
        </text>
        <text x="266" y="34">
          DOOR
        </text>
        <text x="331" y="90">
          LOUNGE
        </text>
        <text x="22" y="168" className="fill-instrument">
          →{' '}
          {(selected === 'ship'
            ? boardingLabel(site.layout)
            : destinations[selected]
          ).toUpperCase()}
        </text>
        <text x="331" y="34" className="fill-phosphor">
          YOU
        </text>
      </g>
      <path d="M277 46V73M285 46V73" className="stroke-subtle" strokeDasharray="3 3" />
      <polyline
        points={points}
        fill="none"
        className="stroke-instrument"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx={scaleX(start.x)} cy={scaleZ(start.z)} r="4" className="fill-phosphor" />
      <circle
        cx={scaleX(end.x)}
        cy={scaleZ(end.z)}
        r="6"
        className="fill-console stroke-instrument"
        strokeWidth="2.5"
      />
      <circle cx={scaleX(end.x)} cy={scaleZ(end.z)} r="2" className="fill-instrument" />
    </svg>
  );
}

export function PortDirectory({
  session,
  focus,
}: {
  session: FlightSession;
  focus: WorkshopFocus;
}) {
  const visit = session.visit;
  const [selected, setSelected] = useState<WalkingDestination>(
    visit?.destination ?? visit?.entries[0] ?? 'ship',
  );
  if (!visit?.station) return null;
  return (
    <>
      <DeckPlan site={visit.station} selected={selected} />
      <p className="mt-3 mb-2 text-sm text-copy">Choose a destination for walking directions.</p>
      <div className="grid gap-1">
        {visit.entries.map((id, i) => (
          <InstrumentButton
            key={id}
            className="w-full gap-3 text-left data-[selected=true]:border-phosphor data-[selected=true]:bg-phosphor/10"
            onMouseEnter={() => setSelected(id)}
            onFocus={() => setSelected(id)}
            onClick={() => session.guideTo(focus, id)}
            data-selected={id === selected}
          >
            <span className="text-instrument">0{i + 1}</span>
            <span className="flex-1">
              {id === 'ship' ? boardingLabel(visit.access.layout) : destinations[id]}
            </span>
            <span className="text-phosphor-dim">{details[id]}</span>
            <span aria-hidden="true" className={id === selected ? 'text-instrument' : 'text-line'}>
              →
            </span>
          </InstrumentButton>
        ))}
      </div>
    </>
  );
}
