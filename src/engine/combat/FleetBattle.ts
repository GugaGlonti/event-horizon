import { roster } from '@/engine/fleet/career';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { CombatSimulation } from './CombatSimulation';
import {
  capitalConfig,
  capitalTypes,
  carrier,
  destroyer,
  escort,
  isCapital,
  raid,
} from './capital';
import { CombatShip } from './combatTypes';
import { COMBAT_ENTITY_LIMITS, ENEMY_SHIP, PLAYER_SHIP } from './config';
import { encounterSpace } from './encounterSpace';
import { ShipAi } from './ShipAi';

function clear(sim: CombatSimulation, point: Vector3, r: number) {
  for (const other of sim.ships.values())
    if (point.distanceTo(other.position) < other.radius + r + 15) return false;
  for (const other of sim.obstacles)
    if (point.distanceTo(other.position) < other.radius + r + 15) return false;
  return true;
}
function deploy(
  sim: CombatSimulation,
  id: string,
  position: Vector3,
  heading: Quaternion,
  name?: string,
) {
  const enemy = raid(id);
  const config = isCapital(id)
    ? capitalConfig(id)
    : enemy
      ? ENEMY_SHIP
      : {
          ...PLAYER_SHIP,
          name: name ?? 'Meridian Guard',
          laser: { ...ENEMY_SHIP.laser, damage: 7 },
        };
  if (sim.ships.size >= COMBAT_ENTITY_LIMITS.ships || !clear(sim, position, config.radius)) return;
  const ship = new CombatShip(id, enemy ? 'hostile' : 'player', config);
  ship.controller.relocate(position, heading);
  ship.controller.setFlightMode('combat');
  ship.sync();
  ship.previous.copy(position);
  ship.previousOrientation.copy(heading);
  ship.home.copy(position);
  sim.ships.set(id, ship);
  return ship;
}
function nearest(
  sim: CombatSimulation,
  ship: CombatShip,
  anchor: CombatShip,
  radius: number,
  fighters = false,
) {
  let best: CombatShip | undefined;
  let distance = radius;
  for (const other of sim.ships.values()) {
    if (
      other.team === ship.team ||
      other.health.destroyed ||
      other.transferring ||
      (fighters && isCapital(other.id))
    )
      continue;
    const d = other.position.distanceTo(anchor.position);
    if (d < distance) {
      distance = d;
      best = other;
    }
  }
  return best;
}

function objective(sim: CombatSimulation, ship: CombatShip, anchor: CombatShip) {
  const id = ship.id;
  if (id.startsWith('wing-')) {
    if (anchor.order === 'regroup') return;
    if (anchor.order === 'intercept') {
      const selected = anchor === sim.player ? sim.targetId : anchor.targetId;
      const marked = selected ? sim.ships.get(selected) : undefined;
      if (marked?.team === 'hostile' && !marked.health.destroyed) return marked;
    }
    const ranges = { guard: 450, escort: 850, intercept: 1900 };
    return nearest(sim, ship, anchor, ranges[anchor.order]);
  }
  // Two attackers press the carrier, one guard retaliates. The rest screen fighters first.
  if (raid(id)) {
    const cv = sim.ships.get(carrier);
    if (id === 'raid-0' || id === 'raid-2') return cv;
    return nearest(sim, ship, ship, 1650, true) ?? cv;
  }
  const flagship = sim.ships.get(destroyer);
  if (id === 'guard-0') return flagship;
  return nearest(sim, ship, anchor, 1250, true) ?? flagship;
}

