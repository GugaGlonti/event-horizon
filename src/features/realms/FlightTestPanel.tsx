import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { ENCOUNTER_CONFIG } from '@/engine/combat/config';
import { CONTINUOUS_DRIVE } from '@/engine/simulation/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { StoryLaboratory } from '@/features/story/StoryLaboratory';
import { useCombatStore } from '@/stores/combatStore';
import { useFlightStore } from '@/stores/flightStore';
import { InspectionControls, ScenarioControls, type ScenarioProps } from './ScenarioControls';
import { type Binding, panelInput, TestRealmPanel } from './TestRealmPanel';

export type FlightTestSetup = Omit<ScenarioProps, 'session'> & {
  libraryReturn?: boolean | undefined;
  onCharacterStage?: (() => void) | undefined;
};

function ArenaActions({ session }: { session: FlightSession }) {
  const busy = useCombatStore((state) => state.readout.hostiles > 0);
  const [size, setSize] = useState(String(ENCOUNTER_CONFIG.enemies));
  const [failed, setFailed] = useState(false);
  const count = Number(size);
  const valid = Number.isInteger(count) && count >= 1 && count <= ENCOUNTER_CONFIG.maximumEnemies;
  return (
    <fieldset disabled={busy} className="flex flex-wrap items-end gap-2 border-t border-line pt-2">
      <legend className="sr-only">Encounter</legend>
      <label className="w-24 text-phosphor-dim">
        Hostile count
        <input
          type="number"
          min={1}
          max={ENCOUNTER_CONFIG.maximumEnemies}
          value={size}
          onChange={(event) => setSize(event.currentTarget.value)}
          className={panelInput}
        />
      </label>
      <InstrumentButton
        className="flex-1"
        disabled={!valid}
        onClick={() => setFailed(!session.startLabEncounter(count))}
      >
        Start patrol
      </InstrumentButton>
      <InstrumentButton onClick={() => setFailed(!session.startEncounter(true))}>
        Practice target
      </InstrumentButton>
      {!valid && (
        <p className="w-full text-instrument">Choose 1–{ENCOUNTER_CONFIG.maximumEnemies} ships.</p>
      )}
      {busy && (
        <p className="w-full text-phosphor-dim">
          Reset the scenario to clear the active encounter.
        </p>
      )}
      {failed && !busy && <p role="status">Move into clear space and try again.</p>}
    </fieldset>
  );
}

function shortcuts(session: FlightSession): Binding[] {
  const { visit, scenario } = session;
  const flight: Binding[] = [
    ['W / S', 'Adjust throttle'],
    ['C', 'Cycle cameras'],
  ];
  const approach: Binding[] = [
    ['Tab', 'Confirm the displayed flight action'],
    ['R / V', 'Lift or descend'],
  ];
  switch (session.realm.metadata.id) {
    case 'combat-arena':
      return [
        ['W / S', 'Accelerate or brake · double-tap S to stop'],
        ['N / X', 'Cycle targets or clear the lock'],
        ['1–4 / Space', 'Select a weapon and fire'],
      ];
    case 'ground-combat':
      return [
        ['WASD / Shift', 'Walk or run'],
        ['Click / Alt', 'Capture or release mouse look'],
        ['Right mouse / Q', 'Aim or swap shoulders'],
        ['Tab on foot', 'Tap to equip or stow · hold for weapon wheel'],
        ['Click / R', 'Attack or reload · scroll to zoom in scope'],
        ['Arrows / C', 'Look around or recenter'],
        ['Space', 'Jump'],
        ['F', 'Board or exit the P-8'],
        ['Tab in ship', 'Approach or take off'],
      ];
    case 'character-lab':
      if (!visit) return approach;
      return [
        ['F', 'Exit or board your ship'],
        ['E', 'Interact on foot'],
        ['O', visit.obstructed ? 'Raise the boarding gate' : 'Lower the boarding gate'],
      ];
    case 'flight-range':
      if (scenario?.inspection)
        return [
          ['Click', 'Mouse look in Chase'],
          ['C', 'Cycle flight cameras'],
        ];
      return [
        ['W / S', 'Accelerate or brake · release to hold speed'],
        ['Shift + W/S', `${CONTINUOUS_DRIVE.shiftMultiplier}× acceleration or braking`],
        ['W twice', 'Accelerate to top speed · S cancels'],
        ['S twice', 'Stop · hold S from rest to reverse'],
        [
          'Shift',
          `Toggle 1× / ${CONTINUOUS_DRIVE.shiftMultiplier}× during either automatic maneuver`,
        ],
        ['A / D · R / V', 'Strafe · lift or descend'],
        ['1–4 / Space', 'Select weapon and fire · N cycles targets'],
        ['C', 'Cycle cameras'],
        ...(session.exploration.canOpenMap()
          ? ([
              ['M', 'Local map and landing sites'],
              ['Tab', 'Engage or release autopilot · confirm takeoff'],
              ['Tab / W', 'Resume after a double-S hold'],
            ] as const)
          : []),
      ];
    case 'transition-range':
      return [
        ['M', 'Choose a system on the galaxy map'],
        ['Enter', 'Confirm the course on the map'],
        ['L', 'Cycle the lane display during a jump'],
      ];
    case 'fleet-lab':
      return [...approach, ['Space', 'Fire the selected weapon']];
    case 'docking-lab':
      return [...approach, ['M', 'Select a destination'], ['X', 'Clear the target']];
    case 'capital-lab':
    case 'planetary-lab':
      return [...approach, ['M', 'Open the planetary chart'], ['C', 'Cycle cameras']];
    case 'sandbox':
      return scenario?.configurableAsteroids
        ? [...flight, ['A / D', 'Strafe around debris']]
        : approach;
    default:
      return flight;
  }
}

