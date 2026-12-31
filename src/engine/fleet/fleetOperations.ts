import { carrier } from '@/engine/combat/capital';
import type { CombatShip } from '@/engine/combat/combatTypes';
import type { StationSimulation } from '@/engine/stations/StationSimulation';
import type {
  DockingPortDefinition,
  StationDefinition,
  StationService,
} from '@/engine/stations/stationTypes';
import { newCareer, weight } from './career';
import { finishContract, operation, recordBalance } from './commerce';
import {
  EQUIPMENT,
  type EquipmentId,
  FLAK_CAPACITY,
  MISSILE_CAPACITY,
  portFits,
  type ShipModelId,
  SLOT_IDS,
  STARTER_MODEL,
  STARTING_CREDITS,
  shipModel,
} from './definitions';
import {
  type FleetProfile,
  type FleetRequest,
  type FleetSite,
  MAX_CREDITS,
  MAX_OWNED_EQUIPMENT,
  MAX_OWNED_SHIPS,
  type OwnedShip,
} from './fleetTypes';
import { activeShip, deriveShip, fitFor, fitStats } from './shipFit';

interface Dock {
  site: FleetSite;
  port: DockingPortDefinition['kind'];
  clearance?: DockingPortDefinition['clearance'];
  trade: StationDefinition['type'];
  services?: readonly StationService[];
}
export interface FleetContext {
  dock: Dock | null;
  systemId?: string;
  interstellar?: boolean;
  recovering?: boolean;
  canAllocate?: boolean;
}
export function fleetContext(
  stations: StationSimulation | null,
  ship: CombatShip,
  interstellar = true,
): FleetContext {
  const state = stations?.state(ship.id);
  const station = state?.phase === 'landed' ? stations?.facility(state.stationId) : undefined;
  const port = station?.ports.find((candidate) => candidate.id === state?.portId);
  return {
    interstellar,
    ...(stations ? { systemId: stations.world.definition.id } : {}),
    dock:
      stations &&
      station &&
      port &&
      !ship.transferring &&
      !ship.health.destroyed &&
      stations.occupancy.get(`${station.id}/${port.id}`) === ship.id
        ? {
            site: { systemId: stations.world.definition.id, stationId: station.id },
            port: port.kind,
            clearance: port.clearance,
            trade: station.type,
            services: station.services,
          }
        : null,
    recovering: ship.health.destroyed && !ship.transferring,
    canAllocate: !ship.health.destroyed && !ship.transferring,
  };
}

type MakeId = () => string;

function addShip(
  profile: FleetProfile,
  model: ShipModelId,
  id: MakeId,
  site: FleetSite | null,
  starter = false,
) {
  const definition = shipModel(model);
  const slots: OwnedShip['slots'] = {};
  for (const slot of SLOT_IDS) {
    if (slot === 'armor' || slot === 'cargo') continue;
    const item = { id: id(), definition: definition.mandatory[slot], condition: 100 };
    profile.equipment.push(item);
    slots[slot] = item.id;
  }
  const ship: OwnedShip = {
    id: id(),
    model,
    name: starter && model === STARTER_MODEL ? 'Kestrel' : definition.name,
    appearance: [0, 0, 0],
    power: 'balanced',
    slots,
    hull: 1,
    shields: 1,
    fuel: 1,
    missiles: MISSILE_CAPACITY,
    flak: FLAK_CAPACITY,
    status: starter ? 'deployed' : 'stored',
    site,
  };
  profile.ships.push(ship);
  return ship;
}

export function createFleet(
  id: MakeId,
  starter = STARTER_MODEL,
  credits = STARTING_CREDITS,
): FleetProfile {
  const profile: FleetProfile = {
    version: 1,
    career: newCareer(),
    revision: 0,
    credits,
    activeId: '',
    ships: [],
    equipment: [],
  };
  profile.activeId = addShip(profile, starter, id, null, true).id;
  return profile;
}

export function canSellModel(stock: StationDefinition['type'], model: ShipModelId) {
  if (stock === 'orbital' || stock === 'trading') return true;
  return stock === 'industrial'
    ? shipModel(model).manufacturer === 'foundry'
    : stock === 'research' || stock === 'surface'
      ? shipModel(model).manufacturer !== 'foundry'
      : false;
}

