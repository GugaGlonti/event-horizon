import { Vector3 } from '@/engine/math/linear';
import { AnimalTraversal, animalBody } from './animalTraversal';
import { BirdFlight } from './birdFlight';
import { CharacterController, neutralWalk, type WalkingPose } from './CharacterController';
import { type Deck, DeckTrace, supportAt, treadHeight } from './deck';
import { GroundArsenal } from './groundArsenal';
import type { GroundTarget } from './groundTargets';
import {
  type Firearm,
  injectors,
  isSidearm,
  issueLoadout,
  type WeaponAction,
} from './groundWeapons';
import { SurfacePilot } from './surfacePilot';

export const opponents = {
  dog: { rig: 'latch', name: 'Shepherd', scale: 1.04, width: 0.54, height: 1.02, depth: 1.12 },
  feline: { rig: 'inkwell', name: 'Jaguar', scale: 1.09, width: 0.59, height: 0.97, depth: 1.28 },
  bear: { rig: 'gravel', name: 'Grizzly', scale: 1.55, width: 1.18, height: 2.06, depth: 0.99 },
  primate: { rig: 'bramble', name: 'Gorilla', scale: 1.28, width: 0.89, height: 1.38, depth: 1.18 },
  bird: { rig: 'crowbar', name: 'Raven', scale: 0.92, width: 0.54, height: 0.9, depth: 0.86 },
  snake: { rig: 'cowl', name: 'Cobra', scale: 0.83, width: 0.7, height: 0.74, depth: 0.88 },
  reptile: { rig: 'silt', name: 'Crocodile', scale: 1, width: 0.92, height: 0.84, depth: 1.78 },
} as const;
export type Family = keyof typeof opponents;
export const families = Object.keys(opponents) as Family[];
export type Armament = Firearm | 'melee';
export type Awareness = 'Patrol' | 'Investigate' | 'Engage' | 'Search' | 'Cover' | 'Down';
export interface Orders {
  family: Family;
  weapon: Armament;
  x: number;
  z: number;
  yaw: number;
  seed: number;
  difficulty: number;
  sentry?: boolean;
  grenadier?: boolean;
  /** Follow an assigned patrol until provoked. Points are in the walking frame. */
  patrol?: readonly { x: number; z: number }[];
}
export class PilotContact implements GroundTarget {
  readonly id = 'pilot';
  readonly body = { center: new Vector3(), half: new Vector3(0.3, 0.42, 0.34) };
  hit = -10;
  readonly pilot: SurfacePilot;
  constructor(pilot: SurfacePilot) {
    this.pilot = pilot;
  }
  get hp() {
    return this.pilot.health;
  }
  set hp(n: number) {
    this.pilot.health = n;
  }
  follow(p: WalkingPose, scale: number) {
    this.body.half.set(0.3, 0.42, 0.34).multiplyScalar(scale);
    this.body.center.copy(p.position).y += this.body.half.y;
  }
}

