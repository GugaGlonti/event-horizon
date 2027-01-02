import { type ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SceneMessage } from '@/components/ui/SceneMessage';
import { chapterId, scenarios } from '@/engine/fleet/story/chapterOne/bindings';
import { CHARACTER_LAB_ID, MAIN_REALM_ID, realmMetadata } from '@/engine/realms/realmDirectory';
import type { ScenarioSetup } from '@/engine/realms/realmTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { restoreInspection } from '@/features/realms/inspectionStorage';
import { performanceCard } from '@/features/realms/RealmCard';
import { RealmPicker } from '@/features/realms/RealmPicker';
import { rememberRealm } from '@/features/realms/realmStorage';
import {
  type LauncherSelection,
  readTestLink,
  testFields,
  validSetup,
  writeTestLink,
} from '@/features/realms/testLinks';
import { useGameGestures } from '@/hooks/useGameGestures';

export interface RealmGameProps {
  session: FlightSession;
  onLeave: () => void;
  onReady: () => void;
  onFailure: (message?: string) => void;
  onCharacterStage?: () => void;
  onScenario: (scenarioId: string, setup?: ScenarioSetup) => void;
  setup?: ScenarioSetup | undefined;
}

type LaunchState =
  | {
      phase: 'chapter';
      Chapter: ComponentType<{ start: string; lab: boolean; onLeave: () => void }>;
      start: string;
      lab: boolean;
    }
  | { phase: 'performance'; Archive: ComponentType<{ onLeave: () => void }> }
  | { phase: 'selecting'; error?: string }
  | { phase: 'preparing'; selection: LauncherSelection; token: number }
  | {
      phase: 'assets';
      characters: boolean;
      Laboratory: ComponentType<{
        characters: boolean;
        onLeave: () => void;
        onStart: (scenarioId: string, resumeVisit?: boolean) => void;
      }>;
    }
  | {
      phase: 'loading' | 'active';
      Game: ComponentType<RealmGameProps>;
      props: RealmGameProps;
      token: number;
    };

