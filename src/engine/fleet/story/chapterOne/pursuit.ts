import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatShip, ShipCommand } from '@/engine/combat/combatTypes';
import { AI_CONFIG } from '@/engine/combat/config';
import { TailGun, tailMount } from '@/engine/combat/tailGun';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { deriveShip, factoryFit } from '../../shipFit';
import { axis, type Controls, dt } from './combat';

const shuttle = deriveShip(factoryFit('tern'));
const fighter = deriveShip(factoryFit('finch'));

// KL-9 flies the escape vector. The pursuit formation receives velocity orders in
// that frame. CombatSimulation owns every ship, projectile, impact and shield.
export class Pursuit {
  readonly sim = new CombatSimulation(shuttle, AI_CONFIG);
  readonly gun = new TailGun();
  private readonly helm = {
    flight: { ...createFlightInput(), guidedVelocity: new Vector3(0, 0, -42) },
    fire: false,
  };
  private readonly orders = new Map<string, ShipCommand>([['player', this.helm]]);
  get x() {
    return this.gun.x;
  }
  get y() {
    return this.gun.y;
  }
  get shield() {
    return (100 * this.sim.player.health.shields) / shuttle.defense.shields;
  }
  time = 0;
  wave = 1;
  elapsed = 0;
  flash = 0;
  fired = 0;
  losses = 0;
  readonly fighters = Array.from({ length: 10 }, (_, slot) => ({
    x: 0,
    y: 0,
    d: 0,
    hp: 0,
    hit: -10,
    slot,
    withdraw: false,
    ship: null as CombatShip | null,
    velocity: new Vector3(),
  }));
  constructor() {
    this.sim.player.controller.relocate(new Vector3(), new Quaternion(), 0, 'travel');
    this.sim.player.sync();
  }
  cruise() {
    this.sim.step(this.helm, dt);
  }
  engage() {
    for (let i = 0; i < 3; i++) this.launch(i, 14);
  }
  private launch(i: number, hits: number) {
    const f = this.fighters[i];
    if (!f || f.ship) return;
    // The second formation drops in ahead and above KL-9. Let the shuttle
    // overtake them before they match its cruise velocity.
    const overhead = this.wave === 2 && this.elapsed === 0;
    const pos = overhead
      ? new Vector3((1.5 - i) * 19, 16 + i * 2, -17 - i * 3)
      : new Vector3((1 - (i % 3)) * 26, i % 2 ? 13 : -9, 68 + Math.floor(i / 3) * 20);
    pos.add(this.sim.player.position);
    const config = {
      ...fighter,
      defense: {
        ...fighter.defense,
        shields: 0,
        hull: hits * tailMount.damage,
        weaponDamageScale: 1,
        regeneration: 0,
      },
    };
    const ship = this.sim.spawn(config, pos, new Quaternion());
    if (!ship) return;
    ship.controller.relocate(
      pos,
      ship.orientation,
      overhead ? 0 : this.sim.player.velocity.length(),
      'travel',
    );
    ship.sync();
    this.orders.set(ship.id, {
      flight: { ...createFlightInput(), guidedVelocity: f.velocity },
      fire: false,
    });
    f.ship = ship;
    f.hp = ship.health.hull;
    f.withdraw = false;
    f.hit = -10;
  }
  step(keys: Controls) {
    this.time += dt;
    this.elapsed += dt;
    this.flash = Math.max(0, this.flash - dt);
    if (
      this.gun.step(
        this.sim,
        dt,
        axis(keys, 'ArrowRight', 'ArrowLeft'),
        axis(keys, 'ArrowUp', 'ArrowDown'),
        keys.has('Tab'),
        keys.has('Space'),
      )
    ) {
      this.flash = 0.074;
      this.fired++;
    }
    const player = this.sim.player;
    for (const f of this.fighters) {
      if (!f.ship) continue;
      f.velocity.set(
        3 * Math.sin(this.time * 0.73 + f.slot),
        2 * Math.cos(this.time * 0.6 + f.slot),
        -42,
      );
      if (this.wave === 2 && f.slot < 4 && this.elapsed < 1.6) f.velocity.set(0, -6, 0);
      const clock = this.elapsed + f.slot * 0.43;
      if (clock % 3 < dt) this.sim.turret(f.ship, f.ship.position, player, 2);
    }
    this.sim.step(this.helm, dt, this.orders);
    for (const f of this.fighters) {
      const ship = f.ship;
      if (!ship) continue;
      const v = this.gun.bearing(this.sim, ship);
      f.d = Math.abs(v.z) < 0.001 ? 0.001 : v.z;
      f.x = -v.x / f.d;
      f.y = v.y / f.d;
      if (ship.health.hull < f.hp) f.hit = this.time;
      f.hp = ship.health.hull;
      if (f.slot % 3 === 1 && f.hp <= tailMount.damage && !ship.health.destroyed) {
        f.withdraw = true;
        this.sim.ships.delete(ship.id);
      }
      if (ship.health.destroyed || f.withdraw) {
        this.orders.delete(ship.id);
        f.ship = null;
        f.hp = 0;
        this.losses++;
      }
    }
    if (this.wave === 1 && this.losses === 3) {
      this.wave = 0;
      this.elapsed = 0;
    } else if (this.wave === 0 && this.elapsed >= 2) {
      this.wave = 2;
      this.elapsed = 0;
      for (let i = 0; i < 4; i++) this.launch(i, 10);
    } else if (this.wave === 2 && this.elapsed % 2 < dt) {
      const vacant = this.fighters.find((f) => !f.ship && this.time - f.hit > 1);
      if (vacant) this.launch(vacant.slot, 4);
    }
    return this.wave === 2 && this.elapsed >= 23;
  }
}
