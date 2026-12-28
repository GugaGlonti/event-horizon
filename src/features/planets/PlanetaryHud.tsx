import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { freeBerthApproach, type StationReadout } from '@/engine/stations/telemetry';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { RepairShip } from '@/features/fleet/RepairShip';
import type { FlightSession } from '@/features/flight/FlightSession';
import { PlanetaryInstruments } from '@/features/planets/PlanetaryInstruments';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
export function PlanetaryHud({
  session,
  planet,
  station,
  combatPriority,
}: {
  session: FlightSession;
  planet: PlanetaryReadout | null;
  station: StationReadout | null;
  combatPriority: boolean;
}) {
  const rtt = useMultiplayerStore((s) => s.rtt),
    tickRate = useMultiplayerStore((s) => s.tickRate),
    corrections = useMultiplayerStore((s) => s.corrections);
  const stats = useRenderStatsStore(),
    debug = useMultiplayerStore((s) => s.debug);
  if (!planet && !station && !(import.meta.env.DEV && debug)) return null;
  const freeBerths = station?.phase === 'none' ? freeBerthApproach(station.ports) : null;
  const manualApproach = !session.autopilotActive && (!planet || planet.phase === 'flying');
  return (
    <section
      aria-label="Landing guidance"
      className={`pointer-events-auto absolute top-36 right-6 max-h-[calc(100svh-354px)] max-w-[min(43%,18rem)] overflow-y-auto overscroll-contain bg-linear-to-l from-space/75 via-space/55 to-space/20 px-2 py-1 text-right text-xs tracking-wider max-[999px]:top-48 max-[999px]:max-h-[calc(100svh-402px)] max-[999px]:max-w-[30%] ${planet ? 'w-72' : 'w-max'}`}
    >
      {planet && (
        <>
          <p className="text-instrument">
            {session.automaticGear && (
              <span
                role="img"
                className="float-left text-phosphor"
                aria-label="Automatic landing gear lowered"
              >
                Gear ↓
              </span>
            )}
            {planet.bodyName} / {planet.density > 0.001 ? 'ATMOSPHERE' : 'ORBIT'}
          </p>
          {planet.solarElevation !== null && (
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
          <PlanetaryInstruments planet={planet} combatPriority={combatPriority} />
          {planet.restricted && (
            <p role="alert" className="mt-2 text-instrument">
              RESTRICTED / {planet.restricted.name} / BELOW{' '}
              {formatDistance(planet.restricted.ceiling)} AGL
            </p>
          )}
          {planet.zoneId && (
            <button
              type="button"
              className="mt-2 text-right text-phosphor underline decoration-phosphor/30 underline-offset-3 focus-visible:outline-2 focus-visible:outline-focus"
              onClick={() => session.exploration.selectTarget(planet.zoneId)}
            >
              {planet.zoneName} / {formatDistance(planet.zoneDistance)}
            </button>
          )}
          <p className="mt-2 text-phosphor-dim">
            {!planet.landingAvailable
              ? 'Surface landing unavailable'
              : planet.phase === 'taking-off'
                ? 'Takeoff in progress'
                : planet.phase === 'flying' && !session.autopilotActive
                  ? 'R / V · Raise / lower the ship'
                  : null}
          </p>
        </>
      )}
      {station && (
        <div className={planet ? 'mt-4 border-t border-line pt-3' : ''}>
          <p className="text-instrument">
            {station.stationName}
            {station.phase !== 'landed' &&
              (freeBerths?.ready
                ? ` / Approach ${formatDistance(freeBerths.distance)}`
                : ` / ${formatDistance(station.distance)}`)}
          </p>
          {!planet && session.automaticGear && (
            <span role="img" className="text-phosphor" aria-label="Automatic landing gear lowered">
              Gear ↓
            </span>
          )}
          <p className="mt-1">
            {station.phase === 'none'
              ? null
              : station.phase === 'final'
                ? 'LANDING'
                : station.phase.replace('-', ' ').toUpperCase()}{' '}
            {station.portName}
          </p>
          {freeBerths ? (
            <div className="mt-2 text-phosphor-dim">
              <p>
                {session.autopilotStation && 'Auto land · '}
                {freeBerths.count === 0
                  ? 'No free berths'
                  : `${freeBerths.count} free ${freeBerths.count === 1 ? 'berth' : 'berths'}`}
              </p>
              {manualApproach && (
                <p className="mt-1 text-instrument">
                  Select this port and engage autopilot to land
                </p>
              )}
            </div>
          ) : station.phase === 'landed' ? (
            <>
              <p className="mt-2 text-phosphor-dim">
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
                      className="pr-0 text-right"
                      onClick={() => session.shipAction({ kind: 'service', service })}
                    >
                      {service === 'shields' ? 'Recharge shields' : 'Refuel'}
                    </InstrumentButton>
                  ))}
              </div>
            </>
          ) : (
            <>
              <p className="mt-2">
                Approach {formatDistance(station.approachDistance)} / Berth{' '}
                {formatDistance(station.captureDistance)}
              </p>
              <p>
                ALIGN {station.alignment.toFixed(1)}° / REL {station.speed.toFixed(1)} m/s
              </p>
              {station.phase !== 'taking-off' && (
                <p className="sr-only">
                  {station.closingSpeed <= -0.05 ? 'Opening' : 'Closing'}{' '}
                  {Math.abs(station.closingSpeed).toFixed(1)} m/s
                </p>
              )}
              <p className="mt-2 text-phosphor-dim">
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
      {import.meta.env.DEV && debug && (
        <div className="mt-2 text-[10px] text-phosphor-dim">
          RTT {Math.round(rtt)} ms / {tickRate} Hz / corrections {corrections} /{' '}
          {stats.fps.toFixed(0)} FPS / {stats.frameMs.toFixed(1)} ms / {stats.drawCalls} calls /{' '}
          {stats.triangles} tris / {stats.geometries} geo / {stats.textures} tex / terrain{' '}
          {stats.patches} live {stats.cache} cache / build {stats.generationMs.toFixed(1)} ms /
          detail {stats.visualMiB.toFixed(1)} MiB / scenery {stats.sceneryCells}:
          {stats.sceneryInstances} / blocks {stats.cityBlocks} / worker errors{' '}
          {stats.workerFailures}
          <div>
            local {stats.scenery.local} / regional {stats.scenery.regional} / batches{' '}
            {stats.scenery.visibleBatches} / wanted {stats.scenery.wanted} / missing{' '}
            {stats.scenery.missing} / pending {stats.scenery.pending} / cache {stats.scenery.cache}{' '}
            / capped {stats.scenery.dropped} / generation {stats.scenery.generationMs.toFixed(1)} ms
            / latency {stats.scenery.latencyMs.toFixed(1)} ms / batching{' '}
            {stats.scenery.batchMs.toFixed(1)} ms
          </div>
          <InstrumentButton
            variant="hud"
            className="ml-2"
            onClick={() =>
              useRenderStatsStore.setState({ captureRequest: stats.captureRequest + 1 })
            }
          >
            Capture 60s
          </InstrumentButton>
          <output
            aria-label="Visual benchmark result"
            className="block max-w-lg select-text break-all"
          >
            {stats.captureResult}
          </output>
        </div>
      )}
    </section>
  );
}
