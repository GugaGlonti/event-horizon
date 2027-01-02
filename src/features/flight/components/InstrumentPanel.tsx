import { useLayoutEffect, useMemo } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { navigationContacts } from '@/engine/navigation/contacts';
import { WeaponSelector } from '@/features/combat/components/CombatHud';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { type InstrumentPage, instrumentPages, useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';
import { computerScreen, screenSheet } from '../cockpit/computer';
import type { FlightSession } from '../FlightSession';

const button =
  'min-h-7! px-0.5! py-0! text-[11px]! tracking-normal! focus-visible:outline-offset-0!';

export function InstrumentSelectors({
  session,
  page,
}: {
  session: FlightSession;
  page: InstrumentPage | null;
}) {
  return (
    <nav
      aria-label="Instrument pages"
      data-cockpit-tools=""
      data-open={page || undefined}
      className="pointer-events-auto flex justify-between border-b border-line"
    >
      {instrumentPages.map((name, index) => (
        <InstrumentButton
          key={name}
          variant="hud"
          className={button}
          aria-label={`${name} page`}
          aria-pressed={page === name}
          aria-keyshortcuts={String(5 + index)}
          title={`${name} (${5 + index})`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => session.selectInstrumentPage(name)}
        >
          {name}
        </InstrumentButton>
      ))}
    </nav>
  );
}

export function InstrumentPanel({
  session,
  page,
  recessed,
}: {
  session: FlightSession;
  page: InstrumentPage;
  recessed: boolean;
}) {
  const combat = useCombatStore((s) => s.readout);
  const navigation = useExplorationStore((s) => s.navigation);
  const departure = useExplorationStore((s) => s.departure);
  const station = useStationStore((s) => s.readout);
  const planet = usePlanetaryStore((s) => s.readout);
  const telemetry = useFlightStore((s) => s.telemetry);
  const phase = useFlightStore((s) => s.phase);
  const destinationFuel = useFlightStore((s) => s.destinationFuel);
  const collisionAdvisory = useFlightStore((s) => s.collisionAdvisory);
  const collisionWarning = useFlightStore((s) => (page === 'Route' ? s.collisionWarning : null));
  const planetBraking = useFlightStore((s) => (page === 'Route' ? s.planetBraking : null));
  const cameraMode = useFlightStore((s) => s.cameraMode);
  const system = session.exploration.world.definition;
  const target = useMemo(
    () =>
      page === 'Route' && navigation.targetId
        ? navigationContacts(system).find((c) => c.id === navigation.targetId)
        : undefined,
    [page, system, navigation.targetId],
  );
  const screen = computerScreen(
    page,
    session,
    {
      telemetry,
      phase,
      destinationFuel,
      collisionAdvisory,
      collisionWarning,
      planetBraking,
      cameraMode,
    },
    combat,
    { navigation, departure },
    planet,
    station,
    target,
  );
  const selected = useFlightStore((s) => s.instrumentSheet);
  const sheet = recessed ? screenSheet(screen, selected) : null;
  const count = sheet?.count ?? 0;
  useLayoutEffect(() => {
    session.instrumentSheets = count;
    return () => {
      session.instrumentSheets = 0;
    };
  }, [count, session]);
  const site = page === 'Planet' && planet?.zoneId ? planet : null;
  return (
    <section
      aria-label={`${page} instruments`}
      className="flight-projection pointer-events-auto mt-1 flex min-h-0 flex-col font-mono text-xs leading-5 tabular-nums"
    >
      <div key={page} className="min-h-0 overflow-y-auto overscroll-contain">
        <h2
          className={
            recessed ? 'sr-only' : 'flex justify-between gap-2 border-b border-line py-1 uppercase'
          }
        >
          <span className="truncate text-copy" title={screen.title}>
            {screen.title}
          </span>
          <span className="shrink-0">{screen.status}</span>
        </h2>
        <dl>
          {screen.lines.map(([label, value]) => (
            <div key={label} className={recessed ? 'sr-only' : 'flex justify-between gap-2'}>
              <dt className="text-phosphor-dim">{label}</dt>
              <dd className="text-right text-copy">{value}</dd>
            </div>
          ))}
        </dl>
        {page === 'Weapons' && session.combat.combatEnabled && <WeaponSelector session={session} />}
        {site && (
          <InstrumentButton
            variant="hud"
            className={`${button} w-full justify-between!`}
            aria-pressed={navigation.targetId === site.zoneId}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => session.exploration.selectTarget(site.zoneId)}
          >
            <span className="truncate">◇ {site.zoneName}</span>
            <span className="shrink-0">{formatDistance(site.zoneDistance)}</span>
          </InstrumentButton>
        )}
      </div>
      <div className="flex shrink-0 border-t border-line">
        {sheet && sheet.count > 1 && (
          <InstrumentButton
            variant="hud"
            className={`${button} shrink-0 whitespace-nowrap`}
            aria-label="Next instrument readings"
            onMouseDown={(event) => event.preventDefault()}
            aria-keyshortcuts="PageDown PageUp"
            title="Cycle readings (Page Down / Page Up)"
            onClick={() => session.turnInstrumentSheet()}
          >
            {sheet.index + 1}/{sheet.count} · Next
          </InstrumentButton>
        )}
        <InstrumentButton
          variant="hud"
          className={`${button} grow`}
          aria-keyshortcuts="0"
          title="Return to flight (0)"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => session.selectInstrumentPage(null)}
        >
          Return to flight
        </InstrumentButton>
      </div>
    </section>
  );
}
