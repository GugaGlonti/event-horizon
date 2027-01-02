import * as T from 'three';
import { surveyDeckY } from '@/engine/characters/deck';
import { handlingWeight } from '@/engine/characters/groundArsenal';
import { floorY, rampAngle, rise, stations } from '@/engine/characters/ternDeck';
import { rampHeight, shuttleZ } from '@/engine/fleet/story/chapterOne/combat';
import { type Chapter, openingCuts, receipt } from '@/engine/fleet/story/chapterOne/mission';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { ice, lamp, pi, place, SetPieces, unit } from './set';

const { sin, cos } = Math;
export class Stage extends SetPieces {
  private camera: T.PerspectiveCamera;
  private scene: T.Scene;
  private bg = new T.Color();
  private v = new T.Vector3();
  private q = new T.Quaternion();
  private motion = 1;
  private last = -1;
  private previous: Chapter | undefined;
  constructor(scene: T.Scene, camera: T.PerspectiveCamera, assets: LoadedProductionAsset[]) {
    super(assets);
    this.scene = scene;
    this.camera = camera;
    scene.add(this.root);
    scene.background = this.bg;
  }
  private lens(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    fov = 44,
    roll = 0,
  ) {
    const cam = this.camera;
    cam.position.set(x, y, z);
    cam.lookAt(a, b, c);
    cam.rotateZ(roll * this.motion);
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
  draw(m: Chapter) {
    if (this.last === m.clock && this.previous === m && m.ticks > 0) return;
    this.last = m.clock;
    this.previous = m;
    const t = m.time;
    this.motion = m.reduced ? 0.12 : 1;
    this.forest.visible =
      this.insideShuttle =
      this.grave.visible =
      this.sky.visible =
      this.stars.visible =
        false;
    for (const obj of this.props.children) obj.visible = false;
    this.scene.fog = null;
    this.bg.setHex(0x02060d);
    this.sun.position.set(-5, 6, -6);
    this.sun.intensity = 2.2;
    this.ambient.intensity = 1.5;
    this.flare.intensity = 0;
    this.key.intensity = 14;
    this.key.color.setHex(lamp);
    this.key.position.set(1, 1, 0.97);
    const landed = m.phase === 'forest' || m.phase === 'boarding';
    this.gear.time =
      this.gear.getClip().duration *
      (landed ? (m.phase === 'forest' ? 1 : unit((13 - t) / 1.1)) : 0);
    this.gear.getMixer().update(0);
    this.ramp.rotation.x =
      rampAngle * (m.phase === 'forest' ? 1 : m.phase === 'boarding' ? unit((8.1 - t) / 1.1) : 0);
    this.planet.position.set(0, -1530, -2430);
    this.moon.position.set(1000, 530, -2180);
    this.marks.forEach((mark, i) => {
      mark.visible = m.marks > i;
    });
    switch (m.phase) {
      case 'credits':
      case 'clearing':
        this.opening(m.phase === 'credits' ? 31 : t);
        break;
      case 'counter':
      case 'pin':
        this.fight(m.phase === 'pin' ? 0 : t);
        break;
      case 'forest':
        this.escape(m);
        break;
      case 'boarding':
        this.board(t);
        break;
      case 'climb':
      case 'aft':
        this.climb(m);
        break;
      case 'turret':
        this.siege(m);
        break;
      case 'tunnel':
        this.confession(m);
        break;
      case 'arrival':
        this.arrival(t);
        break;
      case 'attack':
      case 'retreat':
        this.sortie(m);
        break;
      case 'failure':
        this.crash(t);
        break;
      case 'black':
        this.bg.setHex(0);
        break;
    }
    for (const { source, shadow } of this.shadows) {
      shadow.visible = source.visible && (this.forest.visible || this.insideShuttle);
      if (shadow.visible) shadow.position.set(source.position.x, 0.019, source.position.z);
    }
    if (this.forest.visible) {
      this.rain.visible = m.phase === 'failure';
      this.snow.visible = !this.rain.visible;
      this.rain.position.copy(this.camera.position);
      this.rain.position.y -= (t * 8) % 2;
      this.snow.position.copy(this.camera.position);
      this.snow.position.y -= 8;
      this.snow.rotation.z = 0.14 * sin(t * 0.4);
      this.snow.position.y += 4 - ((t * 2) % 4);
      this.snow.rotation.y = 0.035 * t;
    }
    if (this.dog.body.visible && this.insideShuttle && !this.stain.visible) {
      this.armed(this.dog.body.rotation.y);
      this.pistol.visible = false;
    }
    this.stars.position.copy(this.camera.position);
  }
  private outdoors(wreck = false) {
    this.forest.visible = true;
    this.forest.position.y = 0;
    this.setCrashSite(wreck);
    this.fog.color.setHex(wreck ? 0x586776 : 0x7291a5);
    this.fog.density = wreck ? 0.018 : 0.034;
    this.scene.fog = this.fog;
    this.bg.copy(this.fog.color);
    this.ambient.intensity = 0.93;
    this.sun.intensity = 1.22;
  }
  private spark(x: number, y: number, z: number, size: number) {
    place(this.blast, x, y, z).scale.setScalar(size);
    this.flare.intensity = 40 * size + 4;
    this.flare.position.set(x, y, z);
  }
  private opening(t: number) {
    this.outdoors();
    this.grave.visible = true;
    const i = openingCuts.findLastIndex((time) => time <= t) + 1;
    const u = t - (openingCuts[i - 1] ?? 0);
    if (t >= 14 && t < 84) place(this.spade, 0.69, 0, 0.62, 0, -0.17 + Math.sin(t * 2) * 0.07);
    this.ribs.visible = t >= 14;
    const gap = unit((t - 5) / 5) * 0.064 + unit((t - 10) / 2.3);
    this.lid.visible = gap < 1;
    this.lid.children.forEach((board, k) => {
      board.position.x = (k - 3.5) * 0.148 + (k < 4 ? -1 : 1) * gap * 0.84;
      board.rotation.z = (k - 3.5) * gap * 0.15;
    });
    this.key.intensity = t < 14 ? gap * 11 : 14;
    if (i === 5) this.key.position.x = 0.3 + u * 0.48;
    const fall = unit((t - 84.7) / 2.65);
    const dx = 0.84 + 0.26 * unit((t - 26) / 3);
    place(
      this.friend.play(t, i === 6 ? 'Talk' : i === 7 ? 'Walk' : i < 6 ? 'Study' : 'Stressed'),
      dx * (1 - fall),
      0.4 * fall,
      0,
      1.52,
      0,
      -1.47 * fall,
    );
    place(this.bear.play(t, t < 84 ? 'Study' : 'Stressed'), -3, 0.02, -2.36, -1);
    place(this.kl, 0.1, 0, -2.42, pi, 0, -0.17 * (1 - unit((t - 106) / 4)));
    const turn = unit((t - 70) * 1.3) - unit(t - 79);
    const lunge = unit((t - 124) * 0.7);
    place(
      this.other.play(
        t,
        i === 18 ? 'Happy' : i === 15 ? 'Talk' : turn ? 'Listen' : lunge ? 'Run' : 'Idle',
      ),
      1.65 - 2.9 * lunge,
      0.32 * sin(lunge * pi),
      1.85,
      1.52 + 1.79 * turn,
      0,
      t < 70 ? 0.18 * sin(t * 5) : 0,
    );
    place(this.dog.play(t, t > 84 ? 'Stressed' : 'Idle'), -1.42, 0, 1.86, -1.28);
    if (t > 36) place(this.boss, 2.7 + 0.3 * (1 - unit(t - 37)), 0, 0, 1.54);
    for (const [k, g] of this.guards.entries()) {
      if ((t >= 67 && k === 0) || t >= 95 + k * 1.6) place(g, -1.6 + k * 2, 0, 9 + k * 0.8, 0);
    }
    if (t >= 84.65 && t < 84.89) this.spark(1.86, 1.37, 0.32, 0.49);
    if (t >= 115 && t < 115.22) this.spark(-1.94, 1.42, 8, 0.35);
    if ((t >= 116 && t < 116.29) || (t >= 120 && t < 120.29)) this.spark(0.11, 1.55, -2.12, 0.24);
    switch (i) {
      case 1:
      case 2:
      case 3:
        this.bg.setHex(0xd7efff);
        this.lens(-0.14, 0.36, 0, 0.4, 2, -0.01, 78, 0.11);
        break;
      case 4:
        this.lens(-2.2, 2.5 - u * 0.16, 2.6, 0.38, 0.84, 0);
        break;
      case 5:
        this.lens(0, 1.77, 0.001, 0, 0, 0, 49);
        break;
      case 6:
        this.lens(-0.59, 1.58, 0.81, dx, 1.69, 0, 41);
        break;
      case 7:
        this.lens(-5 + u * 0.21, 4.4, 6, 0, 0.5, -1, 49);
        break;
      case 8:
        this.lens(-1.09, 0.61, 1.31, 0.1, 1.51, -2.35, 53);
        break;
      case 9:
        this.lens(2.15, 1.55, 2, 2.6, 1.6, 0, 32);
        break;
      case 10:
        this.lens(1.9, 1.45, -2.56, 1.8, 1.43, 0, 32);
        break;
      case 11:
      case 14:
      case 16:
        this.lens(-0.96, 2.24, 10.6, 0.4, 1, 0.6, 28 - u * 0.18);
        break;
      case 12:
        this.lens(-1.77, 0.19, 7.99, -1.6, 0.12, 9, 29);
        break;
      case 13:
      case 15:
      case 18:
        this.lens(0.94, 0.72, 3.54, 1.52, 0.71, 2.12, 35);
        break;
      case 17:
        this.lens(0, 0.38, 0.37, 0.45, 1.38, 0, 74);
        break;
      case 19:
        this.lens(0.18, 0.28, 2.58, -1.45, 0.53, 1.85, 38);
        break;
      case 20:
      case 21:
        this.lens(-2.79 + u * 0.18, 1.3, 7, -0.9, 1.53, 9.3, 35);
        break;
      case 22:
      case 23:
      case 24:
        this.lens(-1.6, 1.49, 8, 0.1, 1.18 + unit((t - 104) / 5) * 0.37, -2.4, 12);
        break;
      case 25:
        this.lens(-2.9, 1.42, 7.2, -1.73, 1.48, 8.52, 32);
        break;
      case 26:
      case 28:
        this.lens(1.1, 1.4, -0.9, 0, 1.57, -2.42, 34);
        break;
      case 27:
        this.lens(-0.77, 0.66, 3.8, 0.26, 0.9, 0.24, 55);
        break;
      default:
        this.lens(-1.77, 0.51, 3.94, 0.13, 0.61, 1.82, 51, 0.1 * lunge);
    }
  }
  // The animated joint drives only the grip. Hits use the fixed-tick aim and collision frame.
  private armed(yaw: number, draw = 1) {
    const jaw = this.dog.jaw.getWorldPosition(this.v);
    place(this.stain, jaw.x - 0.078 * sin(yaw), jaw.y - 0.02, jaw.z - 0.078 * cos(yaw), yaw);
    const harness = this.dog.body.position;
    place(
      this.pistol,
      harness.x + (jaw.x - harness.x - 0.055 * sin(yaw)) * draw,
      harness.y + 0.42 + (jaw.y - harness.y - 0.42) * draw,
      harness.z + 0.2 + (jaw.z - harness.z - 0.2 - 0.055 * cos(yaw)) * draw,
      yaw,
    );
  }
  private fight(t: number) {
    this.outdoors();
    const turn = unit(t * 0.87),
      rise = unit((t - 2.4) * 1.2),
      bite = unit((t - 1.3) * 2);
    place(this.dog.play(t, 'Angry'), -0.4, 0.24 * (1 - turn) + 0.05, 0, -pi / 2, (1 - turn) * 1.54);
    place(
      this.other.play(Math.min(t, 2), 'Angry'),
      0.46,
      0.23 * turn + 0.04 * cos(t * 3) * (1 - bite),
      0,
      pi / 2,
      turn * 1.61,
    );
    place(this.bear.play(t, 'Stressed'), -1.4, 0, -3, pi);
    place(this.kl, 1.3, 0, -3.3, pi);
    this.armed(-pi / 2, unit((t - 4) * 1.7));
    if (t < 4) place(this.pistol, -0.55, 0.29, 0.21, -pi / 2, (turn - 1) * 1.5);
    this.stain.visible = t > 1.5;
    this.lens(-0.64, 0.52 + rise * 0.54, 2.44 + rise * 0.28, 0, 0.56, -0.1, 42, (turn - 1) * 0.41);
  }
  private escape(m: Chapter) {
    this.outdoors();
    const a = m.run,
      p = a.dog.pose.position,
      t = m.time;
    place(this.dog.play(t, a.dog.pose.speed > 0.2 ? 'Run' : 'Idle'), p.x, p.y, p.z, -a.aim);
    this.armed(-a.aim, handlingWeight(a.pistol.state, a.pistol.remaining));
    const lane = 1 - unit((a.companion - 40) / 4);
    place(this.bear.play(t, 'Run'), -1.19 * lane, rampHeight(-a.companion), -a.companion);
    place(
      this.kl,
      1.23 * lane,
      rampHeight(-a.companion - 1.6) + 0.04 * sin(t * 9),
      -a.companion - 1.6,
    );
    place(this.shuttle, 0, -surveyDeckY, shuttleZ);
    this.key.position.set(0.5, 2, -47);
    this.key.intensity = 63;
    a.foes.forEach((f, i) => {
      const g = this.guards[i];
      if (!g) return;
      const fall = f.hp ? 0 : unit((t - f.hit) * 2);
      place(g, f.x, 0.29 * fall, f.z, pi, fall * 1.56);
      if (t - f.hit < 0.12) this.spark(f.x, 1.08, f.z + 0.2, 0.21);
      if (!fall && f.gun.time - f.gun.lastShot < 0.075) {
        const muzzle = f.gun.muzzle;
        place(this.fire, muzzle.x, muzzle.y, muzzle.z, pi).lookAt(
          muzzle.x + f.gun.direction.x,
          muzzle.y + f.gun.direction.y,
          muzzle.z + f.gun.direction.z,
        );
        this.fire.scale.z = 6;
      }
    });
    const pulse = a.pistol.rounds.find((r) => r.id === a.fired && r.id !== 0);
    if (pulse) place(this.pulse, pulse.point.x, pulse.point.y, pulse.point.z, -a.aim);
    if (a.flash) {
      const muzzle = a.pistol.muzzle;
      this.spark(muzzle.x, muzzle.y, muzzle.z, 0.102);
    }
    place(this.sight, p.x + sin(a.aim) * 9, 0.96, p.z - cos(a.aim) * 9).scale.setScalar(6);
    this.lens(p.x + 0.42, p.y + 1.41, p.z + 2.35, p.x, p.y + 0.92, p.z - 8, 56);
  }
  private inside(t: number, alert = false) {
    this.insideShuttle = true;
    place(this.shuttle, 0, -floorY, 0);
    this.stars.visible = true;
    this.ambient.intensity = 0.87;
    this.sun.intensity = 0.7;
    this.key.position.set(-0.23, 1.72, -0.5);
    this.key.color.setHex(alert ? 0xff481b : 0x98d9ff);
    this.key.intensity = alert ? 4 + sin(t * 5) : 5;
  }
  private board(t: number) {
    if (t > 11) {
      this.outdoors();
      const h = (t - 11) ** 2;
      place(this.shuttle, 0, -surveyDeckY + h, shuttleZ - h * 0.3, 0, 0, 0.12 * unit(h));
      place(this.boss, 0, 0, -45);
      this.lens(3, 2, -41, 0, 1.6 + h, shuttleZ, 58);
      return;
    }
    this.inside(t);
    this.outdoors();
    this.forest.position.y = -rise;
    this.key.position.set(1.63, 2.1, 2.23);
    this.bg.setHex(0xa6c8df);

    place(this.bear.play(t, 'Angry'), 0.59, 0, 0.6, pi);
    place(this.boss, 0.1, -rise, 7.5 - 0.32 * Math.min(7, t));
    place(this.kl, -0.85, -0.32, -1.904);
    place(this.dog.play(t, 'Stressed'), -0.64, 0, 1, pi);
    if (t > 4 && t < 7) this.lens(0.17, 1.51, 1.72, 0.12, 1, 4.8, 63);
    else this.lens(-0.35, 1.54, -1.32, 0.11, 0.8, 2.2, 67);
  }
  private climb(m: Chapter) {
    const t = m.time;
    if (m.phase === 'climb' && t >= 3 && t < 8) {
      this.outdoors();
      this.fog.density = 0.007;
      place(this.shuttle, 0, 27 + t * 3, -45, 0, 0, 0.26);
      this.fighters.slice(0, 3).forEach((g, i) => {
        place(g, (i - 1) * 13, 3 + (t - 3) * (4 + i), -30 + i * 3, 0, 0, 0.42);
      });
      this.lens(42, 46, 3, 0, 23 + (t - 3) * 2, -39, 58);
      return;
    }
    this.inside(t);
    place(this.bear.play(t, 'Sit'), -0.95, 0, -0.24, -0.62);
    place(this.kl, stations.pilot.x, -0.32, stations.pilot.z);
    place(this.bandage, -0.73, 1.05, -0.35);
    const walker = m.crew.walker('player');
    if (m.phase === 'aft' && walker) {
      const { position: p, yaw, speed } = walker.pose;
      place(this.dog.play(t, speed > 0.2 ? 'Walk' : 'Idle'), p.x, 0, p.z, yaw);
      this.lens(p.x * 0.62, 1.48, Math.max(-2.28, p.z - 1.6), p.x, 0.58, p.z + 0.92, 71);
      return;
    }
    place(this.dog.play(t, 'Controls'), stations.copilot.x, 0.32, stations.copilot.z);
    if (t < 3) this.lens(0.45, 1.21, 1.23, -0.76, 0.91, -0.76, 58);
    else this.lens(0.04, 1.21, -0.35, -0.1, 1, -1.89, 78);
  }

  private orbit() {
    this.stars.visible = this.sky.visible = true;
    this.key.intensity = 0;
    this.sun.position.set(-4, 3, -1.5);
    this.ambient.intensity = 0.84;
  }
  private siege(m: Chapter) {
    this.orbit();
    const a = m.chase,
      t = m.time;
    this.planet.position.y = -1920 - t * 13;
    this.moon.position.y = 2000;
    if (a.wave === 2) {
      place(this.capital, 0, 241, -1000 + a.elapsed * 61, 0.05);
      if (a.elapsed < 0.43) this.spark(0, 4, -12, 1);
    }
    for (const f of a.fighters) {
      const ship = this.fighters[f.slot];
      if (!ship) continue;
      const age = t - f.hit;
      if (f.hp > 0) {
        place(ship, f.x * f.d, f.y * f.d, -f.d, pi, 0.12 * sin(t + f.slot));
        if (age < 0.15) this.spark(ship.position.x, ship.position.y, ship.position.z + 2, 1.9);
      } else if (age < 1.6) {
        if (f.withdraw)
          place(
            ship,
            (f.x + age * 0.2) * f.d,
            f.y * f.d - age * 18,
            -f.d - age * 59,
            pi + age,
            age * 4,
          );
        const fire = this.bursts[f.slot];
        if (fire)
          place(fire, f.x * f.d, f.y * f.d, -f.d).scale.setScalar(
            (f.withdraw ? 2 : 6) * sin((pi * age) / 1.61),
          );
      }
    }
    place(this.sight, a.x * 8, a.y * 8, -8).scale.setScalar(4.5);
    if (a.flash) {
      place(this.beam, a.x * 13, a.y * 13 - 0.45, -13).lookAt(a.fired % 2 ? 1 : -1, -1, 0);
      this.beam.scale.set(0.065, 0.065, 24);
    }
    this.lens(0, 0, 0, 0, 0, -1, 55, 0.018 * sin(t));
  }
  private confession(m: Chapter) {
    const t = m.time;
    this.inside(t);
    const fall = unit((t - 126.7) * 1.44);
    const dogZ = 1.6 - unit((t - 4) / 5) * 1.1;
    place(
      this.dog.play(
        t,
        t < 4 ? 'Stressed' : t < 9 ? 'Walk' : m.line?.speaker === 'PALE DOG' ? 'Talk' : 'Listen',
      ),
      -0.35 + 1.71 * (1 - unit((t - 4) / 3)),
      0.32 * (1 - unit((t - 4) / 2)),
      dogZ,
      t < 9 ? pi : -1.84,
    );
    place(this.trail, 0, 1.64, -11 - ((t * 7) % 4));
    place(this.bandage, 1.13, 1.11 - 0.69 * fall, 0.75);
    this.armed(t < 9 ? pi : -1.84);
    this.pistol.visible = false;
    place(
      this.bear.play(Math.min(t, 128), t < 126 ? 'Sit' : 'Stand'),
      1.47,
      0.34 * fall,
      1,
      1.36,
      -0.12,
      1.43 * fall,
    );
    if (t > 67) {
      place(this.packet, 0.73, 1.07 - 0.96 * unit((t - 97) / 3), 1.02);
      const r = unit((t - 88) / 35);
      place(this.pool, 1.36, 0.018, 1.04).scale.set(1.43 * r, 0.016, 0.92 * r);
    }
    if (t < 4) this.lens(-0.06, 1.03, 0.14, 1.36, 0.86, 1.64, 42);
    else if (t < 9) this.lens(-0.28, 1.29, -1.08, 0.27, 0.61, dogZ, 54);
    else if (t >= 98 && t < 106) this.lens(0.26, 0.46, 0.91, 0.73, 0.11, 1.02, 36);
    else if (t >= 119 && t < 123) this.lens(-0.14, 0.42, -0.17, 0.64, 0.04, 0.89, 41);
    else if (t > 126) this.lens(-1.6, 1.01, -1.45, 0.62, 0.61, 1.09, 45);
    else if (m.line?.speaker === 'PALE DOG') this.lens(0.91, 0.81, -0.37, -0.31, 0.61, 0.52, 34);
    else if (m.line?.speaker === 'SECOND BEAR') this.lens(-0.64, 1.52, 0.04, 1.33, 1.54, 1, 39);
    else this.lens(-0.24, 1.13, -1.94, 0.48, 0.89, 0.92, 47);
    if (t > 136) this.key.color.setHex(ice);
  }
  private arrival(t: number) {
    this.orbit();
    if (t >= 11 && t < 28) {
      this.inside(t);
      place(this.bear.play(128, 'Stand'), 1.47, 0.34, 1, 1.36, -0.12, 1.43);
      place(this.bandage, 1.1, 0.42 + 0.019 * sin(t * 3), 0.75);
      place(this.packet, 0.73, 0.11, 1.02);
      place(this.dog.play(t, 'Talk'), -0.35, 0, 0.5, -1.84);
      this.lens(-1.22, 0.84, -1.21, 0.36, 0.53, 0.88, 46);
      return;
    }
    if ((t >= 5 && t < 11) || (t > 28 && t < 33)) {
      place(this.capital, 310, 130, 1100 + 1600 * (1 - unit((t - 5) * 2)), pi);
      place(this.dish, 310, 55, 690);
      place(this.shuttle, 0, 0, 0);
      this.lens(20, 6, -36, 120, 48, 660, t < 11 ? 53 : 13);
      return;
    }
    this.inside(t);
    this.key.position.z = -1.1;
    const move = unit((t - 39) / 3);
    place(this.kl, -0.84, -0.43 + 0.43 * move, -1.904 + move * 1.3, move * pi);
    place(this.dog.play(t, 'Controls'), 0.85, 0.32, -1.904);
    if (t < 5) this.lens(0.1, 1.51, 0.15, 0, 1, -2.31, 65);
    else this.lens(0, 1.2, -2.87, -0.1, 1, -1.71, 84);
  }
  private sortie(m: Chapter) {
    this.orbit();
    const f = m.flight,
      p = f.position,
      q = f.orientation,
      t = m.time;
    place(this.capital, 310, 130, 1100, pi);
    place(this.dish, f.array.x, f.array.y, f.array.z);
    this.scars.forEach((s, i) => {
      s.visible = i < f.scars;
    });
    this.fighters.forEach((g, i) => {
      place(
        g,
        310 + sin(i * 9 + t * 0.17) * 210,
        6 + i * 15,
        690 - ((t * 63 + i * 45) % 800),
        0.21,
        0.23,
      );
    });
    this.q.set(q.x, q.y, q.z, q.w);
    if (!f.cockpit) place(this.shuttle, p.x, p.y, p.z).quaternion.copy(this.q);
    const cam = this.camera;
    this.lens(0, 0, 0, 0, 0, -1, f.cockpit ? 61 : 54);
    cam.quaternion.copy(this.q);
    cam.position.set(0, f.cockpit ? 0 : 4, f.cockpit ? 0 : 25).applyQuaternion(this.q);
    cam.position.x += p.x;
    cam.position.y += p.y;
    cam.position.z += p.z;
    if (f.flash) {
      const d = Math.min(f.distance, 870);
      const v = this.v.set(0, 0, -d * 0.5).applyQuaternion(this.q);
      place(this.beam, p.x + v.x, p.y + v.y, p.z + v.z).quaternion.copy(this.q);
      this.beam.scale.set(0.46, 0.46, d - 12);
      if (f.onTarget) this.spark(310, 55, 672, 12);
    }
    if (m.phase === 'attack') {
      const u = (t % 2) / 2;
      place(this.fire, 310 + (p.x - 310) * u, 55 + (p.y - 55) * u, 690 + (p.z - 690) * u).lookAt(
        p.x,
        p.y,
        p.z,
      );
      this.fire.scale.set(0.9, 0.9, 45);
    }
  }
  private crash(t: number) {
    if (t < 8 || (t >= 17 && t < 35)) {
      this.inside(t, true);
      const move = unit((t - 17) / 7);
      place(
        this.kl,
        -0.81,
        t < 8 ? 0 : 0.54 - 0.86 * move,
        t < 8 ? -0.3 : 0.14 - 2.044 * move,
        0,
        t < 8 ? 0 : pi * (1 - move),
      );
      place(this.bear.play(127, 'Sit'), 1.19, 0.33 + 1.6 * sin(move * pi), 1.9 - 2 * move, 0, 1.5);
      place(this.dog.play(t, 'Stressed'), 0.85, 0.32, -1.904);
      if (t >= 17) {
        this.cargo.forEach((g, i) => {
          place(
            g,
            1.36 * sin(t + i),
            0.29 + 2.36 * Math.abs(sin((t - 17) * 1.14 + i)) * (1 - move),
            1.51 - i * 0.57,
            t * 2,
            t + i,
          );
        });
        if (t < 23) this.lens(-0.41, 1.41, -2.34, 0, 1.1, 0.9, 66, (t - 17) * 1.74);
        else this.lens(0.16, 1.21, -2.89, -0.59, 1.04, -1.9, 47, 0.27 * (1 - unit((t - 23) / 6)));
      } else this.lens(0.4, 1.48, -0.12, 0, 1, -2.22, 62, ((0.045 * t) / 8) * sin(t * 24));
      return;
    }
    if (t < 17) {
      this.orbit();
      const age = t - 8,
        d = unit((age - 1.6) / 1.44);
      const spin = Math.max(0, age - 1.6);
      place(this.damaged, -spin * 2, -spin * spin * 1.48, 0, spin * 0.47, spin * 1.7);
      this.shards.forEach((s, i) => {
        const velocity = 2 + (i % 6);
        place(
          s,
          -6 + age * velocity * sin(i * 8),
          age * velocity * cos(i * 11),
          age * 4 * sin(i * 23),
          age * i,
          age * 3,
        );
      });
      if (d < 1) place(this.drive, 2.86 + 118 * d, d * 23 + 0.04, 0.31 - d * 254, 0, d * 6);
      if (d > 0 && age < 3.4) {
        place(this.beam, 65, 11, -125).lookAt(125, 23, -250);
        this.beam.scale.set(0.55, 0.55, 277);
      }
      this.moon.position.set(1400, 240, -2760);
      const fighter = this.fighters[0];
      if (fighter && d < 0.35) place(fighter, 47, 8, -88, pi);
      if (age < 1.4) this.spark(-6, 0, 0, 8 * sin(age * 2.23));
      else if (d > 0.34 && d < 0.63) this.spark(47, 8, -88, 7);
      else if (age > 3.32 && age < 5.4) this.spark(1304, 223, -2555, 98 * sin((age - 3.32) * 1.51));
      this.lens(-19, 4, 43, 9, -3, -5, 51);
      return;
    }
    this.outdoors(true);
    this.grave.visible = false;
    const fall = unit((t - 35) / 4),
      slide = unit((t - 39) / 4);
    const z = 4 - 56 * slide,
      h = 3 + 42 * (1 - fall) ** 2 + 5 * Math.abs(sin(slide * pi * 2)) * (1 - slide);
    const roll = slide * (pi * 2 + receipt.roll);
    this.trench.visible = t >= 39;
    this.trench.scale.z = Math.max(0.001, slide);
    place(this.damaged, 0, h, z, 0, roll, -0.22 * (1 - slide));
    this.smoke.forEach((b, i) => {
      const v = (t * 0.47 + i / 12) % 1;
      place(b, -4 + v * 6, h + v * 15, z + 12 * v).scale.setScalar(1 + v * 4);
    });
    this.spark(-4, h, z + 3, 1.7 + 0.3 * sin(t * 5));
    if (t < 39)
      for (const [i, s] of this.bursts.entries()) {
        place(s, sin(i * 3) * 6, h - 1.6, z - 6 + ((i * 33 + t * 17) % 19)).scale.setScalar(
          1.7 + sin(i + t * 7),
        );
      }
    if (t < 39) this.lens(-23, h + 15, 28, 0, h, 4, 50);
    else if (t < 43) this.lens(2.8, 12, z - 22, 0, h, z, 54);
    else if (t < 47) this.lens(31, 59, -12, 0, 0, -29, 56);
    else {
      this.damaged.visible = false;
      this.insideShuttle = true;
      place(this.shuttle, 0, -floorY, 0);
      this.ramp.rotation.x = rampAngle;
      place(this.bear.play(127, 'Stressed'), -0.96, 0.54, 1.6, 0, -1.55);
      place(this.packet, -0.39, 0.12, 0.87);
      this.key.position.set(0.66, 2, 0.81);
      this.lens(-0.4, 0.51, -1.55, 0.08, 0.68, 1.68, 54, receipt.roll);
    }
  }
}