// Individual opponents receive observations through sight and sound. Movement,
// weapon transactions and collision remain owned by the normal walking systems.
export class GroundEnemy extends DeckTrace implements GroundTarget {
  readonly id: string;
  readonly orders: Orders;
  readonly walker: CharacterController;
  readonly gun: GroundArsenal;
  readonly flight?: BirdFlight;
  damaged?: (amount: number, cause: 'shot' | 'melee' | 'grenade', shot: number) => void;
  readonly vital = new SurfacePilot();
  readonly body = { center: new Vector3(), half: new Vector3() };
  readonly goal = new Vector3();
  readonly memory = new Vector3();
  readonly route = new Vector3();
  readonly home = new Vector3();
  private standingHalf = 0;
  private readonly traversal: AnimalTraversal;
  readonly patrol: Vector3[];
  private waypoint = 0;
  private readonly eye = new Vector3();
  private readonly ray = new Vector3();
  private readonly probe = new Vector3();
  private readonly input = { ...neutralWalk };
  private readonly victim: PilotContact;
  state: Awareness = 'Patrol';
  hit = -10;
  downAt = -1;
  private notice = 0;
  private lost = 10;
  private heard = -1;
  private nextScan = 0;
  private nextFire = 0;
  private leg = -1;
  private visible = false;
  private thrown = false;
  private readonly delay: number;
  get hp() {
    return this.vital.health;
  }
  set hp(value: number) {
    this.vital.health = value;
  }
  get pose() {
    return this.walker.pose;
  }
  get x() {
    return this.pose.position.x;
  }
  get z() {
    return this.pose.position.z;
  }
  get profile() {
    return opponents[this.orders.family];
  }
  constructor(deck: Deck, id: string, orders: Orders, victim: PilotContact) {
    super(deck);
    this.id = id;
    this.orders = orders;
    this.victim = victim;
    const { scale, width, height, depth } = this.profile;
    const body = animalBody(this.profile.rig, scale);
    this.traversal = new AnimalTraversal(deck, this.profile.rig);
    this.patrol = orders.patrol?.map(({ x, z }) => new Vector3(x, 0, z)) ?? [];
    this.body.half.set(width / 2, height / 2, depth / 2);
    const personal: Deck = {
      id: deck.id,
      pilot: this.vital,
      get floor() {
        return deck.floor;
      },
      get obstacles() {
        return deck.obstacles;
      },
      get conditions() {
        return deck.conditions;
      },
      ...(deck.sample ? { sample: deck.sample.bind(deck) } : {}),
      ...(deck.throwSurface ? { throwSurface: deck.throwSurface.bind(deck) } : {}),
    };
    this.walker = new CharacterController(personal, body, orders.x, orders.z, orders.yaw);
    if (orders.family === 'bird' && !orders.sentry)
      this.flight = new BirdFlight(
        this.walker,
        (from, delta) => this.clearance(from, delta, 0.9) === 1,
      );
    this.pose.orbit = orders.yaw;
    this.home.copy(this.pose.position);
    this.memory.copy(this.home);
    this.goal.copy(this.home);
    this.route.copy(this.home);
    this.syncBody();
    const kit = issueLoadout();
    const model = orders.weapon;
    if (model === 'melee') kit.selected = 'melee';
    else if (isSidearm(model)) {
      kit.inventory.carried.pistol = model;
      kit.selected = 'pistol';
    } else {
      kit.inventory.carried.rifle = model;
      kit.selected = 'rifle';
    }
    this.gun = new GroundArsenal(personal, id, kit, [victim], this.profile.rig);
    this.delay = (0.46 + 0.11 * (orders.seed % 4)) / orders.difficulty;
  }
  private syncBody() {
    if (this.pose.crouch) {
      this.standingHalf ||= this.body.half.y;
      this.body.half.y = Math.min(this.standingHalf, this.walker.body.height / 2);
    } else if (this.standingHalf) {
      this.body.half.y = this.standingHalf;
      this.standingHalf = 0;
    }
    this.body.center.copy(this.pose.position).y += this.body.half.y;
  }
  private scan(player: WalkingPose, gun: GroundArsenal, dt: number) {
    const p = this.pose.position;
    if (
      this.patrol.length &&
      (this.hp < 100 || (gun.time - gun.lastShot < 0.4 && p.distanceTo(player.position) < 36))
    )
      this.patrol.length = 0;
    const post = this.patrol[this.waypoint];
    if (post) {
      if (Math.hypot(post.x - p.x, post.z - p.z) < 0.43)
        this.waypoint = (this.waypoint + 1) % this.patrol.length;
      this.goal.copy(this.patrol[this.waypoint] ?? post);
      this.goal.y = p.y;
      this.traversal.steer(p, this.goal, this.route);
      return;
    }
    const from = this.eye.copy(this.body.center);
    const point = this.victim.body.center;
    const d = this.ray.subVectors(point, from);
    const dist = d.length();
    const facing = -(d.x * Math.sin(this.pose.yaw) + d.z * Math.cos(this.pose.yaw));
    const sight =
      dist < 38 &&
      (dist < 4 || facing > dist * 0.37) &&
      !this.gun.throws.flash &&
      !gun.throws.obscures(from, point) &&
      !this.gun.throws.obscures(from, point) &&
      this.clearLine(from, d);
    const noise =
      (gun.shots !== this.heard && gun.time - gun.lastShot < 0.4 && dist < 36) ||
      (player.speed > 0.5 && dist < (player.speed > 2 ? 10 : 4));
    this.heard = gun.shots;
    this.visible = sight;
    if (sight || noise) {
      this.memory.copy(point);
      this.lost = 0;
    } else this.lost += dt;
    this.notice = sight
      ? Math.min(this.delay, this.notice + dt)
      : Math.max(0, this.notice - dt * 0.6);
    if (sight && this.notice >= this.delay) this.state = 'Engage';
    else if (sight || noise) this.state = 'Investigate';
    else if (this.lost < 4.2) this.state = 'Search';
    else this.state = 'Patrol';
    this.goal.copy(this.memory);
    const range = this.gun.active === 'melee' ? 0.68 : Math.min(18, this.gun.spec.effective * 0.46);
    if (this.state === 'Patrol') {
      if (Math.hypot(p.x - this.route.x, p.z - this.route.z) < 0.55) this.leg *= -1;
      this.goal.copy(this.home);
      this.goal.x += this.leg * 2.7;
    } else if (this.state === 'Engage') {
      if (dist < (this.gun.active === 'melee' ? range * this.profile.scale + 0.08 : range + 1))
        this.goal.copy(p);
      if (dist < range * 0.44 && range > 3)
        this.goal.addScaledVector(this.ray.subVectors(p, this.memory).normalize(), 2.3);
      if (
        (this.hp < 52 && !this.gun.unavailable('medshot')) ||
        this.gun.state === 'reloading' ||
        this.gun.injection
      ) {
        if (!this.orders.sentry) this.seekCover(from);
      }
    }
    if (this.orders.sentry) this.goal.copy(p);
    if (!this.flight?.active) this.traversal.steer(p, this.goal, this.route);
  }
  // Choose the shielded side of nearby scenery using the current walking
  // frame. Require support, a clear approach and actual occlusion at eye level.
  private seekCover(from: Vector3) {
    const deck = this.walker.deck;
    const clearance = this.body.half.x + 0.6;
    let best = 11;
    for (const { center, half } of deck.obstacles) {
      if (
        center.y + half.y < from.y ||
        center.y - half.y > from.y ||
        Math.abs(center.x - from.x) > best + half.x + clearance ||
        Math.abs(center.z - from.z) > best + half.z + clearance
      )
        continue;
      const dx = center.x - this.memory.x;
      const dz = center.z - this.memory.z;
      const side = Math.abs(dx) > Math.abs(dz);
      const x = center.x + (side ? Math.sign(dx) * (half.x + clearance) : 0);
      const z = center.z + (side ? 0 : Math.sign(dz) * (half.z + clearance));
      const distance = Math.hypot(x - from.x, z - from.z);
      if (distance >= best) continue;
      const floor = supportAt(deck, x, z);
      if (!floor) continue;
      const y = treadHeight(floor, z, x);
      const point = this.probe.set(x, y + this.body.half.y, z);
      if (
        this.clearance(from, this.ray.subVectors(point, from), this.body.half.x) < 1 ||
        this.clearLine(point, this.ray.subVectors(this.memory, point))
      )
        continue;
      this.goal.set(x, y, z);
      this.state = 'Cover';
      best = distance;
    }
  }
  private command(range: number): WeaponAction | undefined {
    const g = this.gun;
    if (this.patrol.length) return g.drawn || g.state !== 'holstered' ? undefined : g.active;
    const flying = this.flight?.active;
    if (g.injection) return;
    if (g.throws.ready) return this.visible ? 'fire' : 'toggle';
    if (
      !flying &&
      this.hp < 52 &&
      !g.unavailable('medshot') &&
      (!this.visible || this.state !== 'Cover' || this.pose.position.distanceTo(this.goal) < 0.6)
    )
      return 'medshot';
    if (this.state !== 'Engage' || !this.visible) return;
    if (g.throws.emp && g.active !== 'melee') return 'melee';
    if (
      !g.throws.emp &&
      g.active === 'melee' &&
      this.orders.weapon !== 'melee' &&
      range > 2 &&
      g.ammo.reserve
    )
      return isSidearm(this.orders.weapon) ? 'pistol' : 'rifle';
    if (
      this.orders.weapon === 'melee' &&
      range > 5 &&
      g.bag.adrenaline.doses === 3 &&
      !g.unavailable('adrenaline')
    )
      return 'adrenaline';
    if (!g.drawn) return g.active;
    if (g.state !== 'ready' || g.cooldown > 0) return;
    if (g.active !== 'melee' && !g.loaded) {
      if (g.ammo.reserve) return 'reload';
      return g.active === 'rifle' && g.loadout.pistol.loaded ? 'pistol' : 'melee';
    }
    if (g.time < this.nextFire || Math.cos(this.pose.yaw - this.pose.orbit) < 0.95) return;
    if (g.active === 'melee') return range < 1.1 * this.profile.scale ? 'fire' : undefined;
    if (!flying && this.orders.grenadier && !this.thrown && range > 6 && range < 15) {
      this.thrown = true;
      return 'ready-he';
    }
    if (g.spec.charge && g.charge) return g.charge >= g.spec.charge ? 'release' : undefined;
    if (
      this.flight?.active &&
      this.flight.attackTime <
        Math.max(g.spec.charge, g.spec.action === 'Burst' ? 2 * g.spec.interval : 0) + 0.03
    )
      return;
    this.nextFire =
      g.time +
      (g.spec.charge
        ? 0
        : Math.max(
            g.spec.interval,
            (g.spec.action === 'Auto' ? 0.22 : 1.06) / this.orders.difficulty,
          ));
    return 'fire';
  }
  step(dt: number, player: WalkingPose, gun: GroundArsenal) {
    const g = this.gun,
      pose = this.pose;
    if (!this.hp) {
      if (this.downAt < 0) {
        this.downAt = gun.time;
        this.state = 'Down';
        g.stow();
        g.clearOrdnance();
      }
      if (this.flight?.active) {
        this.flight.step(dt, pose.yaw, 0, false, true);
        this.syncBody();
      }
      return;
    }
    // HP is resolved by the thrower's contact sweep. Apply only the
    // impulse and temporary impairment here, once on the same field tick.
    if (gun.throws.stepped)
      for (const b of gun.throws.pool) {
        if (
          !b.serial ||
          !b.active ||
          b.kind === 'fire' ||
          b.kind === 'smoke' ||
          (b.age > 0 && b.kind !== 'gravity')
        )
          continue;
        g.throws.affect(pose, b, b.point, 1 / 30, this.profile.scale, true);
      }
    if (g.time >= this.nextScan) {
      this.scan(player, gun, 0.1);
      this.nextScan = g.time + 0.1;
    }
    const p = pose.position;
    const dx = this.route.x - p.x,
      dz = this.route.z - p.z,
      detour = this.route.x !== this.goal.x || this.route.z !== this.goal.z,
      move = Math.hypot(dx, dz) > (detour ? 0.07 : 0.35);
    const distance = Math.hypot(this.memory.x - p.x, this.memory.z - p.z);
    const attack = this.visible && this.state === 'Engage';
    const error =
      (Math.sin(this.orders.seed * 8 + g.shots * 4.83 + g.time * 0.76) * 0.048) /
      this.orders.difficulty;
    const bearing = attack
      ? Math.atan2(p.x - this.memory.x, p.z - this.memory.z) + error
      : move
        ? Math.atan2(-dx, -dz)
        : this.state === 'Investigate'
          ? Math.atan2(p.x - this.memory.x, p.z - this.memory.z)
          : pose.orbit;
    const pitch =
      Math.atan2(
        p.y + g.sightHeight(pose, this.profile.scale) - this.memory.y,
        Math.max(1, distance),
      ) - 0.105;
    const input = this.input;
    input.lookYaw = bearing - pose.orbit;
    input.lookPitch = pitch - pose.pitch;
    input.aim = attack || this.state === 'Investigate';
    input.run = move && !input.aim && this.state !== 'Patrol';
    input.forward = move ? -dx * Math.sin(bearing) - dz * Math.cos(bearing) : 0;
    input.right = move ? dx * Math.cos(bearing) - dz * Math.sin(bearing) : 0;
    const flight = this.flight;
    if (!flight?.active) this.traversal.prepare(this.walker, dx, dz, dt);
    if (
      flight &&
      !flight.active &&
      !pose.crouch &&
      attack &&
      g.drawn &&
      g.active !== 'melee' &&
      g.state === 'ready' &&
      g.loaded &&
      !g.charge &&
      !g.burst &&
      !g.throws.ready &&
      !g.throws.emp &&
      !g.injection
    )
      flight.tryLaunch(this.memory, this.orders.seed % 2 ? 1 : -1);
    const flying = flight?.active;
    if (flying) {
      flight.step(dt, bearing, pitch, attack);
      if (!flight.attackTime || !attack || Math.cos(pose.yaw - pose.orbit) < 0.95)
        g.cancelTrigger();
    }
    input.weapon = flying && !flight.attackTime ? undefined : this.command(distance);
    input.triggerHeld =
      g.active !== 'melee' && !!g.spec.charge && attack && input.weapon !== 'release';
    if (!flying)
      this.walker.step(
        input,
        dt,
        g.boosted ? injectors.adrenaline.sprint : 1,
        this.traversal.pace(input.run) * g.mobility * (1 - 0.36 * pose.crouch),
        g.throws.push,
      );
    const shots = g.shots;
    g.step(dt, pose, input, this.profile.scale);
    if (flying) flight.airShots += g.shots - shots;
    this.syncBody();
  }
}