export function RealmLauncher() {
  useGameGestures();
  const [state, setState] = useState<LaunchState>(() => {
    const selection = import.meta.env.DEV && readTestLink(new URLSearchParams(location.search));
    if (!selection) return { phase: 'selecting' };
    // Only reloading a previously opened visit can resume this tab’s saved pilot.
    const resumeVisit =
      selection.realmId === CHARACTER_LAB_ID &&
      history.state?.parkedScenario === selection.scenarioId;
    return { phase: 'preparing', selection: { ...selection, resumeVisit }, token: 0 };
  });
  const generation = useRef(0);
  const select = useCallback((selection: LauncherSelection) => {
    if (import.meta.env.DEV) {
      const fields = testFields(selection);
      if (fields) writeTestLink(fields);
    }
    const token = ++generation.current;
    setState({ phase: 'preparing', selection, token });
  }, []);
  const leave = useCallback(() => {
    generation.current++;
    if (import.meta.env.DEV && readTestLink(new URLSearchParams(location.search)))
      writeTestLink({});
    setState({ phase: 'selecting' });
  }, []);
  const main =
    state.phase === 'chapter'
      ? !state.lab
      : state.phase === 'preparing'
        ? state.selection.realmId === MAIN_REALM_ID
        : (state.phase === 'loading' || state.phase === 'active') &&
          !state.props.session.developerTools;
  useEffect(() => {
    if (!import.meta.env.DEV || main) return;
    const selecting = state.phase === 'selecting';
    function navigate() {
      const selection = readTestLink(new URLSearchParams(location.search));
      if (!selection && selecting) return;
      const token = ++generation.current;
      setState(selection ? { phase: 'preparing', selection, token } : { phase: 'selecting' });
    }
    window.addEventListener('popstate', navigate);
    return () => window.removeEventListener('popstate', navigate);
  }, [state.phase, main]);
  useEffect(() => {
    if (
      import.meta.env.DEV &&
      state.phase === 'selecting' &&
      state.error &&
      readTestLink(new URLSearchParams(location.search))
    )
      writeTestLink({}, true);
  }, [state]);
  useEffect(() => {
    if (state.phase !== 'preparing') return;
    const { selection, token } = state;
    const signal = new AbortController();
    const current = () => !signal.signal.aborted && generation.current === token;
    if (import.meta.env.DEV && selection.realmId === 'performance') {
      void import('@/features/performance/PerformanceRealm').then(
        ({ PerformanceRealm }) => {
          if (current()) setState({ phase: 'performance', Archive: PerformanceRealm });
        },
        (error: unknown) => {
          if (current()) setState({ phase: 'selecting', error: String(error) });
        },
      );
      return () => signal.abort();
    }
    const lab =
      import.meta.env.DEV &&
      selection.realmId === 'story-lab' &&
      scenarios.some((s) => s.id === selection.scenarioId);
    if (lab || (selection.realmId === MAIN_REALM_ID && selection.scenarioId === chapterId)) {
      const start = lab
        ? (selection.scenarioId?.slice(chapterId.length + 1) ?? 'credits')
        : 'credits';
      void import('@/features/story/chapterOne/ChapterGame').then(
        ({ ChapterGame }) => {
          if (current()) setState({ phase: 'chapter', Chapter: ChapterGame, start, lab });
        },
        (error) => {
          if (current()) setState({ phase: 'selecting', error: String(error) });
        },
      );
      return () => signal.abort();
    }
    if (
      import.meta.env.DEV &&
      (selection.realmId === CHARACTER_LAB_ID || selection.realmId === 'structure-lab') &&
      !selection.scenarioId
    ) {
      void import('@/features/assets/AssetsRealm').then(
        ({ AssetsRealm }) => {
          if (!current()) return;
          rememberRealm('structure-lab');
          setState({
            phase: 'assets',
            characters: selection.realmId === CHARACTER_LAB_ID,
            Laboratory: AssetsRealm,
          });
        },
        (error: unknown) => {
          if (current()) setState({ phase: 'selecting', error: String(error) });
        },
      );
      return () => signal.abort();
    }
    void Promise.all([
      import('@/engine/realms/realmWorlds'),
      import('@/app/App'),
      import('@/engine/realms/scenarioPose'),
      import('@/engine/world/SystemRuntime'),
    ])
      .then(
        ([
          { resolveRealm, withScenarioAsteroids, withTrialShip },
          { App, prepareFlightSession },
          { scenarioPose },
          { SystemRuntime },
        ]) => {
          if (!current()) return;
          const realm = resolveRealm(selection.realmId, import.meta.env.DEV);
          if (!realm) throw new Error('The selected realm is unavailable.');
          const preset =
            realm.scenarios.find((entry) => entry.id === selection.scenarioId) ??
            realm.scenarios[0];
          if (selection.scenarioId && selection.scenarioId !== preset?.id)
            throw new Error('The selected scenario is unavailable.');
          const setup = selection.setup;
          const configuredRealm = withScenarioAsteroids(realm, preset, setup);
          const scenario = withTrialShip(
            preset?.location.kind === 'surface' && setup
              ? {
                  ...preset,
                  location: {
                    ...preset.location,
                    altitude: setup.altitude ?? preset.location.altitude,
                    yaw:
                      setup.heading === undefined
                        ? (preset.location.yaw ?? 0)
                        : (setup.heading * Math.PI) / 180,
                  },
                }
              : preset && realm.metadata.id === 'ground-combat' && setup?.combatSetup
                ? { ...preset, combatSetup: setup.combatSetup }
                : preset,
            setup?.trialShip,
            realm.metadata.id,
            setup?.opponentShip,
          );
          const startSystemId =
            scenario?.systemId ??
            realm.systems.find((system) => system.id === selection.systemId)?.id ??
            realm.startSystemId;
          if (scenario) {
            const system = configuredRealm.systems.find((entry) => entry.id === startSystemId);
            if (!system) throw new Error('The selected scenario has no system.');
            scenarioPose(
              new SystemRuntime(system, setup?.time ?? scenario.time),
              scenario.location,
            );
          }
          const props: RealmGameProps = {
            session: prepareFlightSession(
              configuredRealm,
              scenario,
              startSystemId,
              setup?.time,
              selection.resumeVisit,
            ),
            setup,
            onLeave: leave,
            onReady: () => {
              if (generation.current !== token) return;
              if (import.meta.env.DEV && realm.metadata.category === 'TEST' && scenario) {
                // A fresh story run is a one-shot reset. Reload the resulting checkpoint.
                const linkScenario =
                  realm.metadata.id === 'story-lab' && scenario.id !== 'studio'
                    ? 'resume'
                    : scenario.id;
                writeTestLink({ realm: realm.metadata.id, scenario: linkScenario, ...setup }, true);
                if (realm.metadata.id === CHARACTER_LAB_ID && scenario.parked)
                  history.replaceState({ ...history.state, parkedScenario: scenario.id }, '');
              }
              rememberRealm(realm.metadata.id);
              setState((previous) =>
                previous.phase === 'loading' && previous.token === token
                  ? { ...previous, phase: 'active' }
                  : previous,
              );
            },
            onFailure: (message) => {
              if (generation.current !== token) return;
              generation.current++;
              setState({
                phase: 'selecting',
                error:
                  message ??
                  'The flight deck could not start. Check WebGL 2 and hardware acceleration.',
              });
            },
            ...(import.meta.env.DEV && realm.metadata.id === CHARACTER_LAB_ID
              ? {
                  onCharacterStage: () => {
                    if (generation.current === token) select({ realmId: CHARACTER_LAB_ID });
                  },
                }
              : {}),
            onScenario: (scenarioId, setup) => {
              if (
                generation.current === token &&
                import.meta.env.DEV &&
                realm.metadata.category === 'TEST' &&
                realm.scenarios.some((entry) => entry.id === scenarioId) &&
                validSetup(setup)
              )
                select({
                  realmId: realm.metadata.id,
                  scenarioId,
                  ...(setup ? { setup } : {}),
                });
            },
          };
          if (import.meta.env.DEV && scenario?.inspection) restoreInspection(props.session);
          setState({ phase: 'loading', Game: App, props, token });
        },
      )
      .catch((error: unknown) => {
        if (current())
          setState({
            phase: 'selecting',
            error: error instanceof Error ? error.message : 'Realm loading failed.',
          });
      });
    return () => signal.abort();
  }, [state, leave, select]);

  useEffect(() => {
    if (state.phase !== 'preparing' && state.phase !== 'loading') return;
    const timer = setTimeout(() => {
      if (generation.current !== state.token) return;
      generation.current++;
      setState({
        phase: 'selecting',
        error: 'Realm preparation timed out. Check the connection and WebGL 2, then try again.',
      });
    }, 30000);
    return () => clearTimeout(timer);
  }, [state]);

  if (state.phase === 'selecting')
    return <RealmPicker testsEnabled={import.meta.env.DEV} onSelect={select} error={state.error} />;
  if (state.phase === 'preparing')
    return <LoadingRealm id={state.selection.realmId} cancel={leave} />;
  if (state.phase === 'performance') return <state.Archive onLeave={leave} />;
  if (state.phase === 'chapter')
    return <state.Chapter start={state.start} lab={state.lab} onLeave={leave} />;
  if (state.phase === 'assets')
    return (
      <state.Laboratory
        characters={state.characters}
        onLeave={leave}
        onStart={(scenarioId, resumeVisit = false) =>
          select({ realmId: CHARACTER_LAB_ID, scenarioId, resumeVisit })
        }
      />
    );
  const { Game, props, token } = state;
  return (
    <>
      <Game key={token} {...props} />
      {state.phase === 'loading' && (
        <LoadingRealm id={props.session.realm.metadata.id} cancel={leave} />
      )}
    </>
  );
}

function LoadingRealm({ id, cancel }: { id: LauncherSelection['realmId']; cancel: () => void }) {
  const name = id === performanceCard.id ? performanceCard.name : realmMetadata(id)?.name;
  return (
    <section className="fixed inset-0 z-50 bg-space" aria-label="Realm loading" aria-busy="true">
      <SceneMessage title={`Loading ${name ?? 'realm'}…`}>
        Preparing the selected scene.
      </SceneMessage>
      <InstrumentButton className="absolute right-8 top-8" onClick={cancel}>
        Cancel realm loading
      </InstrumentButton>
    </section>
  );
}
