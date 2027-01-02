import { type FormEvent, useEffect, useState, useSyncExternalStore } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import {
  EQUIPMENT,
  type EquipmentId,
  fleetGroups,
  MANUFACTURERS,
  PAINT_NAMES,
  POWER_MODES,
  portFits,
  SHIP_MODELS,
  type ShipModelId,
  SLOT_IDS,
  shipModel,
} from '@/engine/fleet/definitions';
import {
  canSellEquipment,
  canSellModel,
  hullResale,
  sameSite,
} from '@/engine/fleet/fleetOperations';
import type { OwnedShip, ShipAppearance, ShipFit } from '@/engine/fleet/fleetTypes';
import { activeShip, deriveShip, factoryFit, fitFor, fitStats } from '@/engine/fleet/shipFit';
import { travelLimit } from '@/engine/simulation/config';
import { driveRate } from '@/engine/simulation/continuousDrive';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useStationStore } from '@/stores/stationStore';
import { Portrait } from './Portrait';
import { ServiceDesk } from './ServiceDesk';
import { ShipPreview } from './ShipPreview';

const panes = ['Hangar', 'Dealership', 'Equipment', 'Service'] as const;
const field = 'mt-1 w-full border border-line bg-space px-2 py-1.5 text-phosphor outline-focus';
const credits = (value: number) => `${value.toLocaleString('en-US')} CR`;

function comparison(fit: ShipFit) {
  const stats = fitStats(fit);
  const config = deriveShip(fit);
  return [
    ['Mass', `${stats.mass.toFixed(1)} t`],
    ['Power', `${stats.draw} / ${stats.capacity}`],
    ['Hull / shields', `${config.defense.hull} / ${config.defense.shields}`],
    ['Top speed', `${Math.round(travelLimit(config.flight)).toLocaleString('en-US')} m/s`],
    [
      'Initial acceleration',
      `${(driveRate(0, false) * (config.flight.travelAccelerationScale ?? 1)).toFixed(1)} m/s²`,
    ],
    ['Pitch authority', `${config.flight.maxAngularSpeed[0].toFixed(2)} rad/s`],
    ['Primary cadence', `${(1 / config.laser.interval).toFixed(2)} / s`],
    ['Loaded / capacity', `${fit.cargo ?? 0} / ${stats.cargo} t`],
  ] as const;
}

