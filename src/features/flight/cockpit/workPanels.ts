import { shipModel } from '@/engine/fleet/definitions';
import type { ShipFit } from '@/engine/fleet/fleetTypes';
import { fitStats } from '@/engine/fleet/shipFit';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import type { StationReadout } from '@/engine/stations/telemetry';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import type { CombatReadout } from '@/stores/combatStore';

export interface WorkPanel {
  title: string;
  subtitle: string;
  rows: [string, string, number?][];
}

/** The nominal hold may be larger than the mass budget with a heavy fit. */
export function cargoPanel(fit: ShipFit): WorkPanel {
  const { mass, cargo } = fitStats(fit);
  const loaded = fit.cargo ?? 0;
  const max = shipModel(fit.model).maxMass;
  const free = Math.max(0, Math.min(cargo - loaded, max - mass));
  return {
    title: 'Freight',
    subtitle: fit.power,
    rows: [
      ['Hold', `${loaded} / ${cargo} t`, loaded / cargo],
      ['Mass', `${mass.toFixed(1)} / ${max} t`, mass / max],
      ['Available', `${Math.floor(free + 1e-8)} t`],
    ],
  };
}

export function liftPanel(
  pad: StationReadout | null,
  planet: PlanetaryReadout | null,
  fit: ShipFit,
): WorkPanel {
  if (pad) {
    return {
      title: 'Berth',
      subtitle: pad.portName,
      rows: [
        ['Closing', `${pad.closingSpeed.toFixed(1)} m/s`],
        ['Alignment', `${pad.alignment.toFixed(1)}°`],
        ['Approach', formatDistance(pad.approachDistance)],
      ],
    };
  }
  if (!planet?.bodyId) return cargoPanel(fit);
  return {
    title: 'Lift',
    subtitle: planet.bodyName,
    rows: [
      ['Vertical', `${planet.verticalSpeed.toFixed(1)} m/s`],
      ['Ground', `${planet.groundSpeed.toFixed(1)} m/s`],
      ['Clearance', formatDistance(planet.clearance)],
    ],
  };
}

export function sciencePanel(planet: PlanetaryReadout | null, combat: CombatReadout): WorkPanel {
  const local = planet?.bodyId ? planet : null;
  return {
    title: 'Survey',
    subtitle: local?.bodyName ?? 'Deep space',
    rows: local
      ? [
          ['Gravity', `${local.gravity.toFixed(2)} m/s²`],
          [
            'Sun angle',
            local.solarElevation === null ? '—' : `${local.solarElevation.toFixed(1)}°`,
          ],
          local.density > 0
            ? ['Weather', local.weather?.kind ?? '—']
            : ['Altitude', formatDistance(local.altitude)],
        ]
      : [
          ['Sensors', formatDistance(combat.radar.range)],
          ['Contacts', String(combat.radar.contacts.length)],
          ['Hostiles', String(combat.hostiles)],
        ],
  };
}
