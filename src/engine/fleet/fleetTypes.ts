import { z } from 'zod';
import { careerCommands, careerSchema, inventory, newCareer, weight } from './career';
import {
  EQUIPMENT,
  type EquipmentId,
  FLAK_CAPACITY,
  MISSILE_CAPACITY,
  PAINT_COLORS,
  POWER_MODES,
  SHIP_MODELS,
  type ShipModelId,
  SLOT_IDS,
} from './definitions';

export const MAX_OWNED_SHIPS = 12;
export const MAX_OWNED_EQUIPMENT = 96;
export const MAX_CREDITS = 10_000_000;
const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const name = z
  .string()
  .trim()
  .min(1)
  .max(28)
  .regex(/^[\p{L}\p{N} _.-]+$/u);
const registration = z.string().regex(/^[A-Z0-9][A-Z0-9-]{0,8}$/);
const cargo = z.number().int().min(0).max(100);
const condition = z.number().int().min(0).max(100);
const fraction = z.number().min(0).max(1);
const color = z
  .number()
  .int()
  .min(0)
  .max(PAINT_COLORS.length - 1);
export const appearanceSchema = z.tuple([color, color, color]);
export const modelSchema = z.enum(Object.keys(SHIP_MODELS) as ShipModelId[]);
export const equipmentSchema = z.enum(Object.keys(EQUIPMENT) as EquipmentId[]);
const site = z.strictObject({ systemId: identifier, stationId: identifier });
const ammunition = {
  missiles: z.number().int().min(0).max(MISSILE_CAPACITY),
  flak: z.number().int().min(0).max(FLAK_CAPACITY),
};
const ownedEquipment = z.strictObject({ id: identifier, definition: equipmentSchema, condition });
const slots = z.partialRecord(z.enum(SLOT_IDS), identifier);
const ownedShip = z.strictObject({
  id: identifier,
  model: modelSchema,
  name,
  appearance: appearanceSchema,
  power: z.enum(POWER_MODES),
  slots,
  preset: slots.optional(),
  registration: registration.optional(),
  goods: inventory.optional(),
  parcel: z.literal(true).optional(),
  cargo: cargo.optional(),
  hull: fraction,
  shields: fraction,
  fuel: fraction,
  ...ammunition,
  status: z.enum(['deployed', 'stored', 'destroyed']),
  site: site.nullable(),
});
export const fleetProfileSchema = z
  .strictObject({
    version: z.literal(1),
    career: careerSchema.default(newCareer),
    revision: z.number().int().nonnegative(),
    credits: z.number().int().min(0).max(MAX_CREDITS),
    activeId: identifier,
    ships: z.array(ownedShip).min(1).max(MAX_OWNED_SHIPS),
    equipment: z.array(ownedEquipment).max(MAX_OWNED_EQUIPMENT),
  })
  .superRefine((profile, context) => {
    const owns = new Map(profile.equipment.map((item) => [item.id, item]));
    const ships = new Set(profile.ships.map((ship) => ship.id));
    const active = profile.ships.find((ship) => ship.id === profile.activeId);
    const installed = new Set<string>();
    const issue = (message: string) => context.addIssue({ code: 'custom', message });
    if (
      !active ||
      active.status === 'stored' ||
      owns.size !== profile.equipment.length ||
      ships.size !== profile.ships.length
    )
      issue('Invalid fleet ownership.');
    if (
      Boolean(active?.parcel) !==
      (profile.career.contract?.job === 'courier' || profile.career.contract?.job === 'rescue')
    )
      issue('Missing or orphaned parcel.');
    if (Boolean(profile.career.freightSystem) !== Boolean(active?.parcel || weight(active?.goods)))
      issue('Invalid cargo deployment.');
    for (const ship of profile.ships) {
      if ((weight(ship.goods) || ship.parcel) && ship.status !== 'deployed')
        issue('Cargo requires a deployed ship.');
      if (
        (ship !== active && ship.status === 'deployed') ||
        (ship.status === 'stored' && !ship.site) ||
        (ship.status === 'destroyed') !== (ship.hull === 0)
      )
        issue('Invalid deployment state.');
      for (const slot of SLOT_IDS) {
        const id = ship.slots[slot];
        if (!id) {
          if (slot !== 'armor' && slot !== 'cargo') issue(`Missing ${slot}.`);
          continue;
        }
        const part = owns.get(id);
        const size = SHIP_MODELS[ship.model].slots as Partial<
          Record<(typeof SLOT_IDS)[number], number>
        >;
        if (
          !part ||
          EQUIPMENT[part.definition].slot !== slot ||
          EQUIPMENT[part.definition].size > (size[slot] ?? 0) ||
          installed.has(id)
        )
          issue(`Invalid or duplicated ${slot} equipment.`);
        installed.add(id);
      }
    }
  });

