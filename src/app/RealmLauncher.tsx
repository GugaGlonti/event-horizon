import {
  type ComponentType,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SceneMessage } from '@/components/ui/SceneMessage';
import {
  ASSET_LIBRARY_NAME,
  CHARACTER_LAB_ID,
  CHARACTER_LAB_NAME,
  MAIN_REALM_ID,
  realmMetadata,
  STORY_LAB_ID,
} from '@/engine/realms/realmDirectory';
import type { ScenarioSetup } from '@/engine/realms/realmTypes';
import type { LibraryReturn } from '@/features/assets/useLibraryNavigation';
import type { FlightSession } from '@/features/flight/FlightSession';
import { restoreInspection } from '@/features/realms/inspectionStorage';
import {
  type AssetDestination,
  isPlay,
  type LaunchDestination,
  scenarioDestination,
  walkingChooser,
} from '@/features/realms/launchDestinations';
import { performanceCard } from '@/features/realms/launcherCards';
import { type PickerPosition, RealmPicker } from '@/features/realms/RealmPicker';
import { rememberRealm } from '@/features/realms/realmStorage';
import { readTestLink, testFields, validSetup, writeTestLink } from '@/features/realms/testLinks';
import { useGameGestures } from '@/hooks/useGameGestures';

export interface RealmGameProps {
  session: FlightSession;
  onLeave: () => void;
  onReady: () => void;
  onFailure: (message?: string) => void;
  onCharacterStage?: () => void;
  libraryReturn?: boolean;
  onScenario: (scenarioId: string, setup?: ScenarioSetup) => void;
  setup?: ScenarioSetup | undefined;
}

type LaunchState =
  | {
      phase: 'chapter';
      token: number;
      Chapter: ComponentType<{ start: string; lab: boolean; onLeave: () => void }>;
      start: string;
      lab: boolean;
    }
  | { phase: 'performance'; token: number; Archive: ComponentType<{ onLeave: () => void }> }
  | { phase: 'selecting'; error?: string }
  | { phase: 'preparing'; destination: LaunchDestination; token: number }
  | {
      phase: 'assets';
      token: number;
      destination: AssetDestination;
      restore?: LibraryReturn | undefined;
      Laboratory: ComponentType<{
        restore?: LibraryReturn | undefined;
        destination: AssetDestination;
        historyGuard: RefObject<(() => boolean) | null>;
        onLeave: () => void;
        onStart: (scenarioId: string, resumeVisit: boolean, source: LibraryReturn) => void;
      }>;
    }
  | {
      phase: 'loading' | 'active';
      Game: ComponentType<RealmGameProps>;
      props: RealmGameProps;
      token: number;
    };

function linkedDestination() {
  if (import.meta.env.DEV) return readTestLink(new URLSearchParams(location.search));
}

