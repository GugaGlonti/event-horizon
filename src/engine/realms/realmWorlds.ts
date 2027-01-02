import { AI_CONFIG, ENCOUNTER_CONFIG, PLAYER_SHIP } from '@/engine/combat/config';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { deriveShip, factoryFit, fitStats } from '@/engine/fleet/shipFit';
import { navigationContacts } from '@/engine/navigation/contacts';
import { travelLimit } from '@/engine/simulation/config';
import { SYSTEMS } from '@/engine/world/systems';
import { validateCatalog, validateSystem } from '@/engine/world/validateSystem';
import {
  CHARACTER_LAB_ID,
  COMBAT_ARENA_ID,
  FLEET_LAB_ID,
  GROUND_COMBAT_ID,
  MAIN_REALM_ID,
  REALMS,
  type RealmId,
  realmAvailable,
  realmMetadata,
  STORY_LAB_ID,
} from './realmDirectory';
import type { RealmDefinition, RealmScenario, ScenarioSetup } from './realmTypes';
import { testWorld } from './testWorlds';

export const MAIN_REALM: RealmDefinition = {
  version: 1,
  metadata: REALMS[0],
  systems: SYSTEMS,
  startSystemId: 'solara',
  scenarios: [],
};

const worlds = new Map<RealmId, RealmDefinition>();

