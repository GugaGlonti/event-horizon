import { useLayoutEffect, useMemo, useRef } from 'react';
import { Vector3 } from '@/engine/math/linear';
import { surfaceNavigation } from '@/engine/navigation/surfaceNavigation';
import { bodyRotation, surfaceCoordinates } from '@/engine/planetary/coordinates';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { PortraitName } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { LeadCount } from '@/features/story/MissionContacts';
import { useExplorationStore } from '@/stores/explorationStore';
import { type GlobeCenter, globePortraitOffset } from '../globeProjection';
import { arrivalsCrew, crewLocation } from '../mapContacts';
import { CapitalName } from './CapitalName';
import { formatBearing, formatDistance, type SystemChartProps } from './LocalSystemMap';
import { type ChartLayout, chartInspector, MapPanel } from './MapPanel';
import { type GlobeLocation, PlanetGlobe } from './PlanetGlobe';

const arrivals = arrivalsCrew.map((member, index) => ({
  ...member,
  ...globePortraitOffset(index),
}));

function surfaceLocations(body: CelestialDefinition, crewCityId?: string) {
  return [
    ...(body.settlements ?? []).map((city) => ({
      ...city,
      symbol: city.kind === 'capital' ? '★' : '◆',
      label: `${city.kind} / ${city.purpose}`,
      spaceport: `${city.id}-spaceport`,
      crew: city.id === crewCityId ? arrivals : null,
    })),
    ...(body.landingZones ?? []).map((zone) => ({
      ...zone,
      label: 'Landing zone',
      crew: null,
      spaceport: null,
      symbol: '◇',
    })),
    ...(body.pointsOfInterest ?? []).map((poi) => ({
      ...poi,
      label: poi.lake ? 'Inland lake' : 'Natural landmark',
      crew: null,
      spaceport: null,
      symbol: '◇',
    })),
  ];
}

