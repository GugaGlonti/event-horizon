import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { InstrumentButton, instrumentButtonClassName } from '@/components/ui/InstrumentButton';
import { Vector3 } from '@/engine/math/linear';
import { navigationContacts } from '@/engine/navigation/contacts';
import { surfaceNavigation } from '@/engine/navigation/surfaceNavigation';
import { bodyRotation, surfaceCoordinates } from '@/engine/planetary/coordinates';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import type { GlobeCenter } from '../globeProjection';
import { formatBearing, formatDistance } from './LocalSystemMap';
import { type GlobeLocation, PlanetGlobe } from './PlanetGlobe';

function surfaceLocations(body: CelestialDefinition) {
  return [
    ...(body.settlements ?? []).map((city) => ({
      ...city,
      symbol: city.kind === 'capital' ? '★' : '◆',
      label: `${city.kind} / ${city.purpose}`,
      spaceport: `${city.id}-spaceport`,
    })),
    ...(body.landingZones ?? []).map((zone) => ({
      ...zone,
      label: 'Landing zone',
      spaceport: null,
      symbol: '◇',
    })),
    ...(body.pointsOfInterest ?? []).map((poi) => ({
      ...poi,
      label: poi.lake ? 'Inland lake' : 'Natural landmark',
      spaceport: null,
      symbol: '◇',
    })),
  ];
}

export function PlanetaryMap({ session }: { session: FlightSession }) {
  const chart = useExplorationStore((s) => s.chart),
    targetId = useExplorationStore((s) => s.navigation.targetId);
  const world = session.exploration.world,
    bodies = world.definition.bodies.filter((b) => b.kind !== 'star' && b.kind !== 'gas-giant');
  const [bodyId, setBodyId] = useState(() => {
    const contact = navigationContacts(world.definition).find((c) => c.id === targetId);
    const target = bodies.find((b) => b.id === (contact?.surface ? contact.parentId : targetId));
    return target?.id ?? session.planetaryReadout.bodyId ?? bodies[0]?.id;
  });
  const body = bodies.find((b) => b.id === bodyId) ?? bodies[0];
  const locations = useMemo(() => (body ? surfaceLocations(body) : []), [body]);
  const face = useRef<((point: GlobeCenter) => void) | null>(null);
  const destinations = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!targetId || !body) return;
    destinations.current
      ?.querySelector('[aria-pressed="true"]')
      ?.parentElement?.scrollIntoView({ block: 'nearest' });
  }, [body, targetId]);
  if (!body) return <p className="p-8">No solid worlds charted.</p>;
  const center = world.positions.get(body.id) ?? new Vector3();
  const inverse = bodyRotation(body, world.time).invert();
  const local = new Vector3().fromArray(chart.ship).sub(center).applyQuaternion(inverse);
  const coordinates = surfaceCoordinates(local);
  const track = (id: string) => {
    const position = world.positions.get(id);
    if (!position || local.lengthSq() === 0) return null;
    return surfaceNavigation(
      body.radius,
      local,
      position.clone().sub(center).applyQuaternion(inverse),
    );
  };
  const describeTrack = (id: string) => {
    const data = track(id);
    return data
      ? `${formatDistance(data.range)} GND / ${formatBearing(data.bearing)} / ${formatDistance(data.elevation)} ELEV`
      : '';
  };
  const select = (location: GlobeLocation, spaceport = false) => {
    session.exploration.selectTarget(
      spaceport && location.spaceport ? location.spaceport : location.id,
    );
    face.current?.(location);
  };
  return (
    <div className="px-8 py-3">
      <fieldset className="flex flex-wrap gap-2" aria-label="Survey planet">
        {bodies.map((b) => (
          <button
            key={b.id}
            type="button"
            className={instrumentButtonClassName}
            aria-pressed={body.id === b.id}
            onClick={() => setBodyId(b.id)}
          >
            {b.name}
          </button>
        ))}
      </fieldset>
      <div className="mt-2 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-6">
        <div>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className="text-2xl">{body.name}</h3>
            <p className="text-xs text-phosphor-dim">
              {body.archetype} / {body.civilization?.replaceAll('_', ' ')} / R{' '}
              {formatDistance(body.radius)}
              {!body.landable && ' / Landing unavailable'}
            </p>
          </div>
          <PlanetGlobe
            ref={face}
            body={body}
            locations={locations}
            player={coordinates}
            targetId={targetId}
            onSelect={select}
          />
          <p className="mt-1 text-[11px] leading-5 text-phosphor-dim">
            ★ Capital · ◆ City / spaceport · ◇ Landmark / landing zone
            {!!body.restrictedZones?.length && (
              <span className="text-instrument"> · ◌ Restricted airspace</span>
            )}
          </p>
          {!!body.hazards?.length && (
            <p className="mt-2 text-xs text-instrument">{body.hazards.join(' / ')}</p>
          )}
          {!!body.restrictedZones?.length && (
            <ul
              aria-label="Restricted airspace"
              className="mt-1 flex flex-wrap justify-between gap-x-2 text-[11px] text-instrument"
            >
              {body.restrictedZones.map((zone) => (
                <li key={zone.id}>
                  {zone.name} &lt; {formatDistance(zone.ceiling)} AGL
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside aria-label="Planetary destinations" className="flex min-h-0 flex-col">
          <h3 className="mb-2 flex h-8 items-center justify-between text-xs tracking-widest text-phosphor-dim">
            Surface destinations{' '}
            <span>
              {locations.length} {locations.length === 1 ? 'site' : 'sites'}
            </span>
          </h3>
          <div
            key={body.id}
            ref={destinations}
            className="grid h-0 grow content-start gap-2 overflow-y-auto overscroll-contain pr-2"
          >
            {locations.map((location) => (
              <div
                key={location.id}
                className="border border-line px-3 py-2 focus-within:border-phosphor/80 has-aria-pressed:border-instrument"
              >
                <button
                  type="button"
                  onClick={() => select(location)}
                  aria-pressed={targetId === location.id}
                  className="w-full cursor-pointer text-left text-xs focus-visible:outline-2 focus-visible:outline-focus aria-pressed:text-instrument"
                >
                  <span className="block text-sm uppercase">
                    {location.symbol} {location.name}
                  </span>
                  <span className="mt-1 block text-[11px] uppercase text-phosphor-dim">
                    {location.label} / {describeTrack(location.id)}
                  </span>
                  {'description' in location && location.description && (
                    <span className="mt-1 block text-[11px] text-phosphor-dim">
                      {location.description}
                    </span>
                  )}
                </button>
                {location.spaceport && (
                  <InstrumentButton
                    variant="hud"
                    className="mt-1 w-full flex-wrap gap-y-1 text-left"
                    aria-pressed={targetId === location.spaceport}
                    onClick={() => select(location, true)}
                  >
                    Target spaceport
                    <span className="block text-[11px] tracking-normal text-phosphor-dim">
                      {describeTrack(location.spaceport)}
                    </span>
                  </InstrumentButton>
                )}
              </div>
            ))}
            {!locations.length && (
              <p className="text-xs text-phosphor-dim">
                {body.landable
                  ? 'Natural terrain landing available on safe dry ground.'
                  : 'No surface destinations charted.'}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
