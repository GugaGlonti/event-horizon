import { type QuaternionLike, Vector3, type VectorLike } from '@/engine/math/linear';
import type { WalkingInput, WalkingPose } from './CharacterController';
import { type Deck, DeckTrace } from './deck';
import { GroundAim } from './groundAim';
import { clearTreads, type Grip, gripSocket, grips } from './groundGrip';
import type { GroundTarget, RangePlate } from './groundTargets';
import {
  type Attack,
  attacks,
  burstRecovery,
  doseLimit,
  elapseInventory,
  extendedCell,
  type Firearm,
  firearms,
  type Injector,
  injectors,
  isSidearm,
  issueLoadout,
  type Loadout,
  magazine,
  models,
  pistol,
  rifle,
  type Slot,
  type Weapon,
  weapons,
} from './groundWeapons';
import { fullHealth } from './surfacePilot';
import { Throwables } from './throwables';
import { types } from './throwableTypes';

export type { WeaponAction } from './groundWeapons';

export type Handling = 'holstered' | 'drawing' | 'holstering' | 'ready' | 'reloading';
export type ImpactMaterial = 'metal' | 'ground' | 'concrete';
export interface GroundHit {
  shooter: string;
  weapon: (typeof firearms)[Firearm]['id'] | Attack;
  shot: number;
  target: string;
  damage: number;
  destroyed: boolean;
}

export function handlingWeight(
  state: Handling,
  remaining: number,
  active: Weapon = 'pistol',
  spec: (typeof firearms)[Firearm] = active === 'rifle' ? rifle : pistol,
) {
  const draw = active === 'melee' ? weapons.melee.draw : spec.draw;
  switch (state) {
    case 'holstered':
      return 0;
    case 'drawing':
      return 1 - remaining / draw;
    case 'holstering':
      return remaining / draw;
    case 'reloading':
      return 1 - Math.min(1, Math.min(remaining, spec.reload - remaining) / 0.48) * 0.88;
    case 'ready':
      return 1;
  }
}

// Analytic jaw socket in the walking frame. Both the renderer and authority
// use these dimensions. Skin animation never supplies a gameplay transform.
export function jawSocket(out: Vector3, pose: WalkingPose, scale: number) {
  return gripSocket(out, pose, scale, 'pilot');
}

export function sway(time: number) {
  return 0.00072 * Math.sin(time * 1.85);
}

class Round {
  spec: (typeof firearms)[Firearm] = pistol;
  start = 0;
  readonly point = new Vector3();
  readonly velocity = new Vector3();
  distance = 0;
  id = 0;
  lane: RangePlate | undefined;
}

export class GroundArsenal extends DeckTrace {
  readonly grip: Grip;
  weaponScale(scale: number) {
    return this.grip === 'pilot' ? scale : grips[this.grip].size;
  }
  sightHeight(pose: WalkingPose, scale: number) {
    const upright = 1.12 * scale;
    return upright + (grips[this.grip].height - 0.06 - upright) * pose.crouch;
  }
  socketAt(out: Vector3, pose: WalkingPose, scale: number) {
    return gripSocket(out, pose, scale, this.grip);
  }

