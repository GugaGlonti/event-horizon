import {
  Activity,
  type ReactNode,
  type Ref,
  type RefObject,
  useRef,
  useSyncExternalStore,
} from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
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
import { NavigationHud } from '@/features/exploration/components/NavigationHud';
import {
  NavigationMarkers,
  type NavigationMarkerView,
} from '@/features/exploration/components/NavigationMarkers';
import { decks, flightDeck, glassLayout } from '@/features/flight/cockpit/deck';
import { LocalHorizon } from '@/features/flight/cockpit/flightReference';
import {
  CollisionGuidance,
  type CollisionGuidanceView,
} from '@/features/flight/components/CollisionGuidance';
import { CollisionReadout } from '@/features/flight/components/CollisionReadout';
import { ContextActionControl } from '@/features/flight/components/ContextActionControl';
import { FlightMenu } from '@/features/flight/components/FlightMenu';
import type { FlightSession } from '@/features/flight/FlightSession';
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
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useSceneStore } from '@/stores/sceneStore';
import { useStationStore } from '@/stores/stationStore';
import { DeckBerth, DeckRadio } from '../cockpit/DeckTerminal';
import { dockingSwitch } from '../cockpit/terminal';
import { combatContact, displayPriorities } from '../displayPriorities';
import { instrumentEmphasis, instrumentMode } from '../instrumentModes';
import { FlightPath, type FlightPathView } from './FlightPath';
import { FlightPathInstrument } from './FlightPathInstrument';
import { HeadingTape } from './HeadingTape';
import { InstrumentPanel, InstrumentSelectors } from './InstrumentPanel';
import { InstrumentSwitches, PrimaryInstruments } from './PrimaryInstruments';
import { RenderingDiagnostics } from './RenderingDiagnostics';
import { ShipSchematic } from './ShipSchematic';
import { ThrottleGauge } from './ThrottleGauge';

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
  const targetId = useExplorationStore((state) => state.navigation.targetId);
  const targetBody = useExplorationStore((state) => state.navigation.groundTrack?.bodyId);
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
  const action = useFlightStore((state) => state.contextAction);
  const busy = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  const fleet = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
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
  const announcement = message &&
    !session.comms.impactCall &&
    ready &&
    !pauseMenuOpen &&
    !mapOpen &&
    !busy && (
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
  const deck = cameraMode === 'cockpit' && !dead ? fittedDeck : null;
  const onGlass = !!deck;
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
  const landed = planet?.phase === 'landed' || station?.phase === 'landed';
  const parked = landed && !engaged;
  let speedMode = telemetry.assistance ? 'Stabilized' : 'Stabilizer off';
  if (landed) speedMode = 'Landed · ground speed';
  else if (travelMode === 'surface') speedMode = 'Surface coast';
  else if (session.autopilotActive) speedMode = holding ? 'Holding' : 'En route';
  else if (drive?.reversing)
    speedMode = telemetry.selectedThrottle < 0 ? 'Reverse' : 'Drifting aft';
  else if (planet && display.bodyId) {
    if (planet.clearance < 500) speedMode = 'Low altitude';
    else if (
      !passing &&
      telemetry.speed >
        (planet.density > 0
          ? session.controller.planetaryConfig.handlingSpeed
          : session.controller.orbitalSpeed)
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
  const showGuidance = active && !mapOpen;
  const nearbyStation =
    showGuidance &&
    station?.stationId &&
    (station.phase !== 'none' ||
      (station.distance < 5000 &&
        (station.stationId === targetId || station.stationId === session.autopilotStation?.id) &&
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
  // During an interruption the fitted panel or Chase navigation retains the label.
  const labelledId =
    primary &&
    targetBody === primary.bodyId &&
    !departure &&
    !session.shipLock &&
    !station?.approach
      ? (targetId ?? undefined)
      : undefined;
  const destination = cues.destination?.id === labelledId ? cues.destination : null;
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
  const flightHudClass = 'slipstream pointer-events-none absolute inset-0 text-phosphor';
  // Before clearance, share the same canopy-safe column as the approach director.
  const projectLanding = onGlass && !station?.approach && !parked;
  const landingGuidance = (
    <>
      {showGuidance &&
        !away &&
        !parked &&
        !departure &&
        !danger &&
        !session.autopilotActive &&
        station?.phase === 'none' &&
        !station.approach &&
        freeBerthApproach(station.ports).ready && (
          <InstrumentButton
            variant="hud"
            aria-keyshortcuts="Shift+Tab"
            className={
              projectLanding
                ? 'pointer-events-auto min-h-6! w-full justify-end! px-0! py-0! text-xs'
                : 'pointer-events-auto mt-1 w-full text-xs'
            }
            onMouseDown={(event) => event.preventDefault()}
            onClick={session.changeApproachControl}
          >
            Shift+Tab · Manual clearance
          </InstrumentButton>
        )}
      {showGuidance && !dockedConsole && (
        <PlanetaryHud
          labelledId={labelledId}
          session={session}
          recessed={onGlass}
          primary={!!primary}
          planet={surfaceGuidance}
          passing={passing}
          station={onGlass ? null : nearbyStation}
          priority={cues.priority}
        />
      )}
    </>
  );
  const flightHud = (
    <div
      className={flightHudClass}
      hidden={pauseMenuOpen && !mapOpen}
      style={{
        opacity:
          !busy && !combatLighting && planet && (planet.solarElevation ?? 90) < -6 ? 0.88 : 1,
        ...(deck ? glassLayout(deck) : {}),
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
      data-instrument-page={page ?? undefined}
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
            instruments={deck ? gauges : null}
            emphasized={instrumentEmphasis(display)}
            pitch={pitch}
            guide={!!cues.course}
          />
          <PrimaryInstruments
            ref={gauges}
            planet={primary}
            station={station ?? null}
            config={session.controller.planetaryConfig}
            destination={destination}
            openMap={() => session.exploration.openMap('local')}
            display={display}
            cues={cues}
            gear={session.automaticGear}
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
      <CollisionGuidance ref={guidanceRef} />
      <HyperspaceLaneMap exploration={session.exploration} />
      <header
        className="absolute inset-x-[var(--inset)] top-6 grid grid-cols-[var(--wing)_1fr_var(--wing)] items-start gap-3 text-xs"
        inert={busy}
        style={{ opacity: busy ? (aligning && !reduced ? instrumentOpacity : 0) : 1 }}
      >
        <section
          aria-label="Ship instruments"
          className={`flex min-w-0 max-h-[calc(100svh_-_var(--nav-clearance))] flex-col ${onGlass ? '' : 'flight-bank max-w-[clamp(245px,23vw,328px)]'}`}
        >
          {showGuidance && !radio && <InstrumentSelectors session={session} page={page} />}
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
            {!onGlass && active && !fuelWarning && telemetry.fuel > 0 && telemetry.fuel < 0.15 && (
              <p className="text-right text-instrument">Fuel low</p>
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
          {page && showGuidance && !radio && (
            <InstrumentPanel page={page} session={session} recessed={onGlass} />
          )}
          {combatSystems && (
            <CombatTarget recessed={onGlass} session={session} career={fleet.profile?.career} />
          )}
        </section>
        <div
          className={
            parked
              ? 'invisible'
              : onGlass
                ? showGuidance && !away && !departure
                  ? 'flight-projection fixed top-[29vh] left-1/2 flex w-[calc(2*var(--glass-head))] -translate-x-1/2 flex-col items-center'
                  : 'sr-only'
                : 'flight-projection relative flex w-full max-w-[22rem] flex-col items-center justify-self-center'
          }
        >
          <HeadingTape
            heading={heading}
            surface={!!primary}
            bearing={primary ? ((cues.course ?? destination)?.bearing ?? null) : null}
          />
          <div className="mt-0.5 flex items-center justify-center gap-2 whitespace-nowrap font-mono uppercase tracking-wider">
            {onGlass && !primary && !station?.approach && (
              <span className="text-copy">{Math.round(telemetry.speed)} m/s</span>
            )}
            {!onGlass && !display.bodyId && showGuidance && !nearbyStation && !landed && (
              <span>Space</span>
            )}
            {!primary && Math.abs(pitch) >= 1 && (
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
                className="w-5 text-phosphor drop-shadow-[0_1px_1px_#01060e]"
              >
                <path d="M0 -9 8 7 0 3 -8 7ZM-11 -7H-6M6 -7H11" />
              </svg>
              {holding
                ? 'Hold'
                : session.autopilotActive
                  ? 'Autopilot'
                  : landed
                    ? 'Landed'
                    : station?.approach && !station.approach.manual
                      ? 'Auto land'
                      : 'Manual'}
            </span>
            {primary?.phase === 'flying' && !departure && station?.phase !== 'taking-off' && (
              <InstrumentSwitches
                display={display}
                toggle={session.toggleInstrumentFlight}
                toggleVision={session.toggleSyntheticVision}
              />
            )}
          </div>
          <div
            className={
              !danger && ((combatLighting && cues.priority === 'combat') || !active)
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
          </div>
        </div>
        <div
          ref={rightInstruments}
          className={`col-start-3 flex max-h-[calc(100svh_-_var(--nav-clearance))] min-w-0 flex-col ${onGlass ? '' : 'flight-bank'}`}
        >
          <nav
            data-cockpit-tools=""
            aria-label="Flight panels"
            className="pointer-events-auto flex items-center justify-between font-mono uppercase [&_button]:text-phosphor-dim [&_button:hover]:text-focus"
          >
            <InstrumentButton
              variant="hud"
              aria-label="Open map"
              title="Open map (M)"
              onMouseDown={(event) => event.preventDefault()}
              aria-keyshortcuts="M"
              disabled={!ready || busy || !session.exploration.canOpenMap()}
              onClick={() => session.exploration.openMap()}
              className="min-w-0 px-1! py-0! min-h-7!"
            >
              Map
            </InstrumentButton>
            <InstrumentButton
              variant="hud"
              aria-label="Crew radio"
              aria-pressed={!!radio}
              aria-keyshortcuts="Y"
              disabled={!session.canUseRadio}
              onMouseDown={(event) => event.preventDefault()}
              onClick={session.toggleRadio}
              title="Crew radio (Y)"
              className={
                physical
                  ? 'sr-only pointer-events-none! focus-visible:not-sr-only'
                  : 'px-1! py-0! min-h-7!'
              }
            >
              Radio
            </InstrumentButton>
            {!busy && (
              <InstrumentButton
                variant="hud"
                aria-label={`Switch camera (${cameraLabel})`}
                className="px-1! py-0! min-h-7!"
                aria-keyshortcuts="C"
                title="Switch camera (C)"
                onMouseDown={(event) => event.preventDefault()}
                onClick={toggleCamera}
              >
                {cameraLabel}
              </InstrumentButton>
            )}
          </nav>
          {combatSystems && !parked && (
            <WeaponPanel inspecting={page === 'Weapons'} recessed={onGlass} />
          )}
          {showGuidance && !away && !parked && !departure && !session.inspection && (
            <FlightPathInstrument
              recessed={onGlass}
              expanded={page === 'Route'}
              orbital={station?.approach?.surface === false}
            />
          )}
          {showGuidance && !away && !parked && !departure && station?.approach && (
            <>
              <ApproachInstrument
                station={station}
                projected={onGlass}
                warning={danger}
                gear={session.automaticGear}
                primary={!!primary}
              />
              {station.approach.cleared && (
                <InstrumentButton
                  variant="hud"
                  data-cockpit-tools=""
                  aria-keyshortcuts="Shift+Tab"
                  className="pointer-events-auto w-full text-xs"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={session.changeApproachControl}
                >
                  Shift+Tab · {station.approach.manual ? 'Auto land' : 'Take control'}
                </InstrumentButton>
              )}
            </>
          )}
          {!projectLanding && landingGuidance}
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
            className={`absolute inset-x-0 ${onGlass ? 'flight-projection top-[max(var(--glass-top),calc(29vh_-_64px))]' : danger ? 'top-[max(115px,30%)]' : 'top-[max(115px,20%)]'} z-10 mx-auto flex max-w-[40%] flex-col items-center gap-2`}
          >
            <CollisionReadout
              active={showGuidance && (!departure || impactWarning)}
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
            className={
              projectLanding
                ? 'glass-navigation flight-projection absolute text-sm'
                : `absolute inset-x-[var(--inset)] ${onGlass ? 'bottom-[38%]' : 'bottom-3'} grid items-end gap-x-4 ${radio ? 'grid-cols-[minmax(0,1fr)_26%] items-end' : 'grid-cols-[var(--wing)_1fr_var(--wing)]'}`
            }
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
                active={active}
                speed={aligning ? session.journey.departureSpeed : speed}
                speedMode={speedMode}
                automatic={session.automaticThrottle}
                fast={session.fastThrottle}
                maximum={session.controller.travelMaxSpeed}
                reverse={session.combat.simulation.player.config.flight.reverseMaxSpeed}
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
            {projectLanding && landingGuidance}
            <NavigationHud
              routeLabel={destination ? 'glass' : labelledId ? 'navigation' : 'standard'}
              session={session}
              recessed={onGlass}
              parked={parked}
              routeOpen={page === 'Route'}
              radio={!!radio}
              dockSwitch={dockSwitch}
              controls={showGuidance}
            />
          </div>
          <NavigationMarkers
            labelledId={labelledId}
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
        flight near a planet or moon. T toggles synthetic vision. With crew radio closed, keys 5
        through 9 open Drive, Route, Weapons, Ops and Planet. Zero returns to flight. Escape opens
        the flight menu. Tab confirms the displayed action, including takeoff, target lock,
        autopilot or landing. Double-tap S to hold position on autopilot. Press Tab or W to resume.
        M opens or closes the navigation map. L cycles jump displays.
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
