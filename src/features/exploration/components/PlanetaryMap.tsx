import { useLayoutEffect, useMemo, useRef } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { Vector3 } from '@/engine/math/linear';
import { surfaceNavigation } from '@/engine/navigation/surfaceNavigation';
import { bodyRotation, surfaceCoordinates } from '@/engine/planetary/coordinates';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { type GlobeCenter, surveyBody } from '../globeProjection';
import { formatBearing, formatDistance, type SystemChartProps } from './LocalSystemMap';
import { MapHeading } from './MapHeading';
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

export function PlanetaryMap({
  session,
  system,
  targetId,
  preview,
  onSelect,
  followShip,
}: SystemChartProps & { session: FlightSession; followShip: boolean }) {
  const ship = useExplorationStore((s) => (preview ? null : s.chart.ship));
  const world = session.exploration.world;
  const nearbyId = followShip ? session.planetaryReadout.bodyId : undefined;
  const body = useMemo(() => surveyBody(system, targetId, nearbyId), [system, targetId, nearbyId]);
  const locations = useMemo(() => (body ? surfaceLocations(body) : []), [body]);
  const face = useRef<((point: GlobeCenter) => void) | null>(null);
  const destinations = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!targetId || !body) return;
    destinations.current
      ?.querySelector('[aria-pressed="true"]')
      ?.parentElement?.scrollIntoView({ block: 'nearest' });
  }, [body, targetId]);
  if (!body)
    return (
      <section
        aria-label="Planet survey"
        className="row-span-4 grid min-w-0 grid-rows-subgrid px-3 xl:px-5"
      >
        <MapHeading label="Planet" name="No planet selected" detail="" />
        <p className="grid place-items-center border border-line crt-grid bg-[#030905] px-4 text-center text-xs text-phosphor-dim">
          {system.bodies.some((item) => item.kind !== 'star')
            ? `Select a planet or moon in ${system.name}`
            : 'No planets charted in this system.'}
        </p>
      </section>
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
    face.current?.(location);
  };
  const giant = body.kind === 'gas-giant';
  return (
    <section
      aria-label="Planet survey"
      className="row-span-4 grid min-w-0 grid-rows-subgrid px-3 xl:px-5"
    >
      <MapHeading
        label="Planet"
        name={body.name}
        detail={`${giant ? 'Gas giant' : (body.archetype ?? body.kind)}${body.civilization ? ` / ${body.civilization.replaceAll('_', ' ')}` : ''} / R ${formatDistance(body.radius)}`}
      />
      <PlanetGlobe
        ref={face}
        body={body}
        locations={locations}
        player={coordinates}
        targetId={targetId}
        onSelect={select}
      />
      <aside aria-label="Planetary destinations" className="flex min-h-0 flex-col">
        <h4 className="flex flex-wrap justify-between gap-x-2 border-y border-line py-2 text-[11px] tracking-widest text-phosphor-dim">
          <span>Surface destinations / {locations.length}</span>
          {!body.landable && <span className="text-instrument">Landing unavailable</span>}
          {!!body.restrictedZones?.length && (
            <span className="text-instrument">◌ Restricted airspace</span>
          )}
        </h4>
        <div
          key={body.id}
          ref={destinations}
          className="grid min-h-0 gap-1 overflow-y-auto overscroll-contain py-2 pr-1"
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
            <div
              key={location.id}
              className="flex flex-wrap items-center justify-between gap-x-1 border border-line px-2 py-1 focus-within:border-phosphor/80 has-aria-pressed:border-instrument"
            >
              <button
                type="button"
                onClick={() => select(location)}
                aria-pressed={targetId === location.id}
                className="min-w-0 grow basis-48 cursor-pointer py-1 text-left text-xs focus-visible:outline-2 focus-visible:outline-focus aria-pressed:text-instrument"
              >
                <span className="flex flex-wrap items-baseline gap-x-3 uppercase">
                  {location.symbol} {location.name}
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
              </button>
              {!preview && location.spaceport && (
                <div className="ml-auto flex">
                  <InstrumentButton
                    variant="hud"
                    aria-label={`Target spaceport at ${location.name}`}
                    title={describeTrack(location.spaceport)}
                    aria-pressed={targetId === location.spaceport}
                    onClick={() => session.selectSpaceport(location.spaceport, 'target')}
                  >
                    Target
                  </InstrumentButton>
                  <InstrumentButton
                    variant="hud"
                    aria-label={`Autopilot to spaceport at ${location.name}`}
                    onClick={() => session.selectSpaceport(location.spaceport, 'autopilot')}
                  >
                    Autopilot
                  </InstrumentButton>
                </div>
              )}
            </div>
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
    </section>
  );
}
