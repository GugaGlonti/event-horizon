import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { freeBerthApproach, type StationReadout } from '@/engine/stations/telemetry';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { RepairShip } from '@/features/fleet/RepairShip';
import type { DisplayPriorities } from '@/features/flight/displayPriorities';
import type { FlightSession } from '@/features/flight/FlightSession';
import { cockpitSurfaceCue, surfaceInstruments } from '@/features/planets/descentTape';
import { PlanetaryInstruments } from '@/features/planets/PlanetaryInstruments';
export function PlanetaryHud({
  session,
  planet,
  station,
  priority,
  details,
  passing,
  recessed,
  primary,
}: {
  session: FlightSession;
  planet: PlanetaryReadout | null;
  station: StationReadout | null;
  priority: DisplayPriorities['priority'];
  details: boolean;
  passing: boolean;
  recessed: boolean;
  primary: boolean;
}) {
  const surface = planet
    ? surfaceInstruments(planet, passing, !!session.autopilotStation)
    : 'hidden';
  const showSurface =
    planet &&
    (details ||
      session.automaticGear ||
      (recessed ? cockpitSurfaceCue(planet, passing) : surface !== 'hidden'));
  if (!showSurface && !station) return null;
  const freeBerths = station?.phase === 'none' ? freeBerthApproach(station.ports) : null;
  const manualApproach = !session.autopilotActive && (!planet || planet.phase === 'flying');
  return (
    <section
      aria-label="Landing guidance"
      className="pointer-events-auto mt-2 min-h-0 overflow-y-auto overscroll-contain bg-linear-to-l from-space/45 to-transparent py-1 text-right text-[13px] leading-snug text-copy"
    >
      {showSurface && (
        <>
          <p className="font-mono text-xs uppercase tracking-widest text-phosphor">
            {session.automaticGear && !(primary && priority === 'landing') && (
              <span
                role="img"
                className={recessed ? 'sr-only' : 'float-left text-phosphor'}
                aria-label="Automatic landing gear lowered"
              >
                Gear ↓
              </span>
            )}
            {(!recessed || surface === 'parked') && (
              <>
                {planet.bodyName} /{' '}
                {surface === 'parked' ? 'Landed' : planet.density > 0.001 ? 'Atmosphere' : 'Orbit'}
              </>
            )}
          </p>
          {details && planet.solarElevation !== null && (
            <p className="text-phosphor-dim">
              Sun {planet.solarElevation > 0 ? '+' : ''}
              {planet.solarElevation.toFixed(1)}° ·{' '}
              {planet.solarElevation < -6
                ? 'Night'
                : planet.solarElevation < 8
                  ? 'Twilight'
                  : 'Day'}
            </p>
          )}
          {(details || surface !== 'parked') && (
            <PlanetaryInstruments
              planet={planet}
              primary={primary}
              passing={passing}
              recessed={recessed}
              details={details}
              nearSurface={surface === 'landing'}
              priority={priority}
            />
          )}
          {planet.restricted && (
            <p role="alert" className="mt-2 text-instrument">
              RESTRICTED / {planet.restricted.name} / BELOW{' '}
              {formatDistance(planet.restricted.ceiling)} AGL
            </p>
          )}
          {priority !== 'danger' &&
            planet.zoneId &&
            (details ||
              (surface === 'landing' && (!recessed || planet.altitude < 250)) ||
              surface === 'parked') && (
              <button
                type="button"
                className="mt-1 text-right text-phosphor underline decoration-phosphor/30 underline-offset-3 focus-visible:outline-2 focus-visible:outline-focus"
                onClick={() => session.exploration.selectTarget(planet.zoneId)}
              >
                {planet.zoneName} / {formatDistance(planet.zoneDistance)}
              </button>
            )}
          <p className="mt-1 text-phosphor-dim">
            {!planet.landingAvailable
              ? 'Surface landing unavailable'
              : planet.phase === 'taking-off'
                ? 'Takeoff in progress'
                : details && planet.phase === 'flying' && !session.autopilotActive
                  ? 'R / V · Raise / lower the ship'
                  : null}
          </p>
        </>
      )}
      {station && !station.approach && (
        <div className={showSurface ? 'mt-2 border-t border-phosphor/30 pt-2' : ''}>
          {(details || (!recessed && station.phase !== 'none')) && (
            <p className="font-mono text-xs uppercase tracking-wider text-phosphor">
              {station.stationName}
              {station.phase !== 'landed' &&
                (freeBerths?.ready
                  ? ` / Approach ${formatDistance(freeBerths.distance)}`
                  : ` / ${formatDistance(station.distance)}`)}
            </p>
          )}
          {!planet && session.automaticGear && (
            <span
              role="img"
              className={recessed ? 'sr-only' : 'text-phosphor'}
              aria-label="Automatic landing gear lowered"
            >
              Gear ↓
            </span>
          )}
          <p className="mt-1">
            {station.phase === 'none'
              ? null
              : station.phase === 'final'
                ? 'LANDING'
                : station.phase.replace('-', ' ').toUpperCase()}{' '}
            {!recessed && station.portName}
          </p>
          {freeBerths ? (
            <div className="mt-1 text-phosphor-dim">
              <p>
                {session.autopilotStation && 'Auto land · '}
                {freeBerths.count === 0
                  ? 'No free berths'
                  : `${freeBerths.count} free ${freeBerths.count === 1 ? 'berth' : 'berths'}`}
              </p>
              {manualApproach && details && (
                <p className="mt-1 text-instrument">
                  Shift+Tab for manual clearance or select this port for autopilot
                </p>
              )}
            </div>
          ) : station.phase === 'landed' ? (
            <>
              <p className="mt-1 text-phosphor-dim">
                {session.fleet.getSnapshot().profile
                  ? 'Berth secured / service fees apply'
                  : 'Berth secured'}
              </p>
              <div className="mt-2 flex flex-wrap justify-end gap-1">
                {(!session.visit || session.boardingBlocker) && <RepairShip session={session} />}
                {station.services
                  .filter((service) => service !== 'repair')
                  .map((service) => (
                    <InstrumentButton
                      key={service}
                      variant="hud"
                      className="min-h-7! rounded bg-space/70 px-2! py-1! text-right normal-case!"
                      onClick={() => session.shipAction({ kind: 'service', service })}
                    >
                      {service === 'shields' ? 'Recharge shields' : 'Refuel'}
                    </InstrumentButton>
                  ))}
              </div>
            </>
          ) : (
            <p className="mt-1 text-phosphor-dim">
              {station.phase === 'taking-off'
                ? 'Clearing berth / controls return when clear'
                : 'Touchdown'}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
