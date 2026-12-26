import {
  type FleetContext,
  installedWear,
  offersService,
  servicePrice,
} from '@/engine/fleet/fleetOperations';
import type { FleetProfile } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';

export type MaintenanceService = 'repair' | 'fuel';

export function maintenanceQuote(profile: FleetProfile, dock: FleetContext['dock']) {
  const ship = activeShip(profile);
  const wear = installedWear(profile, ship);
  const cost = (service: MaintenanceService) =>
    offersService(dock, service) ? servicePrice(ship, service, wear) : null;
  return {
    shipId: ship.id,
    revision: profile.revision,
    credits: profile.credits,
    hull: ship.hull,
    fuel: ship.fuel,
    wear,
    repair: cost('repair'),
    fuelPrice: cost('fuel'),
  };
}
export type MaintenanceQuote = ReturnType<typeof maintenanceQuote>;

export function validateService(
  quote: MaintenanceQuote,
  service: MaintenanceService,
  profile: FleetProfile,
  dock: FleetContext['dock'],
) {
  const current = maintenanceQuote(profile, dock);
  if (
    current.shipId !== quote.shipId ||
    current.revision !== quote.revision ||
    current.credits !== quote.credits ||
    current.hull !== quote.hull ||
    current.fuel !== quote.fuel ||
    current.wear !== quote.wear ||
    current.repair !== quote.repair ||
    current.fuelPrice !== quote.fuelPrice
  )
    return 'Quote changed. Review the latest readings.';
  const price = service === 'repair' ? current.repair : current.fuelPrice;
  if (price === null) return 'Service unavailable.';
  if (!price) return 'No service needed.';
  if (price > profile.credits) return 'Insufficient credits for service.';
  return '';
}