export function RealmLauncher() {
  useGameGestures();
  const [state, setState] = useState<LaunchState>(() => {
    const destination = linkedDestination();
    if (!destination) return { phase: 'selecting' };
    // Only reloading a previously opened visit can resume this tab’s saved pilot.
    if (
      destination.kind === 'scenario' &&
      destination.realmId === CHARACTER_LAB_ID &&
      history.state?.parkedScenario === destination.scenarioId
    )
      return { phase: 'preparing', destination: { ...destination, resumeVisit: true }, token: 0 };
    return { phase: 'preparing', destination, token: 0 };
  });
  const generation = useRef(0);
  // The preceding history entry owns the validated URL. Keep transient UI state
  // in this tab only, never on a scenario, session, or network request.
  const caller = useRef<{
    href: string;
    Laboratory: Extract<LaunchState, { phase: 'assets' }>['Laboratory'];
    restore: LibraryReturn;
  } | null>(null);
  const historyGuard = useRef<(() => boolean) | null>(null);
  const [position, setPosition] = useState<PickerPosition>();
  const select = useCallback((destination: LaunchDestination, replace = false) => {
    if (!import.meta.env.DEV && !isPlay(destination)) return;
    if (import.meta.env.DEV) {
      const fields = testFields(destination);
      if (fields) writeTestLink(fields, replace && !!caller.current);
    }
    const token = ++generation.current;
    setState({ phase: 'preparing', destination, token });
  }, []);
  const returnToCaller = useCallback((error = '') => {
    if (!caller.current) return false;
    generation.current++;
    caller.current.restore.notice = error;
    history.back();
    return true;
  }, []);
  const fail = useCallback(
    (error: string) => {
      if (returnToCaller(error)) return;
      generation.current++;
      setState({ phase: 'selecting', error });
    },
    [returnToCaller],
  );
  const leave = useCallback(() => {
    caller.current = null;
    generation.current++;
    if (linkedDestination()) writeTestLink({});
    setState({ phase: 'selecting' });
  }, []);
  const main =
    state.phase === 'chapter'
      ? !state.lab
      : state.phase === 'preparing'
        ? isPlay(state.destination)
        : (state.phase === 'loading' || state.phase === 'active') &&
          !state.props.session.developerTools;
  useEffect(() => {
    if (!import.meta.env.DEV || main) return;
    const selecting = state.phase === 'selecting';
    const library = state.phase === 'assets';
    function navigate() {
      const destination = linkedDestination();
      if (!destination && selecting) return;
      if (library && historyGuard.current?.() === false) return;
      const source = caller.current;
      caller.current = null;
      if (
        source &&
        source.href === location.href &&
        (destination?.kind === 'library' || destination?.kind === 'course')
      ) {
        setState({
          phase: 'assets',
          token: ++generation.current,
          destination,
          Laboratory: source.Laboratory,
          restore: source.restore,
        });
        return;
      }
      // Keep the catalogue, drafts and pending survey alive during library history traversal.
      if (library && (destination?.kind === 'library' || destination?.kind === 'course')) {
        setState((current) => (current.phase === 'assets' ? { ...current, destination } : current));
        return;
      }
      const token = ++generation.current;
      setState(destination ? { phase: 'preparing', destination, token } : { phase: 'selecting' });
    }
    window.addEventListener('popstate', navigate);
    return () => window.removeEventListener('popstate', navigate);
  }, [state.phase, main]);
  useEffect(() => {
    if (import.meta.env.DEV && state.phase === 'selecting' && state.error && linkedDestination())
      writeTestLink({}, true);
  }, [state]);
  useEffect(() => {
    if (state.phase !== 'preparing') return;
    const { destination, token } = state;
    const signal = new AbortController();
    const current = () => !signal.signal.aborted && generation.current === token;
    async function prepare() {
      if (destination.kind === 'chapter') {
        const { ChapterGame } = await import('@/features/story/chapterOne/ChapterGame');
        if (current())
          setState({
            phase: 'chapter',
            token,
            Chapter: ChapterGame,
            start: destination.start,
            lab: !isPlay(destination),
          });
        return;
      }
      if (destination.kind === 'performance') {
        if (import.meta.env.DEV) {
          const { PerformanceRealm } = await import('@/features/performance/PerformanceRealm');
          if (current()) setState({ phase: 'performance', token, Archive: PerformanceRealm });
        }
        return;
      }
      if (destination.kind === 'library' || destination.kind === 'course') {
        if (import.meta.env.DEV) {
          const { AssetsRealm } = await import('@/features/assets/AssetsRealm');
          if (!current()) return;
          if (destination.kind === 'library' && !walkingChooser(destination))
            rememberRealm('structure-lab');
          setState({ phase: 'assets', token, destination, Laboratory: AssetsRealm });
        }
        return;
      }

      const realmId = destination.kind === 'main' ? MAIN_REALM_ID : destination.realmId;
      const systemId = destination.kind === 'main' ? destination.systemId : undefined;
      const request = destination.kind === 'scenario' ? destination : undefined;
      const [
        { resolveRealm, withScenarioAsteroids, withTrialShip },
        { App, prepareFlightSession },
        { scenarioPose },
        { SystemRuntime },
      ] = await Promise.all([
        import('@/engine/realms/realmWorlds'),
        import('@/app/App'),
        import('@/engine/realms/scenarioPose'),
        import('@/engine/world/SystemRuntime'),
      ]);
      if (!current()) return;
      const realm = resolveRealm(realmId, import.meta.env.DEV);
      if (!realm) throw new Error('The selected realm is unavailable.');
      const preset =
        request?.scenarioId === undefined
          ? realm.scenarios[0]
          : realm.scenarios.find((entry) => entry.id === request.scenarioId);
      if (request && !preset) throw new Error('The selected scenario is unavailable.');
      const setup = request?.setup;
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
        realm.systems.find((system) => system.id === systemId)?.id ??
        realm.startSystemId;
      if (scenario) {
        const system = configuredRealm.systems.find((entry) => entry.id === startSystemId);
        if (!system) throw new Error('The selected scenario has no system.');
        scenarioPose(new SystemRuntime(system, setup?.time ?? scenario.time), scenario.location);
      }
      const props: RealmGameProps = {
        session: prepareFlightSession(
          configuredRealm,
          scenario,
          startSystemId,
          setup?.time,
          request?.realmId === CHARACTER_LAB_ID && request.resumeVisit,
        ),
        setup,
        onLeave: () => {
          if (generation.current === token) leave();
        },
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
          fail(
            message ?? 'The flight deck could not start. Check WebGL 2 and hardware acceleration.',
          );
        },
        ...(import.meta.env.DEV && realm.metadata.id === CHARACTER_LAB_ID
          ? {
              libraryReturn: !!caller.current && !caller.current.restore.stage,
              onCharacterStage: () => {
                if (generation.current !== token) return;
                if (caller.current?.restore.stage) caller.current.restore.closeCourse = true;
                if (!returnToCaller()) select({ kind: 'library', tab: 'characters' });
              },
            }
          : {}),
        onScenario: (scenarioId, setup) => {
          if (
            generation.current === token &&
            import.meta.env.DEV &&
            realm.metadata.category === 'TEST' &&
            realm.metadata.id !== 'structure-lab' &&
            realm.scenarios.some((entry) => entry.id === scenarioId) &&
            validSetup(setup)
          )
            select(scenarioDestination(realm.metadata.id, scenarioId, setup), true);
        },
      };
      if (import.meta.env.DEV && scenario?.inspection) restoreInspection(props.session);
      setState({ phase: 'loading', Game: App, props, token });
    }
    void prepare().catch((error: unknown) => {
      if (current()) fail(error instanceof Error ? error.message : 'Realm loading failed.');
    });
    return () => signal.abort();
  }, [state, leave, select, fail, returnToCaller]);

  useEffect(() => {
    if (state.phase !== 'preparing' && state.phase !== 'loading') return;
    const timer = setTimeout(() => {
      if (generation.current !== state.token) return;
      fail('Realm preparation timed out. Check the connection and WebGL 2, then try again.');
    }, 30000);
    return () => clearTimeout(timer);
  }, [state, fail]);

  if (state.phase === 'selecting')
    return (
      <RealmPicker
        restore={position}
        onSelect={(destination, next) => {
          setPosition(next);
          select(destination);
        }}
        error={state.error}
      />
    );
  const cancel = () => {
    if (generation.current === state.token && !returnToCaller()) leave();
  };
  if (state.phase === 'preparing')
    return <LoadingRealm name={destinationName(state.destination)} cancel={cancel} />;
  const exit = () => {
    if (generation.current === state.token) leave();
  };
  if (state.phase === 'performance') return <state.Archive key={state.token} onLeave={exit} />;
  if (state.phase === 'chapter')
    return <state.Chapter key={state.token} start={state.start} lab={state.lab} onLeave={exit} />;
  if (state.phase === 'assets')
    return (
      <state.Laboratory
        key={state.token}
        destination={state.destination}
        historyGuard={historyGuard}
        onLeave={exit}
        restore={state.restore}
        onStart={(scenarioId, resumeVisit, restore) => {
          if (!import.meta.env.DEV || generation.current !== state.token) return;
          const source = linkedDestination();
          if (source?.kind !== 'library' && source?.kind !== 'course') return;
          caller.current = {
            href: restore.replaceCourse ?? location.href,
            Laboratory: state.Laboratory,
            restore,
          };
          select(
            { kind: 'scenario', realmId: CHARACTER_LAB_ID, scenarioId, resumeVisit },
            !!restore.replaceCourse,
          );
        }}
      />
    );
  const { Game, props, token } = state;
  return (
    <>
      <Game key={token} {...props} />
      {state.phase === 'loading' && (
        <LoadingRealm name={props.session.realm.metadata.name} cancel={cancel} />
      )}
    </>
  );
}

function destinationName(destination: LaunchDestination) {
  switch (destination.kind) {
    case 'performance':
      return performanceCard.name;
    case 'library':
      return walkingChooser(destination) ? 'Characters & Walking' : ASSET_LIBRARY_NAME;
    case 'course':
      return CHARACTER_LAB_NAME;
    case 'chapter':
      return realmMetadata(isPlay(destination) ? MAIN_REALM_ID : STORY_LAB_ID)?.name;
    case 'main':
      return realmMetadata(MAIN_REALM_ID)?.name;
    case 'scenario':
      return realmMetadata(destination.realmId)?.name;
  }
}

function LoadingRealm({ name, cancel }: { name: string | undefined; cancel: () => void }) {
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