  state: Handling = 'holstered';
  remaining = 0;
  active: Weapon = 'pistol';
  pending: Weapon | undefined;
  injection: Injector | undefined;
  applying = 0;
  get bag() {
    return this.kit.inventory;
  }
  get boosted() {
    return this.bag.boost > 0;
  }
  get cooldowns() {
    return this.bag.cooldowns;
  }
  get model() {
    return this.active === 'melee' ? 'melee' : (this.bag.carried[this.active] ?? this.active);
  }
  get loaded() {
    return magazine(this.kit, this.model === 'melee' ? 'pistol' : this.model);
  }
  set loaded(n: number) {
    const id = this.model;
    if (id !== 'pistol' && id !== 'rifle' && id !== 'melee') this.bag[id] = n;
    else this.ammo.loaded = n;
  }
  get health() {
    return this.world.pilot?.health ?? fullHealth;
  }
  unavailable(id: Injector) {
    const item = this.bag[id];
    if (this.injection) return 'Applying dose';
    if (!this.health) return 'Incapacitated';
    if (!item.doses) return 'Empty';
    if (id === 'medshot' && this.health >= fullHealth) return 'Full health';
    if (id === 'adrenaline' && this.boosted) return 'Boost active';
    if (item.remaining > 0) return 'Cooldown';
    if (this.state !== 'holstered' && this.state !== 'ready' && this.state !== 'reloading')
      return 'Switching';
    return '';
  }
  refillMedical() {
    this.bag.medshot.doses = this.bag.adrenaline.doses = doseLimit;
  }
  private treat(id: Injector) {
    if (this.unavailable(id)) return;
    if (this.state === 'reloading') {
      this.state = 'ready';
      this.remaining = 0;
    }
    this.cancelTrigger();
    this.swingPending = false;
    this.injection = id;
    this.applying = injectors[id].application;
  }
  private finishTreatment(dt: number) {
    const id = this.injection;
    if (!id) return;
    this.applying -= dt;
    if (this.applying > 1e-8) return;
    this.applying = 0;
    this.injection = undefined;
    if (this.unavailable(id)) return;
    if (id === 'medshot') {
      if (!this.world.pilot) return;
      this.world.pilot.health = Math.min(fullHealth, this.health + injectors.medshot.heal);
    } else this.bag.boost = injectors.adrenaline.duration;
    this.bag[id].doses--;
    this.bag[id].remaining = injectors[id].cooldown;
  }
  private change(slot: Slot, id: Firearm | null) {
    const carried = this.bag.carried;
    if (id && id !== 'pistol' && id !== 'rifle' && this.bag[id] === null) return;
    if (id === null) carried[slot] = null;
    else if (isSidearm(id)) carried.pistol = id;
    else carried.rifle = id;
    if (this.pending === slot || (this.active === slot && this.drawn)) this.stow();
    if (id) this.select(slot);
    else {
      if (this.kit.selected === slot)
        this.kit.selected = carried.pistol ? 'pistol' : carried.rifle ? 'rifle' : 'melee';
      // Do not advertise a stored weapon's scope or controls while holstered.
      if (this.active === slot && this.state === 'holstered') this.active = this.kit.selected;
    }
  }
  charge = 0;
  burst = 0;
  private repeating = false;
  lastModel: Firearm = 'pistol';
  readonly beamEnd = new Vector3();
  readonly throws: Throwables;
  get scoped() {
    return !this.throws.ready && !this.throws.emp && this.model === 'rifle';
  }
  get mobility() {
    return this.drawn && this.active !== 'melee' ? this.spec.mobility : 1;
  }
  private get drawTime() {
    return this.active === 'melee' ? weapons.melee.draw : this.spec.draw;
  }
  cancelTrigger() {
    this.charge = this.burst = 0;
    this.repeating = false;
  }
  attack: Attack = 'bite';
  lastAttack = -10;
  swings = 0;
  private swingPending = false;
  get cooldown() {
    return this.cooldowns[this.model];
  }
  get spec() {
    return this.model === 'melee' ? pistol : firearms[this.model];
  }
  get ammo() {
    return this.active === 'rifle' ? this.loadout.rifle : this.loadout.pistol;
  }
  // The grip stays engaged during cell replacement. Keep interrupted reload
  // timing independent of the visible magazine and injector animations.
  get gripWeight() {
    if (this.injection && this.drawn && this.applying < 0.23) return 1 - this.applying / 0.23;
    if (this.state === 'reloading' && !this.injection && !this.throws.ready) return 1;
    return this.weight;
  }
  get weight() {
    if (this.throws.ready) return 0;
    if (this.throws.since < 0.32)
      return Math.max(0, (this.throws.since - 0.14) / 0.18) * Number(this.drawn);
    if (this.injection)
      return (
        Math.max(0, 1 - (injectors[this.injection].application - this.applying) * 6) *
        Number(this.drawn)
      );
    return handlingWeight(this.state, this.remaining, this.active, this.spec);
  }
  get barrel() {
    return this.drawn && this.active !== 'melee' ? this.spec.barrel : 0;
  }
  get equipped() {
    return this.pending ?? (this.drawn ? this.active : undefined);
  }
  recoil = 0;
  shots = 0;
  clicks = 0;
  time = 0;
  lastShot = -10;
  lastHit: GroundHit | undefined;
  hitTime = -10;
  impactEnergy: (typeof firearms)[Firearm]['energy'] | 'melee' = 'melee';
  impactTime = -10;
  impactKind: ImpactMaterial = 'ground';
  readonly impact = new Vector3();
  readonly muzzle = new Vector3();
  readonly direction = new Vector3();
  readonly rounds = Array.from({ length: 24 }, () => new Round());
  private readonly ray = new Vector3();
  private readonly socket = new Vector3();
  private readonly delta = new Vector3();
  private readonly focus: GroundAim;
  private readonly owner: string;
  private readonly targets: readonly GroundTarget[];
  private previousAim = false;
  private readonly world: Deck;
  private kit: Loadout;
  get loadout() {
    return this.kit;
  }
  set loadout(kit: Loadout) {
    this.kit = kit;
    this.active = kit.selected;
  }

