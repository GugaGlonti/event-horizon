import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { capitalTypes, carrier, destroyer } from '@/engine/combat/capital';
import { CombatShip } from '@/engine/combat/combatTypes';
import {
  EQUIPMENT,
  fleetGroups,
  SHIP_CLASSES,
  SHIP_MODELS,
  type ShipModelId,
  shipModel,
} from '@/engine/fleet/definitions';
import {
  applyFleetRequest,
  applyOwnedShip,
  checkpointShip,
  createFleet,
  type FleetContext,
} from '@/engine/fleet/fleetOperations';
import {
  type FleetCommand,
  type FleetProfile,
  fleetProfileSchema,
} from '@/engine/fleet/fleetTypes';
import { activeShip, deriveShip, fitFor, fitStats } from '@/engine/fleet/shipFit';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { productionAsset } from '@/features/assets/assetCatalogue';

const site = { systemId: 'solara', stationId: 'solara-orbital' };
const docked: FleetContext = { dock: { site, clearance: [16, 8, 16], trade: 'orbital' } };
const apply = (profile: FleetProfile, command: FleetCommand, context = docked) =>
  applyFleetRequest(
    profile,
    { requestId: randomUUID(), revision: profile.revision, command },
    context,
    randomUUID,
  );

describe('Fleet production assets and authority', () => {
  it('groups the playable fleet by cockpit class and keeps capital ships out of pilot selections', () => {
    expect(SHIP_CLASSES).toEqual(['Single-seat', 'Multi-seat', 'Capital']);
    const ids = fleetGroups.flatMap((group) => group.models);
    expect(ids.sort()).toEqual(Object.keys(SHIP_MODELS).sort());
    expect(ids).toHaveLength(13);
    expect(new Set(ids.map((id) => SHIP_MODELS[id].role)).size).toBe(8);
    expect(shipModel('tern')).toMatchObject({ class: 'Multi-seat', crew: 3 });
    for (const id of ids.filter((id) => id !== 'tern')) {
      expect(shipModel(id)).toMatchObject({ class: 'Single-seat', crew: 1 });
    }
    expect(fleetGroups.map((group) => group.label)).toEqual(['Single-seat', 'Multi-seat']);
    expect(capitalTypes[carrier]).toMatchObject({ class: 'Capital', role: 'Carrier' });
    expect(capitalTypes[destroyer]).toMatchObject({ class: 'Capital', role: 'Destroyer' });
    for (const capital of Object.values(capitalTypes)) {
      expect(ids.some((id) => shipModel(id).asset === capital.asset)).toBe(false);
    }
  });

  it('keeps every default loadout valid and gameplay sockets aligned with Blender exports', () => {
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const equipment = createFleet(randomUUID, id);
      const fit = fitFor(equipment, activeShip(equipment));
      const model = shipModel(id);
      const asset = productionAsset(model.asset);
      expect(fleetProfileSchema.safeParse(equipment).success).toBe(true);
      expect(fitStats(fit).error).toBeNull();
      for (const [axis, value] of asset.dimensions.entries())
        expect(value).toBeCloseTo(model.dimensions[axis] ?? 0, 4);
      expect(asset.attachments.find((point) => point.kind === 'camera')?.translation).toEqual(
        model.camera,
      );
      expect(
        asset.attachments
          .filter((point) => point.kind === 'projectile')
          .map(({ translation }) => translation),
      ).toEqual(model.hardpoints);
      expect(asset.lods).toHaveLength(3);
      expect(asset.attachments.filter(({ kind }) => kind === 'marking')).toHaveLength(1);
      expect(asset.collision).toEqual([
        { shape: 'sphere', center: [0, 0, 0], radius: model.radius },
      ]);
      expect(asset.animations.map(({ name }) => name)).toContain('LandingGear');
      expect(asset.paint).toEqual(expect.arrayContaining([...model.paintRegions]));
    }
  });

  it('declares reusable assets for each interchangeable visible module', () => {
    const visible = [EQUIPMENT.repeater, EQUIPMENT['heavy-cannon'], EQUIPMENT['sprint-drive']];
    for (const part of visible) {
      const asset = productionAsset(part.asset);
      expect(asset.category).toBe('equipment');
      expect(asset.lods).toHaveLength(3);
      expect(
        asset.attachments.some(
          ({ kind }) => kind === (part.slot === 'weapon' ? 'projectile' : 'engine'),
        ),
      ).toBe(true);
    }
  });

  it('keeps shipyard scenarios away from Main while supplying a repeatable scenario per hull', () => {
    expect(resolveRealm('fleet-lab', false)).toBeUndefined();
    const realm = resolveRealm('fleet-lab', true);
    expect(realm?.metadata.persistence).toEqual('DISPOSABLE');
    expect(
      realm?.scenarios.filter(
        (scenario) => /^(space|pelagos)-/.test(scenario.id) && scenario.fleetModel,
      ),
    ).toHaveLength(Object.keys(SHIP_MODELS).length * 2);
    for (const trial of realm?.scenarios ?? []) {
      if (/^(space|pelagos)-/.test(trial.id) && trial.fleetModel)
        expect(trial.group).toBe(shipModel(trial.fleetModel).class);
    }
    expect(realm?.scenarios.find((s) => s.id === 'daybreak')).toMatchObject({
      group: 'Capital',
      fleetModel: 'peregrine',
    });
    expect(resolveRealm('event-horizon', true)?.scenarios).toEqual([]);
  });

  it('requires an occupied berth, debits the purchase once, and swaps the deployment at its stored site', () => {
    const profile = createFleet(randomUUID);
    const command = { kind: 'buy-ship', model: 'mule' } as const;
    expect(apply(profile, command, { dock: null }).profile).toBe(profile);
    const bought = apply(profile, command);
    expect(bought.ok).toBe(true);
    expect(bought.profile.credits).toBe(profile.credits - SHIP_MODELS.mule.price);
    const purchased = bought.profile.ships.find((ship) => ship.model === 'mule');
    if (!purchased) throw new Error('Missing purchased ship.');
    expect(purchased.site).toEqual(site);
    expect(purchased.status).toBe('stored');
    const retrieve = { kind: 'retrieve', ship: purchased.id } as const;
    expect(
      apply(bought.profile, retrieve, {
        dock: {
          site: { ...site, stationId: 'different' },
          clearance: [16, 8, 16],
          trade: 'orbital',
        },
      }).ok,
    ).toBe(false);
    const constrained = apply(bought.profile, retrieve, {
      dock: { site, trade: 'orbital', clearance: [4, 4, 10] },
    });
    expect(constrained.profile).toBe(bought.profile);
    expect(constrained.message).toMatch(/does not fit/);
    const switched = apply(bought.profile, retrieve);
    expect(switched.ok).toBe(true);
    expect(activeShip(switched.profile).id).toBe(purchased.id);
    expect(switched.profile.ships.find((ship) => ship.id === profile.activeId)?.status).toBe(
      'stored',
    );
    expect(fleetProfileSchema.safeParse(switched.profile).success).toBe(true);
    const initial = deriveShip(fitFor(profile, activeShip(profile)));
    const freighter = deriveShip(fitFor(switched.profile, activeShip(switched.profile)));
    expect(freighter.mass).toBeGreaterThan(initial.mass);
    expect(freighter.flight.acceleration).toBeLessThan(initial.flight.acceleration);
    expect(freighter.defense.hull).toBeGreaterThan(initial.defense.hull);
  });

  it('rejects invalid fitting atomically, leaves old parts in inventory, and changes actual controller tuning', () => {
    const profile = createFleet(randomUUID);
    const stock = apply(profile, { kind: 'buy-equipment', equipment: 'sprint-drive' }).profile;
    const engine = stock.equipment.at(-1);
    if (!engine) throw new Error('Missing engine in inventory.');
    const ship = activeShip(stock);
    expect(
      apply(stock, { kind: 'install', ship: ship.id, slot: 'shield', item: engine.id }).profile,
    ).toBe(stock);
    expect(
      apply(stock, { kind: 'install', ship: ship.id, slot: 'engine', item: null }).profile,
    ).toBe(stock);
    const fit = apply(stock, { kind: 'install', ship: ship.id, slot: 'engine', item: engine.id });
    expect(fit.ok).toBe(true);
    const craft = new CombatShip('pilot', 'player', deriveShip(fitFor(stock, ship)));
    const previous = craft.config.flight.acceleration;
    applyOwnedShip(craft, fit.profile);
    expect(craft.config.flight.acceleration).toBeGreaterThan(previous);
    expect(fit.profile.equipment.some(({ id }) => id === ship.slots.engine)).toBe(true);
    expect(apply(fit.profile, { kind: 'sell-equipment', item: engine.id }).ok).toBe(false);
    const reactorOverload = apply(fit.profile, {
      kind: 'buy-equipment',
      equipment: 'bastion-screen',
    }).profile;
    const shield = reactorOverload.equipment.at(-1);
    if (!shield) throw new Error('Missing shield.');
    // Sprint and the heavier shield together exceed the factory power budget.
    expect(
      apply(reactorOverload, { kind: 'install', ship: ship.id, slot: 'shield', item: shield.id })
        .ok,
    ).toBe(false);
  });

  it('charges only offered services and applies saved fits without copying or exceeding cargo limits', () => {
    const initial = createFleet(randomUUID, 'mule');
    const ship = activeShip(initial);
    const saved = apply(initial, { kind: 'save-preset', ship: ship.id });
    const withCargo = apply(saved.profile, { kind: 'cargo', ship: ship.id, tonnes: 6 });
    expect(withCargo.ok).toBe(true);
    const lighter = deriveShip(fitFor(initial, ship));
    const heavy = deriveShip(fitFor(withCargo.profile, activeShip(withCargo.profile)));
    expect(heavy.mass - lighter.mass).toBeCloseTo(6);
    expect(heavy.flight.acceleration).toBeLessThan(lighter.flight.acceleration);
    expect(apply(withCargo.profile, { kind: 'cargo', ship: ship.id, tonnes: 90 }).ok).toBe(false);
    const applied = apply(withCargo.profile, { kind: 'apply-preset', ship: ship.id });
    expect(activeShip(applied.profile).slots).toEqual(ship.slots);
    expect(applied.profile.equipment).toEqual(initial.equipment);
    expect(
      apply(
        applied.profile,
        { kind: 'service', service: 'repair' },
        {
          dock: { site, clearance: [16, 8, 16], trade: 'orbital', services: ['shields'] },
        },
      ).ok,
    ).toBe(false);
  });

  it('preserves one damaged hull and its equipment through destruction and emergency recovery', () => {
    const profile = createFleet(randomUUID);
    const ship = activeShip(profile);
    const craft = new CombatShip('pilot', 'player', deriveShip(fitFor(profile, ship)));
    craft.health.hull = 0;
    checkpointShip(profile, craft, null);
    expect(ship.status).toBe('destroyed');
    expect(fitFor(profile, ship).condition).toEqual([45, 45, 45]);
    profile.credits = 0;
    expect(apply(profile, { kind: 'recover' }).ok).toBe(false);
    const recovery = apply(profile, { kind: 'recover' }, { dock: null, recovering: true });
    expect(recovery.ok).toBe(true);
    const recovered = activeShip(recovery.profile);
    expect(recovered).toMatchObject({
      id: ship.id,
      status: 'deployed',
      hull: 1,
      fuel: 0.55,
      missiles: 2,
    });
    expect(recovered.slots).toEqual(ship.slots);
    expect(recovery.profile.ships).toHaveLength(1);
    expect(apply(recovery.profile, { kind: 'recover' }, { dock: null, recovering: true }).ok).toBe(
      false,
    );
  });
});