function FlightActions({ session }: { session: FlightSession }) {
  const action = useFlightStore((state) => state.contextAction);
  const toggleCamera = useFlightStore((state) => state.toggleCamera);
  if (session.combat.plan) return null;
  if (session.combat.manualEncounters) return <ArenaActions session={session} />;
  if (session.scenario?.inspection) return <InspectionControls session={session} compact />;
  const visit = session.visit;
  if (visit && !visit.shared && !visit.offline)
    return (
      <InstrumentButton
        disabled={!!session.boardingBlocker}
        onClick={() => {
          if (!session.boardingBlocker) visit.toggleGate();
        }}
      >
        {visit.obstructed ? 'Raise boarding gate' : 'Lower boarding gate'}
      </InstrumentButton>
    );
  return (
    <div className="flex flex-wrap gap-2">
      {session.exploration.canOpenMap() && (
        <InstrumentButton className="flex-1" onClick={() => session.exploration.openMap()}>
          Open map
        </InstrumentButton>
      )}
      {action && action.kind !== 'guidance' && (
        <InstrumentButton className="flex-1" onClick={session.contextAction}>
          {action.label}
        </InstrumentButton>
      )}
      <InstrumentButton className="flex-1" onClick={toggleCamera}>
        Cycle camera
      </InstrumentButton>
    </div>
  );
}

export function FlightTestPanel({
  session,
  onScenario,
  setup,
  onCharacterStage,
  libraryReturn,
  destroyed = false,
}: FlightTestSetup & { session: FlightSession; destroyed?: boolean }) {
  if (!session.developerTools || !session.scenario) return null;
  if (import.meta.env.DEV && session.storyMission && !destroyed)
    return <StoryLaboratory session={session} onScenario={onScenario} />;
  return (
    <TestRealmPanel
      title={session.realm.metadata.name}
      info={
        destroyed
          ? 'Reset to repeat this scenario or choose another starting point.'
          : session.realm.metadata.id === 'flight-range'
            ? `Active · ${session.scenario.name}. ${session.exploration.canOpenMap() ? 'M selects a destination. W/S adjust autopilot cruise.' : 'Hold W to reach full speed.'}`
            : session.combat.manualEncounters
              ? `Patrol ships return after ${ENCOUNTER_CONFIG.respawnDelay} seconds. The practice drone stays still and does not respawn.`
              : `Active · ${session.scenario.name}`
      }
      bindings={destroyed ? [] : shortcuts(session)}
    >
      <ScenarioControls session={session} setup={setup} onScenario={onScenario} compact />
      {onCharacterStage ? (
        <div className="flex gap-2 [&>button]:flex-1">
          {!destroyed && <FlightActions session={session} />}
          <InstrumentButton onClick={onCharacterStage}>
            {libraryReturn ? 'Back to library' : 'Back to stage'}
          </InstrumentButton>
        </div>
      ) : (
        !destroyed && <FlightActions session={session} />
      )}
    </TestRealmPanel>
  );
}
