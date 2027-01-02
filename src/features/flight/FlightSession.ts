import { Quaternion, Vector3 } from 'three';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { standard } from '@/engine/characters/appearance';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { localDialogue } from '@/engine/characters/crewDialogue';
import { CrewRadio, type RadioView } from '@/engine/characters/crewRadio';
import { BankWalk, landingFrame } from '@/engine/characters/fieldWalk';
import { elapseInventory } from '@/engine/characters/groundWeapons';
import { InteractionLog } from '@/engine/characters/interactionLog';
import type { InteractionOffer } from '@/engine/characters/interactions';
import { type SuitId, suitIds } from '@/engine/characters/surfacePilot';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import type { WalkingDestination } from '@/engine/characters/walkingRoutes';
import type { VisitTarget } from '@/engine/characters/walkingTargets';
import { raid } from '@/engine/combat/capital';
import type { CombatEffect, CombatShip } from '@/engine/combat/combatTypes';
import { ENEMY_SHIP, PLAYER_SHIP } from '@/engine/combat/config';
import { validTarget } from '@/engine/combat/targeting';
import type { Face } from '@/engine/fleet/career';
import { battleCredit, visit } from '@/engine/fleet/commerce';
import { shipModel } from '@/engine/fleet/definitions';
import {
  applyOwnedShip,
  checkpointShip,
  fleetContext,
  rearm,
} from '@/engine/fleet/fleetOperations';
import type { FleetCommand } from '@/engine/fleet/fleetTypes';
import { type ServiceQuote, serviceQuote, validateService } from '@/engine/fleet/serviceQuote';
import { activeShip, fitFor } from '@/engine/fleet/shipFit';
import { crossingCamera } from '@/engine/fleet/story/cinematic';
import { dialogue, type Line, personalize } from '@/engine/fleet/story/dialogue';
import { availablePort, contacts, type Lead } from '@/engine/fleet/story/discovery';
import { discoverySchedule } from '@/engine/fleet/story/labSchedule';
import { productions } from '@/engine/fleet/story/productions';
import {
  type Action,
  atSite,
  objectiveAt,
  offerBlocker,
  type StoryRequest,
} from '@/engine/fleet/story/progress';
import { compileSchedule, type Mission } from '@/engine/fleet/story/schedule';
import { FlightInputManager } from '@/engine/input/FlightInputManager';
import { Quaternion as LogicalRotation, Vector3 as LogicalVector } from '@/engine/math/linear';
import {
  Autopilot,
  type AutopilotReadout,
  type AutopilotRequest,
} from '@/engine/navigation/Autopilot';
import { planAlignment } from '@/engine/navigation/alignmentPath';
import { arrivalTarget, navigationContacts } from '@/engine/navigation/contacts';
import { smoothRamp } from '@/engine/navigation/HyperspaceController';
import {
  encodeShipAction,
  type JoinOptions,
  type TravelPermit,
  type WorldSnapshot,
} from '@/engine/network/protocol';
import { sameSite, walkSite } from '@/engine/network/SharedWalk';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { planetaryTelemetry, skyAt } from '@/engine/planetary/telemetry';
import {
  CHARACTER_LAB_ID,
  COMBAT_ARENA_ID,
  FLEET_LAB_ID,
  GROUND_COMBAT_ID,
  STORY_LAB_ID,
} from '@/engine/realms/realmDirectory';
import type { RealmDefinition, RealmScenario } from '@/engine/realms/realmTypes';
import { flightRangeShip, MAIN_REALM } from '@/engine/realms/realmWorlds';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { stationStarts } from '@/engine/realms/stationVisits';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import {
  COLLISION_IMMINENT_SECONDS,
  type CollisionForecast,
  forecastCollision,
  sameHazard,
  terrainProfile,
} from '@/engine/simulation/collisionForecast';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { FlightController } from '@/engine/simulation/FlightController';
import {
  createFlightInput,
  type FlightInput,
  type FlightMode,
} from '@/engine/simulation/flightTypes';
import { ManeuverForecast, type ManeuverPreview } from '@/engine/simulation/ManeuverForecast';
import { planetBraking } from '@/engine/simulation/planetBraking';
import { type GameplayAction, performGameplayAction } from '@/engine/simulation/shipActions';
import { scanTerrain, type TerrainRadar } from '@/engine/simulation/terrainRadar';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { stationForTarget } from '@/engine/stations/stationTypes';
import { stationTelemetry } from '@/engine/stations/telemetry';
import { RenderOrigin } from '@/engine/world/RenderOrigin';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { CommsAudio } from '@/features/characters/CommsAudio';
import { DialogueAudio, type SpokenLine } from '@/features/characters/DialogueAudio';
import { HangarVisit, type InteractionFocus, readVisit } from '@/features/characters/hangarVisit';
import { type VoiceSpace, voiceRoom } from '@/features/characters/voiceAcoustics';
import { missileInbound } from '@/features/combat/audio/missileThreat';
import { CombatSession } from '@/features/combat/CombatSession';
import { ExplorationSession } from '@/features/exploration/ExplorationSession';
import { galaxyChartRoute } from '@/features/exploration/hyperspaceLane';
import { PilotFleet, recorderCheckpoint } from '@/features/fleet/PilotFleet';
import { EngineAudio } from '@/features/flight/audio/EngineAudio';
import {
  createEngineSoundInput,
  engineTranslationEffort,
} from '@/features/flight/audio/EngineSoundModel';
import { loadEngineAssets } from '@/features/flight/audio/engineAssets';
import { FlightAlertAudio } from '@/features/flight/audio/FlightAlertAudio';
import type { TerminalPage } from '@/features/flight/cockpit/terminal';
import { GAME_CONFIG } from '@/features/flight/config';
import {
  type ContextAction,
  landingOfferChanged,
  nearbyLanding,
  suggestContextAction,
  suggestLandingAction,
} from '@/features/flight/contextAction';
import { flightCollisionContacts } from '@/features/flight/flightCollisionContacts';
import { fuelRangeAtSetting, remainingRouteDistance } from '@/features/flight/flightInstruments';
import { HyperspaceFlight } from '@/features/flight/HyperspaceFlight';
import {
  instrumentDisplay,
  spaceDisplay,
  surfaceCourse,
  toggleVision,
} from '@/features/flight/instrumentModes';
import { LandingGear } from '@/features/flight/landingGear';
import { ProximityWarnings } from '@/features/flight/proximity';
import { RenderWorld } from '@/features/flight/RenderWorld';
import { MultiplayerSession } from '@/features/multiplayer/MultiplayerSession';
import { ActivitySignals } from '@/features/story/ActivitySignals';
import { CinematicSession } from '@/features/story/CinematicSession';
import { MissionRadio } from '@/features/story/MissionRadio';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import {
  type ContextFeedback,
  type InstrumentPage,
  instrumentPages,
  useFlightStore,
} from '@/stores/flightStore';
import { useMouseStore } from '@/stores/mouseStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useSceneStore } from '@/stores/sceneStore';
import { useStationStore } from '@/stores/stationStore';
import { ShuttleControls } from './shuttleControls';