/** One bounded task force per system. All motion still goes through flight commands. */
export class FleetBattle {
  private readonly ai = new ShipAi();
  private readonly offset = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly center = new Vector3();
  private readonly wings = new Map<CombatShip, CombatShip>();
  private readonly pilots = new Set<CombatShip>();
  private readonly contributors = new Set<CombatShip>();
  contribute(pilot: CombatShip) {
    if (this.active) this.contributors.add(pilot);
  }
  private nextWing = 0;
  private cooldown = 0;
  private wave = false;
  elapsed = 0;
  active = false;
  reset() {
    this.active = false;
    this.pilots.clear();
    this.contributors.clear();
    this.wings.clear();
    this.nextWing = this.cooldown = 0;
  }
  start(sim: CombatSimulation, pilot: CombatShip, count: number) {
    if (
      this.active ||
      sim.time < this.cooldown ||
      !Number.isInteger(count) ||
      count < 2 ||
      count > 7 ||
      !encounterSpace(sim, pilot) ||
      sim.ships.size + count + 6 > COMBAT_ENTITY_LIMITS.ships
    )
      return false;
    for (const other of sim.ships.values()) if (other.team === 'hostile') return false;
    const prior = sim.ships.get(carrier);
    if (prior) {
      if (
        prior.position.distanceTo(pilot.position) < 800 ||
        [...(sim.stations?.leases.values() ?? [])].some((s) => s.stationId === carrier)
      )
        return false;
    }
    const at = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).applyQuaternion(pilot.orientation).add(pilot.position);
    const reverse = pilot.orientation.clone().multiply(new Quaternion(0, 1, 0, 0));
    const a = at(-156, -38, -368),
      b = at(33, 8, -1120);
    if (!clear(sim, a, 115) || !clear(sim, b, 90)) return false;
    if (prior) sim.ships.delete(carrier);
    deploy(sim, carrier, a, pilot.orientation);
    deploy(sim, destroyer, b, reverse);
    for (let i = 0; i < 3; i++)
      deploy(sim, `guard-${i}`, at(-105 - i * 65, 46 - i * 15, -485 - i * 30), pilot.orientation);
    for (let i = 0; i < count; i++)
      deploy(
        sim,
        `raid-${i}`,
        at((i % 2 ? -1 : 1) * (88 + i * 37), i * 27 - 56, -825 - (i % 3) * 49),
        reverse,
      );
    this.center.copy(a);
    this.active = true;
    this.elapsed = 0;
    this.wave = false;
    return true;
  }
  /** Human arrivals have priority over a temporarily deployed companion. */
  releaseWing(sim: CombatSimulation) {
    for (const [owner, wing] of this.wings) {
      this.wings.delete(owner);
      owner.wingReady = sim.time + 3;
      if (sim.ships.delete(wing.id)) break;
    }
  }
  private manageWings(sim: CombatSimulation) {
    for (const [owner, wing] of this.wings) {
      if (
        owner.health.destroyed ||
        owner.transferring ||
        !owner.wing ||
        wing.health.destroyed ||
        sim.ships.get(owner.id) !== owner ||
        !encounterSpace(sim, owner) ||
        owner.position.distanceTo(wing.position) > 4500
      ) {
        sim.ships.delete(wing.id);
        this.wings.delete(owner);
        owner.wingReady = sim.time + (wing.health.destroyed ? 45 : 3);
      }
    }
    for (const owner of sim.ships.values()) {
      if (
        !owner.wing ||
        this.wings.has(owner) ||
        owner.wingReady > sim.time ||
        !encounterSpace(sim, owner) ||
        sim.ships.size >= COMBAT_ENTITY_LIMITS.ships - 4
      )
        continue;
      const pos = new Vector3(44, 12, 48).applyQuaternion(owner.orientation).add(owner.position);
      const ship = deploy(sim, `wing-${owner.id}`, pos, owner.orientation, roster[owner.wing].name);
      if (ship) this.wings.set(owner, ship);
    }
  }
  step(sim: CombatSimulation, dt: number) {
    if (sim.time >= this.nextWing) {
      this.manageWings(sim);
      this.nextWing = sim.time + 0.5;
    }
    if (!this.active) {
      const hull = sim.ships.get(carrier);
      if (hull?.health.destroyed) sim.ships.delete(carrier);
      else if (
        hull &&
        !hull.stationary &&
        (hull.velocity.length() < 0.05 || sim.time >= this.cooldown - 10)
      ) {
        hull.stationary = true;
        hull.controller.lockPose(hull.position, hull.orientation);
      }
      return;
    }
    this.elapsed += dt;
    const ally = sim.ships.get(carrier),
      enemy = sim.ships.get(destroyer);
    for (const p of sim.ships.values()) {
      if (p.team !== 'player' || escort(p.id) || p.id.startsWith('traffic-')) continue;
      if (p.transferring || p.health.destroyed || p.position.distanceTo(this.center) > 3000)
        this.pilots.delete(p);
      else if (p.controller.flightMode === 'combat' && enemy && ally && !ally.health.destroyed)
        this.pilots.add(p);
    }
    if (ally && enemy && !ally.health.destroyed && this.elapsed < 110) {
      if (!this.wave && this.elapsed >= 14) {
        this.wave = true;
        for (const [i, base] of [ally, enemy, enemy].entries()) {
          const pos = new Vector3(i === 1 ? -42 : 42, 0, -122)
            .applyQuaternion(base.orientation)
            .add(base.position);
          deploy(sim, i === 0 ? 'guard-3' : `raid-wave-${i}`, pos, base.orientation);
        }
      }
      return;
    }
    const won = !enemy && ally && !ally.health.destroyed;
    for (const p of this.pilots)
      if (sim.ships.get(p.id) === p) {
        if (won && !this.contributors.has(p)) continue;
        p.battleResult = won
          ? sim.events.some(
              (e) => e.kind === 'destroyed' && e.shipId === destroyer && e.sourceId === p.id,
            )
            ? 'strike'
            : 'won'
          : 'lost';
      }
    this.contributors.clear();
    this.pilots.clear();
    for (const id of sim.ships.keys())
      if (raid(id) || (!won && id === carrier) || id.startsWith('guard-')) sim.ships.delete(id);
    this.cooldown = sim.time + 12;
    this.active = false;
  }
  control(sim: CombatSimulation, ship: CombatShip, dt: number) {
    const id = ship.id;
    if (isCapital(id)) {
      const section = ship.sections;
      if (!section || ship.stationary) return true;
      ship.aiState = this.active ? 'attack' : 'patrol';
      if (!this.active) {
        ship.command.flight.throttle = 0;
        ship.command.flight.brake = true;
        return true;
      }
      if (!section.generator) ship.health.shields = 0;
      const opponent = sim.ships.get(id === carrier ? destroyer : carrier);
      ship.command.flight.throttle =
        opponent && ship.position.distanceTo(opponent.position) > 480
          ? (0.76 * section.drive) / 100
          : 0;
      if (ship.cooldown > 0 || !section.battery) return true;
      const mount = capitalTypes[id];
      const side = ship.barrel++ % 2 ? 1 : -1;
      const target = (side === 1 && nearest(sim, ship, ship, 580, true)) || opponent;
      if (target && !target.health.destroyed) {
        this.offset
          .set(side * mount.span, mount.height, -18)
          .applyQuaternion(ship.orientation)
          .add(ship.position);
        sim.turret(
          ship,
          this.offset,
          target,
          isCapital(target.id) ? (id === carrier ? 24 : 42) : 11,
        );
        ship.cooldown = (id === carrier ? 0.69 : 0.58) * (2 - section.battery / 100);
      }
      return true;
    }
    const wing = id.startsWith('wing-');
    if (!wing && !raid(id) && !id.startsWith('guard-')) return false;
    const anchor = sim.ships.get(wing ? id.slice(5) : raid(id) ? destroyer : carrier);
    if (!anchor || anchor.health.destroyed) {
      ship.command.fire = false;
      return true;
    }
    const retreat = ship.health.hull < ship.config.defense.hull * 0.25;
    const target = retreat ? undefined : objective(sim, ship, anchor);
    ship.command.flight.guidedVelocity = undefined;
    ship.home.copy(anchor.position);
    ship.targetId = target?.id ?? null;
    if (target) {
      ship.controller.setFlightMode('combat');
      this.ai.step(ship, target, sim.obstacles, sim.aiConfig, dt);
    } else {
      ship.controller.setFlightMode('travel');
      ship.command.fire = false;
      const input = ship.command.flight;
      input.brake = false;
      input.roll = 0;
      this.offset
        .set(wing ? 44 : 135, wing ? 12 : 85, retreat ? 340 : 48)
        .applyQuaternion(anchor.orientation)
        .add(anchor.position)
        .sub(ship.position);
      ship.formationVelocity.copy(this.offset).multiplyScalar(0.7).add(anchor.velocity);
      input.guidedVelocity = ship.formationVelocity;
      this.offset
        .set(0, 0, -1)
        .applyQuaternion(anchor.orientation)
        .applyQuaternion(this.rotation.copy(ship.orientation).invert());
      input.yaw = Math.atan2(this.offset.x, -this.offset.z);
      input.pitch = Math.asin(Math.max(-1, Math.min(1, this.offset.y)));
    }
    return true;
  }
}