export function validateRealm(realm: RealmDefinition) {
  const metadata = realmMetadata(realm.metadata.id);
  if (
    realm.version !== 1 ||
    !metadata ||
    metadata.category !== realm.metadata.category ||
    metadata.persistence !== realm.metadata.persistence ||
    metadata.multiplayer !== realm.metadata.multiplayer ||
    metadata.hyperspace !== realm.metadata.hyperspace ||
    metadata.combat !== realm.metadata.combat
  )
    throw new Error('Invalid realm identity or capability policy.');
  validateCatalog(realm.systems);
  if (!realm.systems.some((system) => system.id === realm.startSystemId))
    throw new Error('Realm starting system is missing.');
  if (
    realm.systems.length > 32 ||
    realm.scenarios.length > (realm.metadata.id === 'planetary-lab' ? 63 : 40) ||
    (realm.metadata.category === 'MAIN' && realm.scenarios.length) ||
    (realm.metadata.hyperspace && realm.systems.some((system) => system.kind === 'range'))
  )
    throw new Error('Invalid realm scope.');
  const ids = new Set<string>();
  for (const scenario of realm.scenarios) {
    const system = realm.systems.find((entry) => entry.id === scenario.systemId);
    const characterLab =
      realm.metadata.id === GROUND_COMBAT_ID ||
      realm.metadata.id === CHARACTER_LAB_ID ||
      realm.metadata.id === 'structure-lab' ||
      realm.metadata.id === STORY_LAB_ID;
    const fleetLab = realm.metadata.id === FLEET_LAB_ID;
    if (
      scenario.parked &&
      (!characterLab || scenario.location.kind !== 'berth' || !scenario.location.port)
    )
      throw new Error('A parked start requires a named laboratory berth.');
    if (
      scenario.castStart !== undefined &&
      (realm.metadata.id !== STORY_LAB_ID ||
        !['pip', 'socket', 'juniper'].includes(scenario.castStart) ||
        !scenario.parked ||
        scenario.location.kind !== 'berth' ||
        scenario.location.station !== 'pelagos-capital-0-spaceport' ||
        scenario.walkingStart)
    )
      throw Error('Cast starts require a parked Port Helios trial.');
    const anchor = scenario.walkingStart;
    if (
      scenario.pilotHealth !== undefined &&
      (!anchor || !(scenario.pilotHealth > 0 && scenario.pilotHealth <= 100))
    )
      throw Error('Invalid starting pilot health');
    if (
      anchor &&
      (!scenario.parked ||
        ![anchor.x, anchor.z, anchor.yaw, anchor.orbit, anchor.pitch].every(Number.isFinite) ||
        anchor.pitch < -0.95 ||
        anchor.pitch > 1.05)
    )
      throw new Error('A walking start requires a parked ship and a valid deck anchor.');
    if (
      !/^[a-z][a-z0-9-]*$/.test(scenario.id) ||
      ids.has(scenario.id) ||
      !scenario.name.trim() ||
      (characterLab &&
        (!scenario.fleetModel ||
          (realm.metadata.id === CHARACTER_LAB_ID && scenario.fleetModel !== 'peregrine') ||
          (scenario.fleetCondition && (scenario.fleetCondition !== 'worn' || !scenario.parked)))) ||
      (scenario.fleetCondition && !scenario.fleetModel) ||
      (scenario.fleetModel !== undefined &&
        ((!fleetLab && !characterLab) || !Object.hasOwn(SHIP_MODELS, scenario.fleetModel))) ||
      !system ||
      (scenario.time !== undefined &&
        (!Number.isFinite(scenario.time) || scenario.time < 0 || scenario.time > 1000000))
    )
      throw new Error('Invalid scenario identity, time or system.');
    ids.add(scenario.id);
    withTrialShip(scenario, scenario.trialShip, metadata.id, scenario.opponentShip);
    const plan = scenario.encounter;
    if (plan) {
      const validCount = (n: number) =>
        Number.isInteger(n) && n > 0 && n <= ENCOUNTER_CONFIG.maximumEnemies;
      if (
        metadata.id !== COMBAT_ARENA_ID ||
        system.kind !== 'range' ||
        scenario.location.kind !== 'arrival'
      )
        throw Error('Encounter starts require a solo combat range.');
      if (
        plan.kind === 'waves' &&
        (!plan.sizes.length || plan.sizes.length > 10 || !plan.sizes.every(validCount))
      )
        throw Error('Invalid encounter waves.');
      if (plan.kind === 'zones') {
        const arrival = system.spawns.find((spawn) => spawn.id === system.arrivalId)?.offset;
        if (
          !arrival ||
          !validCount(plan.zones.reduce((n, zone) => n + zone.count, 0)) ||
          new Set(plan.zones.map((zone) => zone.id)).size !== plan.zones.length ||
          plan.zones.some(
            ({ position, count, name, id }) =>
              !id ||
              !name.trim() ||
              !validCount(count) ||
              position.length !== 3 ||
              !position.every(Number.isFinite) ||
              Math.hypot(
                position[0] - arrival[0],
                position[1] - arrival[1],
                position[2] - arrival[2],
              ) <
                AI_CONFIG.disengageRange +
                  AI_CONFIG.attackRange +
                  ENCOUNTER_CONFIG.patrolRadius +
                  ENCOUNTER_CONFIG.safeStartRadius,
          )
        )
          throw Error('Invalid patrol or unsafe arrival.');
      }
    }
    if (
      scenario.continuousStart !== undefined &&
      (metadata.id !== 'flight-range' ||
        metadata.multiplayer ||
        (scenario.continuousStart !== 'max' &&
          (!Number.isFinite(scenario.continuousStart) ||
            scenario.continuousStart < 0 ||
            scenario.continuousStart > travelLimit(flightRangeShip(scenario.trialShip).flight))))
    )
      throw new Error('Invalid continuous flight trial.');
    if (
      scenario.initialTarget !== undefined &&
      ((scenario.continuousStart === undefined &&
        !(
          metadata.id === GROUND_COMBAT_ID &&
          scenario.location.kind === 'berth' &&
          scenario.initialTarget === scenario.location.station
        )) ||
        !navigationContacts(system).some((contact) => contact.id === scenario.initialTarget))
    )
      throw new Error('Invalid flight trial navigation target.');
    const location = scenario.location;
    if (
      scenario.configurableAsteroids &&
      (system.kind !== 'range' || !system.fixedAsteroids?.length || realm.metadata.multiplayer)
    )
      throw new Error('Configurable asteroids require a bounded offline range.');
    if (
      location.kind === 'surface' &&
      (!system.bodies.some((body) => body.id === location.body && body.kind !== 'star') ||
        ![
          location.latitude,
          location.longitude,
          location.altitude,
          location.yaw ?? 0,
          location.pitch ?? 0,
        ].every(Number.isFinite) ||
        Math.abs(location.latitude) > Math.PI / 2 ||
        Math.abs(location.longitude) > Math.PI * 2 ||
        location.altitude < 15 ||
        location.altitude > 3000000)
    )
      throw new Error('Invalid surface scenario.');
    if (
      location.kind === 'ring' &&
      !system.bodies.some((body) => body.id === location.body && body.rings)
    )
      throw new Error('Invalid ring scenario.');
    if (location.kind === 'berth') {
      const station = system.stations?.find((entry) => entry.id === location.station);
      if (
        !station?.ports.some((port) => !location.port || port.id === location.port) ||
        !Number.isFinite(location.pitch ?? 0) ||
        (location.approach &&
          (location.approach.length !== 3 ||
            !location.approach.every(Number.isFinite) ||
            Math.hypot(...location.approach) > 40000))
      )
        throw new Error('Invalid station scenario.');
    }
  }
}

