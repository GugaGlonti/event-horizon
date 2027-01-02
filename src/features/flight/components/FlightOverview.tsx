import { useMemo } from 'react';
import { MANUFACTURERS } from '@/engine/fleet/definitions';
import { navigationContacts } from '@/engine/navigation/contacts';
import { SystemGauge } from '@/features/combat/components/CombatHud';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { ShipSchematic } from './ShipSchematic';

export function FlightOverview({
  session,
  playerName,
  systemName,
}: {
  session: FlightSession;
  playerName: string;
  systemName: string;
}) {
  const fuel = useFlightStore((state) => state.telemetry.fuel);
  const combat = useCombatStore((state) => state.readout);
  const targetId = useExplorationStore((state) => state.navigation.targetId);
  const phase = useExplorationStore((state) => state.jump.phase);
  const destination = useExplorationStore((state) => state.jump.destinationId);
  const jumping = phase !== 'IDLE' && phase !== 'COOLDOWN';
  const world = session.exploration.world.definition;
  const contact = useMemo(
    () => targetId && navigationContacts(world).find((entry) => entry.id === targetId)?.name,
    [targetId, world],
  );
  const target = jumping
    ? session.exploration.systems.find((system) => system.id === destination)?.name
    : contact;
  const model = session.currentModel;
  const away = session.visit?.access.away;
  const mode = away
    ? 'On foot'
    : session.controller.surface.phase === 'landed'
      ? 'Landed'
      : session.autopilotActive
        ? 'Autopilot'
        : 'Manual flight';
  return (
    <section
      aria-label="Ship configuration"
      className="flex min-h-full flex-col justify-between gap-6 [text-shadow:0_1px_6px_#010911]"
    >
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[.16em] text-phosphor">
            {model ? MANUFACTURERS[model.manufacturer].name : 'Flight system'}
          </p>
          <h3 className="my-1 break-words text-[clamp(2rem,4vw,4rem)]/tight font-semibold tracking-tight">
            {playerName}
          </h3>
          <p className="text-sm text-phosphor-dim">
            {model?.name ?? 'KST — 01'} &nbsp;/&nbsp;{' '}
            {model ? `${model.class} · ${model.role}` : 'Single-seat starfighter'}
          </p>
        </div>
        <div className="w-[30%] min-w-48 max-w-80 space-y-2">
          {session.combat.combatEnabled && (
            <>
              {combat.shieldsEnabled ? (
                <SystemGauge label="Shield" value={combat.shields} />
              ) : (
                <p className="text-sm text-instrument">Shields offline</p>
              )}
              <SystemGauge label="Hull" value={combat.hull} />
            </>
          )}
          <SystemGauge label="Fuel" value={fuel} warning={fuel < 0.15} />
        </div>
      </div>
      {away && <ShipSchematic className="mx-auto w-44 text-phosphor" />}
      <dl className="grid grid-cols-3 gap-5 border-t border-phosphor-dim/30 pt-4 font-mono [&_dt]:text-xs [&_dt]:uppercase [&_dt]:tracking-[.14em] [&_dt]:text-phosphor-dim [&_dd]:my-1 [&_dd]:text-[clamp(1.1rem,2vw,2rem)]/tight [&_small]:text-sm [&_small]:text-phosphor-dim">
        <div>
          <dt>{jumping ? 'Destination' : 'Target'}</dt>
          <dd className="break-words">{target ?? 'None'}</dd>
          <small>{jumping ? 'Hyperspace' : mode}</small>
        </div>
        <div>
          <dt>Speed limit</dt>
          <dd>
            {Math.round(session.controller.travelMaxSpeed).toLocaleString('en-US')}{' '}
            <small>m/s</small>
          </dd>
          <small>Fitted drive</small>
        </div>
        <div>
          <dt>Hyperdrive</dt>
          <dd>{jumping ? 'Active' : phase === 'COOLDOWN' ? 'Cooling' : 'Standby'}</dd>
          <small>{systemName} system</small>
        </div>
      </dl>
    </section>
  );
}
