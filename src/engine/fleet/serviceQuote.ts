import {
  type FleetContext,
  installedWear,
  offersService,
  servicePrice,
} from '@/engine/fleet/fleetOperations';
import type { FleetProfile } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';

export function serviceQuote(profile: FleetProfile, dock: FleetContext['dock']) {
  const ship = activeShip(profile);
  const wear = installedWear(profile, ship);
  return {
    shipId: ship.id,
    revision: profile.revision,
    credits: profile.credits,
    hull: ship.hull,
    station: dock?.site.stationId,
    system: dock?.site.systemId,
    wear,
    repair: offersService(dock, 'repair') ? servicePrice(ship, 'repair', wear) : null,
  };
}
export type ServiceQuote = ReturnType<typeof serviceQuote>;

export function validateService(
  quote: ServiceQuote,
  profile: FleetProfile,
  dock: FleetContext['dock'],
) {
  const current = serviceQuote(profile, dock);
  if (
    current.shipId !== quote.shipId ||
    current.revision !== quote.revision ||
    current.credits !== quote.credits ||
    current.hull !== quote.hull ||
    current.station !== quote.station ||
    current.system !== quote.system ||
    current.wear !== quote.wear ||
    current.repair !== quote.repair
  )
    return 'Quote changed. Review the latest readings.';
  const price = current.repair;
  if (price === null) return 'Service unavailable.';
  if (!price) return 'No service needed.';
  if (price > profile.credits) return 'Insufficient credits for service.';
  return '';
}
