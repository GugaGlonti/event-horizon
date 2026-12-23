import type { Ref } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SegmentReadout } from '@/components/ui/SegmentReadout';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { sublightBoostFraction } from '@/engine/simulation/config';
import { CombatHud } from '@/features/combat/components/CombatHud';
import { HyperspaceStatus } from '@/features/exploration/components/HyperspaceStatus';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { NavigationHud } from '@/features/exploration/components/NavigationHud';
import {
  NavigationMarkers,
  type NavigationMarkerView,
} from '@/features/exploration/components/NavigationMarkers';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { CollisionAlert } from '@/features/flight/components/CollisionAlert';
import { ContextActionControl } from '@/features/flight/components/ContextActionControl';
import { FlightMenu } from '@/features/flight/components/FlightMenu';
import { FpsCounter } from '@/features/flight/components/FpsCounter';
import { ShipSchematic } from '@/features/flight/components/ShipSchematic';
import { SpeedTrendIndicator } from '@/features/flight/components/SpeedTrendIndicator';
import type { FlightSession } from '@/features/flight/FlightSession';
import { getFuelRange } from '@/features/flight/flightInstruments';
import { useCombatLighting } from '@/features/flight/useCombatLighting';
import { PlanetaryHud } from '@/features/planets/PlanetaryHud';
import { PlanetaryInstruments } from '@/features/planets/PlanetaryInstruments';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';

const gaugeSegments = Array.from({ length: 24 }, (_, position) => position);
const compassTicks = Array.from({ length: 25 }, (_, position) => position);
const NORMAL_THROTTLE_GAUGE_WIDTH = 7;
const BOOST_THROTTLE_GAUGE_WIDTH = 3;
const THROTTLE_GAUGE_WIDTH = NORMAL_THROTTLE_GAUGE_WIDTH + BOOST_THROTTLE_GAUGE_WIDTH;

function formatBurnRate(rate: number | null) {
  if (rate === null) return '—';
  return `${(rate * 100).toFixed(4)}%/s`;
}

function formatSpeed(speed: number) {
  return speed >= 1000 ? `${(speed / 1000).toFixed(1)} km/s` : `${Math.round(speed)} m/s`;
}

function Meter({ label, value, amber = false }: { label: string; value: number; amber?: boolean }) {
  return (
    <div className={amber ? 'text-instrument' : 'text-phosphor'}>
      <div className="mb-1.5 flex justify-between gap-3 text-[11px] tracking-wider">
        <span>{label}</span>
        <span>
          {Math.round(value * 100)
            .toString()
            .padStart(3, '0')}
          %
        </span>
      </div>
      <meter aria-label={label} value={value} min={0} max={1} className="sr-only" />
      <div aria-hidden="true" className="relative h-1.5">
        <div className="flex h-full gap-1">
          {gaugeSegments.map((segment) => (
            <span
              key={segment}
              className={`h-full flex-1 bg-current motion-safe:transition-opacity motion-safe:duration-150 ${value * gaugeSegments.length > segment ? 'opacity-90' : 'opacity-10'}`}
            />
          ))}
        </div>
        <span
          className="absolute -bottom-1 h-0.5 w-1.5 -translate-x-full bg-current motion-safe:transition-[left] motion-safe:duration-150 motion-safe:ease-linear"
          style={{ left: `${Math.max(0, Math.min(1, value)) * 100}%` }}
        />
      </div>
    </div>
  );
}

