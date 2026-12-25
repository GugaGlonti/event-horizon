import { useMemo, useState } from 'react';
import { InstrumentButton, instrumentButtonClassName } from '@/components/ui/InstrumentButton';
import { Vector3 } from '@/engine/math/linear';
import { navigationContacts } from '@/engine/navigation/contacts';
import { surfaceNavigation } from '@/engine/navigation/surfaceNavigation';
import {
  bodyRotation,
  surfaceCircle,
  surfaceCoordinates,
  surfaceDirection,
} from '@/engine/planetary/coordinates';
import { surfaceBiome } from '@/engine/planetary/environment';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { formatBearing, formatDistance } from './LocalSystemMap';

const biomeColors = {
  ocean: '#102f3c',
  lagoon: '#237f7d',
  lake: '#247486',
  coast: '#456858',
  forest: '#214b32',
  'tropical forest': '#25663e',
  taiga: '#2f584d',
  wetland: '#3a6659',
  'alpine meadow': '#7b8b51',
  scrub: '#8d8156',
  farmland: '#978655',
  'alien grove': '#805487',
  tundra: '#708177',
  'salt flat': '#beb29d',
  plains: '#36543a',
  mountain: '#6f776c',
  polar: '#bdccca',
  dunes: '#997747',
  sandstone: '#915237',
  rock: '#585b59',
  ice: '#91acbf',
  glacier: '#76bacf',
  basalt: '#36343a',
  ash: '#6f6159',
  lava: '#ab5834',
};
function project(latitude: number, longitude: number) {
  return [50 + (longitude / Math.PI) * 50, 50 - (latitude / Math.PI) * 100] as const;
}

