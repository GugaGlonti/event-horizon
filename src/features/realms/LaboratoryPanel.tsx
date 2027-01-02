import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { ENCOUNTER_CONFIG } from '@/engine/combat/config';
import { setRenderTracing } from '@/engine/rendering/renderDiagnostics';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';
import {
  InspectionControls,
  ScenarioControls,
  type ScenarioProps,
  useOfflineLab,
} from './ScenarioControls';

const input = 'mt-1 block w-full border border-line bg-space px-3 py-2 text-phosphor outline-focus';

export function LaboratoryPanel({
  session,
  onScenario,
  setup,
  onReturn,
}: ScenarioProps & { onReturn: (() => void) | undefined }) {
  const scenario = session.scenario;
  const [count, setCount] = useState<number>(3);
  const [notice, setNotice] = useState('');
  const [flightFov, setFlightFov] = useState(session.labFlightFov?.toString() ?? '');
  const offline = useOfflineLab();
  const diagnostics = useSceneStore((state) => state.labDiagnostics);
  const debugMode = useSceneStore((state) => state.labDebugMode);
  const raw = useRenderStatsStore((state) => state.captureResult);
  const complete = useRenderStatsStore((state) => state.captureComplete);
  if (!session.developerTools || !scenario) return null;

  function exportReport() {
    if (!complete || !scenario || !raw) return;
    const world = session.exploration.world;
    const scene = useSceneStore.getState();
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const record = {
      realmId: session.realm.metadata.id,
      scenarioId: scenario.id,
      setup: { ...setup, location: scenario.location, time: session.scenarioTime ?? 0 },
      worldSeed: world.definition.environment.seed,
      surfaceSeeds: world.definition.bodies.map((body) => [
        body.id,
        body.terrain?.seed ?? body.surface.seed,
      ]),
      browser: navigator.userAgent,
      hardware: { logicalProcessors: navigator.hardwareConcurrency || null },
      revision: import.meta.env.VITE_BUILD_REVISION ?? null,
      graphics: scene.celestialQuality,
      graphicsOptions: scene.graphics,
      mode: import.meta.env.MODE,
      gpuMs: null,
      heapBytes: memory?.usedJSHeapSize ?? null,
      metrics: JSON.parse(raw) as unknown,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${record.realmId}-${record.scenarioId}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-label="Test realm developer controls" className="space-y-5 normal-case text-xs">
      {onReturn && <InstrumentButton onClick={onReturn}>Back to library</InstrumentButton>}
      <ScenarioControls session={session} onScenario={onScenario} setup={setup} />
      {session.realm.metadata.hyperspace && (
        <fieldset className="border border-line p-4" disabled={!offline}>
          <legend className="px-2 uppercase tracking-wide text-instrument">
            Transition testing
          </legend>
          <InstrumentButton
            onClick={() => {
              if (session.failNextLabJump())
                setNotice('The next offline destination preparation will fail.');
            }}
          >
            Fail next destination load
          </InstrumentButton>
        </fieldset>
      )}
      {session.combat.manualEncounters && (
        <fieldset
          className="flex flex-wrap items-end gap-3 border border-line p-4"
          disabled={!offline}
        >
          <legend className="px-2 uppercase tracking-wide text-instrument">Encounter</legend>
          <label className="w-26">
            Hostile count
            <input
              type="number"
              min={1}
              max={ENCOUNTER_CONFIG.maximumEnemies}
              className={input}
              value={count}
              onChange={(event) =>
                setCount(
                  Math.min(
                    ENCOUNTER_CONFIG.maximumEnemies,
                    Math.max(1, Math.floor(Number(event.target.value) || 1)),
                  ),
                )
              }
            />
          </label>
          <InstrumentButton
            onClick={() =>
              setNotice(
                session.startLabEncounter(count)
                  ? 'Encounter staged. Close the menu to fly.'
                  : 'Reset the current encounter before staging another.',
              )
            }
          >
            Stage patrol
          </InstrumentButton>
          <InstrumentButton
            onClick={() =>
              setNotice(
                session.startLabEncounter(1, true)
                  ? 'Practice target staged. Close the menu to fly.'
                  : 'Reset the current encounter before staging another.',
              )
            }
          >
            Stage practice target
          </InstrumentButton>
        </fieldset>
      )}
      {scenario.inspection && <InspectionControls session={session} />}
      <fieldset className="flex flex-wrap items-end gap-3 border border-line p-4">
        <legend className="px-2 uppercase tracking-wide text-instrument">
          Rendering and benchmark
        </legend>
        <InstrumentButton
          aria-pressed={diagnostics}
          onClick={() => {
            useSceneStore.setState({ labDiagnostics: !diagnostics });
            setRenderTracing(!diagnostics);
          }}
        >
          Rendering diagnostics
        </InstrumentButton>
        <label>
          Visual overlay
          <select
            className={input}
            value={debugMode ?? ''}
            onChange={(event) => useSceneStore.setState({ labDebugMode: event.target.value })}
          >
            <option value="">Standard rendering</option>
            {session.realm.metadata.id === 'ground-combat' && (
              <option value="walking">Walking collision and paw contacts</option>
            )}
            <option value="aim">On-foot aim, cover and facing</option>
            <option value="terrain-lod">Terrain LOD</option>
            <option value="terrain">Terrain wireframe</option>
            <option value="city-lod">City LOD</option>
            <option value="coverage">Scenery coverage</option>
            <option value="bounds">Scenery bounds</option>
            <option value="density">Canopy density</option>
            <option value="biome">Biome cover</option>
            <option value="species">Scenery families</option>
          </select>
        </label>
        {session.exploration.world.definition.bodies.some((body) => body.terrain) && (
          <label>
            Flight field of view (degrees)
            <input
              type="number"
              min={30}
              max={92}
              placeholder="Default"
              className={input}
              value={flightFov}
              disabled={!offline}
              onChange={(event) => {
                const next = event.target.value;
                setFlightFov(next);
                session.setLabFlightFov(next === '' ? null : Number(next));
              }}
            />
          </label>
        )}
        <InstrumentButton
          onClick={() => {
            useSceneStore.setState({ labDiagnostics: false, labDebugMode: '' });
            setRenderTracing(false);
            useRenderStatsStore.setState((state) => ({
              captureRequest: state.captureRequest + 1,
              captureResult: '',
              captureComplete: false,
            }));
            session.startBenchmarkFlight();
          }}
        >
          Record 60 seconds
        </InstrumentButton>
        <InstrumentButton disabled={!complete} onClick={exportReport}>
          Export benchmark JSON
        </InstrumentButton>
      </fieldset>
      {notice && (
        <p role="status" className="text-instrument">
          {notice}
        </p>
      )}
      {!offline && (
        <p className="text-phosphor-dim">
          Disconnect before replacing the local scenario or changing the world clock.
        </p>
      )}
    </section>
  );
}