export function PlanetaryMap({
  session,
  system,
  targetId,
  preview,
  onSelect,
  body,
  layout,
}: SystemChartProps & {
  layout: ChartLayout;
  session: FlightSession;
  body: CelestialDefinition | undefined;
}) {
  const ship = useExplorationStore((s) => (preview ? null : s.chart.ship));
  const world = session.exploration.world;
  const locations = useMemo(() => {
    if (!body) return [];
    const location = crewLocation(system);
    return surfaceLocations(body, location?.body.id === body.id ? location.city.id : undefined);
  }, [body, system]);
  const face = useRef<((point: GlobeCenter) => void) | null>(null);
  const destinations = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!targetId || !body) return;
    const site = locations.find(
      (location) => location.id === targetId || location.spaceport === targetId,
    );
    if (site) face.current?.(site);
    destinations.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [body, locations, targetId]);
  if (!body)
    return (
      <MapPanel chart="planet" layout={layout} name="No planet selected" detail="" empty>
        <p className="grid place-items-center border-y border-line/70 crt-grid bg-space/80 px-4 text-center text-xs text-phosphor-dim">
          {system.bodies.some((item) => item.kind !== 'star')
            ? `Select a planet or moon in ${system.name}`
            : 'No planets charted in this system.'}
        </p>
      </MapPanel>
    );
  const center = ship && world.positions.get(body.id);
  const inverse = center && bodyRotation(body, world.time).invert();
  const local =
    ship && center && inverse && new Vector3().fromArray(ship).sub(center).applyQuaternion(inverse);
  const coordinates = local ? surfaceCoordinates(local) : null;
  const track = (id: string) => {
    if (!local || !inverse || !center || local.lengthSq() === 0) return null;
    const position = world.positions.get(id);
    if (!position) return null;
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
  const select = (location: GlobeLocation) => {
    onSelect(location.id);
    if (location.id === targetId) face.current?.(location);
  };
  const giant = body.kind === 'gas-giant';
  return (
    <MapPanel
      chart="planet"
      layout={layout}
      name={body.name}
      detail={
        <>
          {giant ? 'Gas giant' : (body.archetype ?? body.kind)}
          {body.civilization && ` / ${body.civilization.replaceAll('_', ' ')}`} /{' '}
          <span className="whitespace-nowrap">R {formatDistance(body.radius)}</span>
        </>
      }
    >
      <PlanetGlobe
        ref={face}
        body={body}
        locations={locations}
        player={coordinates}
        targetId={targetId}
        onSelect={select}
      />
      <aside aria-label="Planetary destinations" className={chartInspector}>
        <h4 className="flex flex-wrap justify-between gap-x-2 border-b border-line/80 py-1 text-xs uppercase tracking-wider group-data-[expanded]/chart:py-2 text-phosphor-dim">
          <span>Surface destinations / {locations.length}</span>
          {!body.landable && <span className="text-instrument">Landing unavailable</span>}
          {!!body.restrictedZones?.length && (
            <span className="text-instrument">◌ Restricted airspace</span>
          )}
        </h4>
        <div
          key={body.id}
          ref={destinations}
          className="grid min-h-0 auto-rows-max gap-1 overflow-y-auto overscroll-contain py-1 pr-1 group-data-[expanded]/chart:gap-2 group-data-[expanded]/chart:py-2"
        >
          {!!body.hazards?.length && (
            <p className="text-xs text-instrument">{body.hazards.join(' / ')}</p>
          )}
          {!!body.restrictedZones?.length && (
            <ul
              aria-label="Restricted airspace"
              className="flex flex-wrap justify-between gap-x-2 text-[11px] text-instrument"
            >
              {body.restrictedZones.map((zone) => (
                <li key={zone.id}>
                  {zone.name} &lt; {formatDistance(zone.ceiling)} AGL
                </li>
              ))}
            </ul>
          )}
          {locations.map((location) => (
            <button
              key={location.id}
              type="button"
              onClick={() => select(location)}
              data-map-choice
              aria-pressed={
                targetId === location.id || (!!targetId && targetId === location.spaceport)
              }
              className="min-w-0 cursor-pointer border-l-2 border-transparent bg-space/45 px-2 py-2 text-left text-sm hover:bg-phosphor/5 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-phosphor aria-pressed:bg-phosphor/10 aria-pressed:text-phosphor"
            >
              <span className="flex flex-wrap items-baseline gap-x-3 uppercase">
                {'kind' in location && location.kind === 'capital' ? (
                  <CapitalName name={location.name} />
                ) : (
                  <span>
                    <span
                      aria-hidden="true"
                      className="inline-block w-4 text-center align-[-0.09em] text-[1.5em] leading-[0]"
                    >
                      {location.symbol}
                    </span>
                    &nbsp;{location.name}
                  </span>
                )}
                {location.spaceport && <LeadCount system={system.id} place={location.spaceport} />}
                <span className="text-[11px] text-phosphor-dim">{location.label}</span>
              </span>
              <span className="block text-[11px] uppercase text-phosphor-dim">
                {describeTrack(
                  location.spaceport === targetId && targetId ? targetId : location.id,
                )}
              </span>
              {'description' in location && location.description && (
                <span className="mt-1 block text-[11px] text-phosphor-dim">
                  {location.description}
                </span>
              )}
              {location.crew && (
                <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs normal-case tracking-normal text-phosphor">
                  <span className="text-[11px] text-phosphor-dim">Crew in Arrivals</span>
                  {location.crew.map(({ face, name }) => (
                    <PortraitName key={face} face={face} size={22}>
                      {name}
                    </PortraitName>
                  ))}
                </span>
              )}
            </button>
          ))}
          {!locations.length && (
            <p className="text-xs leading-relaxed normal-case text-phosphor-dim">
              {giant
                ? body.description
                : body.landable
                  ? 'Natural terrain landing available on safe dry ground.'
                  : 'No surface destinations charted.'}
            </p>
          )}
        </div>
      </aside>
    </MapPanel>
  );
}