  constructor(
    deck: Deck,
    owner: string,
    kit = issueLoadout(),
    targets: readonly GroundTarget[] = [],
    grip: Grip = 'pilot',
  ) {
    super(deck, targets);
    this.world = deck;
    this.owner = owner;
    this.grip = grip;
    this.kit = kit;
    this.active = kit.selected;
    this.targets = targets;
    this.throws = new Throwables(deck, targets);
    this.focus = new GroundAim(deck, targets);
  }

  get drawn() {
    return this.state !== 'holstered' && this.state !== 'holstering';
  }

  rackNear(p: VectorLike) {
    return this.world.range?.racks?.find(
      (d) => Math.hypot(d.x - p.x, d.z - p.z) < 2 && Math.abs(d.y - p.y) < 1,
    )?.weapon;
  }
  supplyNear(p: VectorLike) {
    return !!this.world.range?.dispensers.some(
      (d) => Math.hypot(p.x - d.x, p.z - d.z) <= 2 && Math.abs(p.y - d.y) < 1,
    );
  }

  reframe(rotation: QuaternionLike, offset: VectorLike) {
    this.throws.reframe(rotation, offset);
    for (const round of this.rounds)
      if (round.id) {
        round.point.applyQuaternion(rotation).add(offset);
        round.velocity.applyQuaternion(rotation);
      }
    this.impact.applyQuaternion(rotation).add(offset);
    this.muzzle.applyQuaternion(rotation).add(offset);
    this.beamEnd.applyQuaternion(rotation).add(offset);
    this.direction.applyQuaternion(rotation);
  }

