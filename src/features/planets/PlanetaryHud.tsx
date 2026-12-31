import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { freeBerthApproach, type StationReadout } from '@/engine/stations/telemetry';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { RepairShip } from '@/features/fleet/RepairShip';
import type { FlightSession } from '@/features/flight/FlightSession';
import { cockpitSurfaceCue, surfaceInstruments } from '@/features/planets/descentTape';
import { PlanetaryInstruments } from '@/features/planets/PlanetaryInstruments';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
export function PlanetaryHud({
  session,
  planet,
  station,
  combatPriority,
  details,
  passing,
  recessed,
}: {
  session: FlightSession;
  planet: PlanetaryReadout | null;
  station: StationReadout | null;
  combatPriority: boolean;
  details: boolean;
  passing: boolean;
  recessed: boolean;
}) {
  const debug = useMultiplayerStore((s) => s.debug);
  const surface = planet
    ? surfaceInstruments(planet, passing, !!session.autopilotStation)
    : 'hidden';
  const showSurface =
    planet &&
    (details ||
      session.automaticGear ||
      (recessed ? cockpitSurfaceCue(planet, passing) : surface !== 'hidden'));
  if (!showSurface && !station && !(import.meta.env.DEV && debug)) return null;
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
            {session.automaticGear && (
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
              passing={passing}
              recessed={recessed}
              details={details}
              nearSurface={surface === 'landing'}
              combatPriority={combatPriority}
            />
          )}
          {planet.restricted && (
            <p role="alert" className="mt-2 text-instrument">
              RESTRICTED / {planet.restricted.name} / BELOW{' '}
              {formatDistance(planet.restricted.ceiling)} AGL
            </p>
          )}
          {planet.zoneId &&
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
      {station && (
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
                  Select this port and engage autopilot to land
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
            <>
              <p className={recessed ? 'sr-only' : 'mt-2'}>
                Approach {formatDistance(station.approachDistance)} / Berth{' '}
                {formatDistance(station.captureDistance)}
              </p>
              <p className={recessed && station.alignment < 0.1 ? 'sr-only' : undefined}>
                ALIGN {station.alignment.toFixed(1)}°
                {!recessed && <> / REL {station.speed.toFixed(1)} m/s</>}
              </p>
              {station.phase !== 'taking-off' && (
                <p className="sr-only">
                  {station.closingSpeed <= -0.05 ? 'Opening' : 'Closing'}{' '}
                  {Math.abs(station.closingSpeed).toFixed(1)} m/s
                </p>
              )}
              <p
                className={
                  recessed && station.phase !== 'taking-off' ? 'sr-only' : 'mt-1 text-phosphor-dim'
                }
              >
                {station.phase === 'taking-off'
                  ? 'Clearing berth / controls return when clear'
                  : station.phase === 'landing'
                    ? 'Touchdown'
                    : 'Automatic landing / Tab or steering cancels'}
              </p>
            </>
          )}
        </div>
      )}
      {import.meta.env.DEV && debug && <FlightStatistics />}
    </section>
  );
}

function FlightStatistics() {
  const rtt = useMultiplayerStore((s) => s.rtt),
    tickRate = useMultiplayerStore((s) => s.tickRate),
    corrections = useMultiplayerStore((s) => s.corrections);
  const stats = useRenderStatsStore();
  return (
    <div className="mt-2 text-[10px] text-phosphor-dim">
      RTT {Math.round(rtt)} ms / {tickRate} Hz / corrections {corrections} / {stats.fps.toFixed(0)}{' '}
      FPS / {stats.frameMs.toFixed(1)} ms / {stats.drawCalls} calls / {stats.triangles} tris /{' '}
      {stats.geometries} geo / {stats.textures} tex / terrain {stats.patches} live {stats.cache}{' '}
      cache / build {stats.generationMs.toFixed(1)} ms / detail {stats.visualMiB.toFixed(1)} MiB /
      scenery {stats.sceneryCells}:{stats.sceneryInstances} / blocks {stats.cityBlocks} / worker
      errors {stats.workerFailures}
      <div>
        local {stats.scenery.local} / regional {stats.scenery.regional} / batches{' '}
        {stats.scenery.visibleBatches} / wanted {stats.scenery.wanted} / missing{' '}
        {stats.scenery.missing} / pending {stats.scenery.pending} / cache {stats.scenery.cache} /
        capped {stats.scenery.dropped} / generation {stats.scenery.generationMs.toFixed(1)} ms /
        latency {stats.scenery.latencyMs.toFixed(1)} ms / batching{' '}
        {stats.scenery.batchMs.toFixed(1)} ms
      </div>
      <InstrumentButton
        variant="hud"
        className="ml-2"
        onClick={() => useRenderStatsStore.setState({ captureRequest: stats.captureRequest + 1 })}
      >
        Capture 60s
      </InstrumentButton>
      <output aria-label="Visual benchmark result" className="block max-w-lg select-text break-all">
        {stats.captureResult}
      </output>
    </div>
  );
}