const shipConfirmations: Partial<Record<GameplayAction['kind'], string>> = {
  'request-pad': 'Landing clearance requested',
  'cancel-landing': 'Landing cancelled',
  takeoff: 'Takeoff initiated',
};
const DESTRUCTION_PLAYBACK_SECONDS = 2.3;
const BROWSER_KEYS = new Set([
  'F1',
  'F3',
  'F6',
  'F7',
  'F10',
  'ContextMenu',
  'Slash',
  'Quote',
  'Backspace',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

function collisionIntervalRemainder(elapsed: number, interval: number) {
  // Skip missed samples on slow frames. One current sample is enough for each forecast.
  return Math.max(0, elapsed - Math.floor((elapsed + Number.EPSILON) / interval) * interval);
}

/** One player session. Logical poses stay in system coordinates; GPU poses use renderOrigin. */
export class FlightSession {
  deckTerminal: TerminalPage | null = null;
  instrumentSheets = 0;
  turnInstrumentSheet = (step = 1) => {
    const { instrumentPage, instrumentSheet, fittedDeck } = useFlightStore.getState();
    const count = this.instrumentSheets;
    if (!instrumentPage || !fittedDeck || count < 2 || this.deckTerminal) return;
    const index = Math.min(count - 1, instrumentSheet);
    useFlightStore.setState({ instrumentSheet: (index + step + count) % count });
  };
  resetVersion = 0;
  private readonly interactionLog = new InteractionLog();
  private readonly crewRadio = new CrewRadio(this.interactionLog);

  get interactions(): Pick<InteractionLog, 'since' | 'latest'> {
    return this.interactionLog;
  }

  get radioView() {
    return this.crewRadio.current;
  }
  private resumeWarning = false;
  private readonly proximity = new ProximityWarnings();
  private readonly collisionSurface = new SurfaceSample();
  private radar: TerrainRadar | null = null;
  private forecast: CollisionForecast | null = null;
  get collisionForecast() {
    return this.forecast;
  }
  private maneuver: ManeuverPreview | null = null;
  get collisionManeuver() {
    return this.maneuver;
  }
  get planetaryReadout() {
    return usePlanetaryStore.getState().readout ?? planetaryTelemetry(this.controller);
  }
  private walkingSky: ReturnType<typeof skyAt> | null = null;
  get viewerSky() {
    return this.walkingSky ?? this.planetaryReadout;
  }
  get stationReadout() {
    return (
      useStationStore.getState().readout ??
      stationTelemetry(this.combat.simulation, 'player', this.exploration.navigation.targetId)
    );
  }
  private reticleTarget: { id: string; name: string; mode: FlightMode } | null = null;

  offerReticleTarget(target: { id: string; name: string; mode: FlightMode } | null) {
    if (
      target?.id === this.reticleTarget?.id &&
      target?.mode === this.reticleTarget?.mode &&
      target?.name === this.reticleTarget?.name
    )
      return;
    this.reticleTarget = target;
    if (useFlightStore.getState().phase === 'flying')
      useFlightStore.setState({ contextAction: this.contextSuggestion() });
  }

  private destinationFuel() {
    const ship = this.controller;
    const player = this.combat.simulation.player;
    if (
      useFlightStore.getState().phase !== 'flying' ||
      this.exploration.jump.busy ||
      player.health.destroyed ||
      player.transferring ||
      ship.flightLocked ||
      ship.surface.phase !== 'flying' ||
      ship.brakingForCombat
    )
      return null;

    const { chart, navigation, departure } = useExplorationStore.getState();
    const path = this.autopilotPath;
    const target = this.shipLock;
    let distance = 0;
    if (path?.length) distance = remainingRouteDistance(chart.ship, path);
    else if (departure) distance = departure.waypoint ? departure.distance : 0;
    else if (target) distance = target.position.distanceTo(this.position);
    else if (navigation.targetId)
      distance = Math.max(navigation.surfaceDistance, navigation.groundTrack?.range ?? 0);
    if (!distance) return null;

    const range = fuelRangeAtSetting(
      ship.fuelFraction,
      this.autopilotCruiseSpeed === undefined
        ? ship.throttleSetting
        : this.autopilotCruiseSpeed / ship.throttleSpeed,
      player.config.flight,
    );
    return range === null ? null : { range, warning: distance > range };
  }

  selectInstrumentPage = (page: InstrumentPage | null) => {
    const state = useFlightStore.getState();
    if (
      page &&
      (!state.rendererReady ||
        state.phase !== 'flying' ||
        state.pauseMenuOpen ||
        this.exploration.jump.busy ||
        this.visit?.access.away ||
        this.radioView ||
        this.missionRadio.active ||
        this.cabinActive ||
        this.inspection ||
        useExplorationStore.getState().overlay ||
        this.combat.simulation.player.health.destroyed ||
        state.cameraMode === 'cinematic')
    )
      return;
    useFlightStore.setState({
      instrumentPage: state.instrumentPage === page ? null : page,
      instrumentSheet: 0,
    });
  };

  toggleInstrumentFlight = () => this.toggleDisplay('instruments');
  toggleSyntheticVision = () => this.toggleDisplay('vision');

  private toggleDisplay(control: 'instruments' | 'vision') {
    const { cameraMode } = useFlightStore.getState();
    const { display, readout } = usePlanetaryStore.getState();
    if (
      !this.pilotActive ||
      this.inspection ||
      this.visit?.access.away ||
      this.exploration.jump.busy ||
      this.combat.simulation.player.health.destroyed ||
      !display.bodyId ||
      (cameraMode !== 'chase' && cameraMode !== 'cockpit') ||
      readout?.phase !== 'flying' ||
      useStationStore.getState().readout?.phase === 'taking-off' ||
      useExplorationStore.getState().departure
    )
      return;
    usePlanetaryStore.setState({
      display:
        control === 'vision' ? toggleVision(display) : { ...display, manual: !display.manual },
    });
  }

  private publishPlanetary() {
    const readout = stationTelemetry(
      this.combat.simulation,
      'player',
      this.exploration.navigation.targetId,
    );
    useStationStore.setState({ readout });
    const sample = new SurfaceSample();
    const planet = planetaryTelemetry(this.controller, sample, readout.surfacePad?.inbound);
    // Keep flight telemetry at the ship even when the walker crosses into night.
    const field = this.visit?.outdoors;
    const walker = this.visit?.access.walker;
    this.walkingSky =
      field?.roaming && walker
        ? skyAt(
            this.exploration.world,
            field.body,
            field.bodyPoint(walker.pose.position, this.groundPoint).normalize(),
          )
        : null;
    this.landingGear.update(this.combat.simulation, planet);
    const { navigation, departure } = useExplorationStore.getState();
    const display = this.exploration.jump.busy
      ? spaceDisplay
      : instrumentDisplay(
          usePlanetaryStore.getState().display,
          planet,
          readout,
          surfaceCourse(sample, readout, navigation),
          !!departure,
        );
    if (
      display.bodyId &&
      !departure &&
      (!this.multiplayer.enabled || this.multiplayer.network.active)
    )
      this.proximity.sample(planet, readout, display.landing);
    else this.proximity.reset();
    usePlanetaryStore.setState({ readout: planet, display });
    useFlightStore.setState({
      contextAction: this.contextSuggestion(this.landingContext(readout), sample),
      destinationFuel: this.destinationFuel(),
    });
  }

  private get forecastEnvironment() {
    const { environment, player } = this.combat.simulation;
    const { network, enabled } = this.multiplayer;
    if (
      !environment ||
      useFlightStore.getState().phase !== 'flying' ||
      this.exploration.jump.busy ||
      player.health.destroyed ||
      player.transferring ||
      (this.controller.flightLocked && !this.stationReadout.approach) ||
      this.controller.surface.phase !== 'flying' ||
      (enabled && (!network.active || network.latest?.systemId !== environment.world.definition.id))
    )
      return null;
    return environment;
  }

  private updateCollisionForecast(delta: number) {
    const state = useFlightStore.getState();
    const simulation = this.combat.simulation;
    const { player } = simulation;
    const environment = this.forecastEnvironment;
    if (!environment) {
      if (
        this.forecast ||
        this.radar ||
        state.planetBraking ||
        state.collisionAdvisory ||
        state.collisionWarning ||
        this.collisionForecastElapsed ||
        this.collisionManeuverElapsed
      )
        this.clearCollisionForecast();
      return;
    }

    // Resolve the previous encounter before the first resumed audio frame. An empty
    // forecast during pause is not a new approach or a reason to repeat a call.
    if (this.resumeWarning) {
      this.collisionForecastElapsed = GAME_CONFIG.collisionForecastInterval;
      this.collisionManeuverElapsed = GAME_CONFIG.collisionManeuverInterval;
      this.resumeWarning = false;
    }
    const elapsed = Math.min(delta, GAME_CONFIG.maxFrameTime);
    this.collisionForecastElapsed += elapsed;
    this.collisionManeuverElapsed += elapsed;
    const forecastInterval = GAME_CONFIG.collisionForecastInterval;
    const maneuverInterval = GAME_CONFIG.collisionManeuverInterval;
    if (this.collisionForecastElapsed + Number.EPSILON < forecastInterval) return;
    this.collisionForecastElapsed = collisionIntervalRemainder(
      this.collisionForecastElapsed,
      forecastInterval,
    );

    const refresh = this.collisionManeuverElapsed + Number.EPSILON >= maneuverInterval;
    const surface = environment.sample(player.position, this.collisionSurface);
    const approach = this.controller.terrainApproach(surface.normal);
    const legSeconds = simulation.stations?.forecastSeconds(player);
    const local =
      surface.altitude < SURFACE_FLIGHT_CONFIG.liftMaxAltitude + 2000 || surface.density > 0.0005;
    if (!local || this.radar?.bodyId !== surface.body?.id) this.radar = null;
    if (local && refresh)
      this.radar = scanTerrain(
        environment.world,
        surface,
        this.controller,
        player.position,
        player.velocity,
        player.radius,
        this.input,
        approach,
        legSeconds,
      );

    const previousHazard = this.forecast?.hazard;
    const previousManeuver = this.maneuver;
    const snapshot = this.multiplayer.enabled ? this.multiplayer.network.latest : null;
    const contacts = [...flightCollisionContacts(simulation, snapshot ?? undefined)];
    const forecast = forecastCollision(
      player.position,
      player.velocity,
      player.radius,
      environment,
      contacts,
      previousHazard,
      this.radar,
      approach,
      legSeconds,
    );
    const { hazard, warning } = forecast;
    const changed =
      !sameHazard(hazard, previousHazard) || Boolean(warning) !== Boolean(this.forecast?.warning);
    if (changed) this.maneuver = null;
    if (refresh) {
      this.maneuver = this.maneuverForecast.update(
        forecast,
        this.input,
        environment,
        contacts,
        player.radius,
        this.collisionManeuverElapsed,
      );
      this.collisionManeuverElapsed = collisionIntervalRemainder(
        this.collisionManeuverElapsed,
        maneuverInterval,
      );
    }

    const critical =
      this.maneuver?.critical && warning && warning.seconds <= COLLISION_IMMINENT_SECONDS;
    const collisionWarning: CollisionForecast['warning'] = critical
      ? { ...warning, critical: true }
      : warning;
    this.forecast = hazard || forecast.traffic.length > 0 ? forecast : null;
    if (critical) this.forecast = { ...forecast, warning: collisionWarning };

    const closePass = warning ? null : (hazard?.name ?? null);
    const maneuver = critical ? null : this.maneuver;
    const previousAdvisory = state.collisionAdvisory;
    // A braking deadline can pass between the two 10 Hz maneuver searches.
    const action =
      !warning ||
      !maneuver ||
      this.controller.fuelFraction <= 0 ||
      (maneuver.action === 'brake' && warning.recovery && (warning.recovery.brakeIn ?? 0) <= 0)
        ? null
        : maneuver.action;
    const reuse =
      maneuver === previousManeuver &&
      previousAdvisory?.closePass === closePass &&
      (previousAdvisory.maneuver?.action ?? null) === action;
    const collisionAdvisory = reuse
      ? previousAdvisory
      : maneuver || closePass
        ? {
            closePass,
            maneuver: maneuver && {
              turnRate: maneuver.courseRate,
              availableTurnRate: maneuver.availableCourseRate,
              clearance: maneuver.held.obstruction ? null : maneuver.held.clearance,
              bestClearance: maneuver.best.obstruction ? null : maneuver.best.clearance,
              crossing: sameHazard(maneuver.held.obstruction, hazard)
                ? null
                : (maneuver.held.obstruction?.name ?? null),
              action,
            },
          }
        : null;
    // Publish one decision to the HUD, fitted panels, navigation plot, map and audio.
    const manual =
      !this.autopilotActive && !this.shipLock && this.controller.travelMode !== 'surface';
    let planet = state.planetBraking;
    if (
      !manual ||
      closePass ||
      critical ||
      (warning && !warning.bodyId) ||
      action === 'climb' ||
      this.controller.fuelFraction <= 0
    )
      planet = null;
    else if (refresh || changed || warning) {
      const cue = planetBraking(
        environment,
        this.exploration.navigation.targetId,
        player.position,
        player.velocity,
        player.radius,
        state.telemetry.brakingDistance,
        approach,
        collisionWarning,
      );
      planet = cue && { ...cue, braking: this.controller.brakingEffort > 0.01 };
    }
    // Reuse the sampled ground, never the previous sweep’s impact marker.
    const profile = !this.radar
      ? null
      : refresh || changed || warning?.recovery || state.terrainProfile?.impact
        ? terrainProfile(this.radar, forecast)
        : state.terrainProfile;
    if (
      collisionWarning !== state.collisionWarning ||
      collisionAdvisory !== previousAdvisory ||
      profile !== state.terrainProfile ||
      planet !== state.planetBraking
    )
      useFlightStore.setState({
        collisionHazard: hazard,
        collisionWarning,
        collisionAdvisory,
        terrainProfile: profile,
        planetBraking: planet,
      });
  }
  private clearCollisionForecast() {
    if (this.forecast?.warning) this.resumeWarning = true;
    this.radar = null;
    useFlightStore.setState({
      collisionHazard: null,
      collisionWarning: null,
      collisionAdvisory: null,
      terrainProfile: null,
      planetBraking: null,
    });
    this.collisionForecastElapsed = 0;
    this.collisionManeuverElapsed = 0;
    this.forecast = null;
    this.maneuver = null;
    this.maneuverForecast.reset();
  }
  readonly controller = new FlightController(PLAYER_SHIP.flight);
  private maneuverForecast = new ManeuverForecast(this.controller);
  readonly position = new Vector3();
  readonly renderPosition = new Vector3();
  readonly presentation: RenderWorld;

  get renderWorld() {
    return this.presentation.world;
  }

  presentShip(ship: CombatShip, position: Vector3, orientation: Quaternion) {
    const simulation = this.combat.simulation;
    if (this.multiplayer.enabled) {
      if (this.presentation.anchored(ship, simulation.stations, position, orientation)) return;
      if (this.multiplayer.presentLocked(ship, position, orientation)) return;
      if (ship === simulation.player) {
        this.multiplayer.present(position, orientation);
        return;
      }
    }
    simulation.present(ship, position, orientation);
  }

  // Rendering and streaming may follow a pedestrian on the far side of the
  // planet. Navigation, docking and combat still use the real ship pose.
  readonly viewerPosition = new Vector3();
  readonly renderViewer = new Vector3();
  private readonly groundSpin = new LogicalRotation();
  private readonly groundPoint = new LogicalVector();

  private updateOrigin() {
    this.viewerPosition.copy(this.position);
    const visit = this.visit;
    const field = visit?.outdoors;
    const walker = visit?.access.walker;
    if (field && walker && visit.access.mode === 'walking') {
      const world = this.renderWorld;
      const center = world.positions.get(field.body.id);
      if (center) {
        field
          .bodyPoint(walker.pose.position, this.groundPoint)
          .applyQuaternion(bodyRotation(field.body, world.time, this.groundSpin))
          .add(center);
        this.viewerPosition.copy(this.groundPoint);
      }
    }
    if (this.direction?.directing) {
      this.viewerPosition
        .copy(this.direction.view.eye)
        .applyQuaternion(this.orientation)
        .add(this.position);
    }
    this.origin.update(this.viewerPosition);
    this.origin.toRender(this.viewerPosition, this.renderViewer);
    this.origin.toRender(this.position, this.renderPosition);
  }

  readonly origin = new RenderOrigin();
  readonly orientation = new Quaternion();
  readonly multiplayer: MultiplayerSession;
  private wreck: (CombatEffect & { shieldCollapsed: boolean }) | null = null;
  get destruction(): Readonly<CombatEffect> | null {
    return this.wreck;
  }
  get mouseOwner() {
    if (
      !this.pilotActive ||
      this.direction?.owns ||
      this.conversation ||
      this.radioView ||
      this.deckTerminal ||
      this.visit?.focus ||
      this.inspection ||
      this.destruction ||
      this.exploration.jump.busy ||
      this.combat.simulation.player.health.destroyed
    )
      return null;
    if (this.visit?.access.mode === 'walking') return this.visit;
    return this.canOrbitCamera && useFlightStore.getState().cameraMode === 'chase'
      ? ('chase' as const)
      : null;
  }

  releaseMouseFlight() {
    this.manager?.releaseHeld();
    this.combat.cancelWeaponCharge();
  }

  pauseFromPointerLoss() {
    if (this.pilotActive) this.togglePauseMenu();
  }

  get canOrbitCamera() {
    if (this.cabinActive || this.visit?.access.away) return false;
    return !this.inspection && !this.destruction && !this.exploration.jump.busy;
  }
  private awaitingRespawn = false;
  private travelPermit: TravelPermit | null = null;
  private networkArrival: { playerId: string; contactId?: string } | null = null;
  readonly exploration: ExplorationSession;
  readonly journey = new HyperspaceFlight();
  readonly audioMix = new FlightAudioMix();
  readonly speech = new DialogueAudio(this.audioMix);
  readonly activities = new ActivitySignals(this);
  readonly missionRadio = new MissionRadio(this.speech, this.audioMix);
  private conversation: {
    beat: string;
    focus: InteractionFocus | undefined;
    paused: boolean;
  } | null = null;
  readonly comms = new CommsAudio(this.audioMix, this.speech);
  private readonly alertAudio = new FlightAlertAudio(this.audioMix);
  private combatActivity = 0;
  readonly engineAudio = new EngineAudio(loadEngineAssets, this.audioMix);
  private readonly engineSoundInput = createEngineSoundInput();
  private readonly departureEngine = createEngineSoundInput();
  readonly combat: CombatSession;
  readonly fleet: PilotFleet;
  readonly direction?: CinematicSession;
  private crossing: ReturnType<typeof crossingCamera>;
  get travelView() {
    const track = this.crossing;
    if (!track || !this.exploration.jump.busy) return undefined;
    const run = this.fleet.story?.active;
    return run?.attempt === track.attempt && run.beat === track.beat ? track.camera : undefined;
  }
  readonly storyMissions: readonly Mission[];
  get storyMission() {
    const story = this.fleet.story;
    if (!story || !this.storyMissions.length) return undefined;
    const beat = story.active?.beat ?? story.receipts.at(-1)?.beat;
    return this.storyMissions.find((m) => m.beat === beat) ?? this.storyMissions[0];
  }
  private pin: Lead | null = null;
  get storyPin() {
    return this.pin;
  }
  private siteBusy = (site: Mission['site']) => {
    const { player, stations } = this.combat.simulation;
    return (
      !!stations &&
      site.system === this.exploration.world.definition.id &&
      !availablePort(site, stations.occupancy, player.id)
    );
  };
  storyContacts(speaking?: NonNullable<Lead['face']>) {
    const { profile } = this.fleet.getSnapshot();
    const progress = this.fleet.story;
    return profile && progress && this.storyMissions.length
      ? contacts(this.storyMissions, this.realm.systems, profile, progress, this.siteBusy, speaking)
      : [];
  }
  atStorySite(site: Mission['site']) {
    const { player, stations } = this.combat.simulation;
    const state = stations?.state(player.id);
    return (
      state?.phase === 'landed' &&
      this.radioBerth === `${site.station}/${state.portId}` &&
      atSite(site, {
        system: this.exploration.world.definition.id,
        port: state.portId,
        dock: this.fleetContext.dock,
      })
    );
  }
  chapterBlocker(m: Mission, continuing = false) {
    if (m.entry?.kind !== 'chapter') return null;
    const profile = this.fleet.getSnapshot().profile;
    if (!profile || (m.entry.vessel && activeShip(profile).model !== m.entry.vessel))
      return 'Chapter ship unavailable.';
    if (this.siteBusy(m.recovery)) return 'Recovery berth occupied. Retry when clear.';
    const story = this.fleet.story;
    if (!story) return 'Story unavailable.';
    if (continuing) {
      if (story.active?.beat !== m.beat || story.active.ship !== profile.activeId)
        return 'Checkpoint unavailable.';
      return null;
    }
    const blocked = offerBlocker(m, profile, story);
    if (blocked) return blocked;
    if (!this.atStorySite(m.site)) {
      const world = this.realm.systems.find((s) => s.id === m.site.system);
      const station = world?.stations?.find((s) => s.id === m.site.station);
      return `Start at ${station?.name} · ${m.site.port}.`;
    }
    return null;
  }
  continueStory() {
    const m = this.storyMission;
    if (
      !m ||
      !this.fleet.story?.active ||
      !this.pilotActive ||
      this.visit?.access.away ||
      this.multiplayer.enabled ||
      this.exploration.jump.busy ||
      this.chapterBlocker(m, true)
    )
      return false;
    this.checkpointFleet();
    return this.fleet.storageAvailable;
  }
  openStoryMap() {
    if (!this.exploration.openMap()) return;
    if (useFlightStore.getState().pauseMenuOpen) this.togglePauseMenu();
  }
  plotLead(beat: string) {
    if (!useExplorationStore.getState().overlay || this.multiplayer.enabled) return;
    const lead = this.storyContacts().find((c) => c.beat === beat);
    if (!lead || this.siteBusy(lead.site)) return;
    if (this.atStorySite(lead.site)) {
      this.pin = lead;
      this.exploration.closeMap();
      this.guideToLead();
    } else if (!this.visit?.access.away) {
      this.goToMapDestination(lead.site.system, lead.site.station);
      if (!useExplorationStore.getState().overlay) this.pin = lead;
    }
  }
  private guideToLead() {
    const pin = this.storyPin;
    const visit = this.visit;
    if (!pin || !visit || !this.atStorySite(pin.site)) return;
    const entry = this.storyMissions.find((m) => m.beat === pin.beat)?.entry;
    if (entry?.kind === 'contact') this.guideTo(visit, pin.active ? 'ship' : entry.actor);
  }
  private fleetClock = 0;
  private fleetRewardEvent = 0;
  private fleetLanded = false;
  private cabin = new ShuttleControls();
  get shuttle() {
    return !this.multiplayer.enabled && this.combat.simulation.player.config.fit?.model === 'tern'
      ? this.cabin
      : null;
  }
  get cabinActive() {
    return (
      !!this.shuttle?.away &&
      !this.exploration.jump.busy &&
      !this.visit?.access.away &&
      !this.direction?.owns
    );
  }
  get flightEye() {
    return this.shuttle?.station === 'copilot' ? copilotEye : this.currentModel?.camera;
  }
  get currentModel() {
    const fit = this.combat.simulation.player.config.fit;
    return fit ? shipModel(fit.model) : null;
  }

  get fleetContext() {
    return fleetContext(
      this.combat.simulation.stations,
      this.combat.simulation.player,
      this.realm.metadata.hyperspace,
    );
  }
  private trackedShip: string | null = null;
  get shipLock() {
    return this.trackedShip ? this.combat.simulation.ships.get(this.trackedShip) : undefined;
  }
  private readonly autopilot = new Autopilot();
  private autopilotRequest: AutopilotRequest | undefined;
  private autopilotRevision = 0;
  private readonly autopilotJumpPosition = new Vector3();
  private readonly autopilotJumpOrientation = new Quaternion();

  get autopilotActive() {
    return this.autopilotRequest !== undefined;
  }

  get automaticThrottle() {
    return this.manager?.automaticThrottle ?? null;
  }

  /** Last sampled pilot controls, before stabilization and route guidance. */
  get maneuverInput(): Readonly<FlightInput> {
    return this.input;
  }

  get fastThrottle() {
    return this.input.boost;
  }

  get autopilotContactId() {
    return this.autopilotRequest?.kind === 'contact' ? this.autopilotRequest.id : null;
  }

  get autopilotStation() {
    return stationForTarget(this.exploration.world.definition.stations, this.autopilotContactId);
  }

  get autopilotDepartureId() {
    return this.autopilotRequest?.kind === 'departure' ? this.autopilotRequest.id : null;
  }

  readonly landingGear = new LandingGear();

  get automaticGear() {
    return this.landingGear.down(this.combat.simulation.player);
  }

  get autopilotCruiseSpeed() {
    return this.autopilotActive ? this.autopilot.continuousCruise : undefined;
  }

  get autopilotRoute(): AutopilotReadout | null {
    if (!this.autopilotRequest) return null;
    const authority = this.multiplayer.network.latest?.autopilot;
    if (this.multiplayer.enabled && authority?.revision === this.autopilotRequest.revision)
      return authority;
    return this.autopilot.readout;
  }

  get activeRouteRevision() {
    return this.autopilotRevision;
  }

  get followingPlanetaryArc() {
    return this.autopilot.followingArc;
  }

  get autopilotPath() {
    if (!this.autopilotRequest) return null;
    const authority = this.multiplayer.network.latest?.autopilot;
    return this.multiplayer.enabled && authority?.revision === this.autopilotRequest.revision
      ? authority.path
      : this.autopilot.plannedPath;
  }

  private readonly previousPosition = new Vector3();
  private readonly currentPosition = new Vector3();
  private readonly previousOrientation = new Quaternion();
  private readonly currentOrientation = new Quaternion();
  private readonly loop = new FixedStepLoop(
    GAME_CONFIG.fixedStep,
    GAME_CONFIG.maxFrameTime,
    GAME_CONFIG.maxSteps,
  );
  private input = createFlightInput();
  private labHold: FlightInput | undefined;
  get holdingApproach() {
    return !!this.labHold;
  }
  private manager: FlightInputManager | null = null;
  private resumePending = false;
  private windowBlurred = false;
  private background = false;

  private telemetryElapsed = 0;
  private collisionForecastElapsed = 0;
  private collisionManeuverElapsed = 0;

  visit: HangarVisit | undefined;
  private rangeBoards: import('@/engine/characters/groundEncounter').SectionBoard[] | undefined;
  get rangeResults() {
    return this.visit?.access.encounter?.boards ?? this.rangeBoards;
  }
  readonly realm: RealmDefinition;
  readonly scenario?: RealmScenario;
  readonly scenarioTime?: number;
  inspection: { angle: number; distance: number; fov: number } | null = null;
  labFlightFov: number | null = null;

  constructor(
    realm: RealmDefinition = MAIN_REALM,
    scenario?: RealmScenario,
    startSystemId = scenario?.systemId ?? realm.startSystemId,
    scenarioTime = scenario?.time,
    enableFleet = false,
    resumeVisit = false,
  ) {
    this.realm = realm;
    usePlanetaryStore.setState({ display: spaceDisplay });
    const training = this.developerTools && realm.metadata.id === GROUND_COMBAT_ID;
    const characterLab =
      this.developerTools &&
      (realm.metadata.id === CHARACTER_LAB_ID || realm.metadata.id === 'structure-lab');
    const saved =
      import.meta.env.DEV &&
      characterLab &&
      resumeVisit &&
      scenario &&
      ['landed-p8', 'worn-p8', 'crowded-room'].includes(scenario.id)
        ? readVisit()
        : null;
    const storyLab =
      import.meta.env.DEV && this.developerTools && realm.metadata.id === STORY_LAB_ID;
    const studio = storyLab && scenario?.id === 'studio';
    const recorder =
      storyLab &&
      (scenario?.id === 'last-contact' ||
        scenario?.id === 'last-contact-mule' ||
        (scenario?.id === 'resume' && recorderCheckpoint()));
    const missions = storyLab
      ? compileSchedule(recorder ? productions.recorder.schedule : discoverySchedule, realm.systems)
      : [];
    this.storyMissions = missions;
    // Provision the chapter's own hull in its disposable fleet, never in the Main save.
    const opening = missions.find((m) => m.entry?.kind === 'chapter' && !m.requires.length)?.entry;
    const vessel =
      opening?.kind === 'chapter' && (scenario?.id === 'fresh' || scenario?.id === 'resume')
        ? opening.vessel
        : undefined;
    this.fleet = new PilotFleet(
      enableFleet,
      enableFleet && realm.metadata.category === 'MAIN',
      vessel ?? scenario?.fleetModel,
      saved?.profile,
      storyLab
        ? {
            missions,
            castStart: recorder
              ? 'recorder'
              : studio || scenario?.id === 'direction'
                ? 'relay'
                : scenario?.castStart,
            lab: studio ? 'preview' : scenario?.id === 'resume' ? 'resume' : 'fresh',
          }
        : undefined,
      training ? standard : undefined,
    );
    const local = this.fleet.getSnapshot().profile;
    if (
      storyLab &&
      (this.fleet.labCast === 'relay' || this.fleet.labCast === 'recorder') &&
      !this.fleet.story?.active &&
      !this.fleet.story?.pending &&
      !this.fleet.story?.receipts.length
    ) {
      const production = productions[this.fleet.labCast];
      const mission = missions.find((m) => m.beat === production.scene.beat);
      if (!mission) throw Error('Missing relay briefing');
      this.direction = new CinematicSession(this, mission, production, studio, () => {
        if (studio) return false;
        const profile = this.fleet.getSnapshot().profile;
        const story = this.fleet.story;
        const director = this.direction;
        if (!profile || !story || !director?.speaker || !this.visit?.reachable(director.speaker))
          return false;
        return this.commitStory(
          {
            beat: mission.beat,
            revision: profile.revision,
            attempt: story.attempts,
            step: null,
            action: { kind: 'dialogue', node: director.scene.exit.node, command: 'advance' },
          },
          director.speaker.id,
        );
      });
    }
    // A transfer can leave a checkpoint outside the chapter's launch system.
    const savedSystem =
      storyLab && this.fleet.restored && local
        ? (this.fleet.story?.active?.system ?? activeShip(local).site?.systemId)
        : undefined;
    const initialSystem = realm.systems.find((s) => s.id === savedSystem)?.id ?? startSystemId;
    if (
      !saved &&
      (training || characterLab || (storyLab && !this.fleet.restored)) &&
      scenario?.parked &&
      scenario.location.kind === 'berth'
    ) {
      const stationId = scenario.location.station;
      this.fleet.checkpoint((profile) => {
        activeShip(profile).site = { systemId: scenario.systemId, stationId };
      });
    }
    if (
      !saved &&
      (realm.metadata.id === FLEET_LAB_ID || characterLab) &&
      scenario?.fleetCondition
    ) {
      this.fleet.checkpoint((profile) => {
        const craft = activeShip(profile);
        if (scenario.fleetCondition === 'destroyed') {
          profile.credits = 0;
          craft.status = 'destroyed';
          craft.hull = 0;
          craft.shields = 0;
          craft.fuel = 0;
          craft.missiles = 0;
          craft.flak = 0;
          return;
        }
        craft.hull = 0.48;
        craft.shields = 0.32;
        craft.fuel = 0.4;
        craft.missiles = 4;
        craft.flak = 7;
        for (const part of profile.equipment) part.condition = 81;
      });
    }
    if (scenario) this.scenario = scenario;
    let player = PLAYER_SHIP;
    let opponent = ENEMY_SHIP;
    if (
      this.developerTools &&
      !realm.metadata.multiplayer &&
      scenario &&
      (realm.metadata.id === COMBAT_ARENA_ID ||
        (realm.metadata.id === 'flight-range' && scenario.continuousStart !== undefined))
    ) {
      player = flightRangeShip(scenario.trialShip, scenario.trialCargo);
      if (realm.metadata.id === COMBAT_ARENA_ID && scenario.opponentShip)
        opponent = flightRangeShip(scenario.opponentShip, scenario.opponentCargo);
      this.controller.configure(player.flight, player.planetary);
    }
    if (scenarioTime !== undefined) this.scenarioTime = scenarioTime;
    this.controller.setFlightMode('travel');
    this.combat = new CombatSession(
      this.controller,
      this.input,
      realm.metadata,
      player,
      scenario?.encounter,
      opponent,
    );
    this.combat.audio.connect(this.audioMix);
    this.exploration = new ExplorationSession(
      {
        isDepartureAutopiloted: (id) => this.autopilotDepartureId === id,
        onWaypointAvailabilityChange: () => {
          useFlightStore.setState({ contextAction: this.contextSuggestion() });
        },
        onGuide: () => {
          this.multiplayer?.network.cancelTravel();
          this.travelPermit = null;
          useFlightStore.setState({ pauseMenuOpen: false });
          this.resumePending = true;
          if (!this.exploration.isSuspended) this.resumeFlight();
          this.publishPlanetary();
        },
        steeringRate: () => this.controller.steeringRate,
        brakingScale: () => this.controller.brakingScale,
        travelMaxSpeed: () => this.controller.travelMaxSpeed,
        isCockpit: () => useFlightStore.getState().cameraMode === 'cockpit',
        onPause: this.suspendFlight,
        onTargetChange: () => {
          this.pin = null;
          this.trackedShip = null;
          useFlightStore.setState({ planetBraking: null });
          if (!this.disengageAutopilot()) this.cancelPadApproach();
        },
        onMapChange: (open) => {
          if (open) this.visit?.dismiss(true);
          this.syncPilotKeys(open);
          if (!open) return this.resumeFlight();
          this.releaseManualControls();
          useFlightStore.setState({ contextFeedback: null, instrumentPage: null });
        },
        onDepart: (direction, launchDirection, start, horizon) => {
          this.selectInstrumentPage(null);
          this.clearCollisionForecast();
          usePlanetaryStore.setState({ display: spaceDisplay });
          this.resumePending = true;
          if (useExplorationStore.getState().overlay)
            useFlightStore.setState({ pauseMenuOpen: false });
          this.unlockFlightAudio();
          this.combat.depart();
          this.crossing = crossingCamera(
            this.storyMission,
            this.fleet.story?.active,
            this.exploration.world.definition.id,
            this.exploration.jump.destinationId,
          );
          const destination = this.realm.systems.find(
            (system) => system.id === this.exploration.jump.destinationId,
          );
          const course = destination
            ? galaxyChartRoute(this.exploration.world.definition, destination, this.realm.systems)
            : null;
          const motion = this.controller.snapshot();
          Object.assign(this.departureEngine, this.engineSoundInput, {
            throttle: motion.throttle,
            requestedThrottle:
              motion.flightMode === 'travel' ? motion.selectedThrottle : motion.throttle,
          });
          const alignment = planAlignment(
            this.exploration.world,
            start,
            this.orientation,
            new LogicalVector().fromArray(motion.velocity),
            launchDirection,
            horizon,
            this.exploration.jump.turnSeconds,
          );
          this.journey.begin(
            start,
            this.orientation,
            direction,
            launchDirection,
            course,
            alignment,
            motion.angularVelocity,
            this.controller.travelMaxSpeed,
          );
        },
        onCommit: (system, pose) => {
          const snapshot = this.multiplayer?.network.latest;
          if (this.multiplayer?.enabled && snapshot)
            this.exploration.synchronizeTime(snapshot.time);
          this.fleet.checkpoint(
            (state) => visit(state.career, system.definition.id),
            0,
            system.definition.id,
          );
          const arrival = snapshot?.ships.find((ship) => ship.id === snapshot.playerId);
          if (this.multiplayer?.enabled && arrival)
            this.journey.setArrival(arrival.flight.position, arrival.flight.orientation);
          else this.journey.setArrival(pose.position.toArray(), pose.orientation.toArray());
          this.journey.sample(this.exploration.jump, this.position, this.orientation);
          this.controller.relocate(this.position, this.orientation);
          this.snapPose(false);
          useFlightStore.getState().publishTelemetry(this.controller.getTelemetry());
        },
        onRestore: (contactId) => {
          this.crossing = undefined;
          this.combat.setWorld(this.exploration.world);
          this.journey.finish(this.position, this.orientation);
          this.controller.relocate(
            this.position,
            this.orientation,
            this.controller.travelMaxSpeed,
            'travel',
          );
          this.travelPermit = null;
          // If the socket dropped during EXITING, the first fresh snapshot completes the handoff.
          const snapshot = this.multiplayer.enabled && this.multiplayer.network.latest;
          if (this.networkArrival && contactId) this.networkArrival.contactId = contactId;
          if (snapshot) this.restoreNetworkPilot(snapshot, false);
          else {
            this.snapPose(false);
            if (
              !this.multiplayer.enabled &&
              contactId &&
              this.exploration.navigationLock === contactId
            )
              this.engageAutopilot({ kind: 'contact', id: contactId });
          }
          useFlightStore.getState().publishTelemetry(this.controller.getTelemetry());
          this.resumeFlight();
        },
        onError: (message) => {
          this.crossing = undefined;
          this.networkArrival = null;
          if (this.multiplayer?.enabled) {
            this.multiplayer.network.cancelTravel();
            const snapshot = this.multiplayer.network.latest;
            if (snapshot && snapshot.systemId !== this.exploration.world.definition.id) {
              const definition = this.realm.systems.find(
                (system) => system.id === snapshot.systemId,
              );
              if (definition)
                this.exploration.adoptWorld(
                  new SystemRuntime(definition, snapshot.time),
                  snapshot.time,
                );
            }
            this.travelPermit = null;
          }
          this.combat.setWorld(this.exploration.world);
          if (this.journey.active) {
            this.journey.cancel();
            this.controller.relocate(this.position, this.orientation);
            this.snapPose(false);
            useFlightStore.getState().publishTelemetry(this.controller.getTelemetry());
          }
          if (this.multiplayer?.enabled) {
            this.multiplayer.restoreArrival();
            this.snapPose();
          }
          this.resumeFlight();
          useFlightStore.getState().setNotice(message);
        },
      },
      undefined,
      realm,
      initialSystem,
      scenarioTime,
    );
    this.presentation = new RenderWorld(this.exploration.world);
    if (import.meta.env.DEV && characterLab && local && scenario?.id !== 'flight-baseline') {
      const loc = scenario?.location;
      const berth =
        (realm.metadata.id === 'structure-lab' ||
          stationStarts.some((v) => v.id === scenario?.id)) &&
        loc?.kind === 'berth' &&
        loc.port &&
        walkingBerth(loc.station, loc.port, this.exploration.world.definition);
      this.visit = new HangarVisit(
        local,
        saved,
        scenario,
        this.exploration.world.definition.bodies.find((b) => b.id === 'pelagos'),
        berth
          ? { location: berth, world: this.exploration.world, saved: null, suit: 'expedition' }
          : undefined,
        this.interactionLog,
      );
    }
    this.multiplayer = new MultiplayerSession(
      this.controller,
      this.combat,
      () => this.exploration.jump.busy,
      (snapshot) => this.restoreNetworkPilot(snapshot, true),
      realm.metadata.id,
      realm.startSystemId,
    );
    this.exploration.canDepart = () =>
      this.controller.flightLocked ||
      this.controller.surface.phase !== 'flying' ||
      (this.combat.simulation.stations?.state('player').phase ?? 'none') !== 'none'
        ? 'Take off before engaging hyperdrive.'
        : null;
    this.multiplayer.network.onFleet = (reply) => {
      const before = this.fleet.getSnapshot().profile?.activeId;
      this.fleet.receive(reply);
      if (before && before !== reply.profile.activeId) {
        this.cabin = new ShuttleControls();
        this.syncPilotKeys();
        this.resetVersion++;
      }
      if (reply.message && reply.requestId) useFlightStore.getState().setNotice(reply.message);
      if (reply.ok === false) this.awaitingRespawn = false;
    };
    this.multiplayer.network.onFleetError = (message) => {
      this.awaitingRespawn = false;
      this.fleet.reject(message);
    };
    this.multiplayer.network.onTravelExpired = () =>
      this.exploration.cancelJump('Travel permit expired. Holding safely in the current system.');
    this.exploration.prepareNetworkDestination = async (_id, signal) => {
      if (!this.multiplayer.enabled || !this.travelPermit) return;
      await new Promise<void>((resolve, reject) => {
        const poll = () => {
          if (signal.aborted) {
            reject(new Error('Journey cancelled.'));
            return;
          }
          if (this.exploration.jump.phase === 'HYPERSPACE') {
            resolve();
            return;
          }
          setTimeout(poll, 30);
        };
        poll();
      });
      signal.throwIfAborted();
      await this.multiplayer.network.transfer(this.travelPermit);
      if (!signal.aborted && this.multiplayer.network.latest)
        this.networkArrival = { playerId: this.multiplayer.network.latest.playerId };
      if (signal.aborted && this.multiplayer.enabled) {
        const snapshot = this.multiplayer.network.latest;
        const definition = this.realm.systems.find((system) => system.id === snapshot?.systemId);
        if (snapshot && definition)
          this.exploration.adoptWorld(new SystemRuntime(definition, snapshot.time), snapshot.time);
        this.multiplayer.restoreArrival();
        this.snapPose();
      }
    };
    this.arrive(this.exploration.world);
    this.combat.reset(this.exploration.world);
    this.restoreOfflineFleet(true);
    this.publishPlanetary();
    this.exploration.syncPose(this.position, this.orientation);
  }

  private restoreNetworkPilot(snapshot: WorldSnapshot, resetCamera: boolean) {
    if (this.visit?.shared) {
      this.visit.dismiss(true);
      this.visit.listen(false);
      this.visit = undefined;
      this.syncPilotKeys();
    }
    const pending = this.networkArrival;
    this.networkArrival = null;
    const own = snapshot.ships.find((ship) => ship.id === snapshot.playerId);
    const resuming =
      own?.transferring &&
      pending?.playerId === snapshot.playerId &&
      snapshot.systemId === this.exploration.world.definition.id;
    if (resuming) this.exploration.synchronizeTime(snapshot.time);
    else {
      const definition = this.realm.systems.find((system) => system.id === snapshot.systemId);
      if (definition) {
        this.exploration.adoptWorld(new SystemRuntime(definition, snapshot.time), snapshot.time);
        this.combat.setWorld(this.exploration.world);
      }
    }
    if (own) {
      if (own.transferring) this.multiplayer.restoreArrival();
      else this.controller.restore(own.flight);
    }
    this.snapPose(resetCamera);
    if (resuming && pending.contactId && this.exploration.navigationLock === pending.contactId)
      this.engageAutopilot({ kind: 'contact', id: pending.contactId });
  }

  // Only allocate the room and acquire character assets for a supported solo lease.
  private syncOfflineVisit(restore = false, restoredField?: BankWalk) {
    if (!this.fleet.offlineLook || this.visit?.access.away) return;
    const profile = this.fleet.getSnapshot().profile;
    const { player, stations } = this.combat.simulation;
    const { surface, flightLocked } = player.controller;
    if (
      !profile ||
      !stations ||
      surface.phase !== 'landed' ||
      player.health.destroyed ||
      activeShip(profile).status !== 'deployed' ||
      player.config.fit?.model !== activeShip(profile).model
    ) {
      this.visit = undefined;
      return;
    }
    const saved = restore ? this.fleet.parked : null;
    const lease = stations.leases.get(player.id);
    const world = stations.world;
    if (!lease && !flightLocked && surface.anchor && surface.orientation) {
      const body = world.definition.bodies.find((b) => b.id === surface.bodyId);
      if (
        body &&
        this.visit?.field?.body === body &&
        this.visit.field.matches(surface) &&
        this.visit.access.shipId === profile.activeId
      )
        return;
      const frame = body && landingFrame(body, surface.anchor, surface.orientation);
      if (body && frame) {
        const field =
          restoredField ??
          new BankWalk(body, frame, world, undefined, boardingLayouts[activeShip(profile).model]);
        this.visit = new HangarVisit(
          profile,
          null,
          undefined,
          undefined,
          {
            field,
            saved,
            suit: this.fleet.surfaceSuit,
            loadout: this.fleet.loadout,
          },
          this.interactionLog,
        );
        return;
      }
    }
    const location =
      lease && !lease.approach && walkingBerth(lease.stationId, lease.portId, world.definition);
    const berth = lease && !lease.approach ? `${lease.stationId}/${lease.portId}` : null;
    if (
      !flightLocked ||
      !berth ||
      !location ||
      world.definition.id !== location.site.system ||
      stations.occupancy.get(berth) !== player.id
    ) {
      this.visit = undefined;
      return;
    }
    if (this.visit?.deck.id === berth && this.visit.access.shipId === profile.activeId) return;
    this.visit = new HangarVisit(
      profile,
      null,
      restore && this.developerTools && this.scenario?.walkingStart ? this.scenario : undefined,
      undefined,
      {
        location,
        saved,
        world,
        loadout: this.fleet.loadout,
        suit: this.fleet.surfaceSuit,
      },
      this.interactionLog,
      this.storyMissions.length
        ? {
            rehearsal:
              this.fleet.labCast === 'relay' || this.fleet.labCast === 'recorder'
                ? 'socket'
                : this.fleet.labCast,
            start: restore && (!this.fleet.restored || !!this.direction?.owns),
          }
        : undefined,
    );
    const boards = this.visit.access.encounter?.boards;
    if (boards?.length) {
      for (const saved of this.rangeBoards ?? []) {
        const b = boards.find((item) => item.section.id === saved.section.id);
        if (b && saved.phase === 'Complete') Object.assign(b, saved);
      }
      this.rangeBoards = boards;
    }
  }

  private restoreOfflineFleet(setup = false) {
    const { profile, online } = this.fleet.getSnapshot();
    if (!profile || online) return;
    const player = this.combat.simulation.player;
    applyOwnedShip(player, profile, true, this.fleet.storyTonnes);
    const site = activeShip(profile).site;
    const berth =
      this.developerTools &&
      (this.realm.metadata.id === GROUND_COMBAT_ID ||
        this.realm.metadata.id === CHARACTER_LAB_ID ||
        this.realm.metadata.id === 'structure-lab' ||
        !!this.storyMission) &&
      this.scenario?.location.kind === 'berth' &&
      this.scenario.location.station === site?.stationId
        ? this.scenario.location.port
        : (this.fleet.parked?.port ?? undefined);
    if (
      site?.systemId === this.exploration.world.definition.id &&
      this.combat.simulation.stations?.restorePadLanding(player.id, site.stationId, berth)
    )
      this.snapPose();
    const world = this.exploration.world;
    const saved = this.fleet.parked;
    let field: BankWalk | undefined;
    if (setup && this.visit?.field && !this.visit.offline) field = this.visit.field;
    if (
      setup &&
      saved?.version === 2 &&
      this.fleet.offlineLook &&
      !site &&
      saved.shipId === profile.activeId &&
      saved.system === world.definition.id
    ) {
      const body = world.definition.bodies.find((b) => b.id === saved.body);
      const frame = body && landingFrame(body, saved.direction, saved.orientation);
      if (body && frame)
        field = new BankWalk(
          body,
          frame,
          world,
          undefined,
          boardingLayouts[activeShip(profile).model],
        );
    }
    if (field?.place(world, this.combat.simulation)) {
      player.sync();
      player.previous.copy(player.position);
      player.previousOrientation.copy(player.orientation);
      this.snapPose();
    } else if (setup && saved?.version === 2) {
      this.fleet.parked = null;
      useFlightStore
        .getState()
        .setNotice('Landing site unavailable. Returned to a safe flight start.');
    }
    this.syncOfflineVisit(true, field);
    this.visit?.restore(this.combat.simulation, profile);
    if (this.visit?.message && !this.visit.access.away)
      useFlightStore.getState().setNotice(this.visit.message);
    this.maneuverForecast = new ManeuverForecast(this.controller);
  }

  private checkpointFleet({ reward = 0, repairHull = false } = {}) {
    const { profile, online } = this.fleet.getSnapshot();
    if (!profile || online) return;
    const player = this.combat.simulation.player;
    this.syncOfflineVisit();
    this.fleet.checkpoint((state) => {
      const ship = checkpointShip(state, player, this.fleetContext.dock?.site ?? null);
      // Record wear from the last hit before restoring the hull.
      if (repairHull && ship?.status === 'deployed') ship.hull = 1;
      if (this.fleet.offlineLook) {
        this.fleet.parked = this.visit?.endpoint(this.combat.simulation, state) ?? null;
        if (this.visit?.outdoors?.conditions)
          this.fleet.surfaceSuit = this.visit.outdoors.pilot.suit;
      }
      battleCredit(state, reward, player.battleResult, this.fleetContext.systemId);
    }, reward);
    player.battleResult = undefined;
    const updated = this.fleet.getSnapshot().profile;
    const prior = player.config.fit?.condition;
    if (this.visit?.offline) this.visit.saving = this.fleet.storageAvailable;
    if (updated) this.visit?.checkpoint(this.combat.simulation, updated);
    if (updated && prior) {
      const fitted = activeShip(updated);
      const worn = (['engine', 'shield', 'weapon'] as const).some(
        (slot, index) =>
          updated.equipment.find((item) => item.id === fitted.slots[slot])?.condition !==
          prior[index],
      );
      if (
        worn ||
        player.config.fit?.cargo !== fitFor(updated, fitted, this.fleet.storyTonnes).cargo
      ) {
        applyOwnedShip(player, updated, false, this.fleet.storyTonnes);
        this.maneuverForecast = new ManeuverForecast(this.controller);
      }
    }
  }

  get transmitterReady() {
    return (
      this.pilotActive &&
      !this.exploration.jump.busy &&
      !this.autopilotActive &&
      !this.visit?.access.away &&
      this.controller.surface.phase === 'flying' &&
      !this.controller.flightLocked &&
      this.combat.simulation.stations?.state('player').phase === 'none'
    );
  }
  beginConversation(m: Mission, focus?: InteractionFocus) {
    if (
      this.conversation ||
      !this.storyMissions.includes(m) ||
      !m.dialogue ||
      (focus ? !this.activeFocus(focus) : !this.transmitterReady)
    )
      return false;
    this.missionRadio.stop(true);
    this.releaseManualControls();
    this.conversation = { beat: m.beat, focus, paused: false };
    this.syncPilotKeys();
    return true;
  }
  playConversation(line: Line) {
    const focus = this.conversation?.focus;
    if (!this.conversation || (focus && !this.activeFocus(focus))) return null;
    this.speak(
      line.speaker,
      line,
      [],
      focus?.target.verb === 'talk' ? voiceRoom(this.visit?.station, focus.target) : 'radio',
    );
    return this.speech.current;
  }
  pauseConversation(paused: boolean) {
    if (!this.conversation) return;
    this.conversation.paused = paused;
    this.speech.setPaused(paused || this.background);
  }
  endConversation() {
    if (!this.conversation) return;
    this.conversation = null;
    this.speech.stop();
    this.speech.setPaused(false);
    this.syncPilotKeys();
  }

  storyAction(
    request: StoryRequest & { action: Exclude<Action, { kind: 'drive' }> },
    focus?: InteractionFocus,
  ) {
    if (
      request.action.kind !== 'accept' &&
      request.action.kind !== 'abandon' &&
      request.action.kind !== 'choose' &&
      request.action.kind !== 'dialogue'
    )
      return false;
    const mission = this.storyMissions.find((m) => m.beat === request.beat);
    if (!mission) return false;
    const speaking = request.action.kind === 'dialogue';
    if (
      speaking &&
      (this.conversation?.beat !== mission.beat ||
        this.conversation.focus !== focus ||
        this.conversation.paused ||
        (!focus && !this.transmitterReady))
    )
      return false;
    if (request.action.kind === 'accept' && mission.entry?.kind === 'activity')
      return this.commitStory(request);
    if (request.action.kind === 'accept' || (speaking && !this.fleet.story?.active)) {
      if (!this.atStorySite(mission.site) || this.chapterBlocker(mission)) return false;
      if (mission.entry?.kind === 'contact') {
        const actor = mission.entry.actor;
        if (
          focus?.target.verb !== 'talk' ||
          focus.target.id !== actor ||
          this.visit?.crew[actor] !== 'ready' ||
          this.visit.access.mode !== 'walking' ||
          !this.activeFocus(focus)
        )
          return false;
        const accepted = this.commitStory(request, actor);
        if (accepted && this.fleet.story?.active && this.visit) {
          this.dismissInteraction(focus);
          this.guideTo(this.visit, 'ship');
        }
        return accepted;
      }
      if (this.visit?.access.away) return false;
    }
    return this.commitStory(request);
  }

  private commitStory(request: StoryRequest, actor?: NonNullable<Lead['face']>) {
    if (
      !this.storyMission ||
      !this.developerTools ||
      this.realm.metadata.id !== STORY_LAB_ID ||
      (!this.pilotActive &&
        !(request.action.kind === 'abandon' && useFlightStore.getState().pauseMenuOpen)) ||
      this.multiplayer.enabled ||
      this.exploration.jump.busy
    )
      return false;
    const player = this.combat.simulation.player;
    if (player.health.destroyed || player.transferring) return false;
    this.checkpointFleet();
    const profile = this.fleet.getSnapshot().profile;
    if (!profile) return false;
    const station = this.combat.simulation.stations?.state(player.id);
    const ok = this.fleet.storyCommand(request, {
      actor,
      activityDistance:
        request.action.kind === 'accept' ? this.activities.distanceFor(request.beat) : undefined,
      terminal: !!this.conversation && !this.conversation.focus && this.transmitterReady,
      system: this.exploration.world.definition.id,
      ship: profile.activeId,
      dock: this.fleetContext.dock,
      port: station?.phase === 'landed' ? station.portId : null,
      flying:
        this.controller.surface.phase === 'flying' &&
        !this.controller.flightLocked &&
        station?.phase === 'none',
    });
    const updated = this.fleet.getSnapshot().profile;
    if (ok && updated) {
      this.activities.clear();
      if (
        request.action.kind === 'accept' ||
        request.action.kind === 'abandon' ||
        (actor && this.fleet.story?.active)
      )
        this.pin = null;
      if (!this.fleet.story?.active) this.missionRadio.stop(true);
      if (request.action.kind === 'dialogue' && this.fleet.story?.pending) return true;
      applyOwnedShip(player, updated, false, this.fleet.storyTonnes);
      this.maneuverForecast = new ManeuverForecast(this.controller);
    }
    return ok;
  }

  private observeDrive() {
    const m = this.storyMission;
    const story = this.fleet.story;
    const active = story?.active;
    const profile = this.fleet.getSnapshot().profile;
    if (
      !m ||
      !profile ||
      !active ||
      !this.pilotActive ||
      this.controller.flightLocked ||
      this.exploration.world.definition.id !== active.site.system
    )
      return;
    if (m.entry?.kind === 'activity' && !this.transmitterReady) return;
    const step = objectiveAt(m, story, active.step);
    if (
      step?.kind !== 'drive' ||
      this.controller.enginePower < step.throttle ||
      this.controller.speed < step.speed ||
      this.combat.simulation.stations?.state('player').phase !== 'none'
    )
      return;
    const advanced = this.commitStory({
      beat: m.beat,
      revision: profile.revision,
      attempt: active.attempt,
      step: step.id,
      action: {
        kind: 'drive',
        speed: this.controller.speed,
        throttle: this.controller.enginePower,
      },
    });
    if (
      advanced &&
      m.dialogue &&
      m.card.steps.some((s) => s.id === this.fleet.story?.active?.step && s.kind === 'choose')
    ) {
      if (this.radioView) this.endSpeech(true);
      for (const id of m.dialogue.hail)
        this.missionRadio.enqueue(
          active.attempt,
          personalize(dialogue.radio(id), profile.career.name),
        );
    }
  }

  fleetCommand = (command: FleetCommand) => {
    if (this.exploration.jump.busy || this.visit?.access.away) return false;
    this.checkpointFleet();
    return this.commitFleetCommand(command);
  };

  private commitFleetCommand(command: FleetCommand) {
    const before = this.fleet.getSnapshot().profile;
    if (!before) return false;
    const accepted = this.fleet.command(command, this.fleetContext, (request) =>
      this.multiplayer.network.action({ kind: 'fleet', request }),
    );
    const current = this.fleet.getSnapshot();
    if (current.message) useFlightStore.getState().setNotice(current.message);
    if (!accepted || !current.profile) return current.pending;
    if (current.profile.career.contract) this.activities.clear();
    applyOwnedShip(this.combat.simulation.player, current.profile, true, this.fleet.storyTonnes);
    this.syncOfflineVisit();
    if (this.visit) {
      if (this.visit.access.shipId !== current.profile.activeId)
        this.visit.recover(current.profile, '');
      this.visit.checkpoint(this.combat.simulation, current.profile);
    }
    if (before.activeId !== current.profile.activeId || command.kind === 'recover') {
      this.combat.simulation.player.heat = 0;
      this.combat.simulation.player.cooldown = 0;
      this.snapPose();
    }
    this.maneuverForecast = new ManeuverForecast(this.controller);
    this.combat.publish();
    this.publishPlanetary();
    return true;
  }

  launchFleet = (count: number) => {
    if (this.visit?.access.away) return false;
    if (
      this.exploration.jump.busy ||
      !this.realm.metadata.combat ||
      !this.fleet.getSnapshot().profile
    )
      return false;
    if (this.multiplayer.enabled) return this.multiplayer.network.action({ kind: 'sortie', count });
    const sim = this.combat.simulation;
    if (!sim.fleet.start(sim, sim.player, count)) return false;
    this.combat.encounter.clear();
    return true;
  };
  refreshFleet = () =>
    this.multiplayer.enabled && this.multiplayer.network.action({ kind: 'fleet-view' });

  get developerTools() {
    return import.meta.env.DEV && this.realm.metadata.category === 'TEST';
  }

  failNextLabJump() {
    return (
      this.developerTools &&
      !this.multiplayer.enabled &&
      useMultiplayerStore.getState().status !== 'connecting' &&
      this.exploration.failNextLabPreparation()
    );
  }

  setInspection(angle: number | null, distance = 55, fov: number = GAME_CONFIG.camera.chaseFov) {
    if (!this.developerTools || !this.scenario?.inspection || this.multiplayer.network.connected)
      return;
    this.inspection =
      angle === null ||
      !Number.isFinite(angle) ||
      !Number.isFinite(distance) ||
      !Number.isFinite(fov)
        ? null
        : {
            angle: (Math.max(-180, Math.min(180, angle)) * Math.PI) / 180,
            distance: Math.max(18, Math.min(650, distance)),
            fov: Math.max(30, Math.min(90, fov)),
          };
    useSceneStore.setState({ labInspection: this.inspection !== null });
    this.resetVersion++;
  }

  startLabEncounter(count: number, practice = false) {
    return this.startEncounter(practice, count);
  }

  setLabFlightFov(fov: number | null) {
    if (!this.developerTools || this.multiplayer.network.connected) return;
    if (fov === null || (Number.isFinite(fov) && fov >= 30 && fov <= 92)) this.labFlightFov = fov;
  }

  startBenchmarkFlight() {
    if (!this.developerTools || this.exploration.jump.busy) return;
    useFlightStore.setState({ pauseMenuOpen: false });
    this.resumePending = true;
    this.resumeFlight();
  }

  private arrive(system: SystemRuntime, useScenario = true) {
    const start =
      useScenario && this.developerTools && this.scenario?.systemId === system.definition.id
        ? this.scenario.location
        : null;
    const setup = start && scenarioPose(system, start);
    const arrival = setup || system.arrival();
    this.currentPosition.fromArray(arrival.position);
    this.currentOrientation.fromArray(arrival.orientation);
    const speed = setup ? this.scenario?.continuousStart : undefined;
    const initialSpeed =
      speed === 'max'
        ? this.controller.travelMaxSpeed
        : speed === undefined
          ? undefined
          : Math.min(speed, this.controller.travelMaxSpeed);
    this.controller.relocate(this.currentPosition, this.currentOrientation, initialSpeed);
    if (setup && this.scenario?.initialTarget)
      this.exploration.selectTarget(this.scenario.initialTarget);
    this.labHold = undefined;
    if (setup && initialSpeed === undefined) {
      const velocity = new Vector3().fromArray(setup.velocity);
      this.controller.resolveMotion(this.currentPosition, velocity);
      // Match the moving port for a repeatable inspection. Fly through
      // ordinary Sublight guidance so collisions and pilot input still apply.
      if (import.meta.env.DEV && this.scenario?.id.startsWith('rime-survey-approach'))
        this.labHold = { ...createFlightInput(), guidedVelocity: velocity };
    }
    this.snapPose();
  }

  private snapPose(resetCamera = true) {
    this.presentation.reset(this.exploration.world);
    this.controller.copyTransform(this.currentPosition, this.currentOrientation);
    this.previousPosition.copy(this.currentPosition);
    this.previousOrientation.copy(this.currentOrientation);
    this.position.copy(this.currentPosition);
    this.orientation.copy(this.currentOrientation);
    this.updateOrigin();
    this.loop.reset();
    this.input = createFlightInput();
    this.telemetryElapsed = 0;
    this.alertAudio.stop();
    this.comms.stop();
    this.clearCollisionForecast();
    this.proximity.reset();
    if (resetCamera) this.resetVersion += 1;
    this.publishPlanetary();
  }

  attach(target: HTMLElement) {
    this.manager?.dispose();
    this.engineAudio.prepare();
    this.combat.audio.prepare();
    this.exploration.mount(this.position, this.orientation);
    this.combat.setWorld(this.exploration.world);
    this.restoreOfflineFleet();
    const store = useFlightStore.getState();
    store.publishTelemetry(this.controller.getTelemetry());
    // Planetary forces can leave a tiny residual velocity at a commanded stop.
    const atRest = () => this.controller.speed < 0.1;
    const manager = new FlightInputManager(target, {
      onActiveChange: (active) => {
        // A temporary focus pause preserves the route, including an automatic approach.
        if (!active && !this.pauseForFocus) this.clearFlightControls();
        this.loop.reset();
        this.presentation.beginStep(this.exploration.world.time);
        this.controller.copyTransform(this.currentPosition, this.currentOrientation);
        this.previousPosition.copy(this.currentPosition);
        this.previousOrientation.copy(this.currentOrientation);
        useFlightStore.getState().setFlightActive(active);
        this.syncPilotKeys();
      },
      onCamera: store.toggleCamera,
      canReverse: () => atRest() || this.controller.throttleSetting < 0,
      canContinueThrottle: (action) =>
        !this.stationReadout.approach?.manual &&
        !this.controller.flightLocked &&
        !this.autopilotRequest?.hold &&
        this.controller.fuelFraction > 0 &&
        (action === 'accelerate'
          ? this.controller.speed < this.controller.travelMaxSpeed - 1e-6
          : !atRest()),
      onWeapon: (slot) => this.combat.selectWeapon(slot),
      onStop: () => !this.stationReadout.approach?.manual && this.setAutopilotHold(true),
      onResume: () => this.setAutopilotHold(false),
      onManualSteering: () => this.manualAutopilotOverride(),
    });
    this.manager = manager;
    this.syncPilotKeys();
    this.windowBlurred = !document.hasFocus();
    this.onVisibility();
    // Use the realm selection gesture to decode during loading. Skip a discarded
    // Strict Mode mount and keep the normal input retry for blocked autoplay.
    if (navigator.userActivation?.hasBeenActive) {
      queueMicrotask(() => {
        if (this.manager === manager && !this.background && useFlightStore.getState().engineSound)
          this.engineAudio.unlock();
      });
    }
    window.addEventListener('keydown', this.onNavigationKey);
    window.addEventListener('keyup', this.releaseCabinKey);
    window.addEventListener('click', this.unlockFlightAudio);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('focus', this.onFocus);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.flushFleet);
    this.resumeFlight();
    return () => {
      if (this.manager !== manager) {
        manager.dispose();
        return;
      }
      window.removeEventListener('keydown', this.onNavigationKey);
      window.removeEventListener('keyup', this.releaseCabinKey);
      window.removeEventListener('click', this.unlockFlightAudio);
      window.removeEventListener('blur', this.onBlur);
      window.removeEventListener('focus', this.onFocus);
      document.removeEventListener('visibilitychange', this.onVisibility);
      window.removeEventListener('pagehide', this.flushFleet);
      this.flushFleet();
      this.direction?.reset();
      this.endSpeech(true);
      this.visit?.dismiss(true);
      this.visit?.listen(false);
      this.resumePending = false;
      this.windowBlurred = false;
      this.background = false;
      this.exploration.audio.muted = false;
      this.clearDestruction();
      manager.dispose();
      this.multiplayer.disconnect();
      this.fleet.disconnect();
      this.exploration.dispose();
      this.engineAudio.dispose();
      this.combat.dispose();
      this.alertAudio.dispose();
      this.activities.clear();
      this.comms.dispose();
      this.missionRadio.stop(true);
      this.speech.dispose();
      this.audioMix.dispose();
      useFlightStore.getState().setRendererReady(false);
      if (this.manager === manager) this.manager = null;
    };
  }

  private flushFleet = () => this.checkpointFleet();

  private syncPilotKeys(map = !!useExplorationStore.getState().overlay) {
    const blocked = this.background || map || !!this.conversation || !!this.direction?.owns;
    // Only the dedicated departure scene hands the lab keyboard to the ship.
    const inspecting =
      import.meta.env.DEV &&
      this.realm.metadata.id === 'structure-lab' &&
      !this.scenario?.structureFlight;
    if (blocked) this.cabin.clear();
    this.manager?.setKeyboardBlocked(
      inspecting || blocked || !!this.visit?.access.away || this.cabinActive,
    );
    this.visit?.listen(
      !!this.manager &&
        !blocked &&
        useFlightStore.getState().phase === 'flying' &&
        this.visit.access.mode === 'walking' &&
        !this.visit.focus,
    );
  }

  private syncSharedVisit(delta: number) {
    const snapshot = this.multiplayer.network.latest;
    const state = snapshot?.ships.find((s) => s.id === snapshot.playerId)?.walk;
    const sim = this.combat.simulation;
    let visit = this.visit;
    if (
      visit?.shared &&
      (!state ||
        !snapshot ||
        visit.access.shipId !== snapshot.playerId ||
        !sameSite(visit.shared, sim, sim.player))
    ) {
      visit.dismiss(true);
      visit.listen(false);
      this.visit = visit = undefined;
      this.resetVersion++;
      this.syncPilotKeys();
    }
    if (!state || !snapshot) return;
    if (!visit) {
      const shared = walkSite(sim, sim.player);
      if (!shared) return;
      this.visit = visit = new HangarVisit(
        { activeId: snapshot.playerId, shared },
        null,
        undefined,
        undefined,
        undefined,
        this.interactionLog,
      );
    }
    const hadFocus = !!visit.focus;
    const before = visit.access.mode;
    visit.present(state, snapshot.time, Math.min(delta, 0.1));
    if (hadFocus && !visit.focus) this.syncPilotKeys();
    if (before !== state.mode) {
      if (!visit.access.away) this.resetVersion++;
      this.clearFlightControls();
      this.syncPilotKeys();
    }
  }

  get boardingBlocker() {
    const visit = this.visit;
    if (
      !visit ||
      (!this.developerTools && !visit.offline && !visit.shared) ||
      (visit.shared ? !this.multiplayer.network.active : this.multiplayer.enabled) ||
      this.exploration.jump.busy ||
      this.exploration.awaitingJumpClearance ||
      this.fleet.getSnapshot().pending
    )
      return 'Access unavailable during transfer.';
    if (visit.exitBlocked) return 'Exit needs clear, dry, level ground. Reposition the ship.';
    return visit.shared
      ? ''
      : visit.unavailable(this.combat.simulation, this.fleet.getSnapshot().profile);
  }

  private get pilotActive() {
    const { rendererReady, phase, pauseMenuOpen } = useFlightStore.getState();
    return (
      !this.background &&
      rendererReady &&
      phase === 'flying' &&
      !pauseMenuOpen &&
      !useExplorationStore.getState().overlay
    );
  }

  private get radioShipId() {
    return this.multiplayer.enabled
      ? this.multiplayer.network.latest?.playerId
      : (this.fleet.getSnapshot().profile?.activeId ?? this.combat.simulation.player.id);
  }

  get canUseRadio() {
    const { player } = this.combat.simulation;
    return (
      this.pilotActive &&
      !this.exploration.jump.busy &&
      !this.exploration.awaitingJumpClearance &&
      !player.health.destroyed &&
      !player.transferring &&
      !this.visit?.focus &&
      !this.visit?.access.traversing &&
      (!this.multiplayer.enabled || this.multiplayer.network.active)
    );
  }

  private get radioBerth() {
    const { player, stations } = this.combat.simulation;
    const lease = stations?.leases.get(player.id);
    if (!lease || lease.approach) return null;
    const id = `${lease.stationId}/${lease.portId}`;
    return stations?.occupancy.get(id) === player.id ? id : null;
  }

  private radioConnected(view: RadioView) {
    return (
      this.canUseRadio &&
      view.location.systemId === this.exploration.world.definition.id &&
      view.location.shipId === this.radioShipId &&
      view.location.berth === this.radioBerth &&
      view.location.multiplayer === this.multiplayer.enabled
    );
  }

  private endSpeech(cancelled: boolean) {
    if (this.conversation || this.direction?.directing) return;
    this.missionRadio.stop();
    this.speech.stop();
    this.crewRadio.close(cancelled);
  }

  private speak(
    speaker: Face,
    line: SpokenLine,
    replies: readonly SpokenLine[],
    space: VoiceSpace,
  ) {
    const { speechEnabled, speechVolume } = useFlightStore.getState();
    const volume = speechEnabled && !this.background ? speechVolume : 0;
    if (volume > 0) this.unlockFlightAudio();
    this.speech.play(speaker, line, volume, space, replies);
  }

  toggleRadio = () => {
    if (this.radioView) {
      this.endSpeech(!this.radioConnected(this.radioView));
      return true;
    }
    const shipId = this.radioShipId;
    if (this.conversation || this.missionRadio.active || !shipId || !this.canUseRadio) return false;
    this.selectInstrumentPage(null);
    return this.crewRadio.open({
      systemId: this.exploration.world.definition.id,
      berth: this.radioBerth,
      shipId,
      multiplayer: this.multiplayer.enabled,
    });
  };

  revealRadio = (view: RadioView) => this.radioConnected(view) && this.crewRadio.reveal(view);

  radioOption = (view: RadioView, slot: number) => {
    if (this.radioView !== view) return false;
    if (!this.radioConnected(view)) {
      this.endSpeech(true);
      return false;
    }
    if (!this.crewRadio.choose(view, slot)) return false;
    const call = this.crewRadio.current?.call;
    if (call) this.speak(call.contact.speaker, call.line, call.contact.replies, 'radio');
    else this.speech.stop();
    return true;
  };

  dismissInteraction = (focus = this.visit?.focus) => {
    if (!focus || this.visit?.focus !== focus) return;
    this.speech.stop();
    this.visit.dismiss();
    this.syncPilotKeys();
  };

  interact = (target: VisitTarget) => {
    const offer = this.visit?.resolve();
    return offer?.target === target && this.activate(offer);
  };

  activate = (offer: InteractionOffer) => {
    const visit = this.visit;
    if (
      !visit ||
      visit.focus ||
      !this.pilotActive ||
      this.boardingBlocker ||
      visit.rig !== 'ready' ||
      visit.offer !== offer ||
      offer.available !== 'ready'
    )
      return false;
    const { target } = offer;
    if (target.verb === 'open') return visit.consume(offer) && this.transfer(visit, 'door');
    const opened = visit.open(offer);
    if (opened) {
      if (target.id === 'clinic') {
        if (visit.shared) this.multiplayer.network.action({ kind: 'pilot', op: 'refill' });
        else if (visit.access.refill()) this.checkpointFleet();
      }
      this.endSpeech(true);
      if (visit.focus) this.replayCrew(visit.focus);
      if (target.verb === 'talk' && this.storyMissions.length) {
        const lead = this.storyContacts(target.id).find(
          (c) => c.face === target.id && this.atStorySite(c.site),
        );
        if (lead) this.fleet.rememberSignal(lead.beat);
      }
    }
    return opened;
  };

  private activeFocus(focus: InteractionFocus) {
    const visit = this.visit;
    if (!visit || visit.focus !== focus) return false;
    if (
      !this.pilotActive ||
      this.boardingBlocker ||
      visit.rig !== 'ready' ||
      !visit.reachable(focus.target)
    ) {
      visit.dismiss(true);
      this.speech.stop();
      this.syncPilotKeys();
      return false;
    }
    return true;
  }

  replayCrew = (focus: InteractionFocus) => {
    if (focus.target.verb !== 'talk' || !this.activeFocus(focus)) return;
    const dialogue = localDialogue(focus.target.id, this.visit?.station?.site);
    this.speak(
      dialogue.speaker,
      focus.reply ? dialogue.replies[0] : dialogue.greeting,
      dialogue.replies,
      voiceRoom(this.visit?.station, focus.target),
    );
  };

  askCrew = (focus: InteractionFocus) => {
    if (focus.target.verb !== 'talk' || focus.reply || !this.activeFocus(focus)) return false;
    if (!this.visit?.answer(focus)) return false;
    this.replayCrew(focus);
    return true;
  };

  askResident = (focus: InteractionFocus, question: NonNullable<InteractionFocus['question']>) => {
    if (focus.target.verb === 'chat' && this.activeFocus(focus))
      this.visit?.answer(focus, question);
  };

  switchApronLights = (focus: InteractionFocus) => {
    const visit = this.visit;
    const wing = visit?.station?.wing;
    if (
      !visit ||
      !wing ||
      wing.site !== 'helios' ||
      visit.focus !== focus ||
      focus.target !== wing.side ||
      focus.feedback ||
      !this.activeFocus(focus)
    )
      return false;
    wing.switchLights();
    focus.feedback = wing.emergency() ? 'Reserve lighting engaged.' : 'Normal lighting restored.';
    visit.record('lighting', 'accepted');
    return true;
  };

  guideTo = (visit: HangarVisit, destination?: WalkingDestination) => {
    if (
      visit !== this.visit ||
      visit.focus ||
      visit.access.mode !== 'walking' ||
      !this.pilotActive ||
      this.boardingBlocker ||
      (destination && !visit.entries.includes(destination))
    )
      return false;
    visit.destination = destination;
    this.checkpointFleet();
    return true;
  };

  private repairOffer: ServiceQuote | null = null;

  requestRepair = () => {
    this.repairOffer = null;
    if (this.visit?.access.away || !this.pilotActive || this.exploration.jump.busy) return null;
    this.checkpointFleet();
    const { profile, pending } = this.fleet.getSnapshot();
    const { dock } = this.fleetContext;
    if (!profile || !dock || pending || this.controller.surface.phase !== 'landed') return null;
    const quote = Object.freeze(serviceQuote(profile, dock));
    if (quote.repair === null) return null;
    this.repairOffer = quote;
    return quote;
  };

  cancelRepair = (quote: ServiceQuote) => {
    if (this.repairOffer === quote) this.repairOffer = null;
  };

  confirmRepair = (quote: ServiceQuote) => {
    if (this.repairOffer !== quote) return false;
    this.repairOffer = null;
    if (
      this.visit?.access.away ||
      !this.pilotActive ||
      this.exploration.jump.busy ||
      this.controller.surface.phase !== 'landed'
    )
      return false;
    this.checkpointFleet();
    const { profile, pending } = this.fleet.getSnapshot();
    if (!profile || pending) return false;
    const reason = validateService(quote, profile, this.fleetContext.dock);
    if (reason) {
      useFlightStore.getState().setNotice(reason);
      return false;
    }
    return this.commitFleetCommand({ kind: 'service', service: 'repair' });
  };

  equipSuit = (id: SuitId) => {
    const visit = this.visit;
    if (
      (!visit?.offline && !visit?.shared) ||
      !visit.outdoors?.conditions ||
      visit.focus ||
      !this.pilotActive ||
      this.boardingBlocker ||
      visit.access.traversing ||
      !suitIds.includes(id) ||
      (visit.access.away && !visit.access.walker?.grounded)
    )
      return false;
    if (visit.shared) {
      this.multiplayer.network.action({ kind: 'suit', suit: id });
      return true;
    }
    visit.outdoors.pilot.suit = id;
    visit.message = '';
    this.checkpointFleet();
    return true;
  };

  requestAccess = () => {
    const visit = this.visit;
    if (!visit || visit.focus || visit.access.traversing || !this.pilotActive) return false;
    visit.message = this.boardingBlocker;
    if (visit.message) {
      useFlightStore.getState().setNotice(visit.message);
      return false;
    }
    if (visit.rig !== 'ready') {
      if (visit.rig === 'failed') visit.retry?.();
      else visit.message = 'Waiting for the pilot and canopy.';
      return false;
    }
    if (visit.access.mode === 'walking' && !visit.access.inReach) return false;
    this.repairOffer = null;
    return this.transfer(visit, visit.access.away ? 'board' : 'exit');
  };

  private transfer(visit: HangarVisit, op: 'door' | 'board' | 'exit') {
    if (op !== 'door') this.endSpeech(true);
    if (visit.shared) {
      this.multiplayer.network.action({ kind: 'pilot', op });
      if (op === 'door' || op === 'board')
        visit.record(op === 'door' ? 'open' : 'board', 'requested');
      if (op !== 'door') this.clearFlightControls();
      return true;
    }
    if (op === 'door') {
      const walker = visit.access.walker;
      const opened = !!walker && !!visit.station?.door.open(walker.pose.position);
      visit.record('open', opened ? 'accepted' : 'rejected');
      return opened;
    }
    const accepted = visit.access.request();
    if (op === 'board') visit.record('board', accepted ? 'accepted' : 'rejected');
    if (!accepted) return false;
    this.clearFlightControls();
    this.syncPilotKeys();
    this.checkpointFleet();
    return true;
  }

  private advanceVisit(dt: number) {
    const visit = this.visit;
    if (visit && (!visit.access.away || visit.focus))
      visit.outdoors?.checkConditions(visit.access.walker?.pose.position, dt);
    if (!visit?.access.away) {
      if (visit?.station && !this.boardingBlocker)
        visit.residents.step(this.exploration.world.time, dt);
      return;
    }
    const profile = this.fleet.getSnapshot().profile;
    if (!profile) return;
    const mode = visit.access.mode;
    const hadFocus = !!visit.focus;
    const unavailable = this.boardingBlocker;
    if (unavailable || visit.rig === 'failed') {
      visit.recover(profile, unavailable || 'Pilot unavailable. Returned to the parked seat.');
    } else if (visit.rig === 'ready') {
      visit.step(dt, this.exploration.world.time);
      if (visit.outdoors?.pilot.health === 0) {
        visit.recover(
          profile,
          `${visit.access.encounter && visit.access.arsenal.time - visit.access.encounter.hurt < 0.1 ? 'Defeated' : 'Exposure incapacitated you'}. Recovered aboard the ${visit.access.layout.code}.`,
        );
      }
      if (hadFocus && !visit.focus) this.syncPilotKeys();
    }
    if (mode !== visit.access.mode) {
      if (visit.access.mode === 'walking') this.guideToLead();
      if (!visit.access.away) {
        this.resetVersion++;
        if (visit.access.encounter?.current) visit.access.encounter.boarded = true;
      }
      this.syncPilotKeys();
      this.checkpointFleet();
    }
  }

  resumeFromMenu = () => {
    if (useFlightStore.getState().pauseMenuOpen && !useExplorationStore.getState().overlay)
      this.togglePauseMenu();
  };

  private togglePauseMenu() {
    const { pauseMenuOpen } = useFlightStore.getState();
    if (pauseMenuOpen) this.resumePending = true;
    else this.pause();
    useFlightStore.setState({ pauseMenuOpen: !pauseMenuOpen });
    this.syncJourneyPause();
    if (pauseMenuOpen) this.resumeFlight();
  }

  // Jump travel suspends the flight keyboard. Only the view may change here.
  cycleJumpCamera = () => {
    const flight = useFlightStore.getState();
    if (
      !this.exploration.jump.busy ||
      this.exploration.isSuspended ||
      !flight.rendererReady ||
      flight.pauseMenuOpen ||
      this.background ||
      useExplorationStore.getState().overlay ||
      this.combat.simulation.player.health.destroyed ||
      this.visit?.access.away ||
      this.conversation ||
      this.direction?.owns ||
      (flight.cameraMode === 'chase' && this.travelView)
    )
      return;
    flight.toggleCamera();
  };

  private releaseCabinKey = (event: KeyboardEvent) => this.cabin.release(event);

  private onNavigationKey = (event: KeyboardEvent) => {
    if (this.conversation || this.background || event.defaultPrevented || event.isComposing) return;
    if (
      this.direction?.owns &&
      event.code !== 'Escape' &&
      !useFlightStore.getState().pauseMenuOpen
    ) {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (this.direction.studio && this.direction.snapshot().phase === 'ready')
      )
        return;
      event.preventDefault();
      if (this.pilotActive) {
        this.unlockFlightAudio();
        this.direction.key(event.code, event.repeat);
      }
      return;
    }
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const overlay = useExplorationStore.getState().overlay;
    if (this.visit?.focus) {
      if (event.code === 'Escape') {
        event.preventDefault();
        if (!event.repeat) this.dismissInteraction();
      }
      return;
    }
    if (event.code === 'Escape') {
      if (event.repeat) return;
      if (overlay) {
        event.preventDefault();
        this.exploration.closeMap();
      } else {
        const { phase, rendererReady } = useFlightStore.getState();
        if (phase === 'ready' || !rendererReady || this.combat.simulation.player.health.destroyed)
          return;
        event.preventDefault();
        this.togglePauseMenu();
      }
      return;
    }
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      (event.target as HTMLElement | null)?.isContentEditable
    )
      return;
    const { phase, pauseMenuOpen, rendererReady } = useFlightStore.getState();
    const jumping = this.exploration.jump.busy;
    const inFlight =
      rendererReady &&
      !pauseMenuOpen &&
      !overlay &&
      (phase === 'flying' || jumping) &&
      !this.combat.simulation.player.health.destroyed;
    if (
      inFlight &&
      event.code === 'Enter' &&
      this.travelView &&
      useFlightStore.getState().cameraMode === 'chase'
    ) {
      event.preventDefault();
      if (!event.repeat) this.crossing = undefined;
      return;
    }
    if (inFlight && !jumping) {
      if (
        this.shuttle &&
        !this.visit?.access.away &&
        !this.inspection &&
        (this.cabinActive || event.code === 'KeyB')
      ) {
        event.preventDefault();
        if (this.shuttle.press(event.code, event.repeat)) {
          this.resetVersion++;
          this.syncPilotKeys();
        }
        return;
      }
      const view = this.radioView;
      const slot = ['Digit5', 'Digit6', 'Digit7', 'Digit8'].indexOf(event.code);
      if (view?.call && event.code === 'Digit0') {
        event.preventDefault();
        if (!event.repeat) this.revealRadio(view);
        return;
      }
      if (event.code === 'KeyY' || (view && slot >= 0)) {
        event.preventDefault();
        if (!event.repeat) {
          if (event.code === 'KeyY') this.toggleRadio();
          else if (view) this.radioOption(view, slot);
        }
        return;
      }
    }
    if (this.visit && inFlight && !jumping) {
      if (!event.repeat) this.unlockFlightAudio();
      const access = this.visit.access;
      if (
        event.code === 'KeyH' &&
        (this.visit.offline || this.visit.shared) &&
        this.visit.outdoors?.conditions
      ) {
        event.preventDefault();
        if (!event.repeat) {
          const current = suitIds.indexOf(this.visit.outdoors.pilot.suit);
          this.equipSuit(suitIds[(current + 1) % suitIds.length] ?? 'flight');
        }
        return;
      }
      if (this.developerTools && event.code === 'KeyO') {
        event.preventDefault();
        if (!event.repeat && !this.boardingBlocker) this.visit.toggleGate();
        return;
      }
      if (
        (event.code === 'KeyF' && (!access.away || access.inReach)) ||
        (event.code === 'KeyE' && access.mode === 'walking')
      ) {
        event.preventDefault();
        if (!event.repeat) {
          if (event.code === 'KeyF') this.requestAccess();
          else {
            // The HUD publishes more slowly than the walker. Never redirect a
            // key press to a new target while the old prompt is still visible.
            const offer = this.visit.presented ?? this.visit.resolve();
            if (offer) this.activate(offer);
            else if (access.walker) {
              const p = access.walker.pose.position;
              const rack = access.arsenal.rackNear(p);
              if (access.atDispenser) this.visit.keys.select('medical-supply');
              else if (this.visit.atTurntable) this.visit.inspecting = !this.visit.inspecting;
              else if (rack) this.visit.keys.select(rack);
              else if (access.arsenal.supplyNear(p)) this.visit.keys.supply();
              else if (access.atGrenadeSupply) this.visit.keys.select('restock');
            }
          }
        }
        return;
      }
    }
    if (this.visit?.access.away && event.code !== GAME_CONFIG.navigationKeys.map) return;
    if (inFlight && !jumping && !this.radioView && !event.shiftKey) {
      if (this.instrumentSheets > 1 && (event.code === 'PageDown' || event.code === 'PageUp')) {
        event.preventDefault();
        if (!event.repeat) this.turnInstrumentSheet(event.code === 'PageDown' ? 1 : -1);
        return;
      }
      const page = instrumentPages.find((_, index) => event.code === `Digit${index + 5}`);
      if (page || event.code === 'Digit0') {
        event.preventDefault();
        if (!event.repeat) this.selectInstrumentPage(page ?? null);
        return;
      }
    }
    // Cancel browser focus traversal even on repeat and while jump physics owns the ship.
    if (inFlight && !['BUTTON', 'A', 'SUMMARY'].includes(tag ?? '')) {
      if (event.code === 'Tab') {
        event.preventDefault();
        if (!event.repeat && !jumping) {
          this.unlockFlightAudio();
          if (event.shiftKey) this.changeApproachControl();
          else this.contextAction();
        }
        return;
      }
      if (
        BROWSER_KEYS.has(event.code) ||
        (jumping && (event.code === 'Space' || event.code.startsWith('Arrow')))
      ) {
        event.preventDefault();
        return;
      }
    }
    if (event.repeat) return;
    this.unlockFlightAudio();
    if (event.code === 'KeyN') {
      if (!inFlight || jumping) return;
      event.preventDefault();
      this.combat.simulation.cycleTarget();
      this.combat.publish();
      this.publishPlanetary();
      return;
    }
    if (event.code === 'KeyC' && inFlight && jumping) {
      event.preventDefault();
      this.cycleJumpCamera();
      return;
    }
    if (event.code === 'KeyL' && inFlight && jumping && !this.exploration.isSuspended) {
      event.preventDefault();
      useSceneStore.getState().cycleJumpDisplay();
      return;
    }
    const keys = GAME_CONFIG.navigationKeys;
    if ((event.code === keys.instruments || event.code === keys.vision) && inFlight && !jumping) {
      event.preventDefault();
      this.toggleDisplay(event.code === keys.vision ? 'vision' : 'instruments');
      return;
    }
    if (event.code !== keys.map && event.code !== keys.clearTarget) return;
    event.preventDefault();
    if (!rendererReady || jumping || this.combat.simulation.player.health.destroyed) return;
    if (event.code === keys.map) {
      if (overlay) this.exploration.closeMap();
      else this.exploration.openMap();
    } else if (!overlay) {
      this.pin = null;
      this.manualAutopilotOverride();
      this.trackedShip = null;
      this.exploration.cancelDeparture();
      this.exploration.selectTarget(null);
      this.combat.simulation.clearTarget();
      this.combat.publish();
      this.publishPlanetary();
    }
  };
  private get pauseForFocus() {
    return (
      this.background && !this.multiplayer.enabled && useFlightStore.getState().pauseWhenUnfocused
    );
  }

  private onBlur = () => {
    this.windowBlurred = true;
    this.onVisibility();
  };
  private onFocus = () => {
    this.windowBlurred = false;
    this.onVisibility();
  };
  private onVisibility = () => {
    const background = this.windowBlurred || document.hidden;
    if (background === this.background) return;
    this.background = background;
    if (this.direction?.owns)
      this.direction.pause(background || useFlightStore.getState().pauseMenuOpen);
    else if (this.conversation) this.speech.setPaused(background || this.conversation.paused);
    else if (background) {
      this.missionRadio.stop();
      this.speech.stop();
      this.visit?.dismiss(true);
    }
    this.syncPilotKeys();
    this.exploration.audio.muted = background;
    if (background) {
      if (useFlightStore.getState().phase === 'flying') this.releaseManualControls();
      this.engineAudio.stop();
      this.alertAudio.stop();
      this.comms.stop();
      this.combat.audio.stop();
      if (this.pauseForFocus) this.suspendFlight();
    }
    this.syncJourneyPause();
    if (!background) this.resumeFlight();
  };

  private syncJourneyPause() {
    if (
      this.pauseForFocus ||
      (!this.multiplayer.enabled && useFlightStore.getState().pauseMenuOpen)
    )
      this.exploration.suspend();
    else this.exploration.resumeJourney();
  }

  private resumeFlight = () => {
    if (this.resumePending && !useFlightStore.getState().pauseMenuOpen) this.startFlight();
  };

  private startFlight() {
    const { phase, rendererReady } = useFlightStore.getState();
    if (phase === 'flying') {
      this.resumePending = false;
      return;
    }
    if (
      this.manager &&
      rendererReady &&
      (!this.background || (phase !== 'ready' && !this.pauseForFocus)) &&
      !this.exploration.jump.busy &&
      !this.combat.simulation.player.health.destroyed
    ) {
      this.resumePending = false;
      if (phase === 'paused') this.combat.audio.stop();
      this.manager.startKeyboard();
    }
  }
  private cancelPadApproach() {
    const pad = this.combat.simulation.stations?.state('player').phase;
    if (
      this.combat.simulation.stations?.missed.has('player') ||
      (pad && !['none', 'landing', 'landed', 'taking-off'].includes(pad))
    )
      this.shipAction({ kind: 'cancel-landing' });
  }
  private suspendFlight = () => {
    if (useFlightStore.getState().phase !== 'flying') {
      if (this.background) this.engineAudio.stop();
      if (this.wreck) this.combat.audio.stop();
      return;
    }
    this.resumePending = true;
    this.stopFlight();
  };
  private pause = () => {
    this.resumePending = false;
    this.stopFlight();
  };
  private stopFlight() {
    this.endSpeech(true);
    if (this.manager?.pause()) return;
    this.clearFlightControls();
    this.loop.reset();
    useFlightStore.getState().setFlightActive(false);
  }
  private clearFlightControls() {
    this.disengageAutopilot();
    this.releaseManualControls();
    this.alertAudio.stop();
    this.comms.stop();
    this.clearCollisionForecast();
    if (this.exploration.jump.phase !== 'ALIGNMENT') this.engineAudio.stop();
    this.combat.audio.stop();
  }
  private releaseManualControls() {
    this.cabin.clear();
    this.endSpeech(true);
    this.reticleTarget = null;
    // Autopilot owns its approach. A pause packet revokes the route on the server,
    // so only flush queued manual commands when the pilot was in control.
    if (!this.autopilotActive) {
      this.cancelPadApproach();
      this.multiplayer.pause();
    }
    this.combat.cancelWeaponCharge();
  }
  connectMultiplayer = (name: string, pool = 'public', persistent = false) => {
    if (this.visit?.access.away || !this.realm.metadata.multiplayer) return;
    this.pause();
    this.exploration.clearLabPreparationFailure();
    this.exploration.cancelJump();
    this.exploration.authorizeJump = async (contactId) => {
      const destination = useExplorationStore.getState().destinationId as
        | JoinOptions['systemId']
        | null;
      if (!destination) return false;
      this.travelPermit = await this.multiplayer.network.travel(destination, contactId);
      return true;
    };
    this.checkpointFleet();
    this.visit = undefined;
    this.fleet.connect(persistent);
    this.multiplayer.connect(name, this.exploration.world.definition.id, pool, persistent);
  };
  disconnectMultiplayer = () => {
    if (this.visit?.shared) {
      this.visit.dismiss(true);
      this.visit.listen(false);
      this.visit = undefined;
      this.syncPilotKeys();
    } else if (this.visit?.access.away) return;
    const resume = useFlightStore.getState().phase === 'flying';
    this.pause();
    this.networkArrival = null;
    this.multiplayer.disconnect();
    this.fleet.disconnect();
    const local = this.fleet.getSnapshot().profile;
    if (local) applyOwnedShip(this.combat.simulation.player, local, true, this.fleet.storyTonnes);
    else this.combat.simulation.player.configure(PLAYER_SHIP);
    this.exploration.authorizeJump = null;
    this.resetFlight('disconnect');
    if (resume) this.startFlight();
  };
  returnToSpace = () => {
    const { pauseMenuOpen, rendererReady } = useFlightStore.getState();
    const { profile, online } = this.fleet.getSnapshot();
    const visit = this.visit;
    if (
      !pauseMenuOpen ||
      !rendererReady ||
      !visit?.access.away ||
      visit.shared ||
      this.multiplayer.enabled ||
      online ||
      !profile ||
      this.boardingBlocker
    )
      return;

    // Keep the live ship and world clock. A lab scenario can start on the very same pad.
    const { player, stations } = this.combat.simulation;
    visit.recover(profile, '');
    stations?.remove(player.id);
    this.arrive(this.exploration.world, false);
    player.sync();
    player.previous.copy(player.position);
    player.previousOrientation.copy(player.orientation);
    this.checkpointFleet();
    this.exploration.syncPose(this.position, this.orientation);
    useFlightStore.getState().publishTelemetry(this.controller.getTelemetry());
    this.togglePauseMenu();
  };

  reset = () => this.resetFlight('manual');

  private resetFlight(reason: 'manual' | 'respawn' | 'disconnect') {
    this.cabin = new ShuttleControls();
    this.syncPilotKeys();
    if (reason !== 'disconnect' && this.direction?.owns) {
      this.direction.reset();
      this.syncPilotKeys();
      return;
    }
    if (this.visit?.access.away) return;
    usePlanetaryStore.setState({ display: spaceDisplay });
    this.pause();
    if (this.multiplayer.enabled) {
      if (!this.fleet.getSnapshot().profile) this.multiplayer.network.action({ kind: 'respawn' });
      return;
    }
    if (reason === 'manual') {
      const player = this.combat.simulation.player;
      if (player.health.destroyed) return;
      this.controller.refuel();
      rearm(player);
      this.checkpointFleet({ repairHull: true });
    } else if (reason === 'respawn') this.checkpointFleet();
    this.clearDestruction();
    this.exploration.clearLabPreparationFailure();
    this.exploration.cancelJump();
    this.exploration.closeMap();
    this.controller.reset();
    this.controller.setFlightMode('travel');
    if (this.developerTools && this.scenario?.systemId === this.exploration.world.definition.id)
      this.exploration.synchronizeTime(this.scenarioTime ?? 0);
    this.arrive(this.exploration.world);
    this.combat.reset(this.exploration.world);
    this.restoreOfflineFleet(true);
    this.combat.publish();
    this.publishPlanetary();
    this.exploration.syncPose(this.position, this.orientation);
    useFlightStore.setState({ notice: null });
    useFlightStore.getState().publishTelemetry(this.controller.getTelemetry());
  }
  private unlockFlightAudio = () => {
    const { collisionSound, engineSound, rendererReady } = useFlightStore.getState();
    if (this.background || !rendererReady || this.audioMix.context?.state === 'running') return;
    if (engineSound) this.engineAudio.unlock();
    else if (useCombatStore.getState().sound) this.combat.audio.unlock();
    else if (collisionSound || useFlightStore.getState().speechEnabled) this.audioMix.unlock();
  };
  toggleEngineSound = () => {
    const enabled = !useFlightStore.getState().engineSound;
    useFlightStore.setState({ engineSound: enabled });
    if (enabled) this.engineAudio.unlock();
    else this.engineAudio.stop();
  };
  toggleCollisionSound = () => {
    const enabled = !useFlightStore.getState().collisionSound;
    useFlightStore.setState({ collisionSound: enabled });
    if (enabled) this.audioMix.unlock();
    else this.alertAudio.stop();
  };

  private updateFlightAudio(delta: number) {
    const state = useFlightStore.getState();
    const flying = state.phase === 'flying' && !this.exploration.jump.busy;
    const input = this.engineSoundInput;
    input.throttle = this.controller.enginePower;
    input.requestedThrottle =
      this.controller.flightMode === 'travel'
        ? this.controller.throttleSetting
        : Math.max(0, this.input.throttleAdjust ?? this.input.throttle);
    input.speed = this.controller.speed;
    input.maxSpeed = this.controller.travelMaxSpeed;
    input.driveEffort = this.controller.driveEffort;
    input.braking = this.controller.brakingEffort;
    input.translation = engineTranslationEffort(this.input);
    input.cockpit = state.cameraMode === 'cockpit';
    input.density = this.planetaryReadout.density;
    input.atmosphericSpeed = Math.hypot(
      this.planetaryReadout.verticalSpeed,
      this.planetaryReadout.groundSpeed,
    );
    const jump = this.exploration.jump;
    const departing = jump.phase === 'ALIGNMENT' || jump.phase === 'ACCELERATING';
    const audible =
      state.engineSound &&
      !this.combat.simulation.player.health.destroyed &&
      !this.background &&
      !state.pauseMenuOpen &&
      !this.exploration.isSuspended;
    if (departing) {
      // Keep turbine inertia through the turn. The converter takes over during ignition.
      const source = this.departureEngine;
      const load = jump.alignmentLoad;
      input.speed = this.journey.departureSpeed;
      input.driveEffort = source.driveEffort + (1 - source.driveEffort) * load;
      input.throttle = source.throttle + (1 - source.throttle) * load;
      input.requestedThrottle = Math.max(source.requestedThrottle, load);
      input.translation = source.translation * (1 - load);
      input.braking = source.braking * (1 - load);
      const level =
        jump.phase === 'ALIGNMENT' ? 1 - 0.35 * load : 0.65 * (1 - smoothRamp(0, 1, jump.charge));
      this.engineAudio.update(input, delta, audible && level > 0, level, true);
    } else if (jump.phase === 'EXITING') {
      // The controller is parked during the analytical exit. Spin up at the same
      // speed and cruise load that onRestore hands back to the pilot.
      const release = 1 - jump.intensity;
      input.speed = input.maxSpeed;
      input.throttle = 1;
      input.requestedThrottle = input.maxSpeed / this.controller.throttleSpeed;
      input.driveEffort = input.braking = input.translation = 0;
      input.density = input.atmosphericSpeed = 0;
      this.engineAudio.update(input, delta, audible && release > 0, release, true);
    } else this.engineAudio.update(input, delta, audible && flying);
    const { health } = this.combat.simulation.player;
    const comms = this.comms;
    comms.enabled =
      flying &&
      !this.background &&
      !this.wreck &&
      !health.destroyed &&
      !state.pauseMenuOpen &&
      (!this.multiplayer.enabled || this.multiplayer.network.active);
    if (comms.enabled || state.collisionWarning)
      this.alertAudio.update(
        state.collisionWarning,
        state.destinationFuel?.warning,
        state.collisionSound && comms.enabled,
      );
    else this.alertAudio.stop();
    comms.volume = state.speechEnabled ? state.speechVolume : 0;
    comms.voice = state.computerVoice;
    comms.cockpit = input.cockpit;
    comms.busy =
      !!this.radioView || !!this.visit?.focus || !!useExplorationStore.getState().overlay;
    comms.chime = this.alertAudio.activity > 0;
    comms.alertSound = state.collisionSound;
    comms.combatSound = useCombatStore.getState().sound;
    comms.proximity = this.proximity.current(
      state.collisionWarning,
      state.collisionHazard,
      state.collisionAdvisory?.maneuver?.action === 'climb',
    );
    comms.lowFuel = !!state.destinationFuel?.warning;
    comms.criticalHull = health.hull <= health.config.hull * 0.25;
    comms.halfHull = health.hull <= health.config.hull * 0.5;
    comms.inbound = missileInbound(
      this.combat.simulation,
      this.multiplayer.network.latest?.playerId,
    );
    comms.recovery = this.combat.audio.recoveryCue;
    comms.neutralized = this.combat.audio.neutralized;
    comms.shieldsDown = health.config.shields > 0 && health.shields <= 0;
    comms.shieldsFull = health.config.shields > 0 && health.shields >= health.config.shields;
    comms.update(this.visit);
    this.audioMix.duckAlerts(comms.speakingAlert);
    if (this.storyMissions.length) {
      if (!this.canUseRadio || !this.transmitterReady) this.activities.clear();
      if ((!this.fleet.story?.active && !this.activities.snapshot()?.open) || health.destroyed)
        this.missionRadio.stop(true);
      else
        this.missionRadio.update(
          delta,
          !comms.enabled ||
            comms.busy ||
            !!this.conversation ||
            comms.chime ||
            comms.danger ||
            comms.notice()?.kind === 'warning' ||
            comms.notice()?.kind === 'altitude' ||
            this.combatActivity > 0 ||
            this.controller.flightLocked ||
            this.controller.surface.phase !== 'flying' ||
            this.combat.simulation.stations?.state('player').phase !== 'none',
          comms.volume,
        );
    }
    this.audioMix.update(
      Math.max(this.combatActivity, this.alertAudio.activity, comms.activity),
      delta,
    );
  }
  shipAction = (action: GameplayAction, reportFailure = useFlightStore.getState().setNotice) => {
    if (this.visit?.access.away) return false;
    if (this.exploration.jump.busy || this.combat.simulation.player.health.destroyed) return false;
    if (action.kind !== 'service' && action.kind !== 'approach-control') {
      this.repairOffer = null;
      this.disengageAutopilot();
    }
    if (action.kind === 'service' && this.fleet.getSnapshot().profile)
      return this.fleetCommand(action);
    let error = null;
    if (this.multiplayer.enabled) this.multiplayer.network.action(encodeShipAction(action));
    else {
      error = performGameplayAction(this.combat.simulation, 'player', action);
      if (!error && action.kind === 'takeoff' && this.controller.surface.phase === 'taking-off') {
        const access = this.visit?.access;
        const result = access?.encounter?.depart(access.arsenal);
        if (result)
          useFlightStore
            .getState()
            .setNotice(
              `Extraction complete · ${result.stats.time.toFixed(1)} s · ${result.stats.kills} eliminated`,
            );
      }
      if (error) reportFailure(error);
    }
    this.publishPlanetary();
    return error === null;
  };
  changeApproachControl = () => {
    if (
      this.exploration.jump.busy ||
      this.visit?.access.away ||
      useFlightStore.getState().phase !== 'flying' ||
      useExplorationStore.getState().overlay
    )
      return;
    const { pad, surfacePhase } = this.landingContext();
    if (surfacePhase !== 'flying' || !pad.stationId) return;
    if (pad.approach?.cleared && pad.portId) {
      this.manager?.releaseHeld();
      if (
        this.shipAction({
          kind: 'approach-control',
          stationId: pad.stationId,
          portId: pad.portId,
          manual: !pad.approach.manual,
        })
      ) {
        // Retire the cruise route without sending a cancellation for its berth.
        this.autopilotRequest = undefined;
        this.autopilot.clear();
        this.publishPlanetary();
      }
      return;
    }
    if (this.autopilotActive || pad.phase !== 'none' || pad.approach) return;
    this.manager?.releaseThrottle();
    this.shipAction({ kind: 'request-pad', manual: true, stationId: pad.stationId });
  };

  private landingContext(
    pad = stationTelemetry(this.combat.simulation, 'player', this.exploration.navigation.targetId),
  ) {
    if (
      pad.phase === 'none' &&
      !pad.ports.some(
        (port) => !port.occupant && port.approachDistance <= DOCKING_CONFIG.requestRange,
      )
    )
      pad = stationTelemetry(this.combat.simulation, 'player', null);
    return {
      surfacePhase: this.controller.surface.phase,
      pad,
    };
  }
  private contextSuggestion(context = this.landingContext(), sample?: SurfaceSample) {
    if (context.surfacePhase === 'landing') return suggestLandingAction(context);
    const departure = useExplorationStore.getState().departure;
    if (this.autopilotRequest?.hold)
      return { kind: 'resume-autopilot', label: 'Resume' } satisfies ContextAction;
    if (this.autopilotRequest)
      return {
        kind: 'release-autopilot',
        label: this.autopilotRoute?.stage === 'Landing' ? 'Abort landing' : 'Disengage',
      } satisfies ContextAction;
    if (context.pad.approach)
      return {
        kind: 'ship',
        label: context.pad.approach.cleared ? 'Cancel landing' : 'Cancel approach',
        action: { kind: 'cancel-landing' },
      } satisfies ContextAction;
    const waypoint = this.exploration.departureLock;
    if (departure && !this.exploration.awaitingJumpClearance) {
      const detail =
        this.exploration.systems.find((system) => system.id === departure.destinationId)?.name ??
        departure.destinationId;
      if (waypoint)
        return {
          kind: 'engage-autopilot',
          label: 'Engage autopilot',
          detail: `Launch waypoint / ${detail}`,
          target: { kind: 'departure', id: waypoint.id },
        } satisfies ContextAction;
      if (!departure.ready && departure.waypoint)
        return {
          kind: 'select-waypoint',
          label: 'Lock launch waypoint',
          detail,
        } satisfies ContextAction;
    }
    const candidate = this.reticleTarget;
    const combat = this.combat.simulation;
    const selected = this.exploration.navigationLock;
    const lockedShip = this.shipLock;
    if (
      !departure &&
      !selected &&
      !lockedShip &&
      context.surfacePhase === 'flying' &&
      context.pad.phase === 'none' &&
      candidate?.mode !== 'combat' &&
      (!this.multiplayer.enabled || this.multiplayer.network.active)
    ) {
      const landing = nearbyLanding(combat, context.pad, sample);
      if (landing) return landing;
    }
    const reticleContact =
      !departure &&
      candidate &&
      candidate.id !== selected &&
      candidate.id !== lockedShip?.id &&
      (this.exploration.world.positions.has(candidate.id) || combat.ships.has(candidate.id))
        ? candidate
        : null;
    const ship = candidate ? combat.ships.get(candidate.id) : null;
    const suggestion = suggestContextAction({
      ...context,
      mode: ship?.team === 'hostile' ? 'combat' : 'travel',
      contact: reticleContact,
      combatTarget:
        ship && ship.id !== combat.targetId && validTarget(ship, combat.player, combat.targetRange)
          ? candidate
          : null,
    });
    // Only an aimed contact can replace a lock. Nearby stations are fallback suggestions.
    if (suggestion?.kind === 'combat-target' || (reticleContact && suggestion?.kind === 'target'))
      return suggestion;
    if (!departure && lockedShip)
      return {
        kind: 'engage-autopilot',
        label: 'Follow ship',
        detail: lockedShip.config.name,
        target: { kind: 'ship', id: lockedShip.id },
      } satisfies ContextAction;
    if (
      !departure &&
      selected &&
      (context.surfacePhase === 'flying' || context.surfacePhase === 'landed') &&
      (context.pad.phase === 'none' || context.pad.phase === 'landed')
    ) {
      // A completed manual landing can leave the destination zone locked.
      if (
        context.surfacePhase === 'landed' &&
        context.pad.phase === 'none' &&
        this.planetaryReadout.zoneGroundDistance < 50 &&
        selected === this.planetaryReadout.zoneId
      )
        return suggestLandingAction(context);
      const contact = navigationContacts(this.exploration.world.definition).find(
        (entry) => entry.id === selected,
      );
      const station = stationForTarget(this.exploration.world.definition.stations, selected);
      if (contact && !(context.pad.phase === 'landed' && station?.id === context.pad.stationId))
        return {
          kind: 'engage-autopilot',
          label: 'Engage autopilot',
          detail: contact.name,
          target: { kind: 'contact', id: selected },
        } satisfies ContextAction;
    }
    if (suggestion?.kind === 'ship' && this.multiplayer.enabled && !this.multiplayer.network.active)
      return {
        kind: 'guidance',
        label: 'Connection unavailable',
        notice: 'Reconnect to use ship controls.',
      } as const;
    return suggestion;
  }
  private showContextFeedback(
    message: string,
    status: ContextFeedback['status'],
    navigation?: true,
  ) {
    useFlightStore.setState({
      contextFeedback: { message, status, ...(navigation ? { navigation } : {}) },
    });
  }
  contextAction = () => {
    if (this.visit?.access.away) return;
    if (
      useFlightStore.getState().phase !== 'flying' ||
      this.exploration.jump.busy ||
      useExplorationStore.getState().overlay ||
      this.combat.simulation.player.health.destroyed
    )
      return;
    const suggestion = this.contextSuggestion();
    if (landingOfferChanged(useFlightStore.getState().contextAction, suggestion)) {
      useFlightStore.setState({ contextAction: suggestion });
      this.showContextFeedback('Landing conditions changed', 'blocked');
      return;
    }
    if (suggestion?.kind === 'land-here') {
      this.manager?.clearFire();
      this.combat.cancelWeaponCharge();
      this.engageAutopilot({ kind: 'contact', id: suggestion.bodyId });
      return;
    }
    if (suggestion?.kind === 'select-waypoint') {
      if (this.exploration.lockDepartureWaypoint()) {
        this.showContextFeedback('Launch waypoint locked', 'confirmed', true);
        this.publishPlanetary();
      }
      return;
    }
    if (suggestion?.kind === 'engage-autopilot') {
      this.engageAutopilot(suggestion.target);
      return;
    }
    if (suggestion?.kind === 'resume-autopilot') {
      this.setAutopilotHold(false);
      return;
    }
    if (suggestion?.kind === 'release-autopilot') {
      this.manualAutopilotOverride();
      return;
    }
    const departure = useExplorationStore.getState().departure;
    if (departure) {
      if (this.exploration.awaitingJumpClearance) return;
      if (!departure.ready) {
        this.showContextFeedback('Launch lane obstructed', 'blocked');
        return;
      }
      const requested = this.exploration.beginJump();
      if (requested && this.multiplayer.enabled)
        this.showContextFeedback('Awaiting jump clearance', 'pending');
      else if (!requested) {
        const error = useExplorationStore.getState().error;
        if (error) this.showContextFeedback(error, 'blocked');
      }
      return;
    }
    if (!suggestion || suggestion.kind === 'guidance') {
      useFlightStore.setState({ contextAction: suggestion });
      return;
    }
    if (suggestion.kind === 'ship') {
      this.manager?.clearFire();
      this.combat.cancelWeaponCharge();
      if (
        this.shipAction(suggestion.action, (error) => this.showContextFeedback(error, 'blocked'))
      ) {
        this.showContextFeedback(
          this.multiplayer.enabled
            ? 'Request sent'
            : (shipConfirmations[suggestion.action.kind] ?? 'Command accepted'),
          this.multiplayer.enabled ? 'pending' : 'confirmed',
        );
      }
    } else if (suggestion.kind === 'target') {
      if (this.combat.simulation.ships.has(suggestion.targetId)) {
        this.exploration.selectTarget(null);
        this.trackedShip = suggestion.targetId;
      } else {
        this.trackedShip = null;
        this.exploration.selectTarget(suggestion.targetId);
      }
      if (this.shipLock || this.exploration.navigation.targetId === suggestion.targetId)
        this.showContextFeedback('Navigation target selected', 'confirmed', true);
    } else {
      this.combat.simulation.targetId = suggestion.targetId;
      this.combat.publish();
      this.showContextFeedback('Target tracked', 'confirmed');
    }
    this.publishPlanetary();
  };
  startEncounter = (practice = false, testCount?: number) => {
    if (
      !this.combat.manualEncounters ||
      this.multiplayer.enabled ||
      this.visit?.access.away ||
      this.exploration.jump.busy ||
      !this.combat.startEncounter(practice, testCount)
    )
      return false;
    this.disengageAutopilot();
    this.publishPlanetary();
    return true;
  };
  respawn = () => {
    if (!useCombatStore.getState().respawnReady) return;
    if (this.multiplayer.enabled) {
      this.pause();
      this.awaitingRespawn = true;
      if (this.fleet.getSnapshot().profile) {
        if (!this.fleetCommand({ kind: 'recover' })) this.awaitingRespawn = false;
      } else this.multiplayer.network.action({ kind: 'respawn' });
      return;
    }
    if (this.fleet.getSnapshot().profile && !this.fleetCommand({ kind: 'recover' })) return;
    this.resetFlight('respawn');
    this.startFlight();
  };
  markReady = () => {
    const store = useFlightStore.getState();
    store.setRendererReady(true);
    if (!store.pauseMenuOpen) {
      this.resumePending = true;
      this.resumeFlight();
    }
  };
  rendererFailed = () => {
    this.visit?.dismiss(true);
    this.pause();
    this.engineAudio.stop();
    this.exploration.cancelJump('The renderer stopped. Journey cancelled safely.');
    useFlightStore.getState().setRendererReady(false);
  };

  private beginDestruction() {
    const simulation = this.combat.simulation;
    if (this.wreck || !simulation.player.health.destroyed || this.exploration.jump.busy) return;
    if (this.visit && !this.visit.shared) {
      simulation.stations?.remove(simulation.player.id);
      const profile = this.fleet.getSnapshot().profile;
      if (profile) this.visit.recover(profile, 'Ship lost. Insurance recovery required.');
      this.syncPilotKeys();
    }
    const id = this.multiplayer.network.latest?.playerId ?? simulation.player.id;
    const event = simulation.events.findLast(
      (candidate) => candidate.kind === 'destroyed' && candidate.shipId === id,
    );
    const point = event ? new Vector3().fromArray(event.position) : simulation.player.position;
    const explosion = simulation.effects.findLast(
      (effect) =>
        effect.kind === 'explosion' &&
        effect.team === 'player' &&
        effect.position.distanceToSquared(point) < 0.01,
    );
    // Keep the local blast on a presentation clock even when snapshots replace the effect list.
    this.wreck = {
      // Several pellets can strip the field and destroy the ship in one tick.
      shieldCollapsed: simulation.events.some(
        (hit) =>
          hit.kind === 'damage' &&
          hit.shipId === id &&
          hit.time === event?.time &&
          hit.shieldCollapsed,
      ),
      id: explosion?.id ?? event?.id ?? 0,
      kind: 'explosion',
      team: 'player',
      position: new Vector3().copy(point),
      age: 0,
      lifetime: DESTRUCTION_PLAYBACK_SECONDS,
    };
    this.pause();
    this.exploration.closeMap();
    useFlightStore.setState({ pauseMenuOpen: false });
    this.combat.publish();
  }

  private clearDestruction() {
    if (this.wreck) this.combat.audio.stop();
    this.wreck = null;
    this.awaitingRespawn = false;
    useCombatStore.setState({ respawnReady: false });
  }

  private syncDeparturePose() {
    this.controller.copyTransform(this.autopilotJumpPosition, this.autopilotJumpOrientation);
    this.exploration.syncPose(this.autopilotJumpPosition, this.autopilotJumpOrientation);
  }

  get canHold() {
    return (
      !!this.autopilotRequest &&
      !this.controller.flightLocked &&
      this.controller.surface.phase === 'flying' &&
      !this.combat.simulation.stations?.leases.has('player')
    );
  }

  setAutopilotHold(hold: boolean) {
    const current = this.autopilotRequest;
    if (!current || !!current.hold === hold || !this.canHold) return false;
    this.autopilotRequest = { ...current, hold, revision: ++this.autopilotRevision };
    if (!hold) this.manager?.releaseThrottle();
    this.publishPlanetary();
    return true;
  }

  goToMapDestination(systemId: string, contactId: string | null) {
    if (this.visit?.access.away) return;
    const { exploration } = this;
    const flight = useFlightStore.getState();
    if (
      !useExplorationStore.getState().overlay ||
      !flight.rendererReady ||
      exploration.jump.busy ||
      exploration.awaitingJumpClearance ||
      !this.controller.fuelFraction ||
      this.combat.simulation.player.health.destroyed ||
      (this.multiplayer.enabled && !this.multiplayer.network.active)
    )
      return;

    if (systemId !== exploration.world.definition.id) {
      if (!this.realm.metadata.hyperspace || exploration.jump.phase !== 'IDLE') return;
      const system = exploration.systems.find((candidate) => candidate.id === systemId);
      if (!system) return;
      const target = contactId === null ? null : arrivalTarget(system, contactId);
      if (contactId !== null && !target) return;
      exploration.selectDestination(systemId);
      this.disengageAutopilot();
      this.trackedShip = null;
      exploration.prepareDeparture(systemId, target?.contact);
      this.engageAutopilot({ kind: 'departure', id: systemId }, true);
      return;
    }

    if (!contactId || !exploration.world.positions.has(contactId)) return;
    exploration.selectTarget(contactId);
    exploration.closeMap();
    if (flight.pauseMenuOpen) {
      useFlightStore.setState({ pauseMenuOpen: false });
      this.resumePending = true;
      this.resumeFlight();
    }
    if (this.autopilotContactId === contactId) {
      this.setAutopilotHold(false);
      return;
    }
    const suggestion = this.contextSuggestion();
    if (suggestion?.kind === 'engage-autopilot' && suggestion.target.id === contactId)
      this.engageAutopilot(suggestion.target);
    else this.showContextFeedback('Autopilot unavailable', 'blocked', true);
  }

  private engageAutopilot(target: Pick<AutopilotRequest, 'id' | 'kind'>, plotted = false) {
    if (this.visit?.access.away) return;
    if (this.manager?.steering) {
      this.showContextFeedback('Release steering to engage autopilot', 'blocked', true);
      return;
    }
    if (
      (this.exploration.canDepart?.() && this.controller.surface.phase !== 'landed') ||
      !this.controller.fuelFraction ||
      (this.multiplayer.enabled && !this.multiplayer.network.active)
    ) {
      this.showContextFeedback('Autopilot unavailable', 'blocked', true);
      return;
    }
    if (target.kind === 'departure' && !plotted) {
      // The pilot may have cleared the lane since the last HUD sample.
      this.syncDeparturePose();
      if (this.exploration.departureLock?.id !== target.id) return;
    }
    this.autopilotRequest = {
      ...target,
      revision: ++this.autopilotRevision,
    };
    this.showContextFeedback('Autopilot engaged', 'confirmed', true);
    this.publishPlanetary();
  }

  private disengageAutopilot() {
    if (this.networkArrival?.contactId) {
      delete this.networkArrival.contactId;
      return true;
    }
    if (this.exploration.cancelAutomaticJump()) {
      this.multiplayer.network.cancelTravel();
      this.travelPermit = null;
      return true;
    }
    if (!this.autopilotRequest) return false;
    const capturing = this.autopilotRoute?.stage === 'Landing';
    this.autopilotRequest = undefined;
    this.autopilot.clear();
    if (capturing) this.cancelPadApproach();
    return true;
  }

  private manualAutopilotOverride() {
    const guidingDeparture = this.autopilotDepartureId !== null;
    if (!this.disengageAutopilot()) return;
    if (guidingDeparture) this.syncDeparturePose();
    this.showContextFeedback('Autopilot disengaged', 'confirmed', true);
    this.publishPlanetary();
  }

  private guideAutopilot = (input: Readonly<FlightInput>) => {
    const request = this.autopilotRequest;
    if (import.meta.env.DEV && this.labHold) {
      if (
        request ||
        this.multiplayer.enabled ||
        this.manager?.steering ||
        input.throttleAdjust ||
        input.throttlePreset ||
        input.boost ||
        this.exploration.world.definition.id !== this.scenario?.systemId
      )
        this.labHold = undefined;
      else return this.labHold;
    }
    if (!request) return null;
    const simulation = this.combat.simulation;
    return this.autopilot.guideShip(
      request,
      this.exploration.world,
      this.exploration.systems,
      simulation,
      simulation.player,
      input,
      this.multiplayer.enabled,
      request.kind === 'departure' ? this.exploration.departureLock?.point : undefined,
    );
  };

  private advanceAutopilot() {
    const request = this.autopilotRequest;
    if (!request) return;
    if (this.multiplayer.enabled && !this.multiplayer.network.active) {
      this.disengageAutopilot();
      this.publishPlanetary();
      return;
    }
    const route = this.multiplayer.enabled
      ? this.multiplayer.network.latest?.autopilot
      : this.autopilot.readout;
    const rejected =
      this.multiplayer.enabled &&
      route?.revision !== request.revision &&
      this.multiplayer.hasAcknowledgedAutopilot(request.revision);
    if (rejected || (route?.revision === request.revision && route.phase === 'blocked')) {
      this.disengageAutopilot();
      this.showContextFeedback(route?.reason ?? 'Autopilot unavailable', 'blocked', true);
      this.publishPlanetary();
      return;
    }
    if (route?.revision !== request.revision) return;
    if (request.kind !== 'departure') {
      if (route.stage === 'Landing') this.manager?.releaseThrottle();
      if (route.phase === 'arrived') {
        this.disengageAutopilot();
        // Clear the flight lock at touchdown, but keep the destination for the walk.
        const pin = this.storyPin;
        this.exploration.selectTarget(null);
        if (pin && this.atStorySite(pin.site)) this.pin = pin;
        this.showContextFeedback(route.stage, 'confirmed', true);
        this.publishPlanetary();
      }
      return;
    }
    if (route.phase === 'arrived') {
      this.disengageAutopilot();
      this.syncDeparturePose();
      const accepted = this.exploration.beginJump('autopilot');
      if (!accepted) {
        this.exploration.refreshDepartureWaypoint();
        this.showContextFeedback(
          useExplorationStore.getState().error ?? 'Launch lane blocked',
          'blocked',
          true,
        );
        this.publishPlanetary();
      }
    }
  }

  private sampleFlight = () => {
    if (this.manager) this.input = this.manager.sample();
    return this.input;
  };

  private step = (dt: number) => {
    if (this.combat.simulation.player.health.destroyed) {
      this.beginDestruction();
      return;
    }
    this.previousPosition.copy(this.currentPosition);
    this.previousOrientation.copy(this.currentOrientation);
    this.controller.setFlightMode('travel');
    this.presentation.beginStep(this.exploration.world.time);
    this.exploration.advanceWorld(dt);
    const input = this.sampleFlight();
    const parked = this.visit?.access.away;
    if (!parked) elapseInventory(this.fleet.loadout.inventory, dt);
    const guidance = parked ? undefined : this.guideAutopilot(input);
    if (this.cabinActive) this.cabin.step(this.combat.simulation, dt);
    this.combat.step(guidance ?? input, !parked && !this.cabinActive && !!this.manager?.firing, dt);
    if (this.storyMissions.length) {
      if (this.fleet.story?.active) this.observeDrive();
      else this.activities.step();
    }
    if (this.visit && !this.combat.simulation.player.health.destroyed) this.advanceVisit(dt);
    this.beginDestruction();
    this.controller.copyTransform(this.currentPosition, this.currentOrientation);
  };

  advance(delta: number, reducedMotion = false) {
    const perf = import.meta.env.DEV ? renderDiagnostics.profile : null;
    if (this.direction) {
      const owned = this.direction.owns;
      if (this.direction.advance(delta, reducedMotion, this.pilotActive)) {
        this.loop.reset();
        this.updateOrigin();
        this.audioMix.update(this.speech.current ? 1 : 0, delta);
        return;
      }
      if (owned) {
        this.releaseManualControls();
        this.syncPilotKeys();
        this.resetVersion++;
        delta = 0;
      }
    }
    const wreck = this.wreck;
    this.beginDestruction();
    if (!this.multiplayer.enabled && this.fleet.getSnapshot().profile) {
      let reward = 0;
      for (const event of this.combat.simulation.events) {
        if (event.id <= this.fleetRewardEvent) continue;
        this.fleetRewardEvent = event.id;
        if (
          event.kind === 'destroyed' &&
          event.sourceId === 'player' &&
          (event.shipId.includes(':patrol-') || raid(event.shipId))
        )
          reward++;
      }
      this.fleetClock += Math.min(delta, 0.1);
      const landed = this.controller.surface.phase === 'landed';
      if (
        this.combat.simulation.player.battleResult ||
        this.fleetClock >= 2 ||
        reward ||
        landed !== this.fleetLanded ||
        (this.wreck && !wreck)
      ) {
        this.fleetClock = 0;
        this.fleetLanded = landed;
        const start = perf ? performance.now() : 0;
        this.checkpointFleet({ reward });
        if (perf) {
          perf.time('checkpoint', performance.now() - start);
          perf.event('checkpoint');
        }
      }
    }
    const state = useFlightStore.getState();
    const flying = state.phase === 'flying' && !this.exploration.jump.busy;
    if (this.multiplayer.enabled) {
      const start = perf ? performance.now() : 0;
      this.multiplayer.advance(
        delta,
        this.sampleFlight,
        this.manager?.firing ?? false,
        !flying,
        this.autopilotRequest,
        this.guideAutopilot,
        this.visit?.shared &&
          this.visit.access.mode === 'walking' &&
          !this.visit.focus &&
          this.pilotActive
          ? this.visit.sampleKeys
          : undefined,
      );
      perf?.time('simulation', performance.now() - start);
      if (!this.exploration.jump.busy) {
        const snapshot = this.multiplayer.network.latest;
        if (snapshot) {
          this.exploration.synchronizeTime(snapshot.time + this.multiplayer.approachLead);
          this.presentation.sample(this.multiplayer.renderClock.time);
        }
        this.presentShip(this.combat.simulation.player, this.position, this.orientation);
        this.syncSharedVisit(delta);
      }
      this.telemetryElapsed += Math.min(delta, GAME_CONFIG.maxFrameTime);
      if (this.telemetryElapsed >= GAME_CONFIG.telemetryInterval) {
        state.publishTelemetry(
          {
            ...this.controller.getTelemetry(this.input),
            fuelBurnRate: this.multiplayer.fuelBurnRate,
          },
          this.telemetryElapsed,
        );
        this.publishPlanetary();
        this.telemetryElapsed %= GAME_CONFIG.telemetryInterval;
        if (!flying && !this.exploration.jump.busy)
          this.exploration.syncPose(this.position, this.orientation);
      }
      if (this.awaitingRespawn && !this.combat.simulation.player.health.destroyed) {
        this.clearDestruction();
        this.snapPose();
        this.resumePending = true;
        this.resumeFlight();
      }
    } else if (flying && (!this.conversation || this.conversation.focus)) {
      const start = perf ? performance.now() : 0;
      const wheelSlow =
        this.visit?.wheel.open &&
        this.mouseOwner === this.visit &&
        useMouseStore.getState().settings.wheelSlow;
      const alpha = this.loop.advance(wheelSlow ? delta * 0.2 : delta, this.step);
      perf?.time('simulation', performance.now() - start);
      this.combat.simulation.alpha = alpha;
      this.presentation.interpolate(this.exploration.world.time, alpha);
      this.position.lerpVectors(this.previousPosition, this.currentPosition, alpha);
      this.orientation.slerpQuaternions(this.previousOrientation, this.currentOrientation, alpha);
      this.telemetryElapsed += Math.min(delta, GAME_CONFIG.maxFrameTime);
      if (this.telemetryElapsed >= GAME_CONFIG.telemetryInterval) {
        state.publishTelemetry(this.controller.getTelemetry(this.input), this.telemetryElapsed);
        this.publishPlanetary();
        this.telemetryElapsed %= GAME_CONFIG.telemetryInterval;
        this.combat.publish();
      }
    } else this.loop.reset();
    this.updateCollisionForecast(delta);
    if (wreck && wreck === this.wreck) {
      if (!this.combat.simulation.player.health.destroyed) this.clearDestruction();
      else if (!this.background && wreck.age < wreck.lifetime) {
        const dt = Math.min(delta, GAME_CONFIG.maxFrameTime, wreck.lifetime - wreck.age);
        const sound = useCombatStore.getState().sound;
        if (sound && wreck.age === 0 && dt > 0) {
          if (wreck.shieldCollapsed) this.combat.audio.playDestructionCue('collapse');
          this.combat.audio.playDestructionCue('explosion');
        }
        wreck.age += dt;
        if (!this.multiplayer.enabled) this.combat.simulation.advanceVisuals(dt);
        if (wreck.age >= wreck.lifetime) {
          useCombatStore.setState({ respawnReady: true });
          if (sound) this.combat.audio.playDestructionCue('reveal');
        }
      }
    }
    if (flying && !this.visit?.access.away) this.advanceAutopilot();
    this.exploration.advance(
      delta,
      this.position,
      this.orientation,
      flying && !this.exploration.jump.busy,
      true,
    );
    this.combat.audio.update(
      this.combat.simulation,
      !this.background &&
        useCombatStore.getState().sound &&
        useFlightStore.getState().phase === 'flying',
      delta,
      state.cameraMode === 'cockpit',
      this.engineAudio.trafficBuffer,
      this.multiplayer.network.latest?.playerId,
      this.manager?.firing ?? false,
    );
    if (this.radioView && !this.radioConnected(this.radioView)) this.endSpeech(true);
    if (
      this.speech.current &&
      !this.conversation &&
      !this.missionRadio.active &&
      !this.radioView?.call &&
      this.visit?.focus?.target.verb !== 'talk'
    )
      this.speech.stop();
    this.combatActivity = this.combat.audio.activity;
    if (this.exploration.jump.busy) this.presentation.sample(this.exploration.world.time);
    if (this.journey.active && this.exploration.jump.busy)
      this.journey.sample(this.exploration.jump, this.position, this.orientation, reducedMotion);
    this.updateOrigin();
    this.updateFlightAudio(delta);
  }
}

const copilotEye = [0.85, 0.32, -2.04] as const;
