import { useEffect, useState, useSyncExternalStore } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { offersService } from '@/engine/fleet/fleetOperations';
import type { ServiceQuote } from '@/engine/fleet/serviceQuote';
import type { FlightSession } from '@/features/flight/FlightSession';

export function RepairShip({ session }: { session: FlightSession }) {
  if (!offersService(session.fleetContext.dock, 'repair') || session.visit?.access.away)
    return null;
  return <RepairOrder session={session} />;
}

function RepairOrder({ session }: { session: FlightSession }) {
  const { profile, pending } = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const [offer, show] = useState<ServiceQuote | null>(null);
  useEffect(() => {
    if (offer) return () => session.cancelRepair(offer);
  }, [session, offer]);
  if (!offer || !profile)
    return (
      <InstrumentButton
        variant="hud"
        className="normal-case! text-sm!"
        disabled={!!pending}
        onClick={() => {
          if (profile) show(session.requestRepair());
          else session.shipAction({ kind: 'service', service: 'repair' });
        }}
      >
        Repair Ship
      </InstrumentButton>
    );
  const price = offer.repair ?? 0;
  const affordable = price <= offer.credits;
  return (
    <section
      aria-label="Ship repairs"
      className="bg-space/95 px-3 py-2 text-center text-xs text-phosphor"
    >
      <p role="status" className="mb-1">
        {!price
          ? 'Hull and fittings fully repaired'
          : affordable
            ? `Hull and fittings · ${offer.credits} CR available`
            : `Insufficient credits · ${price} CR required`}
      </p>
      <div className="flex justify-center gap-2">
        {price > 0 && affordable && (
          <InstrumentButton
            primary
            disabled={!!pending}
            onClick={() => {
              session.confirmRepair(offer);
              show(null);
            }}
          >
            Confirm repair · {price} CR
          </InstrumentButton>
        )}
        <InstrumentButton onClick={() => show(null)}>
          {price && affordable ? 'Cancel' : 'Close'}
        </InstrumentButton>
      </div>
    </section>
  );
}
