import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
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
import { type SiteReading, siteReading } from '../mapWeather';
import { surveySun } from '../surveyLayers';
import { ApproachForecast, type CourseWeather } from './ApproachForecast';
import { CapitalName } from './CapitalName';
import { formatBearing, formatDistance, type SystemChartProps } from './LocalSystemMap';
import { type ChartLayout, chartInspector, MapPanel } from './MapPanel';
import { type GlobeLocation, PlanetGlobe } from './PlanetGlobe';
import { SiteForecast } from './SiteForecast';
import { SiteIndicator } from './WeatherIndicators';

const arrivals = arrivalsCrew.map((member, index) => ({
  ...member,
  ...globePortraitOffset(index),
}));

function surfaceLocations(body: CelestialDefinition, crewCityId?: string) {
  return [
    ...(body.settlements ?? []).map((city) => ({
      ...city,
      landingSite: true,
      symbol: city.kind === 'capital' ? '★' : '◆',
      label: `${city.kind} / ${city.purpose}`,
      spaceport: `${city.id}-spaceport`,
      crew: city.id === crewCityId ? arrivals : null,
    })),
    ...(body.landingZones ?? []).map((zone) => ({
      ...zone,
      label: 'Landing zone',
      landingSite: true,
      crew: null,
      spaceport: null,
      symbol: '◇',
    })),
    ...(body.pointsOfInterest ?? []).map((poi) => ({
      ...poi,
      landingSite: false,
      label: poi.lake ? 'Inland lake' : 'Natural landmark',
      crew: null,
      spaceport: null,
      symbol: '◇',
    })),
  ];
}

export function PlanetaryMap({
  session,
  courseWeather,
  system,
  targetId,
  preview,
  onSelect,
  body,
  layout,
}: SystemChartProps & {
  layout: ChartLayout;
  session: FlightSession;
  courseWeather: CourseWeather;
  body: CelestialDefinition | undefined;
}) {
  const ship = useExplorationStore((s) => (preview ? null : s.chart.ship));
  const [weather, setWeather] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const visible = !layout.expanded || layout.expanded === 'planet';
  const liveTime = useExplorationStore((s) =>
    visible && body && body.kind !== 'gas-giant' && (weather || !!body.atmosphere)
      ? Math.floor(s.chart.time)
      : null,
  );
  const weatherTime = weather ? liveTime : null;
  const displayTime = liveTime === null ? null : liveTime + minutes * 60;
  const sun = useMemo(
    () => (body && displayTime !== null ? surveySun(system, body, displayTime) : new Vector3()),
    [system, body, displayTime],
  );
  const world = session.exploration.world;
  const locations = useMemo(() => {
    if (!body) return [];
    const location = crewLocation(system);
    return surfaceLocations(body, location?.body.id === body.id ? location.city.id : undefined);
  }, [body, system]);
  const readings = useMemo(() => {
    if (displayTime === null || !body?.atmosphere) return new Map<string, SiteReading>();
    return new Map(locations.map((site) => [site.id, siteReading(body, site, displayTime, sun)]));
  }, [body, displayTime, locations, sun]);
  const face = useRef<((point: GlobeCenter) => void) | null>(null);
  const destinations = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!targetId || !body) return;
    const site = locations.find(
      (location) => location.id === targetId || location.spaceport === targetId,
    );
    if (site) face.current?.(site);
  }, [body, locations, targetId]);
  useLayoutEffect(() => {
    if (!targetId || !visible) return;
    const list = destinations.current;
    const site = list?.querySelector('[aria-pressed="true"]');
    if (!list || !site) return;
    // Keep the entire report in the list without scrolling the surrounding map.
    const reveal = () => {
      const row = site.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (row.top < bounds.top || row.height > bounds.height)
        list.scrollTop += row.top - bounds.top;
      else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    observer.observe(site);
    return () => observer.disconnect();
  }, [targetId, visible]);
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
  const landing =
    weatherTime !== null && body.atmosphere && body.landable
      ? locations.find((site) => site.landingSite && site.id === courseWeather?.site.id)
      : undefined;
  const alternate = landing && courseWeather?.report?.alternate;
  const alternative = alternate && locations.find((site) => site.id === alternate.id);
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
        readings={readings}
        weatherTime={weather ? displayTime : null}
        sun={sun}
        minutes={minutes}
        onMinutes={setMinutes}
        toggleWeather={() => {
          setWeather(!weather);
          setMinutes(0);
        }}
      />
      <aside aria-label="Planetary destinations" className={chartInspector}>
        <h4 className="flex flex-wrap justify-between gap-x-2 border-b border-line/80 py-1 text-xs uppercase tracking-wider group-data-[expanded]/chart:py-2 text-phosphor-dim">
          {alternate && alternative ? (
            <InstrumentButton
              className="min-h-7! px-2! py-1! tracking-normal!"
              onClick={() => {
                select(alternative);
                destinations.current
                  ?.querySelector<HTMLButtonElement>(`[data-site="${alternative.id}"]`)
                  ?.focus();
              }}
            >
              Alternate · {alternative.name} / {formatDistance(alternate.range)}
            </InstrumentButton>
          ) : (
            <span>Surface destinations / {locations.length}</span>
          )}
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
          {locations.map((location) => {
            const reading = readings.get(location.id);
            return (
              <button
                key={location.id}
                type="button"
                onClick={() => select(location)}
                data-map-choice
                data-site={location.id}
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
                  {location.spaceport && (
                    <LeadCount system={system.id} place={location.spaceport} />
                  )}
                  <span className="text-[11px] text-phosphor-dim">{location.label}</span>
                </span>
                <span className="block text-[11px] uppercase text-phosphor-dim">
                  {describeTrack(
                    location.spaceport === targetId && targetId ? targetId : location.id,
                  )}
                </span>
                {reading && weatherTime === null && (
                  <span className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
                    <SiteIndicator reading={reading} />
                    <span className="text-[11px] text-phosphor-dim">
                      Vis {formatDistance(reading.visibility)}
                    </span>
                  </span>
                )}
                {weatherTime !== null && (
                  <SiteForecast
                    system={system}
                    reading={reading}
                    body={body}
                    location={location}
                    time={weatherTime}
                    minutes={minutes}
                    sun={sun}
                  />
                )}
                {location === landing && (
                  <ApproachForecast report={courseWeather?.report ?? null} />
                )}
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
            );
          })}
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