/** A disposable factory fit, without provisioning a pilot or loading a saved fleet. */
export function flightRangeShip(model?: ShipModelId, cargo = 0) {
  if (!model) return PLAYER_SHIP;
  const fit = factoryFit(model);
  return deriveShip(cargo ? { ...fit, cargo } : fit);
}

export function factoryPayload(model: ShipModelId) {
  const { mass, cargo } = fitStats(factoryFit(model));
  return Math.max(0, Math.min(cargo, Math.floor(SHIP_MODELS[model].maxMass - mass + 1e-8)));
}

function trialSelection(value: string, arena: boolean) {
  const loaded = arena && value.endsWith(':loaded');
  const id = loaded ? value.slice(0, -':loaded'.length) : value;
  if (!Object.hasOwn(SHIP_MODELS, id)) throw Error('Invalid trial ship selection.');
  const model = id as ShipModelId;
  return { model, cargo: loaded ? factoryPayload(model) : 0 };
}

export function withTrialShip(
  scenario: RealmScenario | undefined,
  model: string | undefined,
  realmId?: RealmId,
  opponent?: string,
): RealmScenario | undefined {
  if (!model && !opponent) return scenario;
  const arena = realmId === COMBAT_ARENA_ID;
  if (
    !scenario ||
    (scenario.continuousStart === undefined && !arena) ||
    (opponent && (!arena || scenario.encounter?.kind === 'practice'))
  )
    throw new Error('Invalid trial ship selection.');
  const pilot = model && trialSelection(model, arena);
  const rival = opponent && trialSelection(opponent, arena);
  return {
    ...scenario,
    ...(pilot && { trialShip: pilot.model, trialCargo: pilot.cargo }),
    ...(rival && { opponentShip: rival.model, opponentCargo: rival.cargo }),
  };
}

export function withScenarioAsteroids(
  realm: RealmDefinition,
  scenario: RealmScenario | undefined,
  setup: ScenarioSetup | undefined,
): RealmDefinition {
  const count = setup?.asteroids;
  if (count === undefined) return realm;
  const system = realm.systems.find((entry) => entry.id === scenario?.systemId);
  if (
    realm.metadata.category !== 'TEST' ||
    realm.metadata.multiplayer ||
    !scenario?.configurableAsteroids ||
    system?.kind !== 'range' ||
    !system.fixedAsteroids ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > system.fixedAsteroids.length
  )
    throw new Error('Invalid debris count for this scenario.');
  const configured = { ...system, fixedAsteroids: system.fixedAsteroids.slice(0, count) };
  validateSystem(configured);
  return {
    ...realm,
    systems: realm.systems.map((entry) => (entry === system ? configured : entry)),
  };
}

export function resolveRealm(id: string, testsEnabled = false): RealmDefinition | undefined {
  const metadata = realmMetadata(id);
  if (!metadata || !realmAvailable(metadata, testsEnabled)) return;
  const cached = worlds.get(metadata.id);
  if (cached) return cached;
  const realm: RealmDefinition =
    metadata.id === MAIN_REALM_ID
      ? MAIN_REALM
      : { version: 1, metadata, ...testWorld(metadata.id) };
  validateRealm(realm);
  worlds.set(metadata.id, realm);
  return realm;
}