function AirspaceBoundaries({ body }: { body: CelestialDefinition }) {
  return (body.restrictedZones ?? []).map((zone) => {
    let previous = project(zone.latitude, zone.longitude)[0];
    const points = surfaceCircle(zone.latitude, zone.longitude, zone.radius / body.radius)
      .map((direction) => {
        const { latitude, longitude } = surfaceCoordinates(direction);
        const [x, y] = project(latitude, longitude);
        // Keep each segment on the same side of the longitude seam as its predecessor.
        previous = x + 100 * Math.round((previous - x) / 100);
        return `${previous * 4.8},${y * 2.4}`;
      })
      .join(' ');
    return (
      <g key={zone.id} className="text-instrument" fill="none" stroke="currentColor">
        {[-480, 0, 480].map((shift) => (
          <polyline
            key={shift}
            points={points}
            transform={`translate(${shift} 0)`}
            strokeWidth="1.25"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    );
  });
}

function SurfaceChart({ body }: { body: CelestialDefinition }) {
  const cells = useMemo(
    () =>
      Array.from({ length: 48 * 24 }, (_, i) => {
        const x = i % 48,
          y = Math.floor(i / 48);
        return {
          x,
          y,
          color:
            biomeColors[
              surfaceBiome(
                body,
                surfaceDirection(
                  (0.5 - (y + 0.5) / 24) * Math.PI,
                  ((x + 0.5) / 48 - 0.5) * Math.PI * 2,
                ),
              )
            ],
        };
      }),
    [body],
  );
  return (
    <>
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x * 10}
          y={cell.y * 10}
          width="10.1"
          height="10.1"
          fill={cell.color}
        />
      ))}
    </>
  );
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
  const locations = [
    ...(body.settlements ?? []).map((city) => ({
      ...city,
      label: `${city.kind} / ${city.purpose}`,
      spaceport: `${city.id}-spaceport`,
    })),
    ...(body.landingZones ?? []).map((zone) => ({
      ...zone,
      label: 'Landing zone',
      spaceport: null,
    })),
    ...(body.pointsOfInterest ?? []).map((poi) => ({
      ...poi,
      label: poi.lake ? 'Inland lake' : 'Natural landmark',
      spaceport: null,
    })),
  ];
  const player = project(coordinates.latitude, coordinates.longitude);
  return (
    <div className="p-8">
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
      <div className="mt-6 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-6">
        <div>
          <h3 className="text-2xl">{body.name}</h3>
          <p className="mt-2 text-xs text-phosphor-dim">
            {body.archetype} / {body.civilization?.replaceAll('_', ' ')} / R{' '}
            {formatDistance(body.radius)}
            {!body.landable && ' / Landing unavailable'}
          </p>
          <div className="relative mt-4 aspect-2/1 overflow-hidden border border-line">
            <svg
              className="absolute inset-0 size-full"
              viewBox="0 0 480 240"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <SurfaceChart body={body} />
              <AirspaceBoundaries body={body} />
            </svg>
            {locations.map((location) => {
              const p = project(location.latitude, location.longitude);
              return (
                <button
                  key={location.id}
                  type="button"
                  aria-label={`Chart ${location.name}`}
                  aria-pressed={targetId === location.id}
                  onClick={() => session.exploration.selectTarget(location.id)}
                  style={{ left: `${p[0]}%`, top: `${p[1]}%` }}
                  className="absolute grid size-8 -translate-1/2 place-items-center border border-transparent text-phosphor hover:border-current focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-instrument aria-pressed:text-instrument"
                >
                  <span className="bg-console px-1">
                    {location.label.startsWith('capital') ? '★' : location.spaceport ? '◆' : '◇'}
                  </span>
                </button>
              );
            })}
            <span
              role="img"
              aria-label="Your body-relative position"
              style={{ left: `${player[0]}%`, top: `${player[1]}%` }}
              className="pointer-events-none absolute -translate-1/2 text-instrument"
            >
              ▲
            </span>
          </div>
          <p className="mt-3 text-[11px] leading-5 text-phosphor-dim">
            Body-fixed survey · ★ capital · ◆ city / spaceport · ◇ landmark / landing zone · amber:
            restricted airspace. Symbols enlarged for legibility. Surface colors use the shared
            terrain field.
          </p>
          <p className="mt-3 text-xs">
            POSITION {((coordinates.latitude * 180) / Math.PI).toFixed(2)}° /{' '}
            {((coordinates.longitude * 180) / Math.PI).toFixed(2)}°
          </p>
          {!!body.hazards?.length && (
            <p className="mt-2 text-xs text-instrument">{body.hazards.join(' / ')}</p>
          )}
          {!!body.restrictedZones?.length && (
            <ul aria-label="Restricted airspace" className="mt-2 space-y-1 text-xs text-instrument">
              {body.restrictedZones.map((zone) => (
                <li key={zone.id}>
                  {zone.name} · below {formatDistance(zone.ceiling)} AGL
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside aria-label="Planetary destinations">
          <p className="text-xs text-phosphor-dim">
            Surface destinations / grid bearing / elevation above datum
          </p>
          <div className="mt-3 grid gap-2">
            {locations.map((location) => (
              <div key={location.id} className="border border-line p-3">
                <button
                  type="button"
                  onClick={() => session.exploration.selectTarget(location.id)}
                  aria-pressed={targetId === location.id}
                  className="w-full cursor-pointer text-left text-xs focus-visible:outline-2 focus-visible:outline-focus aria-pressed:text-instrument"
                >
                  <span className="block">{location.name}</span>
                  <span className="mt-1 block text-[10px] text-phosphor-dim">
                    {location.label} / {describeTrack(location.id)}
                  </span>
                  {'description' in location && location.description && (
                    <span className="mt-1 block text-[10px] text-phosphor-dim">
                      {location.description}
                    </span>
                  )}
                </button>
                {location.spaceport && (
                  <InstrumentButton
                    variant="hud"
                    className="mt-2"
                    aria-pressed={targetId === location.spaceport}
                    onClick={() => session.exploration.selectTarget(location.spaceport)}
                  >
                    Target spaceport
                    <span className="mt-1 block text-[10px] text-phosphor-dim">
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
