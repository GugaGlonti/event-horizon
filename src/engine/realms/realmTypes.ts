import type { CombatOptions } from '@/engine/characters/groundEncounter';
import type { DeckAnchor } from '@/engine/characters/peregrineBoarding';
import type { CrewId } from '@/engine/characters/walkingTargets';
import type { EncounterPlan } from '@/engine/combat/Encounter';
import type { ShipModelId } from '@/engine/fleet/definitions';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import type { RealmId, RealmMetadata } from './realmDirectory';

export type ScenarioLocation =
  | { kind: 'arrival' }
  | {
      kind: 'surface';
      body: string;
      latitude: number;
      longitude: number;
      altitude: number;
      yaw?: number;
      pitch?: number;
    }
  | { kind: 'berth'; station: string; port?: string; approach?: Position3; pitch?: number }
  | { kind: 'ring'; body: string };

export interface RealmScenario {
  readonly id: string;
  readonly name: string;
  readonly systemId: string;
  readonly location: ScenarioLocation;
  readonly time?: number;
  readonly trajectory?: 'descent' | 'ascent' | 'forward' | 'boundary' | 'dock' | 'jump';
  readonly benchmark?: boolean;
  readonly inspection?: boolean;
  readonly encounter?: EncounterPlan;
  /** Flight Range starting speed in m/s or the selected fit's ceiling. */
  readonly continuousStart?: number | 'max';
  readonly trialShip?: ShipModelId;
  readonly opponentShip?: ShipModelId;
  readonly trialCargo?: number;
  readonly opponentCargo?: number;
  /** Initial local navigation lock, without engaging autopilot. */
  readonly initialTarget?: string;
  readonly group?: string;
  readonly parked?: true;
  /** Enable ship controls for a disposable Asset Library departure. */
  readonly structureFlight?: true;
  readonly reserveLights?: boolean;
  readonly orbitalShade?: number;
  /** Inspect a city tangent anchor rather than the berth concourse. */
  readonly streetStart?: true;
  readonly castStart?: CrewId;
  readonly patrol?: readonly { x: number; z: number }[];
  readonly combatSetup?: CombatOptions;
  readonly pilotHealth?: number;
  readonly walkingStart?: Readonly<DeckAnchor>;
  /** Select the authored tread where two decks overlap at a lab start. */
  readonly walkingStartY?: number;
  readonly fleetModel?: ShipModelId;
  readonly fleetCondition?: 'worn' | 'destroyed';
  readonly configurableAsteroids?: boolean;
}

export interface RealmDefinition {
  readonly version: 1;
  readonly metadata: RealmMetadata;
  readonly systems: readonly StarSystemDefinition[];
  readonly startSystemId: string;
  readonly scenarios: readonly RealmScenario[];
}

export interface RealmSelection {
  readonly resumeVisit?: boolean;
  readonly realmId: RealmId;
  readonly scenarioId?: string;
  readonly systemId?: string;
  readonly setup?: ScenarioSetup;
}

export interface ScenarioSetup {
  readonly combatSetup?: CombatOptions;
  readonly trialShip?: string;
  readonly opponentShip?: string;
  readonly time?: number;
  readonly altitude?: number;
  readonly heading?: number;
  readonly asteroids?: number;
}
