import { supplies, type Throwable, types } from './throwableTypes';
// Original model keys and hit IDs are stable across fleet saves and protocol 34.
export const pistol = {
  id: 'service-pistol',
  name: 'Viper',
  action: 'Semi',
  energy: 'Pulse',
  barrel: 0.33,
  capacity: 12,
  reserve: 48,
  draw: 0.45,
  reload: 1.8,
  interval: 0.22,
  speed: 350,
  range: 250,
  effective: 35,
  damage: 25,
  spread: 0.001,
  recoil: 1,
  mobility: 1,
  fragments: 1,
  charge: 0,
} as const;
export const rifle = {
  ...pistol,
  id: 'sniper-rifle',
  name: 'Horizon',
  action: 'Bolt',
  barrel: 0.86,
  capacity: 5,
  reserve: 100,
  draw: 0.9,
  reload: 3.2,
  interval: 1.5,
  speed: 900,
  range: 1000,
  effective: 300,
  damage: 100,
  spread: 0.00015,
  recoil: 1.4,
  mobility: 0.86,
} as const;
export const firearms = {
  pistol,
  patrol: {
    ...pistol,
    id: 'patrol-pistol',
    name: 'Spectre',
    energy: 'Laser',
    speed: 0,
    damage: 20,
    interval: 0.19,
    effective: 55,
    capacity: 16,
    spread: 0.0006,
    barrel: 0.39,
    recoil: 0.42,
    reload: 1.55,
  },
  outlaw: {
    ...pistol,
    id: 'outlaw',
    name: 'Outlaw',
    energy: 'Plasma',
    action: 'Single',
    damage: 65,
    capacity: 6,
    interval: 0.65,
    speed: 170,
    effective: 50,
    range: 180,
    spread: 0.0012,
    barrel: 0.41,
    draw: 0.52,
    reload: 2.1,
    recoil: 1.65,
    mobility: 0.96,
  },
  wasp: {
    ...pistol,
    id: 'wasp',
    name: 'Wasp',
    action: 'Auto',
    damage: 12,
    capacity: 30,
    interval: 0.075,
    effective: 22,
    range: 160,
    spread: 0.0045,
    barrel: 0.29,
    draw: 0.38,
    reload: 1.65,
    recoil: 0.47,
  },
  nova: {
    ...pistol,
    id: 'nova',
    name: 'Nova',
    action: 'Charge',
    energy: 'Plasma',
    damage: 45,
    capacity: 8,
    interval: 0.23,
    charge: 0.42,
    speed: 210,
    effective: 62,
    range: 210,
    spread: 0.0008,
    barrel: 0.38,
    draw: 0.5,
    reload: 2,
    recoil: 1.2,
    mobility: 0.94,
  },
  rifle,
  scout: {
    ...rifle,
    id: 'scout-rifle',
    name: 'Lancer',
    action: 'Semi',
    energy: 'Laser',
    speed: 0,
    damage: 55,
    capacity: 12,
    interval: 0.38,
    effective: 220,
    range: 650,
    spread: 0.00028,
    barrel: 0.77,
    draw: 0.72,
    reload: 2.5,
    recoil: 0.69,
    mobility: 0.92,
  },
  raptor: {
    ...rifle,
    id: 'raptor',
    name: 'Raptor',
    action: 'Auto',
    speed: 580,
    damage: 18,
    capacity: 30,
    interval: 0.1,
    effective: 105,
    range: 420,
    spread: 0.0018,
    barrel: 0.66,
    draw: 0.6,
    reload: 2.2,
    recoil: 0.6,
    mobility: 0.97,
  },
  cerberus: {
    ...rifle,
    id: 'cerberus',
    name: 'Cerberus',
    action: 'Pump',
    energy: 'Plasma',
    damage: 12,
    fragments: 10,
    capacity: 6,
    interval: 0.84,
    speed: 155,
    effective: 18,
    range: 90,
    spread: 0.042,
    barrel: 0.62,
    draw: 0.72,
    reload: 2.7,
    recoil: 1.8,
    mobility: 0.88,
  },
  tempest: {
    ...rifle,
    id: 'tempest',
    name: 'Tempest',
    action: 'Burst',
    speed: 650,
    damage: 22,
    capacity: 36,
    interval: 0.083,
    effective: 140,
    range: 510,
    spread: 0.0012,
    barrel: 0.71,
    draw: 0.68,
    reload: 2.42,
    recoil: 0.4,
    mobility: 0.9,
  },
  vulcan: {
    ...rifle,
    id: 'vulcan',
    name: 'Vulcan',
    action: 'Auto',
    speed: 620,
    damage: 15,
    capacity: 80,
    interval: 0.067,
    effective: 125,
    range: 460,
    spread: 0.003,
    barrel: 0.82,
    draw: 1.1,
    reload: 4.2,
    recoil: 0.71,
    mobility: 0.67,
  },
} as const;
export type Firearm = keyof typeof firearms;
export const sidearms = ['pistol', 'patrol', 'outlaw', 'wasp', 'nova'] as const;
export const longarms = ['rifle', 'scout', 'raptor', 'cerberus', 'tempest', 'vulcan'] as const;
export const models = [...sidearms, ...longarms] as const;
export function isSidearm(id: Firearm): id is (typeof sidearms)[number] {
  return (sidearms as readonly Firearm[]).includes(id);
}
export function extendedCell(id: Firearm | 'melee') {
  return id === 'wasp' || id === 'raptor' || id === 'vulcan';
}
export const burstRecovery = 0.38;
export const injectors = {
  medshot: { name: 'MedShot', application: 1, cooldown: 10, heal: 50 },
  adrenaline: {
    name: 'Adrenaline',
    application: 0.6,
    cooldown: 30,
    duration: 15,
    sprint: 1.3,
    handling: 1.25,
    melee: 1.25,
  },
} as const;
export type Injector = keyof typeof injectors;
export const doseLimit = 3;
export const attacks = {
  bite: { damage: 20, cooldown: 0.5, reach: 0.92, delay: 0.08 },
  scratch: { damage: 10, cooldown: 0.3, reach: 1.04, delay: 0.06 },
  charged: { damage: 35, cooldown: 1.2, reach: 1.16, delay: 0.15 },
  leap: { damage: 40, cooldown: 1.8, reach: 1.36, delay: 0.16 },
} as const;
export type Attack = keyof typeof attacks;
export const weapons = {
  pistol,
  rifle,
  melee: { id: 'melee', name: 'Canine melee', draw: 0.18 },
} as const;
export type Weapon = keyof typeof weapons;
export interface Ammo {
  loaded: number;
  reserve: number;
}
export type Slot = Exclude<Weapon, 'melee'>;
// Starter firearms always belong to the pilot. Null means the variant is not owned.
export type Inventory = Record<Exclude<Firearm, Slot>, number | null> & {
  grenades: Record<Throwable, number>;
  throwable: Throwable;
  carried: { pistol: (typeof sidearms)[number] | null; rifle: (typeof longarms)[number] | null };
  cooldowns: Record<Firearm | 'melee', number>;
  medshot: { doses: number; remaining: number };
  adrenaline: { doses: number; remaining: number };
  boost: number;
};
export function issueInventory(): Inventory {
  return {
    grenades: supplies(),
    throwable: 'he',
    carried: { pistol: 'pistol', rifle: 'rifle' },
    patrol: firearms.patrol.capacity,
    outlaw: firearms.outlaw.capacity,
    wasp: firearms.wasp.capacity,
    nova: firearms.nova.capacity,
    scout: firearms.scout.capacity,
    raptor: firearms.raptor.capacity,
    cerberus: firearms.cerberus.capacity,
    tempest: firearms.tempest.capacity,
    vulcan: firearms.vulcan.capacity,
    cooldowns: {
      pistol: 0,
      patrol: 0,
      rifle: 0,
      scout: 0,
      outlaw: 0,
      wasp: 0,
      nova: 0,
      raptor: 0,
      cerberus: 0,
      tempest: 0,
      vulcan: 0,
      melee: 0,
    },
    medshot: { doses: doseLimit, remaining: 0 },
    adrenaline: { doses: doseLimit, remaining: 0 },
    boost: 0,
  };
}
export function magazine(kit: Loadout, id: Firearm) {
  return id !== 'pistol' && id !== 'rifle' ? (kit.inventory[id] ?? 0) : kit[id].loaded;
}
const timers = [...models, 'melee'] as const;
export function elapseInventory(bag: Inventory, dt: number) {
  for (const id of timers) bag.cooldowns[id] = Math.max(0, bag.cooldowns[id] - dt);
  bag.boost = bag.boost > dt + 1e-8 ? bag.boost - dt : 0;
  for (const id of ['medshot', 'adrenaline'] as const) {
    const item = bag[id];
    item.remaining = item.remaining > dt + 1e-8 ? item.remaining - dt : 0;
  }
}
export interface Loadout {
  inventory: Inventory;
  pistol: Ammo;
  rifle: Ammo;
  selected: Weapon;
}
export function issueLoadout(): Loadout {
  return {
    selected: 'pistol',
    pistol: { loaded: pistol.capacity, reserve: pistol.reserve },
    rifle: { loaded: rifle.capacity, reserve: 25 },
    inventory: issueInventory(),
  };
}
export const actions = [
  'draw',
  'fire',
  'reload',
  'supply',
  'pistol',
  'rifle',
  'melee',
  'release',
  'cancel',
  'toggle',
  'medshot',
  'adrenaline',
  'medical-supply',
  'restock',
  ...types.map((id) => `ready-${id}` as const),
  ...models.map((id) => `carry-${id}` as const),
  'store-pistol',
  'store-rifle',
] as const;
export type WeaponAction = (typeof actions)[number];
