import { useLayoutEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { Concourse } from '@/engine/characters/concourse';
import { terminalPadX } from '@/engine/characters/terminalHall';
import { destinations, walkingRoute } from '@/engine/characters/walkingRoutes';
import type { CrewId } from '@/engine/characters/walkingTargets';
import { helios } from '@/engine/stations/helios';
import { serviceAisle } from '@/engine/stations/portServices';
import { Portrait } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { HangarVisit } from './hangarVisit';

type Props = { visit: HangarVisit; session: FlightSession; site: Concourse };

export function HeliosCrewMap(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <InstrumentButton
        className="pointer-events-auto mt-1 w-full"
        aria-haspopup="dialog"
        onClick={() => {
          props.visit.keys.clear();
          setOpen(true);
        }}
      >
        Helios crew map
      </InstrumentButton>
      {open && <CrewMapDialog {...props} close={() => setOpen(false)} />}
    </>
  );
}

// Widen the aisle on the schematic so the route passes beneath the portraits.
// Use the same projection for the crew, pilot and berth-relative walking turns.
// Give the central posts more room while keeping the outer galleries in frame.
const stationX = (x: number) => 300 + 1.8 * x + Math.max(-52, Math.min(52, x));
function mapY(z: number) {
  if (z < serviceAisle) return Math.max(12, 108 + (z - serviceAisle) * 9);
  return Math.min(240, 108 + (z - serviceAisle) * 1.28);
}

function CrewMapDialog({ visit, session, site, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const crew = site.contacts.filter((actor) => actor.verb === 'talk');
  const [preview, setPreview] = useState<CrewId | undefined>(
    () => crew.find(({ id }) => id === visit.destination)?.id ?? crew[0]?.id,
  );
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    node?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    return () => node?.close();
  }, []);
  const pilot = visit.access.walker?.pose.position;
  if (!pilot) return null;
  const pad = terminalPadX(helios, site.entrance);
  const mapX = (x: number) => stationX(x + pad);
  const path = preview ? walkingRoute(site, preview, pilot) : [];
  return (
    <dialog
      ref={dialog}
      aria-label="Helios crew map"
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={close}
      className="pointer-events-auto fixed inset-0 m-auto w-[min(43rem,92vw)] border border-phosphor/60 bg-console p-5 text-left font-mono text-phosphor shadow-xl backdrop:bg-space/40"
    >
      <header className="mb-3 flex items-center justify-between border-b border-line pb-3 uppercase tracking-[0.16em]">
        <h2 className="text-xl">Helios crew map</h2>
        <span className="text-sm text-instrument">{site.berthLabel}</span>
      </header>
      <div className="relative aspect-[640/300] bg-space crt-grid">
        <svg
          viewBox="0 0 640 300"
          aria-hidden="true"
          className="absolute inset-0 size-full text-sm tracking-widest"
        >
          <g className="fill-phosphor/5 stroke-phosphor/55" strokeWidth="1.5">
            <rect x="14" y="12" width="612" height="118" />
            {helios.padX.map((x) => (
              <path
                key={x}
                transform={`translate(${stationX(x + helios.gate)} 130)`}
                d="M-12 0V70H-62V136H36V70H12V0"
              />
            ))}
          </g>
          <g className="fill-copy" textAnchor="middle">
            <text x="320" y="35" className="text-base">
              ARRIVALS
            </text>
            {helios.padX.map((x, i) => (
              <text key={x} x={stationX(x + helios.gate) - 13} y="287">
                PAD 0{i + 1}
              </text>
            ))}
          </g>
          <polyline
            points={[pilot, ...path].map(({ x, z }) => `${mapX(x)},${mapY(z)}`).join(' ')}
            fill="none"
            className="stroke-instrument"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle
            cx={mapX(pilot.x)}
            cy={mapY(pilot.z)}
            r="6"
            className="fill-phosphor stroke-console"
            strokeWidth="2"
          />
          {pilot.z >= helios.mouth && (
            <text
              x={mapX(pilot.x)}
              y={mapY(pilot.z) + 20}
              textAnchor="middle"
              className="fill-phosphor"
            >
              YOU
            </text>
          )}
        </svg>
        <fieldset aria-label="Crew map pins" className="absolute inset-0">
          {crew.map(({ id, body: { center } }) => (
            <button
              key={id}
              type="button"
              aria-label={`Walk to ${destinations[id]}`}
              aria-pressed={id === preview}
              onFocus={() => setPreview(id)}
              onMouseEnter={() => setPreview(id)}
              onClick={() => {
                if (session.guideTo(visit, id)) close();
              }}
              style={{
                left: `${(mapX(center.x) / 640) * 100}%`,
                top: `${(mapY(center.z) / 300) * 100}%`,
              }}
              className="absolute flex -translate-x-5 -translate-y-1/2 cursor-pointer items-center gap-1.5 text-base tracking-normal normal-case focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-pressed:text-instrument"
            >
              <span className="overflow-hidden rounded-full border-2 border-current bg-console">
                <Portrait face={id} size={36} />
              </span>
              {destinations[id]}
            </button>
          ))}
        </fieldset>
      </div>
      <footer className="mt-3 flex items-center justify-between gap-3 text-sm tracking-normal normal-case">
        Select a portrait for walking directions.
        <InstrumentButton onClick={close}>Esc · Close</InstrumentButton>
      </footer>
    </dialog>
  );
}
