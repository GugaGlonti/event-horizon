import {
  Activity,
  memo,
  type ReactNode,
  type Ref,
  type RefObject,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { MANUFACTURERS } from '@/engine/fleet/definitions';
import { activeShip } from '@/engine/fleet/shipFit';
import { smoothRamp } from '@/engine/navigation/HyperspaceController';
import { freeBerthApproach } from '@/engine/stations/telemetry';
import { BoardingHud } from '@/features/characters/BoardingHud';
import { CrewRadioHud } from '@/features/characters/CrewRadioHud';
import { SpokenCaption } from '@/features/characters/SpokenCaption';
import {
  CombatHud,
  CombatTarget,
  SystemGauge,
  WeaponPanel,
} from '@/features/combat/components/CombatHud';
import { HyperspaceLaneMap } from '@/features/exploration/components/HyperspaceLaneMap';
import { HyperspaceStatus } from '@/features/exploration/components/HyperspaceStatus';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { NavigationHud } from '@/features/exploration/components/NavigationHud';
import {
  NavigationMarkers,
  type NavigationMarkerView,
} from '@/features/exploration/components/NavigationMarkers';
import { decks, flightDeck } from '@/features/flight/cockpit/deck';
import { LocalHorizon } from '@/features/flight/cockpit/flightReference';
import {
  CollisionGuidance,
  type CollisionGuidanceView,
} from '@/features/flight/components/CollisionGuidance';
import { CollisionReadout } from '@/features/flight/components/CollisionReadout';
import { ContextActionControl } from '@/features/flight/components/ContextActionControl';
import { FlightMenu } from '@/features/flight/components/FlightMenu';
import { FpsCounter } from '@/features/flight/components/FpsCounter';
import type { FlightSession } from '@/features/flight/FlightSession';
import { formatBurnRate, getFuelRange } from '@/features/flight/flightInstruments';
import { landingPad } from '@/features/flight/proximity';
import { useCombatLighting } from '@/features/flight/useCombatLighting';
import { useFlightCursor } from '@/features/flight/useFlightCursor';
import { PlanetaryHud } from '@/features/planets/PlanetaryHud';
import { FlightTestPanel, type FlightTestSetup } from '@/features/realms/FlightTestPanel';
import { ApproachInstrument } from '@/features/stations/ApproachInstrument';
import { DirectionHud, useDirection } from '@/features/story/DirectionHud';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { instrumentPages, useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useSceneStore } from '@/stores/sceneStore';
import { useStationStore } from '@/stores/stationStore';
import { DeckBerth, DeckRadio } from '../cockpit/DeckTerminal';
import { dockingSwitch } from '../cockpit/terminal';
import { combatContact, displayPriorities } from '../displayPriorities';
import { instrumentEmphasis, instrumentMode } from '../instrumentModes';
import { FlightPath, type FlightPathView } from './FlightPath';
import { FlightPathInstrument } from './FlightPathInstrument';
import { PrimaryInstruments } from './PrimaryInstruments';
import { RenderingDiagnostics } from './RenderingDiagnostics';
import { ShipSchematic } from './ShipSchematic';
import { ThrottleGauge } from './ThrottleGauge';

const compassTicks = Array.from({ length: 41 }, (_, tick) => tick).map((tick) => (
  <span key={tick} className={tick % 5 ? 'w-px h-1 bg-phosphor/40' : 'w-px h-2.5 bg-phosphor/80'} />
));
function formatSpeed(speed: number) {
  return speed >= 1000 ? `${(speed / 1000).toFixed(1)} km/s` : `${Math.round(speed)} m/s`;
}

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

const Orientation = memo(function Orientation({
  heading,
  surface,
}: {
  heading: number;
  surface: boolean;
}) {
  if (surface) {
    const start = Math.ceil(heading / 10) * 10;
    return (
      <section
        aria-label="Surface heading"
        className="relative w-full max-w-[22rem] overflow-hidden text-center font-mono"
      >
        <div
          aria-hidden="true"
          className="flex h-8 text-xs text-phosphor-dim"
          style={{ transform: `translateX(${-20 + (heading - start) * 2}%)` }}
        >
          {[-30, -20, -10, 0, 10, 20, 30].map((offset) => (
            <div key={offset} className="relative w-1/5 shrink-0">
              {String((start - offset + 360) % 360).padStart(3, '0')}
              <div className="absolute left-1/2 top-5 flex w-full items-start justify-between">
                {compassTicks.slice(0, 11)}
              </div>
            </div>
          ))}
        </div>
        <output
          aria-label="Heading"
          aria-live="off"
          className="absolute top-0 left-1/2 -translate-x-1/2 border-x border-phosphor/70 bg-space/95 px-2 text-lg leading-tight"
        >
          {String(heading).padStart(3, '0')}°
        </output>
        <div className="mx-auto size-0 border-x-[5px] border-b-[6px] border-x-transparent border-b-phosphor" />
      </section>
    );
  }
  return (
    <section aria-label="Orientation" className="w-full max-w-[22rem] text-center font-mono">
      <div className="grid grid-cols-5 items-baseline text-xs text-phosphor-dim">
        {[-20, -10, 0, 10, 20].map((offset) => {
          const angle = String((heading + offset + 360) % 360).padStart(3, '0');
          return offset === 0 ? (
            <output
              aria-label="Heading"
              aria-live="off"
              className="border-x border-phosphor/70 bg-space/70 text-lg leading-tight text-phosphor"
              key={offset}
            >
              {angle}°
            </output>
          ) : (
            <span aria-hidden="true" key={offset}>
              {angle}
            </span>
          );
        })}
      </div>
      <div aria-hidden="true" className="mx-[10%] flex justify-between">
        {compassTicks}
      </div>
      <div className="mx-auto size-0 border-x-[5px] border-b-[6px] border-x-transparent border-b-phosphor" />
    </section>
  );
});

function Defenses() {
  const combat = useCombatStore((state) => state.readout);
  return (
    <>
      {combat.shieldsEnabled ? (
        <SystemGauge label="Shield" value={combat.shields} />
      ) : (
        <p className="text-instrument">Shields offline</p>
      )}
      <SystemGauge label="Hull" value={combat.hull} />
    </>
  );
}

function DefenseWarnings() {
  const combat = useCombatStore((state) => state.readout);
  return (
    <>
      {combat.damage > 0 && <p>Incoming damage</p>}
      {combat.hull < 0.18 && <p>Hull critical</p>}
      {!combat.shieldsEnabled ? (
        <p>Shields offline</p>
      ) : (
        combat.shields < 0.18 && <p>{combat.shields <= 0 ? 'Shields down' : 'Shields low'}</p>
      )}
    </>
  );
}

interface FlightHudProps {
  flightView: RefObject<HTMLDivElement | null>;
  session: FlightSession;
  pathRef: RefObject<FlightPathView | null>;
  markersRef: Ref<NavigationMarkerView>;
  guidanceRef: RefObject<CollisionGuidanceView | null>;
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
  pathRef,
  markersRef,
  guidanceRef,
  onLeave,
  laboratory,
  testSetup,
}: FlightHudProps) {
  const [details, setDetails] = useState(false);
  const targetId = useExplorationStore((state) => state.navigation.targetId);
  const defenseAlert = useCombatStore(({ readout }) =>
    readout.damage > 0 ? 'Incoming damage' : readout.invulnerable ? 'Protected' : null,
  );
  const holding = useFlightStore((state) => state.contextAction?.kind === 'resume-autopilot');
  const impactWarning = useFlightStore((state) => !!state.collisionWarning);
  const instruments = useRef<HTMLDivElement>(null);
  const gauges = useRef<HTMLElement>(null);
  const rightInstruments = useRef<HTMLDivElement>(null);
  const scanlines = useSceneStore((state) => state.scanlines);
  const combatLighting = useCombatLighting();
  const engaged = useCombatStore(({ readout }) => combatContact(readout));
  const dead = useCombatStore((state) => state.readout.dead);
  const telemetry = useFlightStore((state) => state.telemetry);
  const destinationFuel = useFlightStore((state) => state.destinationFuel);
  const fuelWarning = destinationFuel?.warning;
  const phase = useFlightStore((state) => state.phase);
  const notice = useFlightStore((state) => state.notice);
  const pauseMenuOpen = useFlightStore((state) => state.pauseMenuOpen);
  const page = useFlightStore((state) => state.instrumentPage);
  const fittedDeck = useFlightStore((state) => state.fittedDeck);
  const cameraMode = useFlightStore((state) => state.cameraMode);
  const toggleCamera = useFlightStore((state) => state.toggleCamera);
  const ready = useFlightStore((state) => state.rendererReady);
  const mapOpen = useExplorationStore((state) => Boolean(state.overlay));
  const departure = useExplorationStore((state) => Boolean(state.departure));
  const jumpPhase = useExplorationStore((state) => state.jump.phase);
  const reduced = useReducedMotion();
  const aligning = jumpPhase === 'ALIGNMENT';
  const alignmentProgress = useExplorationStore((state) =>
    state.jump.phase === 'ALIGNMENT' ? state.jump.progress : 0,
  );
  const instrumentOpacity = 1 - smoothRamp(0, 0.36, alignmentProgress);
  const { readout: planet, display } = usePlanetaryStore();
  const passing = useFlightStore(
    ({ planetBraking: cue }) =>
      !!cue && cue.bodyId === planet?.bodyId && (cue.path === 'flyby' || cue.path === 'receding'),
  );
  const station = useStationStore((state) => state.readout);
  const cues = displayPriorities(display, station, engaged, impactWarning);
  const danger = cues.priority === 'danger';
  const impactCall = danger && !departure ? session.comms.impactCall : null;
  const action = useFlightStore((state) => state.contextAction);
  const busy = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  const fleet = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const deployed = fleet.profile ? activeShip(fleet.profile) : null;
  const deployedModel = session.currentModel;
  const panelFamily = flightDeck(deployedModel);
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
  const inlineComms = !session.visit?.access.away && cameraMode !== 'cinematic';
  const announcement = message && ready && !pauseMenuOpen && !mapOpen && !busy && (
    <div
      role={message.kind === 'warning' ? 'alert' : 'status'}
      data-comms={message.kind}
      className={`pointer-events-none z-30 mx-auto w-fit border-l-2 border-instrument bg-space/95 text-center font-mono normal-case text-[#fff1ce] ${inlineComms ? 'flex items-baseline gap-2 px-2 py-1 text-sm' : 'absolute inset-x-0 top-[16%] max-w-[36%] px-4 py-2 text-base'} ${session.visit?.access.away && session.visit.outdoors ? 'max-[1220px]:left-96 max-[1220px]:max-w-[46%]' : ''}`}
    >
      <p className="shrink-0 text-xs uppercase tracking-[0.12em] text-instrument">
        {message.channel}
      </p>
      <p className="leading-tight">
        {message.kind === 'altitude' && (landingPad(station) ? 'PAD ' : 'AGL ')}
        {message.text}
      </p>
    </div>
  );
  const deck = cameraMode === 'cockpit' && !details && !dead ? fittedDeck : null;
  const onGlass = !!deck;
  const pageOpen = onGlass && page !== null;
  const toggleDetails = () => {
    if (onGlass) useFlightStore.setState({ instrumentPage: pageOpen ? null : 'Drive' });
    else setDetails(!details);
  };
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
  const cabin = session.cabinActive;
  const shuttle = session.shuttle;
  const crewHud = shuttle && !away && !pauseMenuOpen && !mapOpen && !busy && phase === 'flying' && (
    <section
      className="pointer-events-none absolute inset-0 z-10 font-mono text-xs uppercase text-instrument"
      aria-label="Shuttle stations"
    >
      {shuttle.station === 'gunner' && (
        <span className="absolute top-1/2 left-1/2 -translate-1/2 text-3xl text-phosphor">⊕</span>
      )}
      <p
        className={`absolute inset-x-0 mx-auto w-fit bg-console/90 px-3 py-1 ${cabin ? 'bottom-[9%]' : 'top-[14%]'}`}
      >
        {shuttle.station === 'gunner' && !session.controller.weaponsEnabled
          ? 'Rear gun offline · B leave seat'
          : shuttle.prompt}
      </p>
    </section>
  );
  if (cabin)
    return (
      <>
        {crewHud}
        <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />
      </>
    );
  const cameraLabel = cameraMode === 'rear' ? 'rear view' : cameraMode;
  const jumpCamera =
    busy &&
    ready &&
    !pauseMenuOpen &&
    !mapOpen &&
    !away &&
    !dead &&
    (cameraMode === 'chase' && session.travelView ? (
      <p className="absolute right-8 bottom-6 font-mono text-xs text-instrument">
        Enter · Return to chase view
      </p>
    ) : (
      <InstrumentButton
        key={cameraMode}
        variant="hud"
        aria-label={`Switch camera (${cameraLabel})`}
        aria-keyshortcuts="C"
        onClick={session.cycleJumpCamera}
        className="pointer-events-auto absolute right-8 bottom-6 bg-console/80 opacity-0 transition-opacity delay-2000 duration-500 hover:opacity-100 hover:delay-0 focus-visible:opacity-100 focus-visible:delay-0 motion-safe:starting:opacity-100"
      >
        <kbd className="text-instrument">C</kbd> {cameraLabel}
      </InstrumentButton>
    ));
  const walkingHud = away && (
    <>
      {!pauseMenuOpen && <FpsCounter />}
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
            Cinematic camera. Press C to return to Chase. Escape opens the flight menu.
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
        {jumpCamera}
        {announcement}
        {standaloneRadio}
        <div className="absolute inset-x-0 top-[22%] grid justify-center">{access}</div>
        <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />
      </div>
    );
  }

  const travelMode = planet?.travelMode ?? 'normal';
  const drive = telemetry.continuousDrive;
  const sublight = travelMode !== 'surface';
  const landed = planet?.phase === 'landed' || station?.phase === 'landed';
  const parked = landed && !details && !engaged;
  let speedMode = telemetry.assistance ? 'Stabilized' : 'Stabilizer off';
  if (landed) speedMode = 'Landed · ground speed';
  else if (travelMode === 'surface') speedMode = 'Surface coast';
  else if (session.autopilotActive) speedMode = holding ? 'Holding' : 'En route';
  else if (drive?.reversing)
    speedMode = telemetry.selectedThrottle < 0 ? 'Reverse' : 'Drifting aft';
  else if (planet && display.bodyId) {
    if (planet.clearance < 500) speedMode = 'Low altitude';
    else if (
      details ||
      (!passing &&
        telemetry.speed >
          (planet.density > 0
            ? session.controller.planetaryConfig.handlingSpeed
            : session.controller.orbitalSpeed))
    )
      speedMode =
        planet.density > 0
          ? `Air · suggested ${formatSpeed(session.controller.planetaryConfig.handlingSpeed)}`
          : `Orbit · suggested ${formatSpeed(session.controller.orbitalSpeed)}`;
  }
  const speed = landed && planet ? planet.groundSpeed : telemetry.speed;
  const displaySpeed = Math.round(aligning ? session.journey.departureSpeed : speed)
    .toString()
    .padStart(3, '0');

  const active = phase === 'flying' && !busy;
  const fuelBurnRate = active ? telemetry.fuelBurnRate : null;
  const fuelRange =
    destinationFuel?.range ?? getFuelRange(telemetry.speed, telemetry.fuel, fuelBurnRate);
  const showGuidance = active && !mapOpen;
  const nearbyStation =
    showGuidance &&
    station?.stationId &&
    (station.phase !== 'none' ||
      (station.distance < 5000 &&
        (details ||
          station.stationId === targetId ||
          station.stationId === session.autopilotStation?.id) &&
        (!session.autopilotActive || session.autopilotStation?.id === station.stationId)))
      ? station
      : null;
  const physical = !away && cameraMode === 'cockpit' && !!fittedDeck && !dead;
  const dockedConsole = physical && landed;
  const dockSwitch =
    physical && !!dockingSwitch(action, station?.stationId ?? null, !!session.autopilotStation);
  const terminal = physical && showGuidance && !pauseMenuOpen && ready;
  const berth = dockedConsole && !radio && !page;
  const surfaceGuidance =
    showGuidance && planet && display.bodyId && (!nearbyStation || nearbyStation.phase === 'none')
      ? planet
      : null;

  const { x, y, z, w } = session.orientation;
  // Switching cameras must not switch from local north to system north.
  const horizon = planet ? new LocalHorizon() : null;
  const local = horizon?.update(session, display.bodyId);
  const primary =
    local &&
    planet &&
    showGuidance &&
    !landed &&
    !away &&
    (cameraMode === 'cockpit' || (cameraMode === 'chase' && !session.travelView)) &&
    !session.inspection
      ? planet
      : null;
  const heading =
    Math.round(
      local && planet
        ? planet.heading
        : aligning
          ? (Math.atan2(-2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * 180) / Math.PI + 360
          : telemetry.heading,
    ) % 360;
  const pitch =
    local && horizon
      ? horizon.pitch
      : aligning
        ? (Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))) * 180) / Math.PI
        : telemetry.pitch;
  const combatSystems = showGuidance && !dead && session.combat.combatEnabled;
  const airframe = deployedModel
    ? MANUFACTURERS[deployedModel.manufacturer].name
    : 'Kestrel flight systems / MK.VII';
  const registration = deployed?.registration || deployed?.name || deployedModel?.name || 'KST-01';
  const flightHudClass = 'slipstream pointer-events-none absolute inset-0 text-phosphor';
  const flightHud = (
    <div
      className={flightHudClass}
      hidden={pauseMenuOpen && !mapOpen}
      style={{
        opacity:
          !busy && !combatLighting && planet && (planet.solarElevation ?? 90) < -6 ? 0.88 : 1,
        ...(primary && !onGlass
          ? { '--wing': 'clamp(222px, min(26vw, 47vw - 246px), 360px)' }
          : {}),
        ...(panelFamily && !combatLighting ? { '--color-phosphor': decks[panelFamily].ink } : {}),
        transition: reduced ? 'none' : 'opacity 1.4s',
      }}
      data-combat-lighting={combatLighting || undefined}
      data-priority={cues.priority}
      data-parked={parked || undefined}
      data-flight-deck={deck ?? undefined}
      data-instrument-page={pageOpen ? page : undefined}
      data-scanlines={scanlines || undefined}
    >
      <div
        aria-hidden="true"
        className="slipstream-shade absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none"
        style={{ opacity: busy ? 0 : 1 }}
      />
      <span className="sr-only" role="status" aria-atomic="true">
        {showGuidance &&
          !away &&
          !dead &&
          `Flight display ${instrumentMode(display)}, ${display.manual ? 'pilot selected' : 'automatic'}`}
      </span>
      {primary && (
        <>
          <FlightPath
            session={session}
            ref={pathRef}
            emphasized={instrumentEmphasis(display)}
            guide={!!cues.course}
          />
          <PrimaryInstruments
            ref={gauges}
            planet={primary}
            pad={station?.surfacePad ?? null}
            display={display}
            cues={cues}
            gear={session.automaticGear}
            toggleVision={session.toggleSyntheticVision}
            toggle={
              primary.phase === 'flying' && !departure && station?.phase !== 'taking-off'
                ? session.toggleInstrumentFlight
                : undefined
            }
          />
        </>
      )}
      {terminal &&
        (radio ? (
          <DeckRadio session={session} />
        ) : berth ? (
          <DeckBerth
            session={session}
            key={station?.portId ?? planet?.bodyId}
            station={nearbyStation?.phase === 'landed' ? nearbyStation : null}
            body={planet?.bodyName ?? 'Surface'}
            zone={planet?.zoneId ?? null}
          />
        ) : null)}
      {!away && testPanel}
      {!away && !busy && details && <FpsCounter />}
      <CollisionGuidance ref={guidanceRef} />
      <HyperspaceLaneMap exploration={session.exploration} />
      <header
        className="absolute inset-x-[var(--inset)] top-6 grid grid-cols-[var(--wing)_1fr_var(--wing)] items-start gap-3 text-xs"
        inert={busy}
        style={{ opacity: busy ? (aligning && !reduced ? instrumentOpacity : 0) : 1 }}
      >
        <section
          aria-label="Airframe configuration"
          className={
            onGlass
              ? 'min-w-0'
              : details || engaged
                ? 'flight-bank min-w-0'
                : 'flight-bank min-w-0 max-w-[clamp(245px,23vw,328px)]'
          }
        >
          <h1 data-cockpit-tools="" data-open={pageOpen || undefined}>
            <button
              type="button"
              aria-label="Instrument details"
              aria-expanded={details || pageOpen}
              title={
                details || pageOpen
                  ? 'Return to contextual instruments'
                  : onGlass
                    ? 'Select an instrument page'
                    : 'Show all instrument details'
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleDetails}
              className="pointer-events-auto flex w-full items-center gap-3 border-b border-phosphor/35 pb-2 font-mono text-base font-semibold uppercase tracking-widest text-copy hover:text-focus focus-visible:outline-2 focus-visible:outline-focus cursor-pointer"
            >
              <svg
                aria-hidden="true"
                viewBox="-17 -10 34 17"
                className="w-8 shrink-0 fill-phosphor"
              >
                <path d="M-16 5 -9 -6H-4L-11 5ZM-8 5 0 -9 8 5H3L0 0 -3 5ZM11 5 4 -6H9L16 5Z" />
              </svg>
              <span className="truncate">{deployed?.name || registration}</span>
              <span className="ml-auto flex items-center gap-1 text-xs tracking-wide text-phosphor-dim">
                {pageOpen ? 'Return' : 'Details'}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 12 8"
                  className={`w-3 stroke-phosphor ${details || pageOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  strokeWidth="1.5"
                >
                  <path d="M1 1l5 5 5-5" />
                </svg>
              </span>
            </button>
          </h1>
          {pageOpen && (
            <nav
              aria-label="Instrument pages"
              className="pointer-events-auto grid grid-cols-4 gap-1 bg-space/90 p-1"
            >
              {instrumentPages.map((name) => (
                <InstrumentButton
                  key={name}
                  aria-pressed={page === name}
                  onClick={() => useFlightStore.setState({ instrumentPage: name })}
                  className="min-h-7! px-0! py-1! text-[11px]!"
                >
                  {name}
                </InstrumentButton>
              ))}
              <InstrumentButton
                className="col-span-4 min-h-7! py-1!"
                onClick={() => {
                  useFlightStore.setState({ instrumentPage: null });
                  setDetails(true);
                }}
              >
                Full HUD
              </InstrumentButton>
            </nav>
          )}
          <section aria-label="Ship systems" className={onGlass ? 'sr-only' : 'mt-2 space-y-1'}>
            <div className="flex items-center gap-1">
              {!onGlass && (
                <ShipSchematic className="w-[26%] shrink-0 stroke-[2.4] text-phosphor" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                {combatSystems && <Defenses />}
                <SystemGauge
                  label={telemetry.fuel <= 0 ? 'Fuel empty' : 'Fuel'}
                  value={telemetry.fuel}
                  warning={!!fuelWarning || telemetry.fuel < 0.15}
                />
              </div>
            </div>
            {combatSystems && defenseAlert && (
              <p className="text-right font-mono text-xs text-instrument">{defenseAlert}</p>
            )}
            {(details || fuelWarning || telemetry.fuel < 0.15) && (
              <div className="flex flex-wrap justify-between gap-x-1 text-xs text-phosphor-dim">
                <span>Burn rate {formatBurnRate(fuelBurnRate)}</span>
                <span
                  title={
                    destinationFuel
                      ? 'Estimated range at the selected speed'
                      : 'Remaining distance at the current speed and burn rate'
                  }
                >
                  {destinationFuel ? 'Set range' : 'Est. range'}{' '}
                  {fuelRange === null ? '—' : formatDistance(fuelRange)}
                </span>
              </div>
            )}
            {details && (
              <div className="text-xs text-phosphor-dim">
                <p>
                  {registration} ·{' '}
                  {deployedModel
                    ? `${deployedModel.class} · ${deployedModel.role}`
                    : 'Event Horizon'}
                </p>
                <p>{airframe}</p>
                <p>Stabilizer {telemetry.assistance ? 'engaged' : 'off'}</p>
              </div>
            )}
            {!onGlass && active && fuelWarning && <FuelWarning />}
          </section>
          {onGlass && active && (
            <div className="space-y-1 font-mono text-sm text-instrument" role="status">
              {combatSystems && <DefenseWarnings />}
              {telemetry.fuel <= 0 ? (
                <p>Fuel empty</p>
              ) : fuelWarning ? (
                <FuelWarning />
              ) : telemetry.fuel < 0.15 ? (
                <p>Fuel low</p>
              ) : null}
            </div>
          )}
          {combatSystems && (
            <CombatTarget
              recessed={onGlass}
              showOps={page === 'Ops'}
              session={session}
              career={fleet.profile?.career}
            />
          )}
        </section>
        <div
          className={
            parked
              ? 'invisible'
              : onGlass
                ? primary
                  ? 'flight-projection absolute top-[calc(30vh-1.5rem)] left-1/2 flex w-[22vw] -translate-x-1/2 flex-col items-center'
                  : 'sr-only'
                : 'flex flex-col items-center gap-1'
          }
        >
          <Orientation heading={heading} surface={!!primary} />
          <div className="mt-1 flex items-center justify-center gap-3 font-mono uppercase tracking-widest">
            {!display.bodyId && showGuidance && !nearbyStation && !landed && <span>Space</span>}
            {(primary || details || Math.abs(pitch) >= 1) && (
              <span>
                Pitch {pitch >= 0 ? '+' : ''}
                {Math.round(pitch)}°
              </span>
            )}
            <span
              className={`flex items-center gap-2 text-sm font-bold ${session.autopilotActive ? 'text-phosphor' : 'text-copy'}`}
            >
              <svg
                aria-hidden="true"
                viewBox="-12 -10 24 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="w-5 text-phosphor"
              >
                <path d="M0 -9 8 7 0 3 -8 7ZM-11 -7H-6M6 -7H11" />
              </svg>
              {session.autopilotActive
                ? 'Autopilot'
                : landed
                  ? 'Landed'
                  : station?.approach && !station.approach.manual
                    ? 'Auto land'
                    : 'Manual'}
            </span>
          </div>
          <div
            className={
              !danger && (details || (combatLighting && cues.priority === 'combat') || !active)
                ? 'flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-phosphor-dim'
                : 'sr-only'
            }
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full bg-phosphor ${active ? 'hud-heartbeat' : ''}`}
            />
            <span role="status">
              {combatLighting ? 'Combat Active' : active ? 'Flight active' : 'Standby'}
            </span>
            {details && <span>W / S · Speed</span>}
          </div>
        </div>
        <div
          ref={rightInstruments}
          className={`col-start-3 flex max-h-[calc(100svh_-_var(--nav-clearance))] min-w-0 flex-col ${onGlass ? '' : 'flight-bank'}`}
        >
          {combatSystems && !parked && (
            <WeaponPanel session={session} details={details} recessed={onGlass} />
          )}
          <nav
            data-cockpit-tools=""
            aria-label="Flight panels"
            className="pointer-events-auto mt-1 flex items-center justify-between border-t border-phosphor/35 font-mono uppercase [&_button]:text-phosphor-dim [&_button:hover]:text-focus"
          >
            <InstrumentButton
              variant="hud"
              aria-label="Open map"
              aria-keyshortcuts="M"
              disabled={!ready || busy || !session.exploration.canOpenMap()}
              onClick={() => session.exploration.openMap()}
              className="min-w-0 px-1! py-0! min-h-7!"
            >
              <kbd className="text-phosphor">M</kbd> Map
            </InstrumentButton>
            <InstrumentButton
              variant="hud"
              aria-label="Crew radio"
              aria-pressed={!!radio}
              aria-keyshortcuts="Y"
              disabled={!session.canUseRadio}
              onMouseDown={(event) => event.preventDefault()}
              onClick={session.toggleRadio}
              title="Crew radio"
              className={
                physical
                  ? 'sr-only pointer-events-none! focus-visible:not-sr-only'
                  : 'px-1! py-0! min-h-7!'
              }
            >
              <kbd className="text-phosphor">Y</kbd> Radio
            </InstrumentButton>
            {!busy && (
              <InstrumentButton
                variant="hud"
                aria-label={`Switch camera (${cameraLabel})`}
                className="px-1! py-0! min-h-7!"
                aria-keyshortcuts="C"
                onClick={toggleCamera}
              >
                <kbd className="text-phosphor">C</kbd> {cameraLabel}
              </InstrumentButton>
            )}
            {active && details && <span className="text-[11px] text-phosphor-dim">Esc Pause</span>}
          </nav>
          {showGuidance && !away && !parked && !departure && !session.inspection && (
            <FlightPathInstrument recessed={onGlass} details={details} />
          )}
          {showGuidance &&
            !away &&
            !parked &&
            !departure &&
            station &&
            (station.approach ? (
              <>
                <ApproachInstrument
                  station={station}
                  warning={danger}
                  gear={session.automaticGear}
                  crosswind={planet?.wind?.cross}
                />
                {station.approach.cleared && (
                  <InstrumentButton
                    variant="hud"
                    aria-keyshortcuts="Shift+Tab"
                    className="pointer-events-auto w-full text-xs"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={session.changeApproachControl}
                  >
                    Shift+Tab · {station.approach.manual ? 'Auto land' : 'Take control'}
                  </InstrumentButton>
                )}
              </>
            ) : (
              !danger &&
              !session.autopilotActive &&
              station.phase === 'none' &&
              freeBerthApproach(station.ports).ready && (
                <InstrumentButton
                  variant="hud"
                  aria-keyshortcuts="Shift+Tab"
                  className="pointer-events-auto mt-1 w-full text-xs"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={session.changeApproachControl}
                >
                  Shift+Tab · Manual clearance
                </InstrumentButton>
              )
            ))}
          {showGuidance && !dockedConsole && (
            <PlanetaryHud
              session={session}
              details={details}
              recessed={onGlass}
              primary={!!primary}
              planet={surfaceGuidance}
              passing={passing}
              station={onGlass ? null : nearbyStation}
              priority={cues.priority}
            />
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
          <div
            className={`absolute inset-x-0 ${onGlass ? 'top-[16%]' : 'top-[max(115px,20%)]'} z-10 mx-auto flex max-w-[40%] flex-col items-center gap-2`}
          >
            <CollisionReadout
              active={showGuidance && !departure}
              pullUp={impactCall === 'pullUp'}
              expanded={details}
              keepControlsVisible={action?.kind === 'land-here' || action?.kind === 'ship'}
            >
              {showGuidance && (
                <ContextActionControl
                  session={session}
                  recessShipAction={dockedConsole || dockSwitch}
                />
              )}
            </CollisionReadout>
            {!away &&
              !(physical && message?.kind === 'confirmation') &&
              !impactCall &&
              (!danger || message?.kind === 'warning') &&
              announcement}
            {!away && !dockedConsole && access}
            {notice && !berth && phase !== 'ready' && !pauseMenuOpen && !mapOpen && (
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
            className={`absolute inset-x-[var(--inset)] ${onGlass ? 'bottom-[38%]' : 'bottom-3'} grid items-end gap-x-4 ${radio ? 'grid-cols-[minmax(0,1fr)_26%] items-end' : 'grid-cols-[var(--wing)_1fr_var(--wing)]'}`}
          >
            {!away && !physical && radio && (
              <div className="min-w-0">
                <div className="flex items-center gap-5 bg-space/80 px-3 py-1 text-xs">
                  <span>{displaySpeed} m/s</span>
                  <span>Fuel {Math.round(telemetry.fuel * 100)}%</span>
                  {fuelWarning && <FuelWarning />}
                </div>
                {radio}
              </div>
            )}
            {!radio && !parked && (
              <ThrottleGauge
                recessed={onGlass}
                details={details}
                active={active}
                speed={aligning ? session.journey.departureSpeed : speed}
                speedMode={speedMode}
                automatic={session.automaticThrottle}
                fast={session.fastThrottle}
                maximum={session.controller.travelMaxSpeed}
                reverse={session.combat.simulation.player.config.flight.reverseMaxSpeed}
                limit={sublight && !landed ? formatSpeed(telemetry.sublightLimit) : null}
                stop={
                  drive
                    ? `≈ ${formatDistance(telemetry.brakingDistance)} · ${drive.stopSeconds.toFixed(1)} s`
                    : sublight
                      ? formatDistance(telemetry.brakingDistance)
                      : ''
                }
              />
            )}
            {parked && !onGlass && !radio && station?.phase !== 'landed' && (
              <section aria-label="Flight telemetry" className="text-sm text-phosphor-dim">
                <span>Landed · ground speed</span>{' '}
                <output aria-label="Speed" aria-live="off" className="text-copy">
                  {Math.round(speed)}
                </output>{' '}
                m/s
              </section>
            )}
            <NavigationHud
              session={session}
              recessed={onGlass}
              parked={parked}
              details={details}
              radio={!!radio}
              dockSwitch={dockSwitch}
              controls={showGuidance}
            />
          </div>
          <NavigationMarkers
            routeMarkers={cues.routeMarkers}
            deck={onGlass ? deck : null}
            session={session}
            ref={markersRef}
            instruments={instruments}
            gauges={primary ? gauges : null}
            rightInstruments={rightInstruments}
            guidanceRef={guidanceRef}
          />
        </div>
      </Activity>
      {!dead && session.combat.combatEnabled && (
        <CombatHud session={session} weaponSight={cues.weaponSight} />
      )}
      <RenderingDiagnostics />
      <HyperspaceStatus exploration={session.exploration} />
      {jumpCamera}
      <p id="scene-instructions" className="sr-only">
        Up arrow pitches the nose down and Down arrow pitches the nose up. Left and Right arrows
        roll left and right. Q and E yaw left and right. W accelerates and S brakes. Release to hold
        speed. Double-tap S to stop. Hold S from rest to reverse. A and D strafe. R and V lift and
        descend. Space fires. C changes camera. Z switches between automatic and pinned instrument
        flight near a planet or moon. Escape opens the flight menu. Tab confirms the displayed
        action, including takeoff, target lock, autopilot or landing. Double-tap S to hold position
        on autopilot. Press Tab or W to resume. M opens or closes the navigation map. L cycles jump
        displays.
      </p>
    </div>
  );
  // The marker slots and instrument SVGs are expensive to mount at the
  // seat handoff. Retain their DOM while disconnecting refs, observers
  // and effects. Only the active HUD owns menus, radio and pilot controls.
  return (
    <>
      {walkingHud}
      {crewHud}
      <Activity mode={away ? 'hidden' : 'visible'}>{flightHud}</Activity>
      {!away && <FlightMenu session={session} onLeave={onLeave} laboratory={laboratory} />}
    </>
  );
}
