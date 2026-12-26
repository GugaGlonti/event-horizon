import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { installedWear, offersService, servicePrice } from '@/engine/fleet/fleetOperations';
import type { FleetProfile } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';
import type { FlightSession } from '@/features/flight/FlightSession';

export function ServiceDesk({
  session,
  profile,
  disabled,
}: {
  session: FlightSession;
  profile: FleetProfile;
  disabled: boolean;
}) {
  const active = activeShip(profile);
  const dock = session.fleetContext.dock;
  return (
    <div className="flex flex-wrap gap-2">
      {(['repair', 'fuel', 'shields', 'rearm'] as const).map((service) => {
        const cost = servicePrice(active, service, installedWear(profile, active));
        return (
          <InstrumentButton
            key={service}
            disabled={!offersService(dock, service) || disabled || !cost || profile.credits < cost}
            onClick={() => session.fleetCommand({ kind: 'service', service })}
          >
            {service} · {cost.toLocaleString('en-US')} CR
          </InstrumentButton>
        );
      })}
    </div>
  );
}
