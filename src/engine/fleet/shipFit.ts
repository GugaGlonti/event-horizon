import type { ShipConfig } from '@/engine/combat/combatTypes';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { PLANETARY_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import type { FlightManeuvering } from '@/engine/simulation/flightTypes';
import { weight } from './career';
import {
  EQUIPMENT,
  type EquipmentId,
  GEAR_CLEARANCE,
  SLOT_IDS,
  type SlotId,
  shipModel,
} from './definitions';
import type { FleetProfile, OwnedShip, ShipFit } from './fleetTypes';

function part(fit: ShipFit, slot: SlotId) {
  const id = fit.equipment[SLOT_IDS.indexOf(slot)];
  return id ? EQUIPMENT[id] : undefined;
}

export function fitFor(profile: FleetProfile, ship: OwnedShip, storyTonnes = 0): ShipFit {
  const cargo = (ship.cargo ?? 0) + weight(ship.goods) + Number(!!ship.parcel) + storyTonnes;
  const installed = SLOT_IDS.map((slot) =>
    profile.equipment.find((item) => item.id === ship.slots[slot]),
  );
  const condition = (slot: SlotId) => installed[SLOT_IDS.indexOf(slot)]?.condition ?? 100;
  return {
    model: ship.model,
    name: ship.name,
    ...(ship.registration ? { registration: ship.registration } : {}),
    ...(cargo ? { cargo } : {}),
    appearance: [...ship.appearance],
    power: ship.power,
    equipment: installed.map((item) => item?.definition ?? null),
    condition: [condition('engine'), condition('shield'), condition('weapon')],
  };
}

export function factoryFit(model: ShipFit['model']): ShipFit {
  const { mandatory } = shipModel(model);
  return {
    model,
    appearance: [0, 0, 0],
    power: 'balanced',
    condition: [100, 100, 100],
    equipment: SLOT_IDS.map((slot) =>
      slot === 'armor' || slot === 'cargo' ? null : mandatory[slot],
    ),
  };
}

export function sameFit(a: ShipFit | undefined, b: ShipFit | undefined) {
  return (
    a === b ||
    Boolean(
      a &&
        b &&
        a.model === b.model &&
        a.name === b.name &&
        a.registration === b.registration &&
        a.cargo === b.cargo &&
        a.power === b.power &&
        a.appearance.every((part, i) => part === b.appearance[i]) &&
        a.condition.every((part, i) => part === b.condition[i]) &&
        a.equipment.every((part, i) => part === b.equipment[i]),
    )
  );
}

export function activeShip(profile: FleetProfile) {
  const ship = profile.ships.find((item) => item.id === profile.activeId);
  if (!ship) throw new Error('Active spacecraft is missing.');
  return ship;
}

export function fitStats(fit: ShipFit) {
  const model = shipModel(fit.model);
  const loaded = fit.cargo ?? 0;
  const capacityCargo = model.cargo + (part(fit, 'cargo')?.rating ?? 0);
  const mass =
    model.dryMass +
    loaded +
    fit.equipment.reduce((sum, id) => sum + (id ? EQUIPMENT[id].mass : 0), 0);
  const draw = fit.equipment.reduce((sum, id) => sum + (id ? EQUIPMENT[id].draw : 0), 0);
  const capacity = part(fit, 'reactor')?.rating ?? 0;
  let error =
    loaded > capacityCargo
      ? 'Cargo exceeds installed storage capacity.'
      : mass > model.maxMass + 1e-8
        ? 'Loadout exceeds maximum mass.'
        : draw > capacity
          ? 'Loadout exceeds reactor capacity.'
          : null;
  for (const [index, slot] of SLOT_IDS.entries()) {
    const id = fit.equipment[index];
    if (!id && slot !== 'armor' && slot !== 'cargo') error = `The ${slot} slot is required.`;
    if (id && (EQUIPMENT[id].slot !== slot || EQUIPMENT[id].size > (model.slots[slot] ?? 0)))
      error = `${EQUIPMENT[id].name} does not fit the ${slot} slot.`;
  }
  return { mass, draw, capacity, error, cargo: capacityCargo };
}

const gun = {
  // Slightly more burst damage than a pulse gun, with a higher heat cost per hit.
  repeater: { interval: 0.085 / 1.5, damage: 14, speed: 1160, range: 1740 },
  'heavy-cannon': { interval: 0.34 / 1.5, damage: 34, speed: 880, range: 2550 },
} satisfies Partial<
  Record<EquipmentId, { interval: number; damage: number; speed: number; range: number }>
>;

function maneuvering(base: FlightManeuvering, scale: number): FlightManeuvering {
  const multiplier = ([pitch, yaw, roll]: readonly [number, number, number]) =>
    [pitch * scale, yaw * scale, roll * scale] as const;
  return {
    ...base,
    angularAcceleration: multiplier(base.angularAcceleration),
    maxAngularSpeed: multiplier(base.maxAngularSpeed),
    assistedAngularDamping: base.assistedAngularDamping * scale,
    lateralDamping: base.lateralDamping * scale,
    strafeAcceleration: base.strafeAcceleration * scale,
    strafeMaxSpeed: base.strafeMaxSpeed * scale,
  };
}

export function deriveShip(fit: ShipFit): ShipConfig {
  const model = shipModel(fit.model);
  const { mass } = fitStats(fit);
  const flight = PLAYER_SHIP.flight;
  const [engine, shield, weapon] = fit.condition.map((value) => 0.48 + value * 0.0052) as [
    number,
    number,
    number,
  ];
  const thrust = part(fit, 'engine')?.rating ?? 1;
  const steering =
    model.agility * (part(fit, 'thrusters')?.rating ?? 1) * Math.min(1.13, (12 / mass) ** 0.25);
  const allocation = fit.power === 'drive' ? 1.16 : fit.power === 'balanced' ? 1 : 0.91;
  const acceleration = model.acceleration * thrust * (12 / mass) ** 0.55 * engine * allocation;
  const speed = model.speed * (1 + (thrust - 1) * 0.38) * (0.85 + 0.15 * engine);
  const shieldId = fit.equipment[SLOT_IDS.indexOf('shield')];
  const regeneration =
    shieldId === 'renew-screen' ? 1.55 : shieldId === 'bastion-screen' ? 0.85 : 1;
  const weaponId = fit.equipment[SLOT_IDS.indexOf('weapon')];
  const laser = {
    ...PLAYER_SHIP.laser,
    ...(weaponId === 'repeater' || weaponId === 'heavy-cannon' ? gun[weaponId] : undefined),
    hardpoints: model.hardpoints,
  };
  return {
    ...PLAYER_SHIP,
    name: fit.name ?? model.name,
    mass,
    radius: model.radius,
    fit,
    planetary: {
      ...PLANETARY_FLIGHT_CONFIG,
      drag: PLANETARY_FLIGHT_CONFIG.drag / model.atmosphere,
      gravityCompensation:
        PLANETARY_FLIGHT_CONFIG.gravityCompensation * (0.86 + model.atmosphere * 0.14),
      handlingSpeed: PLANETARY_FLIGHT_CONFIG.handlingSpeed * (0.8 + model.atmosphere * 0.2),
    },
    footprint: model.dimensions,
    flight: {
      ...flight,
      ...maneuvering(flight, steering),
      combatManeuvering: maneuvering(flight.combatManeuvering ?? flight, steering),
      acceleration: flight.acceleration * acceleration,
      boostAcceleration: flight.boostAcceleration * acceleration,
      brakeDeceleration: flight.brakeDeceleration * steering,
      maxSpeed: flight.maxSpeed * speed,
      boostMaxSpeed: flight.boostMaxSpeed * speed,
      reverseMaxSpeed: flight.reverseMaxSpeed * steering,
      travelMaxSpeed: (flight.travelMaxSpeed ?? SUBLIGHT_CONFIG.boostMaxSpeed) * speed,
      travelAccelerationScale: acceleration,
      travelBrakingScale: steering,
      groundFootprint: [model.dimensions[0], GEAR_CLEARANCE, model.dimensions[2]],
    },
    defense: {
      ...PLAYER_SHIP.defense,
      hull: model.hull + (part(fit, 'armor')?.rating ?? 0),
      shields: Math.round(model.shieldBase * (part(fit, 'shield')?.rating ?? 1)),
      regeneration:
        PLAYER_SHIP.defense.regeneration *
        regeneration *
        shield *
        (fit.power === 'defense' ? 1.22 : fit.power === 'balanced' ? 1 : 0.9),
      regenerationDelay:
        shieldId === 'renew-screen' ? 2.8 : shieldId === 'bastion-screen' ? 5.2 : 4,
    },
    laser: {
      ...laser,
      interval: (laser.interval / weapon) * (fit.power === 'weapons' ? 0.91 : 1),
      lifetime: laser.range / laser.speed,
    },
    cooling: (part(fit, 'cooling')?.rating ?? 19) * (fit.power === 'weapons' ? 1.13 : 1),
    gunHeat: part(fit, 'weapon')?.rating ?? 3.1,
    sensorRange: part(fit, 'sensor')?.rating ?? 3500,
  };
}
