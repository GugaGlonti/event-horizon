import { type Quaternion, Vector3 } from '@/engine/math/linear';
import { entrance, inSection, type Section, switchPoint } from '@/engine/stations/combatSections';
import { box } from './boardingLayout';
import type { WalkingPose } from './CharacterController';
import { type Deck, supportAt, surveyDeckY, treadHeight } from './deck';
import type { GroundArsenal } from './groundArsenal';
import {
  type Armament,
  type Family,
  families,
  GroundEnemy,
  type Orders,
  PilotContact,
} from './groundEnemy';
import type { GroundTarget } from './groundTargets';
import { firearms, models } from './groundWeapons';

export interface CombatOptions {
  family?: Family;
  weapon?: Armament;
  count?: number;
  difficulty?: number;
  overlays?: readonly string[];
}
function score() {
  return {
    time: 0,
    kills: 0,
    shots: 0,
    hits: 0,
    damage: 0,
    received: 0,
    medshots: 0,
    grenades: 0,
    melee: 0,
    wave: 1,
  };
}
export class SectionBoard {
  readonly section: Section;
  phase: 'Ready' | 'Countdown' | 'Active' | 'Resupply' | 'Complete' = 'Ready';
  outcome = '';
  stats = score();
  countdown = 0;
  attempt = 0;
  constructor(s: Section) {
    this.section = s;
  }
}
export class GroundEncounter {
  readonly actors: GroundEnemy[] = [];
  readonly boards: SectionBoard[] = [];
  readonly contacts: GroundTarget[] = [];
  readonly victim: PilotContact;
  readonly site: Deck;
  readonly options: CombatOptions = {};
  readonly incoming = new Vector3();
  hurt = -10;
  revision = 0;
  current: SectionBoard | undefined;
  private nextButton = 0;
  private cleanupAt = 0;
  private previousHealth = 100;
  private drawSeed = 0;
  private pressed: { board: SectionBoard; abort: boolean; shot: number } | undefined;
  private switches = 0;
  private shotCount = 0;
  private priorDoses = 0;
  private readonly hits = new Set<number>();
  private readonly ignored = new Set<number>();
  private readonly seed: number;
  boarded = false;
  private readonly spawnSlots = [
    [0, 10],
    [-11, 11],
    [11, 11],
    [-12, 0],
    [12, 0],
    [-4, 13],
    [4, 13],
    [-12, -7],
    [12, -7],
    [0, 4],
    [-8, 8],
    [8, 8],
    [0, -4],
    [-8, 12],
    [8, 12],
  ] as const;
  private supply(g: GroundArsenal) {
    for (const slot of ['pistol', 'rifle'] as const) {
      const id = g.bag.carried[slot];
      if (!id) continue;
      const spec = firearms[id];
      g.loadout[slot].reserve = spec.reserve;
      if (id === 'pistol' || id === 'rifle') g.loadout[id].loaded = spec.capacity;
      else g.bag[id] = spec.capacity;
    }
    g.refillMedical();
  }
  depart(g: GroundArsenal) {
    const board = this.current;
    if (board?.section.id !== 'extraction' || !this.boarded || board.phase !== 'Active') return;
    this.finish(board, g, 'Departed');
    return board;
  }
  private restoreActors() {
    this.actors.length = 0;
    this.contacts.length = this.switches;
    this.revision++;
  }
  constructor(deck: Deck, seed = 1) {
    this.site = deck;
    if (!deck.pilot) throw Error('Missing ground pilot');
    this.victim = new PilotContact(deck.pilot);
    this.seed = seed;
    for (const s of deck.range?.sections ?? []) {
      const board = new SectionBoard(s);
      this.boards.push(board);
      for (const abort of [false, true]) {
        const p = switchPoint(s, abort);
        this.contacts.push({
          id: s.id + (abort ? '-abort' : '-start'),
          hp: 1,
          hit: -10,
          body: box(p.x, (deck.range?.armory?.y ?? surveyDeckY) + 1.12, p.z, 1.42, 1.35, 0.2),
          switchHit: (shot) => {
            this.pressed = { board, abort, shot };
          },
        });
      }
    }
    this.switches = this.contacts.length;
  }
  deployPatrol() {
    // The survey clearing is undeveloped. Avoid settlements, parked hulls,
    // scenery and unsupported ground when choosing a patrol start.
    for (const x of [9, -9, 12, -12]) {
      const z = -11;
      if (
        !supportAt(this.site, x, z) ||
        this.site.obstacles.some(
          (b) => Math.abs(x - b.center.x) < b.half.x + 1 && Math.abs(z - b.center.z) < b.half.z + 1,
        )
      )
        continue;
      try {
        this.spawn({ x, z, seed: 2, difficulty: 1, family: 'dog', weapon: 'pistol', yaw: 0 });
        return;
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
      }
    }
  }
  reframe(rotation: Quaternion, offset: Vector3) {
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const enemy = this.actors[i];
      if (!enemy) continue;
      if (!enemy.walker.reframe(rotation, offset)) {
        this.contacts.splice(this.contacts.indexOf(enemy), 1);
        this.actors.splice(i, 1);
        this.revision++;
        continue;
      }
      for (const point of [enemy.home, enemy.goal, enemy.memory, enemy.route, enemy.body.center])
        point.applyQuaternion(rotation).add(offset);
      for (const post of enemy.patrol) post.applyQuaternion(rotation).add(offset);
      enemy.flight?.reframe(rotation, offset);
      enemy.gun.reframe(rotation, offset);
    }
  }
  get remaining() {
    let n = 0;
    for (const a of this.actors) if (a.hp > 0) n++;
    return n;
  }
  spawn(orders: Orders) {
    const board = this.current;
    const a = new GroundEnemy(this.site, `hostile-${this.revision}`, orders, this.victim);
    a.damaged = (amount, cause, shot) => {
      if (board?.phase !== 'Active') return;
      const t = board.stats;
      t.damage += amount;
      if (cause === 'shot' && !this.hits.has(shot)) {
        this.hits.add(shot);
        t.hits++;
      }
      if (a.hp === 0) {
        t.kills++;
        if (cause === 'grenade') t.grenades++;
        if (cause === 'melee') t.melee++;
      }
    };
    this.actors.push(a);
    this.contacts.push(a);
    this.revision++;
    return a;
  }
  private wave(board: SectionBoard) {
    const s = board.section;
    this.restoreActors();
    const wave = board.stats.wave;
    const count = this.options.count ?? (s.id === 'survival' ? wave * 2 : s.count);
    const base = (this.seed + board.attempt * 7919 + wave * 31 + this.drawSeed) >>> 0;
    const arming: Armament[] = [
      'pistol',
      'melee',
      'patrol',
      'wasp',
      'melee',
      'cerberus',
      'outlaw',
      'raptor',
      'melee',
      'vulcan',
    ];
    for (const [dx, dz] of this.spawnSlots) {
      if (this.actors.length >= count) break;
      const x = s.x + dx,
        z = s.z + dz;
      const support = supportAt(this.site, x, z);
      if (!support) continue;
      const y = treadHeight(support, z, x);
      const player = this.victim.body.center;
      if (
        Math.hypot(player.x - x, player.z - z) < 5 ||
        this.site.obstacles.some(
          (b) =>
            Math.abs(b.center.x - x) < b.half.x + 0.82 &&
            Math.abs(b.center.z - z) < b.half.z + 0.82 &&
            b.center.y + b.half.y > y + 0.05 &&
            b.center.y - b.half.y < y + 2.2,
        )
      )
        continue;
      const seed = base + this.actors.length * 5;
      const family = this.options.family ?? families[seed % families.length] ?? 'dog';
      const weapon =
        this.options.weapon ??
        (s.id === 'duel'
          ? models[seed % models.length]
          : s.id === 'ambush' && dx < 0
            ? 'melee'
            : arming[this.actors.length]) ??
        'pistol';
      this.spawn({
        x,
        z,
        yaw: Math.atan2(x - player.x, z - player.z),
        seed,
        family,
        weapon,
        difficulty: this.options.difficulty ?? 1,
        grenadier: s.id !== 'duel' && seed % 5 === 1 && this.actors.length === 0,
      });
    }
    board.phase = 'Active';
  }
  clear(gun: GroundArsenal) {
    this.restoreActors();
    this.boarded = false;
    this.cleanupAt = 0;
    this.current = undefined;
    this.pressed = undefined;
    this.revision++;
    gun.clearOrdnance();
    if (this.boards.length) {
      this.hurt = -10;
      gun.injection = undefined;
      gun.applying = gun.bag.boost = 0;
      gun.bag.medshot.remaining = gun.bag.adrenaline.remaining = 0;
    }
    this.hits.clear();
    this.ignored.clear();
  }
  private press(p: WalkingPose, g: GroundArsenal) {
    if (!this.pressed) return;
    const { board, abort, shot } = this.pressed;
    this.pressed = undefined;
    if (
      !inSection(board.section, p.position.x, p.position.z) ||
      (this.current && this.current !== board)
    )
      return;
    if (this.current?.phase === 'Active') this.ignored.add(shot);
    if (g.time < this.nextButton) return;
    if (abort) {
      if (this.current !== board) return;
      this.clear(g);
      board.phase = 'Ready';
      board.countdown = 0;
      board.outcome = '';
      board.stats = score();
    } else {
      if (this.current) return;
      this.clear(g);
      board.attempt++;
      this.drawSeed =
        board.section.id === 'duel' ? Math.imul(Math.floor(g.time * 120), 0x9e3779b1) >>> 12 : 0;
      board.phase = 'Countdown';
      board.countdown = 3;
      board.outcome = '';
      board.stats = score();
      this.current = board;
      this.victim.hp = 100;
      this.supply(g);
    }
    this.nextButton = g.time + 0.3;
  }
  private finish(board: SectionBoard, g: GroundArsenal, outcome: string) {
    if (outcome === 'Victory') {
      this.current = undefined;
      g.clearOrdnance();
      this.cleanupAt = g.time + 1.25;
    } else this.clear(g);
    board.phase = 'Complete';
    board.outcome = outcome;
  }
  step(dt: number, pose: WalkingPose, g: GroundArsenal, scale = 1) {
    if (this.cleanupAt && g.time >= this.cleanupAt) {
      this.restoreActors();
      this.cleanupAt = 0;
    }
    this.victim.follow(pose, scale);
    this.press(pose, g);
    const board = this.current;
    if (board) {
      const extraction = board.section.id === 'extraction';
      const corridor =
        extraction &&
        pose.position.x >= -5 &&
        pose.position.x <= 22 &&
        Math.abs(pose.position.z) < 7;
      if (!corridor && !inSection(board.section, pose.position.x, pose.position.z)) {
        this.finish(board, g, 'Left section');
        return;
      }
      if (board.phase === 'Countdown' || board.phase === 'Resupply') {
        if (board.phase === 'Resupply') board.stats.time += dt;
        board.countdown = Math.max(0, board.countdown - dt);
        if (board.countdown > 1e-8) return;
        board.countdown = 0;
        if (board.phase === 'Resupply') board.stats.wave++;
        this.wave(board);
        this.previousHealth = this.victim.hp;
        this.shotCount = g.shots;
        this.priorDoses = g.bag.medshot.doses;
        return;
      }
      const stats = board.stats;
      stats.time += dt;
      stats.received += Math.max(0, this.previousHealth - this.victim.hp);
      stats.shots += g.shots - this.shotCount;
      this.shotCount = g.shots;
      for (const id of this.ignored)
        if (id <= g.shots) {
          stats.shots = Math.max(0, stats.shots - 1);
          this.ignored.delete(id);
        }
      stats.medshots += Math.max(0, this.priorDoses - g.bag.medshot.doses);
      this.priorDoses = g.bag.medshot.doses;
    }
    for (const enemy of this.actors) {
      const hp = this.victim.hp;
      enemy.step(dt, pose, g);
      if (this.victim.hp < hp) {
        this.hurt = g.time;
        this.incoming.subVectors(enemy.pose.position, pose.position);
        if (board) board.stats.received += hp - this.victim.hp;
      }
    }
    this.previousHealth = this.victim.hp;
    if (!board) return;
    if (!this.victim.hp) {
      this.finish(board, g, 'Defeat');
      this.victim.hp = 100;
      g.stow();
      return entrance(board.section);
    }
    if (!this.remaining && board.section.id !== 'extraction') {
      if (board.section.id === 'survival' && board.stats.wave < 5) {
        board.phase = 'Resupply';
        board.countdown = 10;
        this.supply(g);
        g.clearOrdnance();
      } else this.finish(board, g, 'Victory');
    }
  }
}
