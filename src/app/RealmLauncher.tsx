import { type ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SceneMessage } from '@/components/ui/SceneMessage';
import { CHARACTER_LAB_ID } from '@/engine/realms/realmDirectory';
import type { RealmSelection, ScenarioSetup } from '@/engine/realms/realmTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { RealmPicker } from '@/features/realms/RealmPicker';
import { rememberRealm } from '@/features/realms/realmStorage';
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
  | { phase: 'selecting'; error?: string }
  | { phase: 'preparing'; selection: RealmSelection; token: number }
  | {
      phase: 'characters';
      Laboratory: ComponentType<{
        onLeave: () => void;
        onStart: (scenarioId: string, resumeVisit?: boolean) => void;
      }>;
    }
  | { phase: 'inspection'; Laboratory: ComponentType<{ onLeave: () => void }> }
  | {
      phase: 'loading' | 'active';
      Game: ComponentType<RealmGameProps>;
      props: RealmGameProps;
      token: number;
    };

export function RealmLauncher() {
  useGameGestures();
  const [state, setState] = useState<LaunchState>({ phase: 'selecting' });
  const generation = useRef(0);
  const select = useCallback((selection: RealmSelection) => {
    const token = ++generation.current;
    setState({ phase: 'preparing', selection, token });
  }, []);
  const leave = useCallback(() => {
    generation.current++;
    setState({ phase: 'selecting' });
  }, []);
  useEffect(() => {
    if (state.phase !== 'preparing') return;
    const { selection, token } = state;
    const signal = new AbortController();
    const current = () => !signal.signal.aborted && generation.current === token;
    if (import.meta.env.DEV && selection.realmId === CHARACTER_LAB_ID && !selection.scenarioId) {
      void import('@/features/characters/CharacterLaboratory').then(
        ({ CharacterLaboratory }) => {
          if (!current()) return;
          rememberRealm(CHARACTER_LAB_ID);
          setState({ phase: 'characters', Laboratory: CharacterLaboratory });
        },
        (error: unknown) => {
          if (current()) setState({ phase: 'selecting', error: String(error) });
        },
      );
      return () => signal.abort();
    }
    if (
      import.meta.env.DEV &&
      (selection.realmId === 'asset-lab' || selection.realmId === 'structure-lab')
    ) {
      const laboratory =
        selection.realmId === 'structure-lab'
          ? import('@/features/structures/StructureLaboratory').then(
              (module) => module.StructureLaboratory,
            )
          : import('@/features/assets/AssetLaboratory').then((module) => module.AssetLaboratory);
      void laboratory.then(
        (Laboratory) => {
          if (!current()) return;
          rememberRealm(selection.realmId);
          setState({ phase: 'inspection', Laboratory });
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
          { resolveRealm, withScenarioAsteroids },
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
          const scenario =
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
              : preset;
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
              const { time, altitude, heading } = setup ?? {};
              const between = (value: number | undefined, min: number, max: number) =>
                value === undefined || (Number.isFinite(value) && value >= min && value <= max);
              if (
                generation.current === token &&
                import.meta.env.DEV &&
                realm.metadata.category === 'TEST' &&
                realm.scenarios.some((entry) => entry.id === scenarioId) &&
                between(time, 0, 1000000) &&
                between(altitude, 30, 500000) &&
                between(heading, -180, 180)
              )
                select({
                  realmId: realm.metadata.id,
                  scenarioId,
                  ...(setup ? { setup } : {}),
                });
            },
          };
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
  if (state.phase === 'preparing') return <LoadingRealm cancel={leave} />;
  if (state.phase === 'characters')
    return (
      <state.Laboratory
        onLeave={leave}
        onStart={(scenarioId, resumeVisit = false) =>
          select({ realmId: CHARACTER_LAB_ID, scenarioId, resumeVisit })
        }
      />
    );
  if (state.phase === 'inspection') return <state.Laboratory onLeave={leave} />;
  const { Game, props, token } = state;
  return (
    <>
      <Game key={token} {...props} />
      {state.phase === 'loading' && <LoadingRealm cancel={leave} />}
    </>
  );
}

function LoadingRealm({ cancel }: { cancel: () => void }) {
  return (
    <section className="fixed inset-0 z-50 bg-space" aria-label="Realm loading" aria-busy="true">
      <SceneMessage title="Preparing the flight deck…">Loading the selected realm.</SceneMessage>
      <InstrumentButton className="absolute right-8 top-8" onClick={cancel}>
        Cancel realm loading
      </InstrumentButton>
    </section>
  );
}