export function canSellEquipment(stock: StationDefinition['type'], id: EquipmentId) {
  const item = EQUIPMENT[id];
  return (
    stock === 'orbital' ||
    stock === 'trading' ||
    item.size === 1 ||
    (stock === 'industrial' && item.slot !== 'weapon')
  );
}

export function sameSite(a: FleetSite | null, b: FleetSite | null) {
  return Boolean(a && b && a.systemId === b.systemId && a.stationId === b.stationId);
}

export const resale = (price: number) => Math.floor(price * 0.6);
export function hullResale(ship: OwnedShip) {
  const definition = shipModel(ship.model);
  const factoryKit = Object.values(definition.mandatory).reduce(
    (sum, item) => sum + EQUIPMENT[item].price,
    0,
  );
  return Math.floor(resale(Math.max(0, definition.price - factoryKit)) * (0.5 + 0.5 * ship.hull));
}

export function offersService(
  dock: FleetContext['dock'],
  service: 'repair' | 'fuel' | 'shields' | 'rearm',
) {
  return Boolean(
    dock && (!dock.services || dock.services.includes(service === 'rearm' ? 'repair' : service)),
  );
}

export function servicePrice(
  ship: OwnedShip,
  service: 'repair' | 'fuel' | 'shields' | 'rearm',
  worn = 0,
) {
  switch (service) {
    case 'repair':
      return Math.ceil((((1 - ship.hull) * 750 + worn * 2) * shipModel(ship.model).hull) / 100);
    case 'fuel':
      return Math.ceil((1 - ship.fuel) * 125);
    case 'shields':
      return Math.ceil((1 - ship.shields) * 80);
    case 'rearm':
      return (MISSILE_CAPACITY - ship.missiles) * 14 + (FLAK_CAPACITY - ship.flak) * 5;
  }
}

export function installedWear(profile: FleetProfile, ship: OwnedShip) {
  const ids = new Set(Object.values(ship.slots));
  return profile.equipment.reduce(
    (sum, item) => sum + (ids.has(item.id) ? 100 - item.condition : 0),
    0,
  );
}

