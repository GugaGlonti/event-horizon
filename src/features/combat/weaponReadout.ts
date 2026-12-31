import type { CombatReadout } from '@/stores/combatStore';
import { WEAPON_CHOICES } from './config';

export function weaponReadout(combat: CombatReadout, transit = false) {
  const { weapon, systems, weaponCharge, weaponCooldown } = combat;
  const name =
    weapon === 1 && systems
      ? systems.primary
      : (WEAPON_CHOICES.find((choice) => choice.slot === weapon)?.label ?? 'Weapon');
  const warning = systems?.ammunitionEmpty
    ? 'Ammunition depleted'
    : systems?.heatLimited
      ? 'Cooling down'
      : null;
  const status =
    transit || !combat.weaponsEnabled
      ? 'Standby'
      : (warning ??
        (weapon === 3 && weaponCharge > 0
          ? 'Charging'
          : weaponCooldown > 0
            ? `${(Math.ceil(weaponCooldown * 10) / 10).toFixed(1)} s`
            : 'Ready'));
  return { name, status, warning };
}
