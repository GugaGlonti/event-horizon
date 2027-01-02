import {
  type Firearm,
  type Inventory,
  issueInventory,
  longarms,
  type Slot,
  sidearms,
  type WeaponAction,
} from '@/engine/characters/groundWeapons';

import { cycle, type Throwable, types } from '@/engine/characters/throwableTypes';
export const sectors = ['top', 'right', 'adrenaline', 'throwables', 'medshot', 'left'] as const;
// Wider firearm sectors keep horizontal movement clear of the two injectors.
export const wedges = [
  { angle: 0, width: 68 },
  { angle: 72, width: 76 },
  { angle: 133, width: 46 },
  { angle: 180, width: 48 },
  { angle: 227, width: 46 },
  { angle: 288, width: 76 },
] as const;
export type Sector = (typeof sectors)[number];
export function category(sector: Sector | null) {
  return sector === 'left' ? 'pistol' : sector === 'right' ? 'rifle' : undefined;
}

// Keep the empty position immediately before the starter when cycling backwards.
function choices<T extends Firearm>(bag: Inventory, models: readonly T[]) {
  const owned = models.filter(
    (id: Firearm) => id === 'pistol' || id === 'rifle' || bag[id] !== null,
  );
  return [...owned, null];
}

// Preview choices are local. Confirmation alone sends an intention to the fixed tick.
export class WeaponWheel {
  private start: number | null = null;
  private threshold = 200;
  private x = 0;
  private y = 0;
  private bag = issueInventory();
  private sidearms = choices(this.bag, sidearms);
  private longarms = choices(this.bag, longarms);
  private preview: Inventory['carried'] = { pistol: 'pistol', rifle: 'rifle' };
  grenade: Throwable = 'he';
  browsing = false;
  sector: Sector | null = null;
  open = false;
  get pending() {
    return this.start !== null;
  }
  choice(slot: Slot) {
    return this.browsing ? this.preview[slot] : this.bag.carried[slot];
  }
  position(slot: Slot | 'throwables') {
    if (slot === 'throwables') {
      const stocked = types.filter((kind) => this.bag.grenades[kind] > 0);
      const index = stocked.indexOf(this.grenade);
      return index < 0 ? undefined : { index, total: stocked.length };
    }
    if (!this.browsing) return;
    const list: readonly (Firearm | null)[] = slot === 'pistol' ? this.sidearms : this.longarms;
    const index = list.indexOf(this.preview[slot]);
    if (index >= 0) return { index, total: list.length };
  }
  get highlight() {
    if (this.sector === 'throwables') return this.grenade;
    const slot = category(this.sector);
    if (slot) return this.choice(slot);
    return this.sector === 'top' ? 'melee' : this.sector;
  }
  press(now: number, threshold: number, bag = this.bag, access = false) {
    if (this.pending) return;
    this.start = now;
    this.threshold = threshold;
    this.bag = bag;
    this.grenade = bag.grenades[bag.throwable]
      ? bag.throwable
      : cycle(bag.grenades, bag.throwable, 1);
    this.browsing = access;
    if (access) {
      this.sidearms = choices(bag, sidearms);
      this.longarms = choices(bag, longarms);
    }
    this.preview = { ...bag.carried };
  }
  update(now: number) {
    if (this.start !== null && now - this.start >= this.threshold) this.open = true;
    return this.open;
  }
  move(dx: number, dy: number, gain: number) {
    if (!this.open) return;
    this.x += dx * gain;
    this.y += dy * gain;
    const d = Math.hypot(this.x, this.y);
    if (d > 160) {
      this.x *= 160 / d;
      this.y *= 160 / d;
    }
    const angle = (Math.atan2(this.x, -this.y) * 180) / Math.PI;
    const index = wedges.findIndex(
      (w) => Math.abs(((angle - w.angle + 540) % 360) - 180) <= w.width / 2,
    );
    this.sector = d < 22 ? null : (sectors[index] ?? null);
  }
  scroll(delta: number) {
    if (!this.open || !delta) return;
    if (this.sector === 'throwables') {
      this.grenade = cycle(this.bag.grenades, this.grenade, delta);
      return;
    }
    if (!this.browsing) return;
    const next = <T extends Firearm>(current: T | null, list: readonly (T | null)[]) => {
      return list[(list.indexOf(current) + Math.sign(delta) + list.length) % list.length] ?? null;
    };
    if (this.sector === 'left') this.preview.pistol = next(this.preview.pistol, this.sidearms);
    if (this.sector === 'right') this.preview.rifle = next(this.preview.rifle, this.longarms);
  }
  release(now: number, access = this.browsing): WeaponAction | undefined {
    if (!this.pending) return;
    const selection = this.update(now) ? this.confirm(access) : 'toggle';
    this.cancel();
    return selection;
  }
  private confirm(access: boolean): WeaponAction | undefined {
    const slot = category(this.sector);
    if (this.sector === 'throwables')
      return this.bag.grenades[this.grenade] ? `ready-${this.grenade}` : undefined;
    if (!slot) {
      if (this.sector === 'medshot' || this.sector === 'adrenaline') return this.sector;
      if (this.sector === 'top') return 'melee';
      return;
    }
    const choice = this.choice(slot);
    if (this.browsing && !access) return;
    if (choice === this.bag.carried[slot]) return choice ? slot : undefined;
    if (!choice) return slot === 'pistol' ? 'store-pistol' : 'store-rifle';
    return `carry-${choice}`;
  }
  cancel() {
    this.open = this.browsing = false;
    this.start = null;
    this.x = this.y = 0;
    this.sector = null;
  }
}
