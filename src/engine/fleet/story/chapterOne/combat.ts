import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { type Deck, DeckTrace } from '@/engine/characters/deck';
import { GroundArsenal, type WeaponAction } from '@/engine/characters/groundArsenal';
import { GroundEncounter } from '@/engine/characters/groundEncounter';
import { injectors } from '@/engine/characters/groundWeapons';
import { SurfacePilot } from '@/engine/characters/surfacePilot';
import { hingeZ, rampEnd, rampRun, rise } from '@/engine/characters/ternDeck';
import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { deriveShip, factoryFit } from '../../shipFit';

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
export const shuttleZ = -50;
const trail = deck(9, 49);
const snowPath: Deck = {
  ...trail,
  floor: [
    ...trail.floor,
    {
      x: 0,
      z: shuttleZ + hingeZ + rampRun / 2,
      width: 1.96,
      depth: rampRun,
      height: rise / 2,
      grade: rise / rampRun,
    },
    { x: 0, z: shuttleZ, width: 3.7, depth: hingeZ * 2, height: rise, grade: 0 },
  ],
};
export const rampHeight = (z: number) => rise * clamp((shuttleZ + rampEnd - z) / rampRun, 0, 1);
const trees = trunks.map(([x, z]) => box(x, z, 0.34, 0.34));
const cover = new DeckTrace({ ...snowPath, obstacles: trees });

export class Run {
  readonly dog: CharacterController;
  readonly encounter: GroundEncounter;
  get foes() {
    return this.encounter.actors;
  }
  readonly input = { ...neutralWalk, run: true };
  readonly pistol: GroundArsenal;
  private readonly pilot = new SurfacePilot();
  get health() {
    return this.pilot.health;
  }
  set health(n: number) {
    this.pilot.health = n;
  }
  aim = 0;
  hurt = 0;
  time = 0;
  companion = 0;
  private readonly start = new Vector3();
  private readonly delta = new Vector3();
  private readonly solids = [
    ...snowPath.obstacles,
    ...trees,
    box(-2.87, -48, 1.9, 2.77),
    box(2.87, -48, 1.9, 2.77),
  ];
  pending: WeaponAction | undefined;
  constructor() {
    const path = { ...snowPath, obstacles: this.solids };
    const shared = { ...path, pilot: this.pilot };
    this.dog = new CharacterController(shared, dogs['crew-pilot']);
    this.encounter = new GroundEncounter({ ...shared, obstacles: [...shared.obstacles] });
    this.pistol = new GroundArsenal(shared, 'pilot', undefined, this.encounter.contacts);
    for (const [i, [x, z]] of (
      [
        [-1.4, -19],
        [1.6, -21],
        [-1.6, -41],
        [1.75, -43],
      ] as const
    ).entries()) {
      const sentry = this.encounter.spawn({
        family: 'primate',
        weapon: 'pistol',
        x,
        z,
        yaw: Math.PI,
        seed: i + 1,
        difficulty: 0.62,
        sentry: true,
      });
      sentry.hp = 50;
      sentry.gun.bag.medshot.doses = 0;
      sentry.body.half.set(0.37, 1, 0.25);
      this.solids.push(sentry.body);
    }
    // The counter sequence ends with the sidearm already in the pilot's jaw.
    this.pistol.state = 'ready';
  }
  get flash() {
    return Math.max(0, 0.09 + this.pistol.lastShot - this.pistol.time);
  }
  get fired() {
    return this.pistol.shots;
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
    if (this.pistol.throws.obscures(p, this.delta.set(x, 0.7, z))) return false;
    return cover.clearLine(this.start.set(p.x, 0.7, p.z), this.delta.set(x - p.x, 0, z - p.z));
  }
  step(keys: Controls) {
    this.time += dt;
    const p = this.dog.pose.position;
    const gate = this.wave === 1 ? 14 : this.wave === 2 ? 36 : this.companion < 48 ? 46 : 49;
    this.input.forward = axis(keys, 'KeyW', 'KeyS');
    this.input.right = axis(keys, 'KeyD', 'KeyA');
    if (this.input.forward > 0 && this.distance >= gate) this.input.forward = 0;
    const assist =
      keys.has('Tab') &&
      this.foes.find((f) => f.hp > 0 && p.z > f.z && p.z - f.z <= 21 && this.clear(f.x, f.z));
    this.aim = assist
      ? Math.atan2(assist.x - p.x, p.z - assist.z)
      : clamp(this.aim + axis(keys, 'ArrowRight', 'ArrowLeft') * dt * 1.35, -1, 1);
    const aimed =
      !!assist || this.pending === 'fire' || keys.has('ArrowLeft') || keys.has('ArrowRight');
    const angle = aimed ? this.aim : 0;
    this.input.lookYaw = -angle - this.dog.pose.orbit;
    this.input.lookPitch = -0.105 - this.dog.pose.pitch;
    this.input.aim = aimed;
    // Keep movement in the corridor frame while tracking the ambush.
    const { forward, right } = this.input;
    this.input.right = right * Math.cos(angle) - forward * Math.sin(angle);
    this.input.forward = forward * Math.cos(angle) + right * Math.sin(angle);
    this.input.triggerHeld = keys.has('Space');
    this.input.weapon = this.pending;
    this.pending = undefined;
    this.dog.step(
      this.input,
      dt,
      this.pistol.boosted ? injectors.adrenaline.sprint : 1,
      this.pistol.mobility,
      this.pistol.throws.push,
    );
    this.pistol.step(dt, this.dog.pose, this.input);
    for (const f of this.foes)
      if (!f.hp) {
        const index = this.solids.indexOf(f.body);
        if (index !== -1) this.solids.splice(index, 1);
      }
    this.companion = Math.min(
      this.wave === 3 ? 49 : Math.max(0, this.distance - 2),
      this.companion + dt * 4.8,
    );
    this.hurt = Math.max(0, this.hurt - dt);
    this.encounter.step(dt, this.dog.pose, this.pistol);
    if (this.encounter.hurt === this.pistol.time) this.hurt = 0.26;
    return this.distance > 47.8 && Math.abs(p.x) < 0.8 && p.y > rise - 0.12 && this.companion >= 48;
  }
}

export class Sortie {
  readonly ship = new FlightController(deriveShip(factoryFit('tern')).flight);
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
