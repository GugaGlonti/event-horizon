import type { CombatEvent, Projectile, WeaponSlot } from '@/engine/combat/combatTypes';
import type { Quaternion, Vector3 } from '@/engine/math/linear';

/** Read-only audio projection, structurally supplied by the combat simulation at composition. */
export interface AudioShip {
  readonly id: string;
  readonly team: string;
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly orientation: Readonly<Quaternion>;
  readonly stationary: boolean;
  readonly health: { readonly destroyed: boolean };
  readonly controller: { readonly enginePower: number; readonly isBoosting: boolean };
}
export interface AudioEffect {
  readonly id: number;
  readonly kind: string;
  readonly team: string;
  readonly position: Readonly<Vector3>;
  readonly age: number;
}
export interface CombatAudioFrame {
  readonly time: number;
  readonly player: AudioShip & {
    readonly weapon: WeaponSlot;
    readonly railgunCharge: number;
    readonly health: { readonly shields: number };
    readonly controller: {
      readonly shieldsEnabled: boolean;
      readonly surface: { readonly phase: string };
    };
    readonly config: {
      readonly railgun: { readonly chargeTime: number };
      readonly defense: { readonly shields: number };
    };
  };
  readonly ships: ReadonlyMap<string, AudioShip>;
  readonly projectiles: readonly AudioProjectile[];
  readonly effects: readonly AudioEffect[];
  readonly events: readonly CombatEvent[];
}

export type AudioProjectile = Readonly<Pick<Projectile, 'id' | 'kind' | 'position' | 'velocity'>>;