function Stats({
  baseline,
  after,
  label,
}: {
  baseline: ReturnType<typeof comparison>;
  after: ReturnType<typeof comparison>;
  label: string;
}) {
  return (
    <table className="w-full border-collapse text-left font-mono text-[13px] normal-case">
      <thead>
        <tr className="border-b border-line text-phosphor-dim">
          <th>Specification</th>
          <th>Active</th>
          <th>{label}</th>
        </tr>
      </thead>
      <tbody>
        {after.map(([stat, value], index) => (
          <tr key={stat} className="border-b border-line/60">
            <th scope="row" className="py-1 font-normal text-phosphor-dim">
              {stat}
            </th>
            <td>{baseline[index]?.[1]}</td>
            <td className="text-instrument">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AppearanceEditor({
  session,
  ship,
  docked,
  disabled,
}: {
  session: FlightSession;
  ship: OwnedShip;
  docked: boolean;
  disabled: boolean;
}) {
  const [name, setName] = useState(ship.name);
  const [registration, setRegistration] = useState(ship.registration ?? '');
  const [appearance, setAppearance] = useState<ShipAppearance>(ship.appearance);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    session.fleetCommand({ kind: 'customize', ship: ship.id, name, appearance, registration });
  };
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <ShipPreview model={ship.model} appearance={appearance} registration={registration} />
      <form className="space-y-2 text-xs normal-case" onSubmit={submit}>
        <label className="block">
          Spacecraft name
          <input
            className={field}
            required
            maxLength={28}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(['Primary', 'Secondary', 'Accent'] as const).map((region, index) => (
            <label key={region}>
              {region}
              <select
                aria-label={region}
                className={field}
                value={appearance[index]}
                onChange={(event) => {
                  const colors: ShipAppearance = [...appearance];
                  colors[index] = Number(event.target.value);
                  setAppearance(colors);
                }}
              >
                {PAINT_NAMES.map((paint, color) => (
                  <option key={paint} value={color}>
                    {paint}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label className="block">
          Registration
          <input
            className={field}
            maxLength={9}
            value={registration}
            onChange={(event) => setRegistration(event.target.value.toUpperCase())}
          />
        </label>
        <label className="block">
          Livery presets
          <select
            className={field}
            value=""
            onChange={(event) => {
              const schemes = {
                factory: [0, 0, 0],
                expedition: [3, 2, 5],
                patrol: [4, 3, 1],
                midnight: [6, 4, 3],
              } as const;
              const scheme = schemes[event.target.value as keyof typeof schemes];
              if (scheme) setAppearance([...scheme]);
            }}
          >
            <option value="">Choose a livery</option>
            <option value="factory">Factory</option>
            <option value="expedition">Expedition</option>
            <option value="patrol">Patrol</option>
            <option value="midnight">Midnight</option>
          </select>
        </label>
        <InstrumentButton type="submit" disabled={!docked || disabled}>
          Save appearance
        </InstrumentButton>
      </form>
    </div>
  );
}

function CargoEditor({
  session,
  ship,
  limit,
  disabled,
}: {
  session: FlightSession;
  ship: OwnedShip;
  limit: number;
  disabled: boolean;
}) {
  const [tonnes, setTonnes] = useState(ship.cargo ?? 0);
  return (
    <form
      className="flex items-end gap-3 text-xs normal-case"
      onSubmit={(event) => {
        event.preventDefault();
        session.fleetCommand({ kind: 'cargo', ship: ship.id, tonnes });
      }}
    >
      <label className="min-w-0 flex-1">
        Ballast load (tonnes)
        <input
          type="number"
          className={field}
          min={0}
          step={1}
          max={limit}
          value={tonnes}
          onChange={(event) => setTonnes(event.target.valueAsNumber)}
          required
        />
      </label>
      <InstrumentButton type="submit" disabled={disabled}>
        Set ballast
      </InstrumentButton>
    </form>
  );
}

export function ShipyardPanel({ session }: { session: FlightSession }) {
  const view = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const phase = useStationStore((state) => state.readout?.phase);
  const station = useStationStore((state) => state.readout?.stationName);
  const [pane, setPane] = useState<(typeof panes)[number]>('Hangar');
  const [selection, setSelection] = useState('');
  const [model, setModel] = useState<ShipModelId>('mule');
  const [equipment, setEquipment] = useState<EquipmentId>('sprint-drive');
  const [itemId, setItemId] = useState('');
  const profile = view.profile;
  const active = profile ? activeShip(profile) : undefined;
  const selected = profile?.ships.find((ship) => ship.id === selection) ?? active;
  const pendingModel =
    pane === 'Hangar' && selected?.id !== active?.id ? selected?.model : undefined;
  useEffect(() => {
    if (view.online && (phase === 'landed' || phase === 'none')) session.refreshFleet();
  }, [session, phase, view.online]);
  useEffect(() => {
    session.fleet.preview(pendingModel);
    return () => session.fleet.preview(undefined);
  }, [session, pendingModel]);
  if (!profile || !active || !selected)
    return (
      <p role="status" className="text-sm normal-case">
        {view.message || 'No fleet is available in this flight session.'}
      </p>
    );

  const dock = session.fleetContext.dock;
  const available = Boolean(dock && (selected === active || sameSite(selected.site, dock.site)));
  const disabled = view.pending || session.exploration.jump.busy;
  const stock = dock?.trade ?? 'orbital';
  const installed = new Set(profile.ships.flatMap((ship) => Object.values(ship.slots)));
  const selectedItem = profile.equipment.find(
    (item) => item.id === itemId && !installed.has(item.id),
  );
  const drafted = selectedItem
    ? {
        ...selected,
        slots: { ...selected.slots, [EQUIPMENT[selectedItem.definition].slot]: selectedItem.id },
      }
    : selected;
  const draftError = fitStats(fitFor(profile, drafted)).error;
  const offer = shipModel(model);
  const maker = MANUFACTURERS[offer.manufacturer];
  const selectedModel = shipModel(selected.model);
  const pending = session.fleet.getSnapshot().readyModel !== selected.model;
  return (
    <section aria-label="Shipyard" className="space-y-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <Portrait face={pane === 'Service' ? 'socket' : 'bramble'} size={42} mode="idle" />
          <h3 className="text-lg font-semibold">{station || 'Fleet operations'}</h3>
        </div>
        <p className="font-mono text-copy">{credits(profile.credits)}</p>
      </header>
      <p className="text-[13px] normal-case text-phosphor-dim">
        {view.online ? 'Authoritative multiplayer fleet' : 'Offline fleet'} ·
        {dock ? ` landed at ${station}` : ' land at a port to buy, retrieve, refit or repair'}
      </p>
      <nav className="flex flex-wrap gap-3 border-b border-line" aria-label="Shipyard sections">
        {panes.map((tab) => (
          <InstrumentButton
            key={tab}
            variant="section"
            aria-pressed={tab === pane}
            onClick={() => setPane(tab)}
          >
            {tab}
          </InstrumentButton>
        ))}
      </nav>
      {view.message && (
        <p
          role="status"
          aria-label="Fleet operation result"
          className="text-sm normal-case text-instrument"
        >
          {view.message}
        </p>
      )}
      {pane === 'Hangar' && (
        <div className="space-y-3">
          <label className="block text-xs normal-case">
            Owned spacecraft
            <select
              className={field}
              value={selected.id}
              onChange={(event) => setSelection(event.target.value)}
            >
              {fleetGroups.map(({ label, models }) => {
                const owned = profile.ships.filter((ship) => models.includes(ship.model));
                return (
                  owned.length > 0 && (
                    <optgroup key={label} label={label}>
                      {owned.map((ship) => (
                        <option key={ship.id} value={ship.id}>
                          {ship.name} · {ship.status}
                          {ship.status === 'stored' ? ` · ${ship.site?.stationId}` : ''}
                        </option>
                      ))}
                    </optgroup>
                  )
                );
              })}
            </select>
          </label>
          <p className="text-sm normal-case text-phosphor-dim">
            {MANUFACTURERS[selectedModel.manufacturer].name} · {selectedModel.name} ·{' '}
            {selectedModel.class} · {selectedModel.role}
          </p>
          <AppearanceEditor
            key={`${selected.id}:${selected.name}:${selected.registration ?? ''}:${selected.appearance.join(',')}`}
            session={session}
            ship={selected}
            docked={available}
            disabled={disabled}
          />
          <div className="flex flex-wrap gap-2">
            {selected !== active && (
              <>
                <InstrumentButton
                  disabled={
                    disabled ||
                    !available ||
                    !dock ||
                    !portFits(selected.model, dock.clearance) ||
                    pending
                  }
                  onClick={() => session.fleetCommand({ kind: 'retrieve', ship: selected.id })}
                >
                  {view.unavailableModel === selected.model
                    ? 'Spacecraft asset unavailable'
                    : pending && available
                      ? 'Preparing spacecraft'
                      : 'Retrieve spacecraft'}
                </InstrumentButton>
                <InstrumentButton
                  disabled={disabled || !available}
                  onClick={() => session.fleetCommand({ kind: 'sell-ship', ship: selected.id })}
                >
                  Sell spacecraft · {credits(hullResale(selected))}
                </InstrumentButton>
              </>
            )}
            {selected === active && (
              <label className="text-xs normal-case">
                Power allocation
                <select
                  className={field}
                  value={active.power}
                  disabled={disabled}
                  onChange={(event) => {
                    const value = POWER_MODES.find((mode) => mode === event.target.value);
                    if (value) session.fleetCommand({ kind: 'power', mode: value });
                  }}
                >
                  {POWER_MODES.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {selected !== active && dock && !portFits(selected.model, dock.clearance) && (
            <p className="text-xs normal-case text-instrument">
              The selected spacecraft exceeds this berth's clearance.
            </p>
          )}
          <Stats
            baseline={comparison(fitFor(profile, active))}
            after={comparison(fitFor(profile, selected))}
            label="Selected"
          />
        </div>
      )}
      {pane === 'Dealership' && (
        <div className="space-y-3">
          <label className="block text-xs normal-case">
            Compare spacecraft
            <select
              className={field}
              value={model}
              onChange={(event) => setModel(event.target.value as ShipModelId)}
            >
              {fleetGroups.map(({ label, models }) => (
                <optgroup key={label} label={label}>
                  {models.map((id) => (
                    <option key={id} value={id}>
                      {SHIP_MODELS[id].name} · {SHIP_MODELS[id].role}
                      {canSellModel(stock, id) ? '' : ' · not stocked'}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <ShipPreview key={model} model={model} appearance={[0, 0, 0]} />
            <div className="text-sm normal-case">
              <h4 className="text-instrument">
                {maker.name} · {offer.name}
              </h4>
              <p>
                {offer.class} · {offer.role} · {offer.specialty}
              </p>
              <p className="mt-2 text-phosphor-dim">{offer.description}</p>
              <p className="mt-2 text-xs">
                {offer.dimensions.map((value) => value.toFixed(1)).join(' × ')} m · {offer.crew}{' '}
                crew
              </p>
              <p className="mt-2 text-xs">
                Owned {profile.ships.filter((ship) => ship.model === model).length}
              </p>
              <InstrumentButton
                className="mt-2"
                disabled={
                  !dock || disabled || !canSellModel(stock, model) || profile.credits < offer.price
                }
                onClick={() => session.fleetCommand({ kind: 'buy-ship', model })}
              >
                Purchase · {credits(offer.price)}
              </InstrumentButton>
            </div>
          </div>
          <Stats
            baseline={comparison(fitFor(profile, active))}
            after={comparison(factoryFit(model))}
            label="Factory fit"
          />
        </div>
      )}
      {pane === 'Equipment' && (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-xs normal-case">
              Vendor equipment
              <select
                className={field}
                value={equipment}
                onChange={(event) => setEquipment(event.target.value as EquipmentId)}
              >
                {Object.entries(EQUIPMENT).map(([id, part]) => (
                  <option key={id} value={id}>
                    {part.name} · {credits(part.price)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs normal-case">
              Uninstalled inventory
              <select
                className={field}
                value={selectedItem?.id ?? ''}
                onChange={(event) => setItemId(event.target.value)}
              >
                <option value="">Select a part to compare</option>
                {profile.equipment
                  .filter((item) => !installed.has(item.id))
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {EQUIPMENT[item.definition].name} · {item.condition}%
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-phosphor-dim normal-case">{EQUIPMENT[equipment].notes}</p>
          <div className="flex flex-wrap gap-2">
            <InstrumentButton
              disabled={
                !dock ||
                disabled ||
                !canSellEquipment(stock, equipment) ||
                profile.credits < EQUIPMENT[equipment].price
              }
              onClick={() => session.fleetCommand({ kind: 'buy-equipment', equipment })}
            >
              Buy equipment
            </InstrumentButton>
            {selectedItem && (
              <>
                <InstrumentButton
                  disabled={!available || disabled || Boolean(draftError)}
                  onClick={() =>
                    session.fleetCommand({
                      kind: 'install',
                      ship: selected.id,
                      slot: EQUIPMENT[selectedItem.definition].slot,
                      item: selectedItem.id,
                    })
                  }
                >
                  Install on {selected.name}
                </InstrumentButton>
                <InstrumentButton
                  disabled={!dock || disabled}
                  onClick={() =>
                    session.fleetCommand({ kind: 'sell-equipment', item: selectedItem.id })
                  }
                >
                  Sell part
                </InstrumentButton>
              </>
            )}
          </div>
          {selectedItem && draftError && (
            <p role="alert" className="text-xs normal-case text-instrument">
              {draftError}
            </p>
          )}
          <dl className="grid gap-2 border-y border-line py-2 text-xs normal-case sm:grid-cols-2">
            {SLOT_IDS.filter((slot) => selectedModel.slots[slot]).map((slot) => {
              const item = profile.equipment.find((value) => value.id === selected.slots[slot]);
              return (
                <div key={slot} className="flex items-center justify-between gap-1">
                  <dt className="capitalize text-phosphor-dim">
                    {slot} · {selectedModel.slots[slot]}
                  </dt>
                  <dd>
                    {item ? `${EQUIPMENT[item.definition].name} · ${item.condition}%` : 'Empty'}
                  </dd>
                  {item && (slot === 'armor' || slot === 'cargo') && (
                    <InstrumentButton
                      variant="hud"
                      aria-label={`Remove ${slot}`}
                      disabled={disabled || !available}
                      onClick={() =>
                        session.fleetCommand({
                          kind: 'install',
                          ship: selected.id,
                          item: null,
                          slot,
                        })
                      }
                    >
                      Remove
                    </InstrumentButton>
                  )}
                </div>
              );
            })}
          </dl>
          <div className="flex flex-wrap gap-2">
            <InstrumentButton
              variant="hud"
              disabled={!available || disabled}
              onClick={() => session.fleetCommand({ kind: 'save-preset', ship: selected.id })}
            >
              Save current loadout
            </InstrumentButton>
            <InstrumentButton
              variant="hud"
              disabled={!available || disabled || !selected.preset}
              onClick={() => session.fleetCommand({ kind: 'apply-preset', ship: selected.id })}
            >
              Apply saved loadout
            </InstrumentButton>
          </div>
          <CargoEditor
            key={`${selected.id}:${selected.cargo ?? 0}`}
            session={session}
            ship={selected}
            limit={fitStats(fitFor(profile, selected)).cargo}
            disabled={disabled || !available}
          />
          <Stats
            baseline={comparison(fitFor(profile, selected))}
            after={comparison(fitFor(profile, drafted))}
            label="Proposed fit"
          />
        </div>
      )}
      {pane === 'Service' && (
        <div className="space-y-3 text-xs normal-case">
          <p>
            Hull {Math.round(active.hull * 100)}% · Shields {Math.round(active.shields * 100)}% ·
            Fuel {Math.round(active.fuel * 100)}%
          </p>
          <p>
            {active.missiles} missiles · {active.flak} flak bursts · Insurance{' '}
            {credits(shipModel(active.model).insurance)}
          </p>
          <ServiceDesk session={session} profile={profile} disabled={disabled} />
        </div>
      )}
    </section>
  );
}
