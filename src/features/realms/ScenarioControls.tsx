import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { families, opponents } from '@/engine/characters/groundEnemy';
import { firearms, models } from '@/engine/characters/groundWeapons';
import { ENCOUNTER_CONFIG } from '@/engine/combat/config';
import { fleetGroups, SHIP_MODELS } from '@/engine/fleet/definitions';
import { trainingTimes } from '@/engine/realms/groundCombat';
import type { RealmScenario, ScenarioSetup } from '@/engine/realms/realmTypes';
import { factoryPayload, flightRangeShip } from '@/engine/realms/realmWorlds';
import { travelLimit } from '@/engine/simulation/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { saveInspection } from './inspectionStorage';
import { panelInput } from './TestRealmPanel';

const defaultShip = flightRangeShip();
const menuInput =
  'mt-1 block w-full border border-line bg-space px-3 py-2 text-phosphor outline-focus';

export interface ScenarioProps {
  session: FlightSession;
  onScenario: (id: string, setup?: ScenarioSetup) => void;
  setup?: ScenarioSetup | undefined;
}

export function useOfflineLab() {
  return useMultiplayerStore((state) => state.status === 'offline' || state.status === 'error');
}

function DuelResults() {
  const review = useCombatStore((state) => state.readout.review);
  if (!review) return null;
  const seconds = (value: number) => `${value.toFixed(1)} s`;
  return (
    <section
      aria-label="Duel review"
      className="col-span-full border-y border-line py-2 leading-5 tabular-nums"
    >
      <div className="flex justify-between text-instrument uppercase">
        <h3>Duel review · {review.outcome}</h3>
        <span>{seconds(review.elapsed)}</span>
      </div>
      <p className="text-copy">
        {review.pilot} vs {review.opponent}
      </p>
      <dl className="grid grid-cols-[auto_1fr_auto_1fr] gap-x-4">
        <dt>On target</dt>
        <dd className="text-right text-phosphor">{seconds(review.onTarget)}</dd>
        <dt className="pl-2">Last recovery</dt>
        <dd className="text-right text-phosphor">
          {review.recovery === null ? '—' : seconds(review.recovery)}
        </dd>
        <dt>Damage dealt</dt>
        <dd className="text-right text-phosphor">{Math.round(review.dealt)}</dd>
        <dt className="pl-2">Damage taken</dt>
        <dd className="text-right text-phosphor">{Math.round(review.taken)}</dd>
      </dl>
    </section>
  );
}