function ThrottleGauge({
  normal,
  boost,
  boosting,
}: {
  normal: number;
  boost: number;
  boosting: boolean;
}) {
  const percent = Math.floor((boost > 0 ? boost : normal) * 100);
  const range = boost > 0 ? 'Boost' : 'Normal';
  return (
    <div>
      <div aria-hidden="true" className="mb-1.5 flex justify-between text-[11px] tracking-wider">
        <span>Throttle</span>
        <span>
          {range} {percent}%
        </span>
      </div>
      <meter
        aria-label="Throttle"
        aria-valuetext={`${range} throttle ${percent}%`}
        min={0}
        max={1}
        value={
          (normal * NORMAL_THROTTLE_GAUGE_WIDTH + boost * BOOST_THROTTLE_GAUGE_WIDTH) /
          THROTTLE_GAUGE_WIDTH
        }
        className="sr-only"
      />
      <div
        aria-hidden="true"
        className="grid divide-x divide-line border border-line bg-space/75 text-center text-[10px] tracking-wider"
        style={{
          gridTemplateColumns: `${NORMAL_THROTTLE_GAUGE_WIDTH}fr ${BOOST_THROTTLE_GAUGE_WIDTH}fr`,
        }}
      >
        <div className="relative overflow-hidden px-1 py-0.5">
          <span
            className="absolute inset-0 origin-left bg-phosphor/25 motion-safe:transition-transform motion-safe:duration-150"
            style={{ transform: `scaleX(${normal})` }}
          />
          <span className="relative">Normal</span>
        </div>
        <div
          className={`relative overflow-hidden px-1 py-0.5 ${boosting ? 'text-instrument' : 'text-phosphor-dim'}`}
        >
          <span
            className="absolute inset-0 origin-left bg-current/30 motion-safe:transition-transform motion-safe:duration-150"
            style={{ transform: `scaleX(${boost})` }}
          />
          <span className="relative">Boost</span>
        </div>
      </div>
    </div>
  );
}

const instrumentTitleClassName =
  "mb-3 flex items-center gap-2 text-[10px] tracking-[0.16em] text-phosphor-dim before:h-px before:w-4 before:bg-phosphor/50 before:content-['']";

