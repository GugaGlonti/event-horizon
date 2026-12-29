import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';

const clamp = MathUtils.clamp;
export const dt = 1 / 120;
export type Controls = ReadonlySet<string>;
export const axis = (keys: Controls, plus: string, minus: string) =>
  Number(keys.has(plus)) - Number(keys.has(minus));
export const trunks = [
  [-2.8, -9],
  [2.5, -13],
  [-3.4, -23],
  [2.8, -31],
  [-2.9, -38],
] as const;
const box = (x: number, z: number, w: number, d: number) => ({
  center: { x, y: 1, z },
  half: { x: w, y: 2, z: d },
});
function deck(width: number, length: number): Deck {
  return {
    id: 'chapter',
    floor: [{ x: 0, z: -length / 2, width: width + 4, depth: length + 6, height: 0, grade: 0 }],
    obstacles: [
      box(-width / 2, -length / 2, 0.2, length),
      box(width / 2, -length / 2, 0.2, length),
      box(0, 1.3, width, 0.25),
    ],
  };
}
const snowPath = deck(9, 49);
const woods = {
  ...snowPath,
  obstacles: [...snowPath.obstacles, ...trunks.map(([x, z]) => box(x, z, 0.34, 0.34))],
};
export class Run {
  readonly dog: CharacterController;
  readonly foes = [
    [-1.4, -19],
    [1.6, -21],
    [-1.6, -41],
    [1.75, -43],
  ].map(([x = 0, z = 0]) => ({ x, z, hp: 2, hit: -10 }));
  readonly input = { ...neutralWalk, run: true };
  health = 100;
  cooldown = 0;
  aim = 0;
  flash = 0;
  fired = 0;
  hurt = 0;
  time = 0;
  companion = 0;
  constructor(aft = false) {
    this.dog = new CharacterController(aft ? deck(3.2, 10) : woods, dogs['crew-pilot']);
  }
  get distance() {
    return -this.dog.pose.position.z;
  }
  get wave() {
    return this.foes.some((f, i) => i < 2 && f.hp > 0)
      ? 1
      : this.foes.some((f) => f.hp > 0)
        ? 2
        : 3;
  }
  clear(x: number, z: number) {
    const p = this.dog.pose.position;
    for (const [tx, tz] of trunks) {
      const u = (tz - p.z) / (z - p.z);
      if (u > 0 && u < 1 && Math.abs(tx - p.x - u * (x - p.x)) < 0.4) return false;
    }
    return true;
  }
  step(keys: Controls, aft: boolean) {
    this.time += dt;
    const p = this.dog.pose.position;
    const gate = aft
      ? 9
      : this.wave === 1
        ? 14
        : this.wave === 2
          ? 36
          : this.companion < 48
            ? 46
            : 49;
    this.input.forward = axis(keys, 'KeyW', 'KeyS');
    this.input.right = axis(keys, 'KeyD', 'KeyA');
    if (this.input.forward > 0 && this.distance >= gate) this.input.forward = 0;
    this.dog.step(this.input, dt);
    if (aft) return this.distance >= 8.6;
    this.companion = Math.min(
      this.wave === 3 ? 49 : Math.max(0, this.distance - 2),
      this.companion + dt * 4.8,
    );
    this.aim = clamp(this.aim + axis(keys, 'ArrowRight', 'ArrowLeft') * dt * 1.35, -1, 1);
    this.cooldown -= dt;
    this.flash = Math.max(0, this.flash - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    let aligned: (typeof this.foes)[number] | undefined;
    let best = 0.085;
    for (const f of this.foes) {
      const depth = p.z - f.z;
      if (f.hp <= 0 || depth > 21 || depth <= 0 || !this.clear(f.x, f.z)) continue;
      const theta = Math.atan2(f.x - p.x, depth);
      const error = Math.abs(theta - this.aim);
      if (error < best || (keys.has('Tab') && !aligned)) {
        aligned = f;
        best = error;
      }
    }
    if (keys.has('Tab') && aligned) this.aim = Math.atan2(aligned.x - p.x, p.z - aligned.z);
    if (keys.has('Space') && this.cooldown <= 0) {
      this.cooldown = 0.24;
      this.flash = 0.09;
      this.fired++;
      if (aligned) {
        aligned.hp--;
        aligned.hit = this.time;
      }
    }
    if (Math.floor(this.time / 1.9) > Math.floor((this.time - dt) / 1.9)) {
      const incoming = this.foes.some((f) => f.hp > 0 && p.z - f.z < 18 && this.clear(f.x, f.z));
      if (incoming || this.distance < 10) {
        this.health -= this.dog.pose.speed > 2 ? 3 : 7;
        this.hurt = 0.26;
      }
    }
    return this.distance > 47 && Math.abs(p.x) < 1.9 && this.companion >= 48;
  }
}

export class Pursuit {
  x = 0;
  y = 0;
  time = 0;
  wave = 1;
  elapsed = 0;
  cooldown = 0;
  flash = 0;
  fired = 0;
  losses = 0;
  shield = 100;
  readonly fighters = Array.from({ length: 10 }, (_, i) => ({
    x: 0,
    y: 0,
    d: 0,
    hp: i < 3 ? 14 : 0,
    hit: -10,
    slot: i,
    withdraw: false,
  }));
  step(keys: Controls) {
    this.time += dt;
    this.elapsed += dt;
    this.cooldown -= dt;
    this.flash = Math.max(0, this.flash - dt);
    this.x = clamp(this.x + axis(keys, 'ArrowRight', 'ArrowLeft') * dt * 0.69, -0.74, 0.74);
    this.y = clamp(this.y + axis(keys, 'ArrowUp', 'ArrowDown') * dt * 0.65, -0.38, 0.38);
    let best = Infinity,
      target: (typeof this.fighters)[number] | undefined;
    for (const f of this.fighters) {
      if (f.hp <= 0) continue;
      const i = f.slot;
      f.x = ((i % 3) - 1) * 0.39 + 0.12 * Math.sin(this.time * 0.66 + i * 7);
      f.y = 0.19 * Math.cos(this.time * 0.53 + i * 4) + (i > 5 ? 0.07 : 0);
      f.d =
        55 +
        22 * Math.cos(i + this.time * 0.27) +
        (this.wave === 2 ? Math.max(0, 2 - this.elapsed) * 30 : 0);
      // The four incoming fighters have to turn into the turret arc first.
      if (this.wave === 2 && this.elapsed < 1.94) continue;
      const distance = Math.hypot(f.x - this.x, f.y - this.y);
      if (distance < best) {
        best = distance;
        target = f;
      }
    }
    if (keys.has('Tab') && target) {
      this.x = target.x;
      this.y = target.y;
      best = 0;
    }
    if (keys.has('Space') && this.cooldown <= 0) {
      this.cooldown = 0.114;
      this.flash = 0.074;
      this.fired++;
      if (target && best < 0.096) {
        target.hp--;
        target.hit = this.time;
        if (!target.hp) {
          this.losses++;
          target.withdraw = target.slot % 3 === 1;
        }
      }
    }
    if (this.wave === 1 && this.losses === 3) {
      this.wave = 0;
      this.elapsed = 0;
    }
    if (this.wave === 0 && this.elapsed >= 2) {
      this.wave = 2;
      this.elapsed = 0;
      this.shield = 58;
      for (const f of this.fighters) if (f.slot < 4) f.hp = 10;
    }
    if (this.wave === 2) {
      const index = Math.floor(this.elapsed / 2);
      if (index > 0 && this.elapsed - dt < index * 2) {
        const f = this.fighters.find((f) => !f.hp && this.time - f.hit > 1);
        if (f) f.hp = 4;
      }
      // A fighter left unchallenged can line up another pass.
      if (Math.floor(this.elapsed / 3) > Math.floor((this.elapsed - dt) / 3)) {
        for (const f of this.fighters) if (f.hp > 0) this.shield -= 0.65;
      }
      return this.elapsed >= 23;
    }
    if (this.wave === 1 && this.time > 7) this.shield -= dt * 1.55;
    return false;
  }
}

export class Sortie {
  readonly ship = new FlightController(FLIGHT_CONFIG);
  readonly position = new Vector3();
  readonly orientation = new Quaternion();
  readonly array = new Vector3(310, 55, 690);
  readonly bearing = new Vector3();
  private inverse = new Quaternion();
  private input = createFlightInput();
  shield = 100;
  hull = 100;
  scars = 0;
  cooldown = 0;
  flash = 0;
  hurt = 0;
  fired = 0;
  distance = 760;
  cockpit = false;
  aligned = false;
  onTarget = false;
  constructor(retreat = false) {
    if (retreat) {
      this.shield = 0;
      this.hull = 28;
      this.orientation.setFromUnitVectors(new Vector3(0, 0, -1), this.array.clone().normalize());
    }
    this.ship.relocate(this.position, this.orientation, 0, 'combat');
  }
  step(keys: Controls, t: number, retreat: boolean) {
    if (retreat) this.bearing.set(0, 0, -1);
    else this.bearing.copy(this.array).sub(this.position).normalize();
    this.bearing.applyQuaternion(this.inverse.copy(this.orientation).invert());
    const b = this.bearing,
      lock = keys.has('Tab');
    this.aligned = b.z < -0.996;
    const cmd = this.input;
    cmd.yaw = lock
      ? clamp(Math.atan2(b.x, -b.z) * 3, -1, 1)
      : axis(keys, 'KeyE', 'KeyQ') + axis(keys, 'ArrowRight', 'ArrowLeft');
    cmd.pitch = lock ? clamp(b.y * 3, -1, 1) : axis(keys, 'ArrowDown', 'ArrowUp');
    cmd.yaw = clamp(cmd.yaw, -1, 1);
    cmd.strafe = axis(keys, 'KeyD', 'KeyA');
    cmd.throttleAdjust = axis(keys, 'KeyW', 'KeyS');
    this.ship.step(cmd, dt);
    this.ship.copyTransform(this.position, this.orientation);
    this.distance = this.position.distanceTo(this.array);
    this.cooldown -= dt;
    this.flash = Math.max(0, this.flash - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    if (retreat) return;
    if (this.distance < 65) {
      this.hull = 0;
      return;
    }
    this.onTarget = this.distance < 1600 && b.z < 0 && Math.hypot(b.x, b.y) * this.distance < 42;
    if (keys.has('Space') && this.cooldown <= 0) {
      this.fired++;
      this.flash = 0.069;
      this.cooldown = 0.14;
      if (this.onTarget) this.scars = Math.min(18, this.scars + 1);
    }
    if (Math.floor(t / 2) > Math.floor((t - dt) / 2)) {
      const damage = keys.has('KeyA') || keys.has('KeyD') ? 8 : 18;
      this.hurt = 0.34;
      this.hull -= Math.max(0, damage - this.shield);
      this.shield = Math.max(0, this.shield - damage);
    }
  }
}
