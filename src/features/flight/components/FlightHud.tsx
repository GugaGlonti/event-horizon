import {
  Activity,
  memo,
  type ReactNode,
  type Ref,
  type RefObject,
  useRef,
  useSyncExternalStore,
} from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { InstrumentHeading } from '@/components/ui/InstrumentHeading';
import { SegmentReadout } from '@/components/ui/SegmentReadout';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { MANUFACTURERS } from '@/engine/fleet/definitions';
import { activeShip } from '@/engine/fleet/shipFit';
import { smoothRamp } from '@/engine/navigation/HyperspaceController';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { SUBLIGHT_CONFIG, sublightBoostFraction } from '@/engine/simulation/config';
import { BoardingHud } from '@/features/characters/BoardingHud';
import { CrewRadioHud } from '@/features/characters/CrewRadioHud';
import { SpokenCaption } from '@/features/characters/SpokenCaption';
import { CombatHud } from '@/features/combat/components/CombatHud';
import { HyperspaceLaneMap } from '@/features/exploration/components/HyperspaceLaneMap';
import { HyperspaceStatus } from '@/features/exploration/components/HyperspaceStatus';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { NavigationHud } from '@/features/exploration/components/NavigationHud';
import {
  NavigationMarkers,
  type NavigationMarkerView,
} from '@/features/exploration/components/NavigationMarkers';
import {
  CollisionGuidance,
  type CollisionGuidanceView,
} from '@/features/flight/components/CollisionGuidance';
import { CollisionReadout } from '@/features/flight/components/CollisionReadout';
import { ContextActionControl } from '@/features/flight/components/ContextActionControl';
import { FlightMenu } from '@/features/flight/components/FlightMenu';
import { FpsCounter } from '@/features/flight/components/FpsCounter';
import { ShipSchematic } from '@/features/flight/components/ShipSchematic';
import { SpeedTrendIndicator } from '@/features/flight/components/SpeedTrendIndicator';
import type { FlightSession } from '@/features/flight/FlightSession';
import {
  getCombatEntryProgress,
  getFuelRange,
  type SpeedTrend,
} from '@/features/flight/flightInstruments';
import { useCombatLighting } from '@/features/flight/useCombatLighting';
import { useFlightCursor } from '@/features/flight/useFlightCursor';
import { PlanetaryHud } from '@/features/planets/PlanetaryHud';
import { FlightTestPanel, type FlightTestSetup } from '@/features/realms/FlightTestPanel';
import { DirectionHud, useDirection } from '@/features/story/DirectionHud';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useSceneStore } from '@/stores/sceneStore';
import { useStationStore } from '@/stores/stationStore';
import { RenderingDiagnostics } from './RenderingDiagnostics';

const gaugeSegments = Array.from({ length: 24 }, (_, position) => position);
const compassTicks = Array.from({ length: 25 }, (_, position) => position);

function formatBurnRate(rate: number | null) {
  if (rate === null) return '—';
  return `${(rate * 100).toFixed(4)}%/s`;
}

function formatSpeed(speed: number) {
  return speed >= 1000 ? `${(speed / 1000).toFixed(1)} km/s` : `${Math.round(speed)} m/s`;
}

const Meter = memo(function Meter({
  label,
  value,
  amber = false,
}: {
  label: string;
  value: number;
  amber?: boolean;
}) {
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
});

function FuelWarning() {
  return (
    <p
      role="alert"
      className="border-l-2 border-instrument bg-instrument/10 px-2 py-1 text-[11px] leading-4 text-instrument"
    >
      Insufficient fuel
      <span className="block text-[10px] normal-case">Target beyond range at this throttle</span>
    </p>
  );
}