export const fleetCommandSchema = z.discriminatedUnion('kind', [
  ...careerCommands,
  z.strictObject({ kind: z.literal('buy-ship'), model: modelSchema }),
  z.strictObject({ kind: z.literal('sell-ship'), ship: identifier }),
  z.strictObject({ kind: z.literal('retrieve'), ship: identifier }),
  z.strictObject({ kind: z.literal('buy-equipment'), equipment: equipmentSchema }),
  z.strictObject({ kind: z.literal('sell-equipment'), item: identifier }),
  z.strictObject({
    kind: z.literal('install'),
    ship: identifier,
    slot: z.enum(SLOT_IDS),
    item: identifier.nullable(),
  }),
  z.strictObject({ kind: z.literal('cargo'), ship: identifier, tonnes: cargo }),
  z.strictObject({ kind: z.literal('save-preset'), ship: identifier }),
  z.strictObject({ kind: z.literal('apply-preset'), ship: identifier }),
  z.strictObject({
    kind: z.literal('customize'),
    ship: identifier,
    name,
    registration: z
      .string()
      .trim()
      .toUpperCase()
      .pipe(z.union([registration, z.literal('')]))
      .optional(),
    appearance: appearanceSchema,
  }),
  z.strictObject({ kind: z.literal('power'), mode: z.enum(POWER_MODES) }),
  z.strictObject({
    kind: z.literal('service'),
    service: z.enum(['repair', 'fuel', 'shields', 'rearm']),
  }),
  z.strictObject({ kind: z.literal('recover') }),
]);
export const fleetRequestSchema = z.strictObject({
  requestId: z.uuid(),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  command: fleetCommandSchema,
});
export const fleetTokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const fleetReplySchema = z.strictObject({
  profile: fleetProfileSchema,
  token: fleetTokenSchema.optional(),
  requestId: z.uuid().optional(),
  message: z.string().max(180).optional(),
  ok: z.boolean().optional(),
});
export const fitSchema = z.strictObject({
  model: modelSchema,
  name: name.optional(),
  registration: registration.optional(),
  cargo: cargo.optional(),
  equipment: z.array(equipmentSchema.nullable()).length(SLOT_IDS.length),
  appearance: appearanceSchema,
  power: z.enum(POWER_MODES),
  condition: z.tuple([condition, condition, condition]),
});
export const shipSystemsSchema = z.strictObject({
  ...ammunition,
  heat: z.number().min(0).max(100),
});

export type FleetProfile = z.infer<typeof fleetProfileSchema>;
export type OwnedShip = z.infer<typeof ownedShip>;
export type OwnedEquipment = z.infer<typeof ownedEquipment>;
export type FleetSite = z.infer<typeof site>;
export type FleetCommand = z.infer<typeof fleetCommandSchema>;
export type FleetRequest = z.infer<typeof fleetRequestSchema>;
export type FleetReply = z.infer<typeof fleetReplySchema>;
export type ShipAppearance = z.infer<typeof appearanceSchema>;
export type ShipFit = z.infer<typeof fitSchema>;
export type ShipSystems = z.infer<typeof shipSystemsSchema>;
