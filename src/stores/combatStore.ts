import { create } from 'zustand';
import type { AiState, WeaponSlot } from '@/engine/combat/combatTypes';
import type { PowerMode } from '@/engine/fleet/definitions';
import type { DuelReview } from '@/features/combat/DuelReview';

export interface TargetReadout {
  readonly id: string;
  readonly name: string;
  readonly distance: number;
  readonly closingSpeed: number;
  readonly ownSpeed: number;
  readonly turnBand: { readonly low: number; readonly high: number } | null;
  readonly shields: number;
  readonly hull: number;
  readonly state: AiState | 'practice' | 'pvp';
}
export interface CombatReadout {
  readonly review?: ReturnType<DuelReview['snapshot']>;
  readonly radar: {
    readonly range: number;
    readonly contacts: readonly {
      id: string;
      hostile: boolean;
      right: number;
      aft: number;
      elevation: number;
    }[];
  };
  readonly shieldsEnabled: boolean;
  readonly weaponsEnabled: boolean;
  readonly weapon: WeaponSlot;
  readonly weaponCooldown: number;
  readonly weaponCharge: number;
  readonly systems?: {
    heat: number;
    missiles: number;
    flak: number;
    power: PowerMode;
    heatLimited: boolean;
    ammunitionEmpty: boolean;
    primary: string;
    condition: number;
  };
  readonly damage: number;
  readonly reinforcements: number | null;
  readonly missileLocked: boolean;
  readonly shields: number;
  readonly hull: number;
  readonly dead: boolean;
  readonly invulnerable: boolean;
  readonly hostiles: number;
  readonly kills: number;
  readonly status: string;
  readonly target: TargetReadout | null;
}
export interface CombatMarker {
  readonly x: number;
  readonly y: number;
  readonly aft: boolean;
  readonly edge: boolean;
  readonly leadX: number | null;
  readonly leadY: number | null;
}
interface CombatState {
  readout: CombatReadout;
  respawnReady: boolean;
  marker: CombatMarker | null;
  sound: boolean;
}
export const useCombatStore = create<CombatState>()(() => ({
  readout: {
    radar: { range: 0, contacts: [] },
    shieldsEnabled: true,
    weaponsEnabled: true,
    weapon: 1,
    weaponCooldown: 0,
    weaponCharge: 0,
    damage: 0,
    reinforcements: null,
    missileLocked: false,
    shields: 1,
    hull: 1,
    dead: false,
    invulnerable: false,
    hostiles: 0,
    kills: 0,
    status: 'Sector clear',
    target: null,
  },
  respawnReady: false,
  marker: null,
  sound: true,
}));