export function ScenarioControls({
  session,
  onScenario,
  setup,
  compact = false,
}: ScenarioProps & { compact?: boolean }) {
  const scenario = session.scenario;
  const ground = session.realm.metadata.id === 'ground-combat';
  const arena = session.realm.metadata.id === 'combat-arena';
  const offline = useOfflineLab();
  const input = compact ? panelInput : menuInput;
  const [selected, setSelected] = useState(scenario?.id ?? '');
  const [trialShip, setTrialShip] = useState(setup?.trialShip ?? '');
  const [opponentShip, setOpponentShip] = useState(setup?.opponentShip ?? '');
  const [fits] = useState(() =>
    arena || session.realm.metadata.id === 'flight-range'
      ? fleetGroups.map(({ label, models }) => ({
          label,
          ships: models.map((id) => {
            const hull = flightRangeShip(id);
            return {
              cargo: arena ? factoryPayload(id) : 0,
              id,
              name: `${hull.name} · ${SHIP_MODELS[id].role}`,
              speed: (travelLimit(hull.flight) / 1000).toFixed(1),
            };
          }),
        }))
      : [],
  );
  function factoryOptions(showSpeed: boolean) {
    return fits.map(({ label, ships }) => (
      <optgroup key={label} label={label}>
        {ships.map(({ id, name, speed }) => (
          <option key={id} value={id}>
            {name}
            {showSpeed ? ` · ${speed} km/s` : ''}
          </option>
        ))}
      </optgroup>
    ));
  }
  const loaded =
    arena &&
    fits.map(({ label, ships }) => (
      <optgroup key={label} label={`${label} · Maximum cargo`}>
        {ships.map(
          ({ id, name, cargo }) =>
            cargo > 0 && (
              <option key={id} value={`${id}:loaded`}>
                {name} · {cargo} t cargo
              </option>
            ),
        )}
      </optgroup>
    ));
  const combat = setup?.combatSetup ?? scenario?.combatSetup;
  const [species, setSpecies] = useState<string>(combat?.family ?? '');
  const [weapon, setWeapon] = useState<string>(combat?.weapon ?? '');
  const [count, setCount] = useState(String(setup?.combatSetup?.count ?? ''));
  const [difficulty, setDifficulty] = useState(String(setup?.combatSetup?.difficulty ?? 1));
  const [overlays, setOverlays] = useState<readonly string[]>(setup?.combatSetup?.overlays ?? []);
  const family = families.find((f) => f === species);
  const model = weapon === 'melee' ? 'melee' : models.find((m) => m === weapon);
  const [time, setTime] = useState(setup?.time?.toString() ?? '');
  const [altitude, setAltitude] = useState(setup?.altitude?.toString() ?? '');
  const [heading, setHeading] = useState(setup?.heading?.toString() ?? '');
  const [asteroids, setAsteroids] = useState(setup?.asteroids?.toString() ?? '');
  const selectedPreset = session.realm.scenarios.find((entry) => entry.id === selected);
  const chooseShip = arena || selectedPreset?.continuousStart !== undefined;
  const plan = selectedPreset?.encounter;
  const chooseOpponent = arena && plan?.kind !== 'practice';
  const surfaceSetup = selectedPreset?.location.kind === 'surface';
  const asteroidSetup = selectedPreset?.configurableAsteroids === true;
  const asteroidLimit = ENCOUNTER_CONFIG.asteroids;
  const between = (value: string, min: number, max: number) =>
    value === '' ||
    (Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max);
  const error = !between(time, 0, 1e6)
    ? 'World time must be between 0 and 1,000,000 seconds.'
    : surfaceSetup && !between(altitude, 30, 500000)
      ? 'Altitude must be between 30 and 500,000 metres.'
      : surfaceSetup && !between(heading, -180, 180)
        ? 'Heading must be between −180° and 180°.'
        : asteroidSetup &&
            (!between(asteroids, 0, asteroidLimit) || !Number.isInteger(Number(asteroids)))
          ? `Choose a whole number from 0 to ${asteroidLimit} asteroids.`
          : '';
  const validSetup = !error;
  if (!session.developerTools || !scenario) return null;
  const scenarioGroups = new Map<string, RealmScenario[]>();
  for (const entry of session.realm.scenarios) {
    const group = entry.group ?? 'Flight';
    const entries = scenarioGroups.get(group);
    if (entries) entries.push(entry);
    else scenarioGroups.set(group, [entry]);
  }

  return (
    <fieldset
      className={
        compact
          ? 'grid min-w-0 grid-cols-3 gap-2 text-phosphor-dim'
          : 'grid gap-3 border border-line p-4 sm:grid-cols-2'
      }
      disabled={!offline}
    >
      {!compact && (
        <legend className="px-2 uppercase tracking-wide text-instrument">Scenario setup</legend>
      )}
      {arena && <DuelResults />}
      <label className={compact ? 'col-span-full min-w-0' : undefined}>
        Scenario
        <select
          className={input}
          value={selected}
          onChange={(event) => {
            const next = session.realm.scenarios.find((s) => s.id === event.target.value);
            if (next?.combatSetup || selectedPreset?.combatSetup) {
              setSpecies(next?.combatSetup?.family ?? '');
              setWeapon(next?.combatSetup?.weapon ?? '');
            }
            setSelected(event.target.value);
            if (!ground) setTime('');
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
      {arena && (
        <p className="col-span-full leading-5 text-phosphor-dim">
          {plan?.kind === 'zones'
            ? `Fly toward a marker to engage. Destroyed fighters return to their zones after ${ENCOUNTER_CONFIG.respawnDelay} seconds.`
            : plan?.kind === 'practice'
              ? 'One stationary drone, 260 m ahead. Reset to repeat the drill.'
              : plan?.kind === 'waves'
                ? plan.sizes.length === 1
                  ? plan.sizes[0] === 1
                    ? 'Fight one pilot. Open Test controls to review the pass.'
                    : 'Start in combat. Destroy the patrol to finish. No reinforcements.'
                  : `Start in combat. Clear ${plan.sizes.join(' → ')} fighters with ${ENCOUNTER_CONFIG.arrivalDelay} seconds between waves.`
                : 'Start without enemies. Use the encounter controls after launch to add a patrol or a practice drone.'}
        </p>
      )}
      {chooseShip && (
        <label className="col-span-full">
          Ship · factory fit
          <select
            className={input}
            value={trialShip}
            onChange={(event) => setTrialShip(event.target.value)}
          >
            <option value="">
              {defaultShip.name} · {(travelLimit(defaultShip.flight) / 1000).toFixed(1)} km/s
            </option>
            {factoryOptions(true)}
            {loaded}
          </select>
        </label>
      )}
      {chooseOpponent && (
        <label className="col-span-full">
          Opponent · factory fit
          <select
            className={input}
            value={opponentShip}
            onChange={(event) => setOpponentShip(event.target.value)}
          >
            <option value="">Corsair</option>
            {factoryOptions(false)}
            {loaded}
          </select>
        </label>
      )}
      {ground && !compact && (
        <details className="col-span-full border border-line p-2">
          <summary className="cursor-pointer text-instrument">
            Ground PvE · opponents and diagnostics
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label>
              Enemy count
              <select className={input} value={count} onChange={(e) => setCount(e.target.value)}>
                <option value="">Scenario default</option>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Species
              <select
                className={input}
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
              >
                <option value="">Mixed</option>
                {families.map((f) => (
                  <option key={f} value={f}>
                    {opponents[f].name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Loadout
              <select className={input} value={weapon} onChange={(e) => setWeapon(e.target.value)}>
                <option value="">Scenario default</option>
                <option value="melee">Melee</option>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {firearms[m].name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Difficulty
              <select
                className={input}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="0.65">Recruit</option>
                <option value="1">Standard</option>
                <option value="1.45">Veteran</option>
              </select>
            </label>
            {['Health', 'Awareness', 'Vision cones', 'Paths', 'Spawns'].map((label) => (
              <label key={label} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={overlays.includes(label)}
                  onChange={(e) =>
                    setOverlays(
                      e.target.checked ? [...overlays, label] : overlays.filter((x) => x !== label),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </details>
      )}
      {ground ? (
        <label className="col-span-full">
          Environment
          <select
            className={input}
            value={time || String(trainingTimes.Day)}
            onChange={(event) => setTime(event.target.value)}
          >
            {Object.entries(trainingTimes).map(([name, value]) => (
              <option key={name} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        session.realm.systems.some(
          (system) => system.id === selectedPreset?.systemId && system.bodies.length > 0,
        ) && (
          <label className={compact && !surfaceSetup ? 'col-span-full' : undefined}>
            {compact ? 'World time (s)' : 'World time override (s)'}
            <input
              type="number"
              min="0"
              max="1000000"
              step="any"
              placeholder={compact ? String(selectedPreset?.time ?? 0) : 'Scenario default'}
              className={input}
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </label>
        )
      )}
      {asteroidSetup && (
        <label className={compact ? 'col-span-full' : undefined}>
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
            {compact ? 'Altitude (m)' : 'Altitude override (m)'}
            <input
              type="number"
              min="30"
              max="500000"
              step="any"
              placeholder={compact ? String(selectedPreset.location.altitude) : 'Scenario default'}
              className={input}
              value={altitude}
              onChange={(event) => setAltitude(event.target.value)}
            />
          </label>
          <label>
            {compact ? 'Heading (°)' : 'Heading override (degrees)'}
            <input
              type="number"
              min="-180"
              max="180"
              step="any"
              placeholder={
                compact
                  ? String(Math.round(((selectedPreset.location.yaw ?? 0) * 180) / Math.PI))
                  : 'Scenario default'
              }
              className={input}
              value={heading}
              onChange={(event) => setHeading(event.target.value)}
            />
          </label>
        </>
      )}
      <div
        className={
          compact
            ? 'col-span-full grid grid-cols-2 gap-2 mt-1'
            : 'flex flex-wrap gap-2 sm:col-span-2'
        }
      >
        <InstrumentButton
          primary={compact}
          disabled={!validSetup}
          onClick={() =>
            onScenario(selected, {
              ...(ground
                ? {
                    combatSetup: {
                      ...(family ? { family } : {}),
                      ...(model ? { weapon: model } : {}),
                      ...(count ? { count: Number(count) } : {}),
                      difficulty: Number(difficulty),
                      overlays,
                    },
                  }
                : {}),
              ...(chooseShip && trialShip ? { trialShip } : {}),
              ...(chooseOpponent && opponentShip ? { opponentShip } : {}),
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
      {!compact && (
        <p className="text-phosphor-dim sm:col-span-2">
          {ground
            ? 'Click to capture the mouse. Hold right-click to aim, left-click once per shot and press R to reload. Use E beside the armory counters to refill. Reset the scenario for a fresh score.'
            : 'Scenario setup places the ship at the authored start. Flight from there uses the normal controls.'}
        </p>
      )}
      {compact && !offline && (
        <p className="col-span-full text-instrument">
          Disconnect from multiplayer to change or reset scenarios.
        </p>
      )}
      {!validSetup && (
        <p role="alert" className="col-span-full text-instrument">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function InspectionControls({
  session,
  compact = false,
}: {
  session: FlightSession;
  compact?: boolean;
}) {
  const offline = useOfflineLab();
  const input = compact ? panelInput : menuInput;
  const [distance, setDistance] = useState(session.inspection?.distance ?? 55);
  const [angle, setAngle] = useState(
    session.inspection ? Math.round((session.inspection.angle * 180) / Math.PI) : 45,
  );
  const [fov, setFov] = useState(session.inspection?.fov ?? 55);
  function inspect(angle: number | null, distance?: number, fov?: number) {
    session.setInspection(angle, distance, fov);
    saveInspection(session);
  }
  return (
    <fieldset
      className={
        compact
          ? 'grid grid-cols-2 items-end gap-2 border-t border-line pt-3'
          : 'flex flex-wrap items-end gap-3 border border-line p-4'
      }
      disabled={!offline}
    >
      <legend className={compact ? 'sr-only' : 'px-2 uppercase tracking-wide text-instrument'}>
        Camera inspection
      </legend>
      <label>
        Angle (degrees){' '}
        {compact && (
          <span aria-hidden="true" className="float-right text-instrument">
            {angle}°
          </span>
        )}
        <input
          className={input}
          type="range"
          min={-180}
          max={180}
          value={angle}
          onChange={(event) => {
            const next = Number(event.target.value);
            setAngle(next);
            inspect(next, distance, fov);
          }}
        />
      </label>
      <label>
        Distance (m){' '}
        {compact && (
          <span aria-hidden="true" className="float-right text-instrument">
            {distance} m
          </span>
        )}
        <input
          className={input}
          type="range"
          min={18}
          max={650}
          value={distance}
          onChange={(event) => {
            const next = Number(event.target.value);
            setDistance(next);
            inspect(angle, next, fov);
          }}
        />
      </label>
      <label className={compact ? 'col-span-2' : undefined}>
        Field of view (degrees){' '}
        {compact && (
          <span aria-hidden="true" className="float-right text-instrument">
            {fov}°
          </span>
        )}
        <input
          className={input}
          type="range"
          min={30}
          max={90}
          value={fov}
          onChange={(event) => {
            const next = Number(event.target.value);
            setFov(next);
            inspect(angle, distance, next);
          }}
        />
      </label>
      <InstrumentButton onClick={() => inspect(angle, distance, fov)}>
        Inspect hull
      </InstrumentButton>
      <InstrumentButton onClick={() => inspect(null)}>Restore flight camera</InstrumentButton>
    </fieldset>
  );
}