  clearOrdnance() {
    this.cancelTrigger();
    this.swingPending = false;
    for (const round of this.rounds) round.id = 0;
    this.throws.clear();
    this.impactTime = this.hitTime = this.lastShot = -10;
    this.lastHit = undefined;
  }
  stow() {
    this.throws.cancel();
    this.injection = undefined;
    this.applying = 0;
    this.cancelTrigger();
    this.state = 'holstered';
    this.remaining = this.recoil = this.charge = 0;
    this.previousAim = this.swingPending = false;
    this.pending = undefined;
  }
  private draw(weapon: Weapon) {
    this.active = weapon;
    this.state = 'drawing';
    this.remaining = this.drawTime;
    this.pending = undefined;
    this.recoil = 0;
  }
  private select(next: Weapon | undefined) {
    if (next && next !== 'melee' && !this.bag.carried[next]) return;
    if (next) this.loadout.selected = next;
    if (next === this.equipped) return;
    this.cancelTrigger();
    this.swingPending = false;
    if (this.state === 'holstering' && next === this.active && next !== 'melee') {
      // Reacquiring the same weapon reverses the unfinished transfer in place.
      this.remaining = Math.max(1 / 120, this.drawTime - this.remaining);
      this.pending = undefined;
      this.state = 'drawing';
      return;
    }
    this.pending = next;
    if (this.state === 'holstering') return;
    if (this.state === 'holstered') {
      if (next) this.draw(next);
      return;
    }
    // The cell can be out while the receiver is still fully held. Start the
    // return from the actual grip so a mid-reload switch cannot skip the arc.
    const weight = this.gripWeight;
    this.state = 'holstering';
    this.remaining = Math.max(1 / 120, weight * this.drawTime);
  }
  private reload() {
    if (
      this.state !== 'ready' ||
      this.active === 'melee' ||
      this.loaded >= this.spec.capacity ||
      !this.ammo.reserve
    )
      return;
    this.cancelTrigger();
    this.state = 'reloading';
    this.remaining = this.spec.reload;
  }
  private handle(pose: WalkingPose, input: WalkingInput, dt: number, access: boolean) {
    const action = input.weapon;
    if (this.remaining > 0) {
      this.remaining = Math.max(0, this.remaining - dt);
      if (this.remaining < 1e-8) {
        this.remaining = 0;
        if (this.state === 'reloading') {
          const n = Math.min(this.spec.capacity - this.loaded, this.ammo.reserve);
          this.loaded += n;
          this.ammo.reserve -= n;
        }
        if (this.state === 'holstering') {
          this.state = 'holstered';
          if (this.pending) this.draw(this.pending);
        } else this.state = 'ready';
      }
    }
    const auto = !!input.aim && !this.previousAim && !this.equipped;
    this.previousAim = !!input.aim;
    if (action === 'medshot' || action === 'adrenaline') this.treat(action);
    else if (access && action?.startsWith('carry-')) {
      const id = models.find((key) => action === `carry-${key}`);
      if (id) this.change(isSidearm(id) ? 'pistol' : 'rifle', id);
    } else if (access && action === 'store-pistol') this.change('pistol', null);
    else if (access && action === 'store-rifle') this.change('rifle', null);
    else if (action === 'draw') this.select(this.equipped === 'pistol' ? undefined : 'pistol');
    else if (action === 'toggle') this.select(this.equipped ? undefined : this.loadout.selected);
    else if (action === 'pistol' || action === 'rifle' || action === 'melee') this.select(action);
    else if (auto) this.select(this.loadout.selected);
    else if (action === 'reload') this.reload();
    else if (action === 'supply' && this.supplyNear(pose.position)) {
      this.loadout.rifle.reserve = rifle.reserve;
      this.loadout.pistol.reserve = pistol.reserve;
      if (input.autoReload !== false && !this.loaded) this.reload();
    }
  }

