import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { ENCOUNTER_CONFIG } from '@/engine/combat/config';
import { FLEET_LAB_ID } from '@/engine/realms/realmDirectory';
import type { RealmScenario, ScenarioSetup } from '@/engine/realms/realmTypes';
import { setRenderTracing } from '@/engine/rendering/renderDiagnostics';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';

const input = 'mt-1 block w-full border border-line bg-space px-3 py-2 text-phosphor outline-focus';

export function LaboratoryPanel({
  session,
  onScenario,
  setup,
}: {
  session: FlightSession;
  onScenario: (id: string, setup?: ScenarioSetup) => void;
  setup?: ScenarioSetup | undefined;
}) {
  const scenario = session.scenario;
  const [selected, setSelected] = useState(scenario?.id ?? '');
  const [time, setTime] = useState(setup?.time?.toString() ?? '');
  const [altitude, setAltitude] = useState(setup?.altitude?.toString() ?? '');
  const [heading, setHeading] = useState(setup?.heading?.toString() ?? '');
  const [asteroids, setAsteroids] = useState(setup?.asteroids?.toString() ?? '');
  const [count, setCount] = useState<number>(3);
  const [notice, setNotice] = useState('');
  const [distance, setDistance] = useState(55);
  const [angle, setAngle] = useState(45);
  const [fov, setFov] = useState(55);
  const [flightFov, setFlightFov] = useState(session.labFlightFov?.toString() ?? '');
  const status = useMultiplayerStore((state) => state.status);
  const diagnostics = useSceneStore((state) => state.labDiagnostics);
  const debugMode = useSceneStore((state) => state.labDebugMode);
  const raw = useRenderStatsStore((state) => state.captureResult);
  const complete = useRenderStatsStore((state) => state.captureComplete);
  const offline = status === 'offline' || status === 'error';
  const selectedPreset = session.realm.scenarios.find((entry) => entry.id === selected);
  const surfaceSetup = selectedPreset?.location.kind === 'surface';
  const asteroidSetup = selectedPreset?.configurableAsteroids === true;
  const asteroidLimit = ENCOUNTER_CONFIG.asteroids;
  const between = (value: string, min: number, max: number) =>
    value === '' ||
    (Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max);
  const validSetup =
    between(time, 0, 1e6) &&
    between(altitude, 30, 500000) &&
    between(heading, -180, 180) &&
    (!asteroidSetup ||
      (between(asteroids, 0, asteroidLimit) && Number.isInteger(Number(asteroids))));
  if (!session.developerTools || !scenario) return null;
  const scenarioGroups = new Map<string, RealmScenario[]>();
  for (const entry of session.realm.scenarios) {
    const group = entry.group ?? 'Flight';
    const entries = scenarioGroups.get(group);
    if (entries) entries.push(entry);
    else scenarioGroups.set(group, [entry]);
  }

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
      <fieldset className="grid gap-3 border border-line p-4 sm:grid-cols-2" disabled={!offline}>
        <legend className="px-2 uppercase tracking-wide text-instrument">Scenario setup</legend>
        <label>
          Scenario
          <select
            className={input}
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);
              setTime('');
              setAltitude('');
              setHeading('');
              setAsteroids('');
            }}
          >
            {[...scenarioGroups].map(([group, entries]) => (
              <optgroup key={group} label={group}>
                {entries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {session.realm.systems.some(
          (system) => system.id === selectedPreset?.systemId && system.bodies.length > 0,
        ) && (
          <label>
            World time override (s)
            <input
              type="number"
              min="0"
              max="1000000"
              placeholder="Scenario default"
              className={input}
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </label>
        )}
        {asteroidSetup && (
          <label>
            Asteroid count
            <input
              type="number"
              min="0"
              max={asteroidLimit}
              step="1"
              placeholder={String(asteroidLimit)}
              className={input}
              value={asteroids}
              onChange={(event) => setAsteroids(event.target.value)}
            />
          </label>
        )}
        {surfaceSetup && (
          <>
            <label>
              Altitude override (m)
              <input
                type="number"
                min="30"
                max="500000"
                placeholder="Scenario default"
                className={input}
                value={altitude}
                onChange={(event) => setAltitude(event.target.value)}
              />
            </label>
            <label>
              Heading override (degrees)
              <input
                type="number"
                min="-180"
                max="180"
                placeholder="Scenario default"
                className={input}
                value={heading}
                onChange={(event) => setHeading(event.target.value)}
              />
            </label>
          </>
        )}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <InstrumentButton
            disabled={!validSetup}
            onClick={() =>
              onScenario(selected, {
                ...(time !== '' ? { time: Number(time) } : {}),
                ...(surfaceSetup && altitude !== '' ? { altitude: Number(altitude) } : {}),
                ...(surfaceSetup && heading !== '' ? { heading: Number(heading) } : {}),
                ...(asteroidSetup && asteroids !== '' ? { asteroids: Number(asteroids) } : {}),
              })
            }
          >
            Start scenario
          </InstrumentButton>
          <InstrumentButton onClick={() => onScenario(scenario.id, setup)}>
            Reset scenario
          </InstrumentButton>
        </div>
        <p className="text-phosphor-dim sm:col-span-2">
          Scenario setup places the ship at the authored start. Flight from there uses the normal
          controls.
        </p>
      </fieldset>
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
      {(session.realm.metadata.id === 'combat-arena' ||
        (session.realm.metadata.id === FLEET_LAB_ID && scenario.systemId === 'fleet-course')) && (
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
      {scenario.inspection && (
        <fieldset
          className="flex flex-wrap items-end gap-3 border border-line p-4"
          disabled={!offline}
        >
          <legend className="px-2 uppercase tracking-wide text-instrument">
            Camera inspection
          </legend>
          <label>
            Angle (degrees)
            <input
              className={input}
              type="range"
              min={-180}
              max={180}
              value={angle}
              onChange={(event) => {
                const next = Number(event.target.value);
                setAngle(next);
                session.setInspection(next, distance, fov);
              }}
            />
          </label>
          <label>
            Distance (m)
            <input
              className={input}
              type="range"
              min={18}
              max={650}
              value={distance}
              onChange={(event) => {
                const next = Number(event.target.value);
                setDistance(next);
                session.setInspection(angle, next, fov);
              }}
            />
          </label>
          <label>
            Field of view (degrees)
            <input
              className={input}
              type="range"
              min={30}
              max={90}
              value={fov}
              onChange={(event) => {
                const next = Number(event.target.value);
                setFov(next);
                session.setInspection(angle, distance, next);
              }}
            />
          </label>
          <InstrumentButton onClick={() => session.setInspection(angle, distance, fov)}>
            Inspect hull
          </InstrumentButton>
          <InstrumentButton onClick={() => session.setInspection(null)}>
            Restore flight camera
          </InstrumentButton>
        </fieldset>
      )}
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