function ThrottleBar({ label, value }: { label: 'Throttle' | 'Boost'; value: number }) {
  const throttle = label === 'Throttle';
  const color = throttle
    ? 'border-engine-blue/60 text-sky-100'
    : 'border-engine-amber/45 text-amber-100';
  const fill = throttle
    ? 'from-engine-blue via-engine-blue to-engine-core'
    : 'from-engine-amber to-engine-crimson';
  const percent = value > 0 && value < 0.01 ? '<1' : Math.floor(value * 100);
  return (
    <div className={`relative overflow-hidden border bg-space/85 ${color}`}>
      <meter aria-label={label} min={0} max={1} value={value} className="sr-only" />
      {/* Reveal the fixed gradient so low boost stays amber and only full boost reaches crimson. */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-linear-to-r motion-safe:transition-[clip-path] motion-safe:duration-150 ${fill}`}
        style={{ clipPath: `inset(0 ${(1 - value) * 100}% 0 0)` }}
      >
        <div className="absolute inset-x-0 top-0 bottom-0.5 bg-space/55" />
      </div>
      <div
        aria-hidden="true"
        className="relative flex justify-between px-2 py-0.5 text-[11px] leading-4 tracking-wider tabular-nums"
      >
        <span>{label}</span>
        <span>{percent}%</span>
      </div>
    </div>
  );
}

function CombatEntryProgress({ speed, startSpeed }: { speed: number; startSpeed: number }) {
  const targetSpeed = PLAYER_SHIP.flight.boostMaxSpeed;
  const progress = getCombatEntryProgress(startSpeed, speed, targetSpeed);
  return (
    <div className="space-y-1 text-[10px] tracking-wide text-instrument">
      <progress
        aria-label="Combat entry progress"
        aria-valuetext={`${Math.round(speed)} m/s, target ${targetSpeed} m/s`}
        value={progress}
        max={1}
        className="sr-only"
      />
      <div aria-hidden="true" className="relative h-2 border border-instrument/50 bg-console/90">
        <div
          className="h-full origin-left bg-instrument motion-safe:transition-transform motion-safe:duration-100 motion-safe:ease-linear"
          style={{ transform: `scaleX(${progress})` }}
        />
        <span className="absolute -inset-y-0.5 right-0 w-px bg-instrument" />
      </div>
      <p className="text-right tabular-nums">Engage at {targetSpeed} m/s</p>
      <p>Weapons &amp; shields offline</p>
    </div>
  );
}

// The parent samples session state at HUD cadence. Pass the displayed scalars
// so unrelated guidance updates do not rebuild unchanged instrument trees.
const Orientation = memo(function Orientation({
  heading,
  pitch,
  readoutColor,
}: {
  heading: number;
  pitch: string;
  readoutColor: string;
}) {
  return (
    <section
      aria-label="Orientation"
      className="w-64 max-w-full text-center min-[1000px]:-order-1 [@media(max-height:650px)]:hidden"
    >
      <div aria-hidden="true" className="flex justify-between px-2 text-[10px] text-phosphor-dim">
        {[-60, -30, 0, 30, 60].map((offset) => (
          <span key={offset}>{((heading + offset + 360) % 360).toString().padStart(3, '0')}</span>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="relative mt-1 flex justify-between border-b border-phosphor/25 px-3"
      >
        <span className="absolute -top-1 left-1/2 -translate-x-1/2 border-x-3 border-t-4 border-x-transparent border-t-instrument" />
        {compassTicks.map((tick) => (
          <span key={tick} className={`w-px bg-phosphor/50 ${tick % 6 === 0 ? 'h-2' : 'h-1'}`} />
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
          <span className="text-phosphor">{pitch}°</span>
        </span>
      </div>
    </section>
  );
});

const Velocity = memo(function Velocity({
  hidden,
  readoutColor,
  active,
  displaySpeed,
  speedMode,
  speedTrend,
  brakingFrom,
  speed,
  limit,
  stop,
}: {
  hidden: boolean;
  readoutColor: string;
  active: boolean;
  displaySpeed: string;
  speedMode: string;
  speedTrend: SpeedTrend;
  brakingFrom: number | null;
  speed: number;
  limit: string | null;
  stop: string;
}) {
  return (
    <section hidden={hidden} aria-label="Flight telemetry" className="min-w-0">
      <InstrumentHeading>Velocity</InstrumentHeading>
      <div className="mb-3 flex h-16 items-end gap-3 [@media(max-height:650px)]:h-12">
        <SegmentReadout
          label="Speed"
          value={displaySpeed}
          groupThousands
          className={`h-full ${readoutColor}`}
        />
        <SegmentReadout
          label="Metres per second"
          value="M/S"
          className={`h-1/2 shrink-0 origin-left scale-x-90 ${readoutColor}`}
        />
      </div>
      {brakingFrom !== null ? (
        <CombatEntryProgress speed={speed} startSpeed={brakingFrom} />
      ) : (
        <p className="text-[10px] text-phosphor-dim">{speedMode}</p>
      )}
      {limit && (
        <dl className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] tabular-nums text-phosphor-dim">
          <div className="flex gap-1">
            <dt>Limit</dt>
            <dd>{limit}</dd>
          </div>
          <div className="flex gap-1">
            <dt>Stop</dt>
            <dd>{stop}</dd>
          </div>
        </dl>
      )}
      <SpeedTrendIndicator trend={speedTrend} active={active} />
    </section>
  );
});

function SpeedScale({ speed, acceleration }: { speed: number; acceleration: number }) {
  // Equal spacing for each decade keeps small docking adjustments visible.
  const fraction = Math.log10(1 + speed / 10) / Math.log10(1 + SUBLIGHT_CONFIG.boostMaxSpeed / 10);
  return (
    <div className="space-y-1 text-[10px] tabular-nums">
      <div className="flex justify-between">
        <span>Drive</span>
        <span className="text-instrument">
          {acceleration > 0 ? '+' : ''}
          {Math.round(acceleration)} m/s²
        </span>
      </div>
      <div className="h-1.5 bg-phosphor/15" aria-hidden="true">
        <div className="h-full bg-phosphor" style={{ width: `${Math.min(1, fraction) * 100}%` }} />
      </div>
      <div className="flex justify-between text-phosphor-dim">
        <span>0</span>
        <span>100</span>
        <span>1k</span>
        <span>10k</span>
        <span>100k</span>
      </div>
    </div>
  );
}

const Propulsion = memo(function Propulsion({
  hidden,
  active,
  boosting,
  fuel,
  throttle,
  boostThrottle,
  speed,
  acceleration,
  fuelWarning,
  destinationFuel,
  burnRate,
  range,
}: {
  hidden: boolean;
  active: boolean;
  boosting: boolean;
  fuel: number;
  throttle: number;
  boostThrottle: number;
  speed: number;
  acceleration: number | undefined;
  fuelWarning: boolean;
  destinationFuel: boolean;
  burnRate: string;
  range: string;
}) {
  return (
    <section hidden={hidden} aria-label="Ship systems" className="min-w-0 max-w-72">
      <InstrumentHeading>Propulsion</InstrumentHeading>
      <div className="space-y-3">
        {acceleration !== undefined ? (
          <SpeedScale speed={speed} acceleration={acceleration} />
        ) : (
          <div className="space-y-1">
            <ThrottleBar label="Throttle" value={Math.min(throttle, 1)} />
            <ThrottleBar label="Boost" value={boostThrottle} />
          </div>
        )}
        <div>
          <Meter
            label={fuel <= 0 ? 'FUEL EMPTY' : 'FUEL'}
            value={fuel}
            amber={fuelWarning || boosting || fuel < 0.15}
          />
          <dl className="mt-2 grid grid-cols-2 gap-x-2 text-[10px] tracking-wide tabular-nums">
            <div>
              <dt className="text-phosphor-dim">Burn rate</dt>
              <dd className="text-instrument">{burnRate}</dd>
            </div>
            <div
              title={
                destinationFuel
                  ? 'Estimated range at the selected throttle and boost'
                  : 'Remaining distance at the current speed and burn rate'
              }
            >
              <dt className="text-phosphor-dim">{destinationFuel ? 'Set range' : 'Est. range'}</dt>
              <dd className="text-instrument">{range}</dd>
            </div>
          </dl>
        </div>
        {active && fuelWarning && <FuelWarning />}
      </div>
    </section>
  );
});

const Airframe = memo(function Airframe({
  hidden,
  registration,
  modelClass,
  assistance,
  boosting,
  modeLabel,
}: {
  hidden: boolean;
  registration: string;
  modelClass: string | undefined;
  assistance: boolean;
  boosting: boolean;
  modeLabel: string;
}) {
  return (
    <section hidden={hidden} aria-label="Airframe configuration" className="min-w-0">
      <InstrumentHeading>{registration}</InstrumentHeading>
      <div className="flex items-center gap-2">
        {modelClass ? (
          <p className="mr-3 min-w-0 max-w-[42%] text-[10px] text-phosphor-dim">{modelClass}</p>
        ) : (
          <ShipSchematic className="h-20 w-[45%] text-phosphor/60" />
        )}
        <dl className="space-y-3 text-[10px]">
          <div>
            <dt className="text-phosphor-dim">STABILIZER</dt>
            <dd>{assistance ? 'ENGAGED' : 'OFF'}</dd>
          </div>
          <div>
            <dt className="text-phosphor-dim">FLIGHT MODE</dt>
            <dd className={boosting ? 'text-instrument' : 'text-phosphor'}>{modeLabel}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
});

interface FlightHudProps {
  flightView: RefObject<HTMLDivElement | null>;
  session: FlightSession;
  markersRef: Ref<NavigationMarkerView>;
  guidanceRef: Ref<CollisionGuidanceView>;
  onLeave: () => void;
  laboratory?: ReactNode;
  testSetup: FlightTestSetup;
}

export function FlightHud(props: FlightHudProps) {
  const dead = useCombatStore((state) => state.readout.dead);
  const travelling = useExplorationStore(
    ({ jump }) => jump.phase !== 'IDLE' && jump.phase !== 'COOLDOWN',
  );
  const wreck = dead && !travelling;
  const { session, testSetup } = props;
  // Keep the marker pool across respawn. Activity disconnects flight input,
  // cursor effects and instrument refs while the destruction screen owns focus.
  return (
    <>
      {wreck && (
        <>
          <FpsCounter />
          <CombatHud session={session} />
          {session.developerTools && <FlightTestPanel session={session} {...testSetup} destroyed />}
        </>
      )}
      <Activity mode={wreck ? 'hidden' : 'visible'}>
        <FlightInstruments {...props} />
      </Activity>
    </>
  );
}

function FlightInstruments({
  flightView,
  session,
  markersRef,
  guidanceRef,
  onLeave,
  laboratory,
  testSetup,
}: FlightHudProps) {
  const instruments = useRef<HTMLDivElement>(null);
  const scanlines = useSceneStore((state) => state.scanlines);
  const combatLighting = useCombatLighting();
  const combatContact = useCombatStore(
    (state) =>
      state.readout.hostiles > 0 || state.readout.target !== null || state.readout.damage > 0,
  );
  const dead = useCombatStore((state) => state.readout.dead);
  const telemetry = useFlightStore((state) => state.telemetry);
  const destinationFuel = useFlightStore((state) => state.destinationFuel);
  const fuelWarning = destinationFuel?.warning;
  const combatEntryStartSpeed = useFlightStore((state) => state.combatEntryStartSpeed);
  const speedTrend = useFlightStore((state) => state.speedTrend);
  const phase = useFlightStore((state) => state.phase);
  const notice = useFlightStore((state) => state.notice);
  const pauseMenuOpen = useFlightStore((state) => state.pauseMenuOpen);
  const cameraMode = useFlightStore((state) => state.cameraMode);
  const flightMode = useFlightStore((state) => state.flightMode);
  const toggleCamera = useFlightStore((state) => state.toggleCamera);
  const ready = useFlightStore((state) => state.rendererReady);
  const systemId = useExplorationStore((state) => state.systemId);
  const mapOpen = useExplorationStore((state) => Boolean(state.overlay));
  const departure = useExplorationStore((state) => Boolean(state.departure));
  const jumpPhase = useExplorationStore((state) => state.jump.phase);
  const reduced = useReducedMotion();
  const aligning = jumpPhase === 'ALIGNMENT';
  const alignmentProgress = useExplorationStore((state) =>
    state.jump.phase === 'ALIGNMENT' ? state.jump.progress : 0,
  );
  const instrumentOpacity = 1 - smoothRamp(0, 0.36, alignmentProgress);
  const planet = usePlanetaryStore((state) => state.readout);
  const station = useStationStore((state) => state.readout);
  const busy = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  const fleet = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const deployed = fleet.profile ? activeShip(fleet.profile) : null;
  const deployedModel = session.currentModel;
  const directed = useDirection(session.direction);
  const hail = useSyncExternalStore(session.missionRadio.subscribe, session.missionRadio.snapshot);
  const message = useSyncExternalStore(session.comms.subscribe, session.comms.notice);
  useFlightCursor(
    flightView,
    ready &&
      phase === 'flying' &&
      !pauseMenuOpen &&
      !mapOpen &&
      !dead &&
      !session.radioView &&
      !session.visit?.access.away,
  );
  const announcement = message && ready && !pauseMenuOpen && !mapOpen && !busy && (
    <div
      role={message.kind === 'warning' ? 'alert' : 'status'}
      data-comms={message.kind}
      className={`pointer-events-none absolute inset-x-0 top-[16%] z-30 mx-auto w-fit max-w-[36%] ${session.visit?.access.away && session.visit.outdoors ? 'max-[1220px]:left-96 max-[1220px]:max-w-[46%]' : ''} border-l-2 border-instrument bg-space/95 px-4 py-2 text-center font-mono normal-case text-[#fff1ce]`}
    >
      <p className="text-xs uppercase tracking-[0.18em] text-instrument">{message.channel}</p>
      <p className="text-base leading-tight">{message.text}</p>
    </div>
  );
  const radio =
    session.radioView && !pauseMenuOpen && !mapOpen && ready && !busy ? (
      <CrewRadioHud session={session} view={session.radioView} />
    ) : hail && ready && !busy && !pauseMenuOpen && !mapOpen && message?.kind !== 'warning' ? (
      <aside
        aria-label="Mission radio"
        className="pointer-events-none border-l-2 border-instrument bg-space/95 p-3"
      >
        <SpokenCaption
          key={hail.cue.serial}
          face={hail.line.speaker}
          line={hail.line}
          cue={hail.cue}
          radio
          passive
          revealed={false}
          onReveal={() => {}}
        />
      </aside>
    ) : null;
  const standaloneRadio = radio && (
    <div className="absolute inset-x-6 bottom-4 z-10 mx-auto max-w-4xl">{radio}</div>
  );
  const access =
    session.visit && !pauseMenuOpen && !mapOpen && ready ? <BoardingHud session={session} /> : null;
  const testPanel =
    session.developerTools &&
    ready &&
    !pauseMenuOpen &&
    !mapOpen &&
    !busy &&
    !session.visit?.focus ? (
      <FlightTestPanel session={session} {...testSetup} />
    ) : null;
  if (directed && session.direction?.studio && ready && directed.phase === 'ready')
    return (
      <>
        <div hidden={pauseMenuOpen}>
          <DirectionHud direction={session.direction} />
        </div>
        <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />
      </>
    );
  if (directed && session.direction?.owns && ready && !pauseMenuOpen)
    return <DirectionHud direction={session.direction} />;
  const away = session.visit?.access.away;
  const walkingHud = away && (
    <>
      <FpsCounter />
      {testPanel}
      {access}
      {directed?.phase === 'gameplay' && !session.visit?.focus && !pauseMenuOpen && (
        <p className="absolute inset-x-0 top-[8%] mx-auto w-fit bg-console/90 px-4 py-2 font-mono text-instrument">
          Speak to Socket for the flight briefing
        </p>
      )}
      {announcement}
      {standaloneRadio}
      <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />
    </>
  );
  if (cameraMode === 'cinematic') {
    if (away) return walkingHud;
    const controls = phase === 'flying' && !busy && !mapOpen;
    // Aim for a 2.39:1 picture, keeping both bars visible on wide and narrow desktops.
    const bar =
      'grid place-items-center bg-black motion-safe:transition-transform motion-safe:duration-500';
    return (
      <div className="pointer-events-none absolute inset-0 grid grid-rows-[var(--bar)_1fr_var(--bar)] font-mono uppercase text-phosphor [--bar:clamp(8%,50%_-_20.92vw,15%)]">
        <div className={`${bar} motion-safe:starting:-translate-y-full`}>
          <CollisionReadout active={controls} />
          {controls && fuelWarning && <FuelWarning />}
        </div>
        <div className="relative">
          {busy && <HyperspaceLaneMap exploration={session.exploration} />}
          <p id="scene-instructions" className="sr-only">
            Cinematic camera. Press C in flight to restore Chase and the instruments. Escape opens
            the flight menu.
          </p>
          {busy && <HyperspaceStatus exploration={session.exploration} />}
        </div>
        <div className={`${bar} motion-safe:starting:translate-y-full`}>
          {controls && (
            <button
              type="button"
              aria-label="Switch camera (cinematic)"
              aria-keyshortcuts="C"
              onClick={toggleCamera}
              className={`pointer-events-auto mr-8 cursor-pointer justify-self-end px-4 py-2 text-xs uppercase tracking-widest opacity-0 transition-opacity delay-2000 duration-500 hover:opacity-100 hover:delay-0 focus-visible:opacity-100 focus-visible:delay-0 focus-visible:outline-2 focus-visible:outline-focus motion-reduce:duration-0 ${jumpPhase === 'IDLE' ? 'starting:opacity-100' : ''}`}
            >
              Cinematic <span className="mx-2 text-phosphor-dim">/</span>{' '}
              <kbd className="text-instrument">C</kbd> Exit
            </button>
          )}
        </div>
        {announcement}
        {standaloneRadio}
        <div className="absolute inset-x-0 top-[22%] grid justify-center">{access}</div>
        <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />
      </div>
    );
  }

  const travelMode = planet?.travelMode ?? 'normal';
  const continuous = session.controller.continuousThrottle;
  const drive = continuous ? telemetry.continuousDrive : undefined;
  const modeLabel = continuous
    ? 'Single throttle'
    : flightMode === 'travel'
      ? 'Sublight'
      : 'Combat';
  const sublight = flightMode === 'travel' && travelMode !== 'surface';
  const throttle = flightMode === 'travel' ? telemetry.selectedThrottle : telemetry.throttle;
  const boostThrottle =
    flightMode === 'travel' ? sublightBoostFraction(throttle) : Number(telemetry.boosting);
  const speedMode =
    travelMode === 'surface'
      ? 'Surface coast'
      : drive?.reversing
        ? 'Reverse'
        : continuous && planet && planet.altitude < SURFACE_FLIGHT_CONFIG.liftMaxAltitude
          ? planet.density > 0
            ? 'Air · suggested 100–300 m/s'
            : 'Orbit · suggested 1–3 km/s'
          : modeLabel;
  const displaySpeed = Math.round(aligning ? session.journey.departureSpeed : telemetry.speed)
    .toString()
    .padStart(3, '0');

  const active = phase === 'flying' && !busy;
  const brakingToCombat = active && combatEntryStartSpeed !== null;
  const fuelBurnRate = active ? telemetry.fuelBurnRate : null;
  const fuelRange =
    destinationFuel?.range ?? getFuelRange(telemetry.speed, telemetry.fuel, fuelBurnRate);
  const showGuidance = active && !mapOpen;
  const nearbyStation =
    showGuidance &&
    station?.stationId &&
    (station.phase !== 'none' ||
      (station.distance < 5000 &&
        (!session.autopilotActive || session.autopilotStation?.id === station.stationId)))
      ? station
      : null;
  const surfaceGuidance =
    showGuidance &&
    planet &&
    planet.altitude < SURFACE_FLIGHT_CONFIG.liftMaxAltitude &&
    (!nearbyStation || nearbyStation.phase === 'none')
      ? planet
      : null;
  const system = session.exploration.systems.find((candidate) => candidate.id === systemId);
  const { x, y, z, w } = session.orientation;
  const heading =
    Math.round(
      aligning
        ? (Math.atan2(-2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * 180) / Math.PI + 360
        : telemetry.heading,
    ) % 360;
  const pitch = aligning
    ? (Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))) * 180) / Math.PI
    : telemetry.pitch;
  const cameraLabel = cameraMode === 'rear' ? 'rear view' : cameraMode;
  const readoutColor = combatLighting ? 'text-combat' : 'text-instrument';
  const statusLamp = combatLighting
    ? 'bg-combat shadow-[0_0_8px_var(--color-combat)]'
    : brakingToCombat
      ? 'bg-instrument'
      : `bg-phosphor ${active ? 'hud-heartbeat' : ''}`;

  const flightHud = (
    <div
      className="phosphor-glow pointer-events-none absolute inset-0 font-mono uppercase text-phosphor"
      style={{
        opacity:
          !busy && !combatLighting && planet && (planet.solarElevation ?? 90) < -6 ? 0.88 : 1,
        transition: reduced ? 'none' : 'opacity 1.4s',
      }}
      data-combat-lighting={combatLighting || undefined}
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-space/15 via-space/5 to-transparent"
      />
      {!away && testPanel}
      {!away && !busy && <FpsCounter />}
      {!away && announcement}
      <CollisionGuidance ref={guidanceRef} />
      <HyperspaceLaneMap exploration={session.exploration} />
      <header
        className="absolute inset-x-8 top-6 flex items-start justify-between gap-x-4"
        inert={busy}
        style={{ opacity: busy ? (aligning && !reduced ? instrumentOpacity : 0) : 1 }}
        data-scanlines={scanlines || undefined}
      >
        <div className="flex min-h-9 min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className="border-r border-line pr-3 text-base tracking-tighter text-phosphor/60"
          >
            EH
          </div>
          <div>
            <h1 className="text-sm tracking-[0.22em]">Event Horizon</h1>
            <p className="mt-1 text-[10px] tracking-[0.1em] text-phosphor-dim">
              {deployedModel
                ? MANUFACTURERS[deployedModel.manufacturer].name
                : 'Kestrel flight systems / MK.VII'}
            </p>
          </div>
        </div>
        <div className="hidden pt-1 text-right text-[11px] tracking-wider min-[1100px]:block">
          <p className="text-[10px] text-phosphor-dim">Sector 07 / charted reaches</p>
          <p className="mt-1 text-instrument">Local space : {system?.name}</p>
        </div>
        <div className="flex shrink-0 items-center gap-x-4 whitespace-nowrap">
          <nav aria-label="Flight panels" className="pointer-events-auto flex gap-2">
            <InstrumentButton
              variant="hud"
              aria-label="Open map"
              aria-keyshortcuts="M"
              disabled={!ready || busy || !session.exploration.canOpenMap()}
              onClick={() => session.exploration.openMap()}
              className="min-w-0"
            >
              <kbd className="text-instrument">M</kbd> Map
            </InstrumentButton>
            <InstrumentButton
              variant="hud"
              aria-label="Crew radio"
              aria-pressed={!!radio}
              aria-keyshortcuts="Y"
              disabled={!session.canUseRadio}
              onMouseDown={(event) => event.preventDefault()}
              onClick={session.toggleRadio}
              title="Crew radio · available in Sublight and on foot"
            >
              <kbd className="text-instrument">Y</kbd> Radio
            </InstrumentButton>
            {active && (
              <span className="self-center text-[10px] tracking-wider text-phosphor-dim">
                <kbd className="text-instrument">ESC</kbd> Pause
              </span>
            )}
          </nav>
          {!busy && (
            <div className="flex min-h-8 items-center gap-x-3 text-[10px] tracking-wider">
              <p className="flex items-center gap-2">
                <span aria-hidden="true" className={`size-1.5 shrink-0 ${statusLamp}`} />
                <span
                  role="status"
                  className={
                    combatLighting || brakingToCombat ? `font-bold ${readoutColor}` : undefined
                  }
                >
                  {combatLighting
                    ? 'Combat Active'
                    : brakingToCombat
                      ? 'Braking to Combat'
                      : active
                        ? 'Flight active'
                        : 'Standby'}
                </span>
              </p>
              <div className="pointer-events-auto flex gap-2">
                <button
                  type="button"
                  aria-label={`Switch camera (${cameraLabel})`}
                  onClick={toggleCamera}
                  className="cursor-pointer px-1 py-2 hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <kbd className="text-instrument">C</kbd> / {cameraLabel}
                </button>
                {continuous ? (
                  <span className="border-l border-line px-2 py-2 text-instrument">
                    W / S · Speed
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label="Switch Sublight or Combat mode"
                    title="Sublight cruises between bodies. Combat enables weapons, shields and fuel-burning boost."
                    aria-pressed={flightMode === 'combat'}
                    onClick={session.toggleFlightMode}
                    disabled={!active}
                    className={`cursor-pointer border-l px-2 py-2 hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus ${combatLighting ? 'border-combat/60 bg-combat/10 text-combat' : 'border-line'}`}
                  >
                    <kbd className="text-instrument">G</kbd> / {modeLabel}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </header>
      <Activity
        mode={!busy || (aligning && !reduced && instrumentOpacity > 0) ? 'visible' : 'hidden'}
      >
        <div
          inert={busy}
          className="transition-opacity duration-100 motion-reduce:transition-none"
          style={{ opacity: instrumentOpacity }}
        >
          <div className="absolute inset-x-8 top-36 z-10 flex flex-col items-center gap-2 min-[1000px]:top-24 min-[1000px]:[@media(max-height:650px)]:top-20">
            <CollisionReadout active={showGuidance && !departure}>
              {showGuidance && <ContextActionControl session={session} />}
            </CollisionReadout>
            {!away && access}
            <Orientation
              heading={heading}
              pitch={`${pitch >= 0 ? '+' : ''}${Math.round(pitch)}`}
              readoutColor={readoutColor}
            />
            {notice && phase !== 'ready' && !pauseMenuOpen && !mapOpen && (
              <p
                role="status"
                className="w-max max-w-md border border-instrument/50 bg-console/95 px-3 py-2 text-center text-xs normal-case text-instrument max-[520px]:max-w-full"
              >
                {notice}
              </p>
            )}
          </div>
          <div
            ref={instruments}
            className={`absolute inset-x-8 bottom-4 grid gap-x-6 ${radio ? 'grid-cols-[minmax(0,1fr)_26%] items-end' : 'grid-cols-[1fr_1.1fr_1.3fr_0.8fr] items-start'}`}
          >
            {!away && radio && (
              <div className="min-w-0">
                <div className="flex items-center gap-5 bg-space/80 px-3 py-1 text-xs">
                  <span>{displaySpeed} m/s</span>
                  <span>Throttle {Math.round(throttle * 100)}%</span>
                  <span>Fuel {Math.round(telemetry.fuel * 100)}%</span>
                  {fuelWarning && <FuelWarning />}
                </div>
                {radio}
              </div>
            )}
            <Velocity
              hidden={!!radio}
              readoutColor={readoutColor}
              active={active}
              displaySpeed={displaySpeed}
              speedMode={speedMode}
              speedTrend={speedTrend}
              brakingFrom={brakingToCombat ? combatEntryStartSpeed : null}
              speed={brakingToCombat ? telemetry.speed : 0}
              limit={sublight ? formatSpeed(telemetry.sublightLimit) : null}
              stop={
                drive
                  ? `≈ ${formatDistance(telemetry.brakingDistance)} · ${drive.stopSeconds.toFixed(1)} s`
                  : sublight
                    ? formatDistance(telemetry.brakingDistance)
                    : ''
              }
            />
            <Propulsion
              hidden={!!radio}
              active={active}
              boosting={telemetry.boosting}
              fuel={telemetry.fuel}
              throttle={throttle}
              boostThrottle={boostThrottle}
              speed={continuous ? telemetry.speed : 0}
              acceleration={drive?.acceleration}
              fuelWarning={!!fuelWarning}
              destinationFuel={!!destinationFuel}
              burnRate={formatBurnRate(fuelBurnRate)}
              range={fuelRange === null ? '—' : formatDistance(fuelRange)}
            />
            <NavigationHud session={session} compact={!sublight} controls={showGuidance} />
            <Airframe
              hidden={!!radio}
              registration={deployed?.registration || deployed?.name || 'KST-01'}
              modelClass={deployedModel?.class}
              assistance={telemetry.assistance}
              boosting={telemetry.boosting}
              modeLabel={modeLabel}
            />
          </div>
          <NavigationMarkers session={session} ref={markersRef} instruments={instruments} />
        </div>
      </Activity>
      {showGuidance && (
        <PlanetaryHud
          session={session}
          planet={surfaceGuidance}
          station={nearbyStation}
          combatPriority={combatLighting && combatContact}
        />
      )}
      {!dead && session.combat.combatEnabled && <CombatHud session={session} />}
      <RenderingDiagnostics />
      <HyperspaceStatus exploration={session.exploration} />
      {busy && !pauseMenuOpen && cameraMode === 'chase' && session.travelView && (
        <p className="absolute right-8 bottom-6 font-mono text-xs text-instrument">
          Enter · Return to chase view
        </p>
      )}
      <p id="scene-instructions" className="sr-only">
        Up arrow pitches the nose down and Down arrow pitches the nose up. Left and Right arrows
        roll left and right. Q and E yaw left and right.{' '}
        {continuous ? (
          <>
            W accelerates and S brakes. Release to hold speed. Double-tap S to stop. Hold S from
            rest to reverse. A and D strafe. R and V lift and descend. Space fires. C changes
            camera. Escape opens the flight menu.
          </>
        ) : (
          <>
            W and S adjust Sublight throttle. Double-tap W for full normal throttle or S for zero.
            In Combat, hold W to accelerate or S to brake and then reverse. Release both keys to
            slow to a stop. Space fires in Combat. A/D strafe and R/V raise or lower the ship. Tab
            confirms the displayed action, including takeoff. Double-tap S to hold position on
            autopilot. Press Tab or W to resume. Aim at a contact and press Tab to lock it. Press
            Tab again in Sublight to engage autopilot, including landing at ports and marked zones.
            In Sublight, hold Shift at full normal throttle to raise the boost setting, release to
            hold it, and press S to lower it. In Combat, hold Shift with W to boost. Boost burns
            extra fuel. C cycles views, G requests Sublight or Combat, L cycles the lane display
            during a jump, and Escape opens or closes the flight menu. M opens or closes the
            navigation map. Select a world under Local to survey it under Planet. In realms with
            hyperspace travel, select a system under Galaxy to plot a jump.
          </>
        )}
      </p>
      {!away && <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />}
    </div>
  );
  // The marker slots and instrument SVGs are expensive to mount at the
  // seat handoff. Retain their DOM while disconnecting refs, observers
  // and effects. Only the active HUD owns menus, radio and pilot controls.
  return (
    <>
      {walkingHud}
      <Activity mode={away ? 'hidden' : 'visible'}>{flightHud}</Activity>
    </>
  );
}