  private swing(kind: Attack) {
    this.attack = kind;
    this.lastAttack = this.time;
    this.cooldowns.melee = attacks[kind].cooldown;
    this.charge = 0;
    this.swings++;
    this.swingPending = true;
  }
  private melee(dt: number, pose: WalkingPose, input: WalkingInput, scale: number) {
    if (this.state !== 'ready') return;
    if (input.weapon === 'fire' && !this.cooldown && !this.charge) {
      if (input.run && input.forward > 0 && !input.aim) this.swing('leap');
      else this.charge = dt;
    }
    if (this.charge) {
      if (input.weapon === 'release' || (input.weapon === 'fire' && !input.triggerHeld)) {
        this.swing(
          this.charge >= 0.55
            ? 'charged'
            : this.attack === 'bite' && this.time - this.lastAttack < 1
              ? 'scratch'
              : 'bite',
        );
      } else if (!input.triggerHeld) this.charge = 0;
      else this.charge = Math.min(1, this.charge + dt);
    }
    if (!this.swingPending) return;
    const attack = attacks[this.attack];
    const age = this.time - this.lastAttack;
    if (age < attack.delay) return;
    if (age > attack.delay + 0.12) {
      this.swingPending = false;
      return;
    }
    const origin = this.socket.copy(pose.position);
    origin.y += 0.48 * scale - Math.min(0.38, pose.airborneHeight);
    const reach = attack.reach * scale;
    const sweep = this.delta.set(-Math.sin(pose.yaw) * reach, 0, -Math.cos(pose.yaw) * reach);
    const fraction = this.clearance(origin, sweep, 0.13 * scale);
    if (fraction >= 1) return;
    this.swingPending = false;
    this.strike(
      origin.addScaledVector(sweep, fraction),
      this.attack,
      attack.damage * (this.boosted ? injectors.adrenaline.melee : 1),
      this.swings,
    );
  }
  step(dt: number, pose: WalkingPose, input: WalkingInput, scale = 1, access = false) {
    clearTreads(
      this.world,
      pose,
      this.grip,
      this.barrel,
      this.socket,
      scale,
      dt,
      extendedCell(this.model),
    );
    const treating = !!this.injection;
    const handling = this.boosted ? injectors.adrenaline.handling : 1;
    this.advance(dt, pose, scale);
    if (treating) return;
    const field = this.throws;
    const action = input.weapon;
    if (action?.startsWith('ready-')) {
      const type = types.find((id) => action === `ready-${id}`);
      if (type && this.bag.grenades[type] && !pose.airborneHeight) {
        this.cancelTrigger();
        this.swingPending = false;
        if (this.state === 'reloading') {
          this.state = 'ready';
          this.remaining = 0;
        }
        field.ready = this.bag.throwable = type;
      }
      return;
    }
    if (field.ready) {
      const type = field.ready;
      this.previousAim = !!input.aim;
      if (action === 'fire') {
        if (
          input.aim &&
          pose.aiming &&
          this.bag.grenades[type] &&
          field.plan(
            pose,
            this.socketAt(this.socket, pose, scale),
            scale,
            input.leftShoulder,
            false,
          ) &&
          field.release()
        ) {
          this.bag.grenades[type]--;
        }
        return;
      }
      if (!action || action === 'cancel' || action === 'reload' || action === 'release') return;
      field.cancel();
      if (action === 'toggle') return;
    }
    if (field.emp && this.active !== 'melee') {
      this.cancelTrigger();
      if (this.state === 'reloading') {
        this.remaining = 0;
        this.state = 'ready';
      }
      if (action === 'reload' || action === 'fire') return;
    }
    this.handle(pose, input, dt * handling, access);
    if (this.injection) return;
    if (this.active === 'melee') return this.melee(dt, pose, input, scale);
    if (field.emp) return;
    const spec = this.spec;
    const pressed = input.weapon === 'fire';
    if (
      this.state !== 'ready' ||
      input.weapon === 'cancel' ||
      (input.run && !input.aim && (input.forward || input.right))
    ) {
      this.cancelTrigger();
      return;
    }
    if (!input.triggerHeld) this.repeating = false;
    if (this.cooldown > 1e-8) return;
    if (!this.loaded) {
      if (pressed) this.clicks++;
      this.cancelTrigger();
      return;
    }
    if (spec.charge) {
      if (pressed) this.charge = dt;
      else if (input.weapon === 'release') {
        const ready = this.charge + 1e-8 >= spec.charge;
        this.charge = 0;
        if (!ready) return;
      } else {
        if (!input.triggerHeld) this.charge = 0;
        else if (this.charge) this.charge = Math.min(spec.charge, this.charge + dt);
        return;
      }
      if (pressed) return;
    } else {
      if (pressed && spec.action === 'Auto') this.repeating = !!input.triggerHeld;
      if (!pressed && !this.repeating && !this.burst) return;
    }
    // A blocked burst ends here. It cannot fire later when the muzzle clears.
    const pulses = this.burst;
    this.burst = 0;
    if (spec.energy !== 'Laser') {
      let free = 0;
      for (const r of this.rounds) if (!r.id) free++;
      if (free < spec.fragments) return;
    }
    const aim = this.focus;
    // Free look can be behind the dog. Ready fire follows its facing.
    const yaw = pose.aiming ? pose.orbit : pose.yaw;
    const pitch =
      pose.pitch + 0.105 + (pose.aiming && this.scoped && !input.steady ? sway(this.time) : 0);
    this.ray.set(
      -Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    );
    const pivot = this.socket.copy(pose.position);
    pivot.y += pose.aiming ? this.sightHeight(pose, scale) : 0.72 * scale;
    aim.focus(pivot, this.ray, spec.range);
    const eye = aim.eye.copy(pivot).addScaledVector(this.ray, -1.8);
    if (pose.aiming) {
      const side = (input.leftShoulder ? -0.51 : 0.51) * scale;
      eye.x += Math.cos(yaw) * side;
      eye.z -= Math.sin(yaw) * side;
    }
    // Stop the virtual sight at cover instead of sampling a browser camera.
    const chest = this.ray.copy(pose.position);
    chest.y += 0.43 * scale;
    eye.sub(chest);
    eye.multiplyScalar(this.clearance(chest, eye, 0.085)).add(chest);
    this.socketAt(this.socket, pose, scale);
    this.delta.subVectors(this.socket, chest);
    if (this.clearance(chest, this.delta, 0.012) < 1) return;
    aim.resolve(eye, this.socket);
    const barrel = spec.barrel * this.weaponScale(scale);
    if (aim.distance <= barrel) return;
    this.direction.subVectors(aim.point, this.socket).normalize();
    // Never shoot back through the pilot when the body is still turning.
    if (-Math.sin(pose.yaw) * this.direction.x - Math.cos(pose.yaw) * this.direction.z < 0.15)
      return;
    const spread =
      (pose.airborneHeight && this.grip !== 'crowbar'
        ? 0.09
        : !pose.aiming
          ? pose.speed > 0.1
            ? 0.057
            : 0.028
          : pose.speed > 0.1
            ? 0.006 + 0.005 * Math.abs(pose.strideRight)
            : spec.fragments > 1
              ? 0
              : spec.spread) +
      this.recoil * 0.012;
    const angle = (this.shots + 1) * 2.399963;
    const offset = spread * Math.sqrt(((this.shots * 73 + 17) % 101) / 101);
    this.direction.x += Math.cos(yaw) * Math.cos(angle) * offset;
    this.direction.z -= Math.sin(yaw) * Math.cos(angle) * offset;
    this.direction.y += Math.sin(angle) * offset;
    this.direction.normalize();
    this.delta.copy(this.direction).multiplyScalar(barrel);
    if (this.clearance(this.socket, this.delta, 0.012) < 1) return;
    this.muzzle.copy(this.socket).add(this.delta);
    const id = ++this.shots;
    this.lastModel = this.bag.carried[this.active] ?? this.active;
    const range = this.world.range;
    const lane = range?.plates.find(
      (t) =>
        (t.kind === 'pattern' &&
          Math.abs(pose.position.x - t.body.center.x) < 1 &&
          pose.position.z > t.body.center.z &&
          pose.position.z < t.body.center.z + 14 &&
          this.direction.z < -0.96) ||
        (t.body.center.z < range.line &&
          Math.abs(pose.position.x - t.body.center.x) < 3 &&
          this.direction.z < 0 &&
          pose.position.z > t.body.center.z &&
          Math.abs(pose.position.z - range.line) < 3),
    );
    if (lane) {
      lane.shots++;
      lane.attempts += spec.fragments;
      if (lane.recoil.length === 24) lane.recoil.shift();
      lane.recoil.push(this.recoil);
    }
    if (spec.energy === 'Laser') {
      this.delta.copy(this.direction).multiplyScalar(spec.range);
      const fraction = this.clearance(this.muzzle, this.delta, 0);
      this.beamEnd.copy(this.muzzle).addScaledVector(this.delta, fraction);
      if (fraction < 1) this.strike(this.beamEnd, spec.id, spec.damage, id, undefined, lane);
    } else {
      let fragment = 0;
      for (const round of this.rounds) {
        if (round.id) continue;
        round.point.copy(this.muzzle);
        round.spec = spec;
        round.start = this.time;
        round.velocity.copy(this.direction);
        if (spec.fragments > 1) {
          const theta = angle + fragment * 2.399963;
          const radius = spec.spread * Math.sqrt(fragment / (spec.fragments - 1));
          round.velocity.x += Math.cos(yaw) * Math.cos(theta) * radius;
          round.velocity.z -= Math.sin(yaw) * Math.cos(theta) * radius;
          round.velocity.y += Math.sin(theta) * radius;
          round.velocity.normalize();
        }
        round.velocity.multiplyScalar(spec.speed);
        round.distance = 0;
        round.lane = lane;
        round.id = id;
        if (++fragment === spec.fragments) break;
      }
    }
    this.loaded--;
    this.cooldowns[this.lastModel] = spec.interval;
    if (spec.action === 'Burst') {
      this.burst = this.loaded ? (pulses || 3) - 1 : 0;
      if (!this.burst) this.cooldowns.tempest = burstRecovery;
    }
    if (!this.loaded && input.autoReload !== false) this.reload();
    this.lastShot = this.time;
    this.recoil = Math.min(2, this.recoil + 0.7 * spec.recoil);
    pose.pitch = Math.max(-0.95, pose.pitch - 0.012 * this.recoil);
  }