export function FlightHud({
  session,
  markersRef,
}: {
  session: FlightSession;
  markersRef: Ref<NavigationMarkerView>;
}) {
  const combatLighting = useCombatLighting();
  const combatContact = useCombatStore(
    (state) =>
      state.readout.hostiles > 0 || state.readout.target !== null || state.readout.damage > 0,
  );
  const dead = useCombatStore((state) => state.readout.dead);
  const telemetry = useFlightStore((state) => state.telemetry);
  const speedTrend = useFlightStore((state) => state.speedTrend);
  const phase = useFlightStore((state) => state.phase);
  const notice = useFlightStore((state) => state.notice);
  const pauseMenuOpen = useFlightStore((state) => state.pauseMenuOpen);
  const cameraMode = useFlightStore((state) => state.cameraMode);
  const flightMode = useFlightStore((state) => state.flightMode);
  const dockingAction = useFlightStore((state) => state.dockingAction);
  const toggleCamera = useFlightStore((state) => state.toggleCamera);
  const ready = useFlightStore((state) => state.rendererReady);
  const systemId = useExplorationStore((state) => state.systemId);
  const mapOpen = useExplorationStore((state) => Boolean(state.overlay));
  const departure = useExplorationStore((state) => Boolean(state.departure));
  const jumpPhase = useExplorationStore((state) => state.jump.phase);
  const planet = usePlanetaryStore((state) => state.readout);
  const station = useStationStore((state) => state.readout);
  const busy = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  if (dead && !busy) return <CombatHud session={session} />;

  const travelMode = planet?.travelMode ?? 'normal';
  const sublight = flightMode === 'travel' && travelMode !== 'surface';
  const throttle = flightMode === 'travel' ? telemetry.selectedThrottle : telemetry.throttle;
  const boostThrottle =
    flightMode === 'travel' ? sublightBoostFraction(throttle) : Number(telemetry.boosting);
  const speedMode = telemetry.brakingForCombat
    ? 'Braking to Combat'
    : travelMode === 'surface'
      ? 'Surface coast'
      : flightMode === 'travel'
        ? 'Sublight'
        : 'Combat';
  const displaySpeed = Math.round(telemetry.speed).toString().padStart(3, '0');

  const active = phase === 'flying' && !busy;
  const fuelBurnRate = active ? telemetry.fuelBurnRate : null;
  const fuelRange = getFuelRange(telemetry.speed, telemetry.fuel, fuelBurnRate);
  const showGuidance = active && !mapOpen;
  const nearbyStation =
    showGuidance && station?.stationId && (station.distance < 5000 || station.phase !== 'undocked')
      ? station
      : null;
  const surfaceGuidance =
    showGuidance &&
    planet &&
    planet.altitude < SURFACE_FLIGHT_CONFIG.liftMaxAltitude &&
    (!nearbyStation || nearbyStation.phase === 'undocked')
      ? planet
      : null;
  const system = SYSTEMS.find((candidate) => candidate.id === systemId);
  const heading = Math.round(telemetry.heading) % 360;
  const cameraLabel = cameraMode === 'rear' ? 'rear view' : cameraMode;
  const modeLabel = flightMode === 'travel' ? 'Sublight' : 'Combat';
  const readoutColor = combatLighting ? 'text-combat' : 'text-instrument';

  return (
    <div
      className="phosphor-glow pointer-events-none absolute inset-0 font-mono uppercase text-phosphor"
      data-combat-lighting={combatLighting || undefined}
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-space/15 via-space/5 to-transparent"
      />
      <header
        className={`absolute inset-x-8 top-6 flex items-center justify-between gap-x-6 ${busy ? 'bg-console/85 px-3 py-2' : ''}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className="border-r border-line pr-3 text-base tracking-tighter text-phosphor/60"
          >
            EH
          </div>
          <div>
            <h1 className="text-sm tracking-[0.22em]">Event Horizon</h1>
            <p className="mt-1 text-[10px] tracking-[0.1em] text-phosphor-dim">
              Kestrel flight systems / MK.VII
            </p>
          </div>
          <FpsCounter />
        </div>
        <div className="hidden text-right text-[11px] tracking-wider min-[1100px]:block">
          <p className="text-[10px] text-phosphor-dim">Sector 07 / charted reaches</p>
          <p className="mt-1 text-instrument">Local space : {system?.name}</p>
        </div>
        <nav aria-label="Flight panels" className="pointer-events-auto flex gap-2">
          <InstrumentButton
            variant="hud"
            aria-label="Open local system map"
            disabled={!ready || busy}
            onClick={() => session.exploration.openMap('local')}
            className="min-w-0"
          >
            <kbd className="text-instrument">L</kbd> System
          </InstrumentButton>
          <InstrumentButton
            variant="hud"
            aria-label="Open galaxy map"
            disabled={!ready || busy}
            onClick={() => session.exploration.openMap('galaxy')}
            className="min-w-0"
          >
            <kbd className="text-instrument">M</kbd> Galaxy
          </InstrumentButton>
          {active && (
            <span className="self-center text-[10px] tracking-wider text-phosphor-dim">
              <kbd className="text-instrument">ESC</kbd> Pause
            </span>
          )}
        </nav>
      </header>

      {showGuidance && !departure && (
        <InstrumentButton
          variant="hud"
          onClick={session.dockingAction}
          className="pointer-events-auto absolute top-16 right-8 min-h-9 max-w-[min(36rem,calc(100%-4rem))] py-2 text-[10px]"
        >
          <kbd className="text-instrument">G</kbd> /{' '}
          <span className="truncate">{dockingAction}</span>
        </InstrumentButton>
      )}
      {!busy && (
        <>
          <div className="absolute inset-x-8 top-24 z-10 flex flex-col items-center gap-2 [@media(max-height:650px)]:top-20">
            {showGuidance && <ContextActionControl session={session} />}
            <section
              aria-label="Orientation"
              className="w-64 max-w-full text-center min-[1000px]:-order-1 [@media(max-height:650px)]:hidden"
            >
              <div
                aria-hidden="true"
                className="flex justify-between px-2 text-[10px] text-phosphor-dim"
              >
                {[-60, -30, 0, 30, 60].map((offset) => (
                  <span key={offset}>
                    {((heading + offset + 360) % 360).toString().padStart(3, '0')}
                  </span>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="relative mt-1 flex justify-between border-b border-phosphor/25 px-3"
              >
                <span className="absolute -top-1 left-1/2 -translate-x-1/2 border-x-3 border-t-4 border-x-transparent border-t-instrument" />
                {compassTicks.map((tick) => (
                  <span
                    key={tick}
                    className={`w-px bg-phosphor/50 ${tick % 6 === 0 ? 'h-2' : 'h-1'}`}
                  />
                ))}
              </div>
              <div className="mx-auto mt-3 flex w-fit items-center gap-3">
                <span className="text-[10px] tracking-widest">
                  HDG
                  <br />
                  DEG
                </span>
                <SegmentReadout
                  label="Heading"
                  value={heading.toString().padStart(3, '0')}
                  className={`h-6 ${readoutColor}`}
                />
                <span className="text-[10px] text-phosphor-dim">
                  PITCH
                  <br />
                  <span className="text-phosphor">
                    {telemetry.pitch >= 0 ? '+' : ''}
                    {Math.round(telemetry.pitch)}°
                  </span>
                </span>
              </div>
            </section>
            <CollisionAlert active={showGuidance} />
            {notice && phase !== 'ready' && !pauseMenuOpen && !mapOpen && (
              <p
                role="status"
                className="w-max max-w-md border border-instrument/50 bg-console/95 px-3 py-2 text-center text-xs normal-case text-instrument max-[520px]:max-w-full"
              >
                {notice}
              </p>
            )}
          </div>
          <div className="absolute inset-x-8 bottom-16 grid grid-cols-[1fr_1.1fr_0.8fr_1.3fr] items-end gap-x-6">
            <section aria-label="Flight telemetry" className="min-w-0">
              <div className={`${instrumentTitleClassName}`}>
                <span>Velocity</span>
              </div>
              <div className="flex items-end gap-3 pb-3">
                <SegmentReadout
                  label="Speed"
                  value={displaySpeed}
                  className={`h-16 [@media(max-height:650px)]:h-12 ${readoutColor}`}
                />
                <span className="pb-1 text-[10px] text-phosphor-dim">m/s</span>
              </div>
              <p className="text-[10px] text-phosphor-dim">{speedMode}</p>
              {sublight && (
                <dl className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] tabular-nums text-phosphor-dim">
                  <div className="flex gap-1">
                    <dt>Limit</dt>
                    <dd>{formatSpeed(telemetry.sublightLimit)}</dd>
                  </div>
                  <div className="flex gap-1">
                    <dt>Stop</dt>
                    <dd>{formatDistance(telemetry.brakingDistance)}</dd>
                  </div>
                </dl>
              )}
              <SpeedTrendIndicator trend={speedTrend} active={active} />
            </section>
            <section aria-label="Ship systems" className="min-w-0 max-w-72">
              <div className={instrumentTitleClassName}>
                <span>Propulsion</span>
              </div>
              <div className="space-y-3">
                <ThrottleGauge
                  normal={Math.min(throttle, 1)}
                  boost={boostThrottle}
                  boosting={telemetry.boosting}
                />
                <div>
                  <Meter
                    label={telemetry.fuel <= 0 ? 'FUEL EMPTY' : 'FUEL'}
                    value={telemetry.fuel}
                    amber={telemetry.boosting || telemetry.fuel < 0.15}
                  />
                  <dl className="mt-2 grid grid-cols-2 gap-x-2 text-[10px] tracking-wide tabular-nums">
                    <div>
                      <dt className="text-phosphor-dim">Burn rate</dt>
                      <dd className="text-instrument">{formatBurnRate(fuelBurnRate)}</dd>
                    </div>
                    <div title="Remaining distance at the current speed and burn rate">
                      <dt className="text-phosphor-dim">Est. range</dt>
                      <dd className="text-instrument">
                        {fuelRange === null ? '—' : formatDistance(fuelRange)}
                      </dd>
                    </div>
                  </dl>
                </div>
                {flightMode === 'combat' && (
                  <Meter label="COMBAT ENERGY" value={telemetry.energy} />
                )}
              </div>
            </section>
            <section aria-label="Airframe configuration" className="min-w-0">
              <div className={instrumentTitleClassName}>
                <span>KST-01</span>
              </div>
              <div className="flex items-center gap-2">
                <ShipSchematic className="h-20 w-[45%] text-phosphor/60" />
                <dl className="space-y-3 text-[10px]">
                  <div>
                    <dt className="text-phosphor-dim">STABILIZER</dt>
                    <dd>{telemetry.assistance ? 'ENGAGED' : 'OFF'}</dd>
                  </div>
                  <div>
                    <dt className="text-phosphor-dim">FLIGHT MODE</dt>
                    <dd className={telemetry.boosting ? 'text-instrument' : 'text-phosphor'}>
                      {modeLabel}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
            <NavigationHud session={session}>
              {surfaceGuidance && (
                <PlanetaryInstruments
                  planet={surfaceGuidance}
                  combatPriority={combatLighting && combatContact}
                />
              )}
            </NavigationHud>
          </div>
          {!departure && <NavigationMarkers ref={markersRef} />}
        </>
      )}
      <footer className="absolute inset-x-8 bottom-3 flex min-h-9 items-center justify-between gap-x-3 text-[10px] tracking-wider">
        <p className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-1.5 ${combatLighting ? 'bg-combat shadow-[0_0_8px_var(--color-combat)]' : busy ? 'bg-instrument' : 'bg-phosphor'} ${active && !combatLighting ? 'hud-heartbeat' : ''}`}
          />
          <span role="status" className={combatLighting ? 'font-bold text-combat' : undefined}>
            {busy
              ? 'Hyperspace active'
              : combatLighting
                ? 'Combat active'
                : active && telemetry.brakingForCombat && flightMode === 'combat'
                  ? 'Braking to Combat'
                  : active
                    ? 'Flight active'
                    : 'Standby'}
          </span>
        </p>
        {!busy && (
          <div className="pointer-events-auto flex gap-2">
            <button
              type="button"
              aria-label={`Switch camera (${cameraLabel})`}
              onClick={toggleCamera}
              className="cursor-pointer px-1 py-2 hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
            >
              <kbd className="text-instrument">C</kbd> / {cameraLabel}
            </button>
            <button
              type="button"
              aria-label="Switch Sublight or Combat mode"
              title="Sublight cruises between bodies. Combat enables weapons, shields and fuel-burning boost."
              aria-pressed={flightMode === 'combat'}
              onClick={session.toggleFlightMode}
              disabled={!active}
              className={`cursor-pointer border-l px-2 py-2 hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus ${combatLighting ? 'border-combat/60 bg-combat/10 text-combat' : 'border-line'}`}
            >
              <kbd className="text-instrument">F</kbd> / {modeLabel}
            </button>
          </div>
        )}
      </footer>
      {showGuidance && (
        <PlanetaryHud session={session} planet={surfaceGuidance} station={nearbyStation} />
      )}
      <CombatHud session={session} />
      <HyperspaceStatus session={session} />
      <p id="scene-instructions" className="sr-only">
        Up arrow pitches the nose down and Down arrow pitches the nose up. Left and Right arrows
        roll left and right. Q and E yaw left and right. W and S set Sublight throttle. In Combat,
        hold W to accelerate or S to brake and then reverse. Release both keys to slow to a stop.
        Space fires in Combat. A/D strafe and R/V raise or lower the ship. G handles docking and
        takeoff. Tab confirms the suggested action. In Sublight, hold Shift at full normal throttle
        to raise the boost setting, release to hold it, and press S to lower it. In Combat, hold
        Shift with W to boost. Boost burns extra fuel. C cycles views, F requests Sublight or
        Combat, and Escape opens or closes the flight menu. M opens the galaxy map to engage
        Hyperspace. L opens the local map and Y opens the planetary map.
      </p>
      <FlightMenu session={session} />
    </div>
  );
}