/** Transactions return the old profile on rejection. Callers persist successful replacements atomically. */
export function applyFleetRequest(
  before: FleetProfile,
  request: FleetRequest,
  context: FleetContext,
  id: MakeId,
) {
  const fail = (message: string) => ({ ok: false as const, profile: before, message });
  if (request.revision !== before.revision)
    return fail('Fleet changed. Review the current configuration and retry.');
  const profile = structuredClone(before);
  const current = activeShip(profile);
  const command = request.command;
  const dock = context.dock;
  const charge = (amount: number) => {
    if (profile.credits < amount) return false;
    profile.credits -= amount;
    return true;
  };
  const credit = (amount: number) => {
    profile.credits = Math.min(MAX_CREDITS, profile.credits + amount);
  };
  const done = (message: string) => {
    recordBalance(profile, profile.credits - before.credits, message);
    profile.revision++;
    return { ok: true as const, profile, message };
  };
  if (
    dock?.site.stationId === carrier &&
    !['identity', 'order', 'settle', 'contract', 'abandon', 'power', 'service', 'wing'].includes(
      command.kind,
    )
  )
    return fail('Carrier recovery provides service and crew only.');
  if (dock?.site.stationId === carrier && command.kind === 'contract' && command.job === 'courier')
    return fail('Collect freight at a permanent port.');
  const result = operation(profile, command, context);
  if (result) return result.ok ? done(result.message) : fail(result.message);
  if (command.kind === 'recover') {
    if (current.status !== 'destroyed' || !context.recovering)
      return fail('No loss is available for recovery.');
    const cost = shipModel(current.model).insurance;
    const paid = charge(cost);
    current.status = 'deployed';
    current.hull = 1;
    current.shields = 1;
    current.fuel = paid ? 1 : 0.55;
    current.missiles = paid ? MISSILE_CAPACITY : 2;
    current.flak = paid ? FLAK_CAPACITY : 4;
    current.site = null;
    current.cargo = 0;
    return done(
      paid
        ? `Recovered for ${cost} CR.`
        : 'Emergency recovery authorized with limited fuel and ammunition.',
    );
  }
  if (command.kind === 'power') {
    if (current.status !== 'deployed' || !context.canAllocate)
      return fail('Power allocation is unavailable.');
    current.power = command.mode;
    return done('Power allocation set.');
  }
  if (!dock || current.status !== 'deployed')
    return fail('Land a live spacecraft at a port to use shipyard services.');

  const target =
    'ship' in command ? profile.ships.find((ship) => ship.id === command.ship) : undefined;
  if (
    'ship' in command &&
    (!target ||
      (target !== current && (target.status !== 'stored' || !sameSite(target.site, dock.site))))
  )
    return fail('This spacecraft is not available at this facility.');

  switch (command.kind) {
    case 'buy-ship': {
      if (!canSellModel(dock.trade, command.model))
        return fail('This dealership does not stock that model.');
      if (
        profile.ships.length >= MAX_OWNED_SHIPS ||
        profile.equipment.length + 8 > MAX_OWNED_EQUIPMENT
      )
        return fail('Fleet or equipment storage is full.');
      if (!charge(shipModel(command.model).price)) return fail('Insufficient credits.');
      const purchased = addShip(profile, command.model, id, dock.site);
      return done(`${purchased.name} purchased and stored here.`);
    }
    case 'sell-ship': {
      if (!target || target === current) return fail('Store a spacecraft before selling it.');
      const value = hullResale(target);
      profile.ships = profile.ships.filter((ship) => ship !== target);
      // Installed parts remain individually owned in the equipment inventory.
      credit(value);
      return done(`Spacecraft sold for ${value} CR. Installed equipment returned to inventory.`);
    }
    case 'retrieve': {
      if (current.parcel || weight(current.goods))
        return fail('Unload your cargo before changing ships.');
      if (!target || target === current) return fail('This spacecraft is already deployed.');
      if (!portFits(target.model, dock.port, dock.clearance))
        return fail('The incoming spacecraft does not fit this berth.');
      if (fitStats(fitFor(profile, target)).error)
        return fail('The requested spacecraft has an invalid loadout.');
      current.status = 'stored';
      current.site = dock.site;
      target.status = 'deployed';
      target.site = dock.site;
      profile.activeId = target.id;
      return done(`${target.name} retrieved. Previous spacecraft stored here.`);
    }
    case 'buy-equipment': {
      if (!canSellEquipment(dock.trade, command.equipment))
        return fail('This vendor does not stock that part.');
      if (profile.equipment.length >= MAX_OWNED_EQUIPMENT)
        return fail('Equipment inventory is full.');
      const item = EQUIPMENT[command.equipment];
      if (!charge(item.price)) return fail('Insufficient credits.');
      profile.equipment.push({ id: id(), definition: command.equipment, condition: 100 });
      return done(`${item.name} added to inventory.`);
    }
    case 'sell-equipment': {
      const owned = profile.equipment.find((item) => item.id === command.item);
      if (!owned || profile.ships.some((ship) => Object.values(ship.slots).includes(owned.id)))
        return fail('Only owned, uninstalled equipment can be sold.');
      const value = Math.floor(
        resale(EQUIPMENT[owned.definition].price) * (0.5 + 0.005 * owned.condition),
      );
      profile.equipment = profile.equipment.filter((item) => item !== owned);
      for (const ship of profile.ships)
        if (ship.preset && Object.values(ship.preset).includes(owned.id)) delete ship.preset;
      credit(value);
      return done(`Equipment sold for ${value} CR.`);
    }
    case 'install': {
      if (!target) return fail('Spacecraft unavailable.');
      if (command.item === null) delete target.slots[command.slot];
      else {
        const part = profile.equipment.find((item) => item.id === command.item);
        if (!part || profile.ships.some((ship) => Object.values(ship.slots).includes(part.id)))
          return fail('Select an owned, uninstalled part.');
        target.slots[command.slot] = part.id;
      }
      const error = fitStats(fitFor(profile, target)).error;
      return error ? fail(error) : done('Loadout updated.');
    }
    case 'cargo': {
      if (!target) return fail('Spacecraft unavailable.');
      target.cargo = command.tonnes;
      const error = fitStats(fitFor(profile, target)).error;
      return error ? fail(error) : done(`${command.tonnes} t of ballast loaded.`);
    }
    case 'save-preset':
      if (!target) return fail('Spacecraft unavailable.');
      target.preset = { ...target.slots };
      return done('Current loadout saved.');
    case 'apply-preset': {
      if (!target?.preset) return fail('No loadout is saved for this spacecraft.');
      const installedElsewhere = new Set(
        profile.ships
          .filter((ship) => ship !== target)
          .flatMap((ship) => Object.values(ship.slots)),
      );
      if (Object.values(target.preset).some((item) => installedElsewhere.has(item)))
        return fail('A saved component is installed on another spacecraft.');
      target.slots = { ...target.preset };
      const error = fitStats(fitFor(profile, target)).error;
      return error ? fail(error) : done('Saved loadout applied.');
    }
    case 'customize':
      if (!target) return fail('Spacecraft unavailable.');
      target.name = command.name;
      if (command.registration) target.registration = command.registration;
      else if (command.registration === '') delete target.registration;
      target.appearance = command.appearance;
      return done('Spacecraft customization saved.');
    case 'service': {
      if (!offersService(dock, command.service))
        return fail('This facility does not offer that service.');
      const cost = servicePrice(current, command.service, installedWear(profile, current));
      if (!charge(cost)) return fail('Insufficient credits for service.');
      if (command.service === 'repair') {
        current.hull = 1;
        const installed = new Set(Object.values(current.slots));
        for (const item of profile.equipment) if (installed.has(item.id)) item.condition = 100;
      }
      if (command.service === 'fuel') current.fuel = 1;
      if (command.service === 'shields') current.shields = 1;
      if (command.service === 'rearm') rearm(current);
      return done(cost ? `Service completed for ${cost} CR.` : 'No service needed.');
    }
    default:
      return fail('Unknown fleet operation.');
  }
}

