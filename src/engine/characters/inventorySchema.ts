import { z } from 'zod';
import { doseLimit, type Firearm, firearms, injectors, longarms, sidearms } from './groundWeapons';

import { grenades, supplies, type Throwable, types } from './throwableTypes';

const count = (id: Throwable) => z.number().int().min(0).max(grenades[id].limit);
const timer = z.number().min(0).max(1.8);
const supply = (max: number) =>
  z.strictObject({
    doses: z.number().int().min(0).max(doseLimit),
    remaining: z.number().nonnegative().max(max),
  });

const cell = (id: Firearm) => z.number().int().min(0).max(firearms[id].capacity).nullable();
export const inventorySchema = z
  .strictObject({
    grenades: z
      .strictObject({
        he: count('he'),
        fire: count('fire'),
        emp: count('emp'),
        smoke: count('smoke'),
        gravity: count('gravity'),
        flash: count('flash'),
      })
      .default(supplies),
    throwable: z.enum(types).default('he'),
    carried: z.strictObject({
      pistol: z.enum(sidearms).nullable(),
      rifle: z.enum(longarms).nullable(),
    }),
    patrol: cell('patrol'),
    scout: cell('scout'),
    outlaw: cell('outlaw').default(firearms.outlaw.capacity),
    wasp: cell('wasp').default(firearms.wasp.capacity),
    nova: cell('nova').default(firearms.nova.capacity),
    raptor: cell('raptor').default(firearms.raptor.capacity),
    cerberus: cell('cerberus').default(firearms.cerberus.capacity),
    tempest: cell('tempest').default(firearms.tempest.capacity),
    vulcan: cell('vulcan').default(firearms.vulcan.capacity),
    cooldowns: z.strictObject({
      pistol: timer,
      patrol: timer,
      rifle: timer,
      scout: timer,
      melee: timer,
      outlaw: timer.default(0),
      wasp: timer.default(0),
      nova: timer.default(0),
      raptor: timer.default(0),
      cerberus: timer.default(0),
      tempest: timer.default(0),
      vulcan: timer.default(0),
    }),
    medshot: supply(injectors.medshot.cooldown),
    adrenaline: supply(injectors.adrenaline.cooldown),
    boost: z.number().min(0).max(injectors.adrenaline.duration),
  })
  .refine(
    (b) =>
      (!b.carried.pistol || b.carried.pistol === 'pistol' || b[b.carried.pistol] !== null) &&
      (!b.carried.rifle || b.carried.rifle === 'rifle' || b[b.carried.rifle] !== null) &&
      b.boost <= b.adrenaline.remaining,
  );
