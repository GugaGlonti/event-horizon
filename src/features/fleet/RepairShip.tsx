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

export function useRepairOrder(session: FlightSession) {
  const { profile, pending } = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const [offer, show] = useState<ServiceQuote | null>(null);
  useEffect(() => {
    if (offer) return () => session.cancelRepair(offer);
  }, [session, offer]);
  const price = offer?.repair ?? 0;
  const affordable = !!offer && price > 0 && price <= offer.credits;
  return {
    pending: !!pending,
    offer: profile ? offer : null,
    price,
    affordable,
    request() {
      if (profile) show(session.requestRepair());
      else session.shipAction({ kind: 'service', service: 'repair' });
    },
    confirm() {
      if (offer && affordable) session.confirmRepair(offer);
      show(null);
    },
    cancel: () => show(null),
  };
}

function RepairOrder({ session }: { session: FlightSession }) {
  const { pending, offer, price, affordable, request, confirm, cancel } = useRepairOrder(session);
  if (!offer)
    return (
      <InstrumentButton
        variant="hud"
        className="normal-case! text-sm!"
        disabled={pending}
        onClick={request}
      >
        Repair Ship
      </InstrumentButton>
    );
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
        {affordable && (
          <InstrumentButton primary disabled={pending} onClick={confirm}>
            Confirm repair · {price} CR
          </InstrumentButton>
        )}
        <InstrumentButton onClick={cancel}>{affordable ? 'Cancel' : 'Close'}</InstrumentButton>
      </div>
    </section>
  );
}