export function rearm(ship: Pick<OwnedShip, 'missiles' | 'flak'>) {
  ship.missiles = MISSILE_CAPACITY;
  ship.flak = FLAK_CAPACITY;
}

/** Copy only authority-owned condition. Static identity and installed inventory move via transactions. */
export function checkpointShip(profile: FleetProfile, craft: CombatShip, site: FleetSite | null) {
  const current = activeShip(profile);
  if (!craft.config.fit || craft.config.fit.model !== current.model) return;
  const oldHull = current.hull;
  current.hull = Math.min(1, Math.max(0, craft.health.hull / craft.config.defense.hull));
  current.shields = Math.min(1, Math.max(0, craft.health.shields / craft.config.defense.shields));
  current.fuel = craft.controller.fuelFraction;
  current.missiles = craft.missiles;
  current.flak = craft.flak;
  current.site = site?.stationId === carrier ? null : site;
  const task = profile.career.contract;
  if (task?.job === 'rescue' && current.site?.systemId === task.destination && current.parcel)
    task.progress = 1;
  if (craft.health.destroyed && current.status !== 'destroyed') {
    current.status = 'destroyed';
    profile.career.losses++;
    delete profile.career.evacuation;
    delete current.goods;
    delete profile.career.freightSystem;
    finishContract(profile, 'lost');
  }
  const damageBand = (hull: number) => (hull > 0.6 ? 100 : hull > 0.25 ? 81 : hull > 0 ? 59 : 45);
  if (damageBand(current.hull) < damageBand(oldHull)) {
    for (const slot of ['engine', 'shield', 'weapon'] as const) {
      const part = profile.equipment.find((item) => item.id === current.slots[slot]);
      if (part) part.condition = Math.min(part.condition, damageBand(current.hull));
    }
  }
  return current;
}

export function applyOwnedShip(
  craft: CombatShip,
  profile: FleetProfile,
  restore = true,
  storyTonnes = 0,
) {
  const ship = activeShip(profile);
  craft.wing = profile.career.wing;
  craft.order = profile.career.order;
  craft.configure(deriveShip(fitFor(profile, ship, storyTonnes)));
  if (!restore) return;
  craft.health.hull = ship.hull * craft.config.defense.hull;
  craft.health.shields = ship.shields * craft.config.defense.shields;
  craft.controller.setFuel(ship.fuel);
  craft.missiles = ship.missiles;
  craft.flak = ship.flak;
  craft.command.fire = false;
  craft.railgunCharge = 0;
}
