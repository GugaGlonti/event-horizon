import { type ReactNode, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { Concourse } from '@/engine/characters/concourse';
import {
  destinations,
  type WalkingDestination,
  walkingRoute,
} from '@/engine/characters/portDirectory';
import { terminalPadX } from '@/engine/characters/terminalHall';
import { armEdge, armYaw, eclipsePads, keel } from '@/engine/stations/eclipse';
import { rime } from '@/engine/stations/rime';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { WorkshopFocus } from './hangarVisit';

const details = {
  orbital: 'Passenger lounge',
  eclipse: 'Observation deck',
  foundry: 'Dining hall',
  juniper: 'Night relay',
  'night-shift': 'Café menu',
  clinic: 'Receiving',
  supply: 'Dispatch',
  relay: 'Communications',
  power: 'Local circuit',
  pip: 'Courier',
  socket: 'Mechanic',
  maintenance: 'Repair and refuel',
  exchange: 'Shared lounge',
  apron: 'Outdoor walkway',
};

type PlanProps = { site: Concourse; selected: WalkingDestination };
type Projection = PlanProps & {
  sx: (x: number) => number;
  sy: (z: number) => number;
  children: ReactNode;
};

function directoryCenter(site: Concourse) {
  if (!site.service) throw Error('Directory is not installed');
  return site.service.center;
}

function directoryStart(site: Concourse) {
  const { x, z } = directoryCenter(site);
  return { x, z: z + 1.5 };
}

// Only the backdrop and projection vary. Plot the same berth-relative turns
// and the same final standing point used by the walking HUD.
function RouteMap({ site, selected, sx, sy, children }: Projection) {
  const start = directoryStart(site);
  const path = [start, ...walkingRoute(site, selected, start)];
  const end = path.at(-1) ?? start;
  return (
    <svg
      viewBox="0 0 472 188"
      className="max-h-[25vh] w-full bg-space text-[12px] tracking-wider"
      aria-hidden="true"
    >
      <defs>
        <pattern id="deck-grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0H0V12" fill="none" stroke="currentColor" opacity=".09" />
        </pattern>
      </defs>
      <rect width="472" height="188" fill="url(#deck-grid)" />
      {children}
      <polyline
        points={path.map((p) => `${sx(p.x)},${sy(p.z)}`).join(' ')}
        fill="none"
        className="stroke-instrument"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx={sx(start.x)} cy={sy(start.z)} r="4" className="fill-phosphor" />
      <circle
        cx={sx(end.x)}
        cy={sy(end.z)}
        r="6"
        className="fill-console stroke-instrument"
        strokeWidth="2.5"
      />
      <circle cx={sx(end.x)} cy={sy(end.z)} r="2" className="fill-instrument" />
    </svg>
  );
}

// The upper bridge and the two long boarding galleries have their own
// schematic. Keep the route in the current berth frame, just like the HUD.
function RimePlan({ site, selected }: PlanProps) {
  const offset = rime.padX[site.entrance === 'pad-1' ? 0 : 1];
  const sx = (x: number) => 38 + (x + offset - rime.towerX) * 2;
  const sy = (z: number) => 34 + (z + 81) * 1.48;
  return (
    <RouteMap site={site} selected={selected} sx={sx} sy={sy}>
      <g className="fill-line/20 stroke-line" strokeWidth="1.5">
        <path d="M196 56V137H180V161H216V137H208V56M396 56V137H380V161H416V137H408V56" />
        <path d="M82 23H433L442 32V48L434 56H82Z" />
        <path d="M82 29H61V85H48V95H71V39H82" />
        <circle cx="38" cy={sy(rime.towerZ)} r="19" />
        <path d="M102 27V41M110 27V41M118 27V41M126 27V41M134 27V41M142 27V41M150 27V41M158 27V41" />
      </g>
      <g className="fill-copy">
        <text x="100" y="17">
          STAIRS
        </text>
        <text x="169" y="17">
          CAFÉ
        </text>
        <text x="442" y="17" textAnchor="end">
          WORKSHOP
        </text>
        <text x="263" y="40">
          ARRIVALS
        </text>
        <text x="16" y="128">
          RELAY
        </text>
        <text x="201" y="179" textAnchor="middle">
          PAD 01
        </text>
        <text x="401" y="179" textAnchor="middle">
          PAD 02
        </text>
        <text
          x={sx(directoryCenter(site).x) - 5}
          y="129"
          textAnchor="end"
          className="fill-phosphor"
        >
          YOU
        </text>
        <text x="16" y="174" className="fill-instrument">
          → {destinations[selected].toUpperCase()}
        </text>
      </g>
    </RouteMap>
  );
}

function EclipsePlan({ site, selected }: PlanProps) {
  const scale = 0.98;
  const sx = (x: number) => 236 + x * scale;
  const sy = (z: number) => 67 + (z + keel.berth) * scale;
  const edge = armEdge.map(([z, w]) => [w, z] as const);
  const outline = [
    ...edge,
    ...edge
      .slice()
      .reverse()
      .map(([w, z]) => [-w, z]),
  ]
    .map((p) => p.join(','))
    .join(' ');
  return (
    <RouteMap site={site} selected={selected} sx={sx} sy={sy}>
      <g transform={`translate(236 67) scale(${scale})`} className="fill-line/20 stroke-line">
        {eclipsePads.map((id) => (
          <g
            key={id}
            transform={`rotate(${((armYaw(site.entrance) - armYaw(id)) * 180) / Math.PI})`}
          >
            <polygon points={outline} />
            <rect x="-7" y={keel.berth - 7} width="14" height="14" strokeDasharray="5 2" />
          </g>
        ))}
        <circle r={keel.lobby} />
      </g>
      <g className="fill-copy">
        <text x="236" y="21" textAnchor="middle">
          LIFT ↑ ORRERY
        </text>
        <text x="212" y="156" textAnchor="end">
          {site.berthName.toUpperCase()}
        </text>
        <text x="264" y="137" className="fill-phosphor">
          YOU
        </text>
        <text x="16" y="177" className="fill-instrument">
          → {destinations[selected].toUpperCase()}
        </text>
      </g>
    </RouteMap>
  );
}

// The same local bends used for guidance, with the long outdoor ramp compressed.
function DeckPlan({ site, selected }: PlanProps) {
  if (site.radialPath) return <EclipsePlan site={site} selected={selected} />;
  if (
    site.site === 'rime' &&
    (selected === 'juniper' ||
      selected === 'night-shift' ||
      selected === site.wing?.front.id ||
      selected === site.wing?.side.id)
  )
    return <RimePlan site={site} selected={selected} />;
  const { wing, terminal } = site;
  if (
    site.connection &&
    (selected === 'exchange' || (site.connection.link && selected === site.site))
  ) {
    const { hub, junction, dz } = site.connection;
    const end = terminal && 'roomZ' in terminal ? terminal.roomZ - dz : junction - 8;
    const sx = (x: number) => 40 + ((x - Math.min(hub, 0)) * 380) / (Math.abs(hub - 19.8) + 40);
    const sy = (z: number) => 165 + (z * 131) / Math.abs(end);
    return (
      <RouteMap site={site} selected={selected} sx={sx} sy={sy}>
        <path
          d={`M${sx(19.8)} 165 V${sy(junction)} H${sx(hub)} V${sy(end)}`}
          fill="none"
          strokeWidth="14"
          className="stroke-line/40"
        />
        <text x="18" y="21" className="fill-copy">
          {destinations[selected].toUpperCase()}
        </text>
        <text x="235" y="155" textAnchor="middle" className="fill-copy">
          {site.berthName.toUpperCase()}
        </text>
      </RouteMap>
    );
  }
  if (terminal && 'roomZ' in terminal && selected === terminal.site) {
    const sx = (x: number) => 202 + (x - terminal.gate) * 5;
    const sy = (z: number) => 160 + z * 1.25;
    const top = sy(terminal.back),
      bottom = sy(terminal.front);
    return (
      <RouteMap site={site} selected={selected} sx={sx} sy={sy}>
        <g className="fill-line/20 stroke-line" strokeWidth="1.5">
          <rect
            x={sx(terminal.gate + terminal.left)}
            y={top}
            width={(terminal.right - terminal.left) * 5}
            height={bottom - top}
          />
          <path d={`M188 ${bottom} V137 H151 V168 H219 V137 H216 V${bottom}`} />
        </g>
        <g className="fill-copy">
          <text x="20" y="126">
            BERTH 01
          </text>
          <text x="240" y="126">
            GALLERY
          </text>
          <text x="240" y="160" className="fill-phosphor">
            YOU
          </text>
          <text x="452" y="23" textAnchor="end">
            {terminal.name.toUpperCase()}
          </text>
        </g>
      </RouteMap>
    );
  }
  if (
    wing &&
    terminal &&
    terminal.site !== 'rime' &&
    (selected === wing.front.id || selected === wing.side.id)
  ) {
    const { x, sideX } = wing.location;
    const sx = (u: number) => 52 + (368 * (u - x)) / (sideX - x);
    const sy = (v: number) => 162 + v * 1.19;
    const offset = terminalPadX(terminal, site.entrance);
    return (
      <RouteMap site={site} selected={selected} sx={sx} sy={sy}>
        <g className="fill-line/20 stroke-line" strokeWidth="1.5">
          <path d="M20 43V26H85V43H387V26H452V68H20Z" />
          {terminal.padX.map((p) => (
            <path
              key={p}
              transform={`translate(${sx(p + terminal.gate - offset)} 68)`}
              d="M-6 0V70H-18V96H18V70H6V0"
            />
          ))}
        </g>
        <g className="fill-copy">
          <text x="20" y="18">
            CLINIC
          </text>
          <text x="452" y="18" textAnchor="end">
            {site.site === 'haven' ? 'SUPPLY' : 'POWER'}
          </text>
          <text x="235" y="64" textAnchor="middle">
            ARRIVALS
          </text>
          {terminal.padX.map((p, i) => (
            <text
              key={p}
              x={sx(p + terminal.gate - offset)}
              y="181"
              textAnchor="middle"
              className={p === offset ? 'fill-phosphor' : 'fill-copy'}
            >
              PAD 0{i + 1}
            </text>
          ))}
          <text
            x={sx(directoryCenter(site).x) - 4}
            y="128"
            textAnchor="end"
            className="fill-phosphor"
          >
            YOU
          </text>
        </g>
      </RouteMap>
    );
  }
  const route = walkingRoute(site, selected, directoryStart(site));
  const slabs = site.plan.floor;
  const left = Math.min(...slabs.map((t) => t.x - t.width / 2), ...route.map((t) => t.x));
  const right = Math.max(...slabs.map((t) => t.x + t.width / 2), ...route.map((t) => t.x));
  const top = Math.min(...slabs.map((t) => t.z - t.depth / 2), ...route.map((t) => t.z));
  const bottom = Math.max(...slabs.map((t) => t.z + t.depth / 2), ...route.map((t) => t.z));
  const scaleX = (x: number) => 24 + ((x - left) * 424) / (right - left);
  const scaleZ = (z: number) => 31 + ((z - top) * 119) / (bottom - top);
  const service = directoryCenter(site);
  return (
    <RouteMap site={site} selected={selected} sx={scaleX} sy={scaleZ}>
      <g className="fill-line/30">
        {slabs.map((t) => (
          <rect
            key={`${t.x}/${t.z}`}
            x={scaleX(t.x - t.width / 2)}
            y={scaleZ(t.z - t.depth / 2)}
            width={scaleX(t.width) - scaleX(0)}
            height={scaleZ(t.depth) - scaleZ(0) + 0.4}
          />
        ))}
        {site.surface && (
          <rect
            x={scaleX(16.1)}
            y={scaleZ(0)}
            width={scaleX(19.9) - scaleX(16.1)}
            height={scaleZ(23) - scaleZ(0)}
          />
        )}
      </g>
      <path
        d="M0 -16L5 -3L19 6V10L6 8L10 15H-10L-6 8L-19 10V6L-5 -3Z"
        transform={`translate(${scaleX(0)} ${scaleZ(0)})`}
        className="fill-line stroke-subtle"
      />
      <text x="22" y="19" className="fill-copy">
        {site.berthName.toUpperCase()}
      </text>
      <text
        x={scaleX(service.x) - 10}
        y={scaleZ(service.z) - 4}
        textAnchor="end"
        className="fill-phosphor"
      >
        YOU
      </text>
      <text x="22" y="177" className="fill-instrument">
        → {destinations[selected].toUpperCase()}
      </text>
    </RouteMap>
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
  const [selected, setSelected] = useState<WalkingDestination | undefined>(
    visit?.destination ?? visit?.entries[0],
  );
  if (!visit?.station || !selected) return null;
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
            <span className="flex-1">{destinations[id]}</span>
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
