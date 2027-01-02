import { lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import type { RealmGameProps } from '@/app/RealmLauncher';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SceneMessage } from '@/components/ui/SceneMessage';
import type { RealmId } from '@/engine/realms/realmDirectory';
import { CHARACTER_LAB_ID, FLEET_LAB_ID } from '@/engine/realms/realmDirectory';
import type { RealmDefinition, RealmScenario } from '@/engine/realms/realmTypes';
import { setRenderTracing } from '@/engine/rendering/renderDiagnostics';
import { ExplorationOverlay } from '@/features/exploration/components/ExplorationOverlay';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import { FlightHud } from '@/features/flight/components/FlightHud';
import type { FlightPathView } from '@/features/flight/components/FlightPath';
import { FlightSession } from '@/features/flight/FlightSession';
import { useFlightFocus } from '@/features/flight/useFlightFocus';
import { MultiplayerHud } from '@/features/multiplayer/MultiplayerPanel';
import { LaboratoryPanel } from '@/features/realms/LaboratoryPanel';
import { exposeLaboratoryStatus } from '@/features/realms/laboratoryStatus';
import { computerVoice, pauseWhenUnfocused, rememberSystem } from '@/features/realms/realmStorage';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';
import { useStationStore } from '@/stores/stationStore';

const SpaceScene = lazy(() => import('@/features/space/components/SpaceScene'));
const preferences = new Map<
  RealmId,
  {
    scene: ReturnType<typeof useSceneStore.getState>;
    flight: ReturnType<typeof useFlightStore.getState>;
    combatSound: boolean;
    jumpSound: boolean;
  }
>();
let previousRealm: RealmId | undefined;

function resetRealmReadModels(id: RealmId) {
  if (previousRealm)
    preferences.set(previousRealm, {
      scene: useSceneStore.getState(),
      flight: useFlightStore.getState(),
      combatSound: useCombatStore.getState().sound,
      jumpSound: useExplorationStore.getState().soundEnabled,
    });
  previousRealm = id;
  const saved = preferences.get(id);
  useFlightStore.setState(useFlightStore.getInitialState(), true);
  useFlightStore.setState({
    pauseWhenUnfocused: saved?.flight.pauseWhenUnfocused ?? pauseWhenUnfocused(id),
    computerVoice: saved?.flight.computerVoice ?? computerVoice(id),
  });
  useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  useCombatStore.setState(useCombatStore.getInitialState(), true);
  useMultiplayerStore.setState(useMultiplayerStore.getInitialState(), true);
  usePlanetaryStore.setState(usePlanetaryStore.getInitialState(), true);
  useStationStore.setState(useStationStore.getInitialState(), true);
  useRenderStatsStore.setState(useRenderStatsStore.getInitialState(), true);
  useSceneStore.setState(saved?.scene ?? useSceneStore.getInitialState(), true);
  useSceneStore.setState({ labDiagnostics: false, labDebugMode: null, labInspection: false });
  setRenderTracing(new URLSearchParams(location.search).has('renderDebug'));
  if (saved) {
    useFlightStore.setState({
      cameraMode: saved.flight.cameraMode,
      engineSound: saved.flight.engineSound,
      collisionSound: saved.flight.collisionSound,
      speechEnabled: saved.flight.speechEnabled,
      speechVolume: saved.flight.speechVolume,
    });
    useCombatStore.setState({ sound: saved.combatSound });
    useExplorationStore.setState({ soundEnabled: saved.jumpSound });
  }
}

export function prepareFlightSession(
  realm: RealmDefinition,
  scenario: RealmScenario | undefined,
  startSystemId: string,
  time?: number,
  resumeVisit = false,
) {
  resetRealmReadModels(realm.metadata.id);
  return new FlightSession(
    realm,
    scenario,
    startSystemId,
    time ?? scenario?.time,
    realm.metadata.category === 'MAIN' ||
      realm.metadata.id === FLEET_LAB_ID ||
      (import.meta.env.DEV &&
        (realm.metadata.id === CHARACTER_LAB_ID ||
          realm.metadata.id === 'structure-lab' ||
          realm.metadata.id === 'ground-combat' ||
          realm.metadata.id === 'story-lab')),
    resumeVisit,
  );
}