  advance(dt: number, pose?: WalkingPose, scale = 1) {
    this.throws.advance(dt, pose, scale);
    this.time += dt;
    elapseInventory(this.bag, dt);
    this.finishTreatment(dt);
    this.world.range?.update?.(this.time);
    this.recoil *= Math.exp(-dt * 3.4);
    for (const round of this.rounds) {
      if (!round.id) continue;
      const gravity = this.world.conditions?.gravity ?? 9.81;
      const move = this.delta.copy(round.velocity).multiplyScalar(dt);
      move.y -= 0.5 * gravity * dt * dt;
      round.velocity.y -= gravity * dt;
      const length = move.length();
      const left = round.spec.range - round.distance;
      if (length > left) move.multiplyScalar(left / length);
      const t = this.clearance(round.point, move, 0);
      round.point.addScaledVector(move, t);
      round.distance += length;
      if (t < 1) {
        this.strike(round.point, round.spec.id, round.spec.damage, round.id, round);
        round.id = 0;
      } else if (length >= left) round.id = 0;
    }
  }

  private strike(
    point: VectorLike,
    weapon: GroundHit['weapon'],
    power: number,
    id: number,
    round?: Round,
    lane = round?.lane,
  ) {
    this.impactTime = this.time;
    this.impactEnergy = round?.spec.energy ?? (weapon in attacks ? 'melee' : 'Laser');
    this.impact.copy(point);
    const body = this.contactBox;
    if (!body) {
      this.impactKind = this.world.floor.length ? 'concrete' : 'ground';
      return;
    }
    const plate = this.world.range?.plates.find((t) => t.body === body);
    this.impactKind =
      this.world.range?.materials?.get(body) ??
      (plate || this.world.layout?.hull.includes(body) ? 'metal' : 'concrete');
    const target: GroundTarget | undefined = plate ?? this.targets.find((t) => t.body === body);
    if (!target || target.hp <= 0) return;
    if (target.switchHit) {
      if (!(weapon in attacks)) target.switchHit(id);
      return;
    }
    const damage = Math.min(power, target.hp);
    target.hp -= damage;
    target.hit = this.time;
    target.damaged?.(damage, weapon in attacks ? 'melee' : 'shot', id);
    this.lastHit = {
      shooter: this.owner,
      weapon,
      shot: id,
      target: target.id,
      damage,
      destroyed: target.hp === 0,
    };
    this.hitTime = this.time;
    if (plate) {
      if (plate !== lane && plate.lastDischarge !== id) {
        plate.shots++;
        plate.attempts += round?.spec.fragments ?? 1;
      }
      plate.lastDischarge = id;
      plate.damage += damage;
      plate.travel = round ? this.time - round.start : 0;
      plate.record(point);
      if (!plate.hp && plate.kind !== 'crate') plate.hp = 100;
    }
  }
}