export function App({
  session,
  setup,
  onLeave,
  onReady,
  onFailure,
  onScenario,
  onCharacterStage,
  libraryReturn,
}: RealmGameProps) {
  const { realm, scenario } = session;
  const vignette = useSceneStore((state) => state.graphics.effects);
  const dead = useCombatStore((state) => state.readout.dead);
  const viewport = useRef<HTMLElement>(null);
  const flightView = useRef<HTMLDivElement>(null);
  useFlightFocus(viewport);
  const pathRef = useRef<FlightPathView>(null);
  const markersRef = useRef<NavigationMarkerView>(null);
  const guidanceRef = useRef<CollisionGuidanceView>(null);
  const ready = useFlightStore((state) => state.rendererReady);
  const stopRenderer = useCallback(
    (message?: string) => {
      session.rendererFailed();
      onFailure(message);
    },
    [session, onFailure],
  );
  const handleContextLoss = useCallback(
    () => stopRenderer('The graphics context was lost. Choose a start to fly again.'),
    [stopRenderer],
  );

  useEffect(() => {
    if (!viewport.current) return;
    const detach = session.attach(viewport.current);
    if (
      import.meta.env.DEV &&
      realm.metadata.id === CHARACTER_LAB_ID &&
      scenario?.parked &&
      scenario.location.kind === 'berth'
    ) {
      const { player, stations } = session.combat.simulation;
      const lease = stations?.leases.get(player.id);
      if (
        !player.health.destroyed &&
        (lease?.stationId !== scenario.location.station ||
          lease.portId !== scenario.location.port ||
          lease.approach)
      ) {
        onFailure('The selected berth could not be reserved. Choose another start or try again.');
      }
    }
    return detach;
  }, [session, realm, scenario, onFailure]);
  useEffect(() => {
    if (ready && session.developerTools) return exposeLaboratoryStatus(session);
  }, [ready, session]);
  useEffect(() => {
    if (!ready) return;
    const save = () => {
      const { systemId, jump } = useExplorationStore.getState();
      if (
        (jump.phase === 'IDLE' || jump.phase === 'COOLDOWN') &&
        realm.systems.some((entry) => entry.id === systemId)
      )
        rememberSystem(realm.metadata.id, systemId);
    };
    save();
    return useExplorationStore.subscribe((state, previous) => {
      if (state.systemId !== previous.systemId || state.jump.phase !== previous.jump.phase) save();
    });
  }, [ready, realm]);

  return (
    <main
      ref={viewport}
      tabIndex={-1}
      aria-label="Event Horizon flight simulator"
      data-active-realm={realm.metadata.id}
      data-scenario={scenario?.id}
      className="relative isolate h-svh min-h-[560px] w-full overflow-hidden bg-space outline-none"
    >
      <SceneErrorBoundary onError={stopRenderer}>
        <div ref={flightView} className="flight-viewport absolute inset-0 -z-2">
          <Suspense
            fallback={
              <SceneMessage title="Preparing the flight deck…">
                Loading shared flight assets.
              </SceneMessage>
            }
          >
            <SpaceScene
              session={session}
              pathRef={pathRef}
              markersRef={markersRef}
              guidanceRef={guidanceRef}
              onContextLost={handleContextLoss}
              onReady={() => {
                session.markReady();
                onReady();
              }}
            />
          </Suspense>
        </div>
        {vignette && (
          <div
            className="pointer-events-none absolute inset-0 -z-1 bg-vignette shadow-vignette"
            aria-hidden="true"
          />
        )}
        <FlightHud
          flightView={flightView}
          session={session}
          pathRef={pathRef}
          markersRef={markersRef}
          guidanceRef={guidanceRef}
          onLeave={onLeave}
          testSetup={{ onScenario, setup, onCharacterStage, libraryReturn }}
          laboratory={
            session.developerTools ? (
              <LaboratoryPanel
                session={session}
                onScenario={onScenario}
                setup={setup}
                onReturn={libraryReturn ? onCharacterStage : undefined}
              />
            ) : undefined
          }
        />
        {realm.metadata.multiplayer && <MultiplayerHud session={session} />}
        <ExplorationOverlay session={session} />
        {dead && (
          <InstrumentButton onClick={onLeave} className="absolute right-8 top-8 z-40">
            Return to realm selection
          </InstrumentButton>
        )}
      </SceneErrorBoundary>
    </main>
  );
}
