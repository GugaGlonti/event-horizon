import { Vector3, type VectorLike } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime, rimeDeck } from '@/engine/stations/rime';
import { berthAccess } from './berthAccess';
import { type BoardingLayout, peregrine } from './boardingLayout';
import type { Deck, Tread } from './deck';
import { orbitalHalls } from './orbitalWalk';
import { box, deckFixtures, serviceDeck, surveyDeckY as y } from './peregrineBoarding';
import { apronY, PublicWing } from './publicWing';
import { RimeLift } from './rimeLift';
import { contacts, directory, type WorkshopTarget, workshopObstacles } from './surveyWorkshop';
import { terminalHall } from './terminalHall';
import {
  type BoardingPort,
  orbitalSite,
  type PortSite,
  type WalkablePad,
  walkingPorts,
} from './walkingPorts';

export const threshold = { x: 10, z: -4.6 };
const wall = (x: number, z: number, w: number, d: number, h = 2.9) => box(x, y + h / 2, z, w, h, d);
const hall = [
  wall(10.65, -6.3, 4.7, 0.18),
  wall(10.65, -2.9, 4.7, 0.18),
  wall(10, -5.95, 0.35, 0.76),
  wall(10, -3.25, 0.35, 0.76),
  wall(13, -7.75, 0.16, 3),
  wall(13, -1.45, 0.16, 3),
  wall(22, -4.6, 0.16, 9.3, 0.46),
];
const rooms: Tread[] = [
  { x: 10.75, z: threshold.z, width: 4.5, depth: 3.4, height: y, grade: 0 },
  { x: 17.5, z: threshold.z, width: 9, depth: 9.4, height: y, grade: 0 },
];

export { apronY } from './publicWing';

const rampLength = 20;
export const apron: Tread[] = [
  {
    x: 18,
    z: 10,
    width: 3.8,
    depth: rampLength,
    height: (y + apronY) / 2,
    grade: (y - apronY) / rampLength,
  },
  { x: 18, z: 26, width: 13, depth: 12, height: apronY, grade: 0 },
];

export class PressureDoor {
  private readonly reachX = 1.9;
  private readonly reachZ = 1.28;
  readonly range = Math.hypot(this.reachX, this.reachZ);
  readonly leaf = wall(threshold.x, threshold.z, 0.18, 2, 2.4);
  readonly center = new Vector3().copy(this.leaf.center);
  readonly blocker = { center: this.center, half: this.leaf.half };
  fraction = 0;
  private hold = 0;
  inReach(p: VectorLike) {
    return Math.abs(p.x - threshold.x) < this.reachX && Math.abs(p.z - threshold.z) < this.reachZ;
  }
  open(p: VectorLike) {
    if (!this.inReach(p)) return false;
    this.hold = 3;
    return true;
  }
  step(dt: number, p: VectorLike | undefined) {
    const occupied = p && Math.abs(p.x - threshold.x) < 1.04 && Math.abs(p.z - threshold.z) < 1.58;
    if (occupied && this.fraction > 0) this.hold = 3;
    this.hold = Math.max(0, this.hold - dt);
    this.setFraction(
      Math.min(1, Math.max(0, this.fraction + (this.hold > 0 ? 1 : -1) * dt * 1.35)),
    );
  }
  setFraction(value: number) {
    this.fraction = value;
    this.center.y = this.leaf.center.y + (this.fraction === 1 ? 2.54 : 0);
  }
}

// Each link has its own passing space. The porter vacates the centre of the
// corridor near the pilot. Only Socket shares the workshop interaction lane.
export class Pedestrian {
  readonly center: Vector3;
  readonly body: Box;
  readonly id: string;
  readonly from: number;
  readonly to: number;
  readonly delay: number;
  yaw = 0;
  travel = 0;
  speed = 0;
  yielding = false;
  private wait = 0;
  private retreat: number | undefined;
  constructor(id: string, x: number, from: number, to: number, delay: number) {
    this.id = id;
    this.from = from;
    this.to = to;
    this.delay = delay;
    this.center = new Vector3(x, y + 0.36, from);
    this.body = { center: this.center, half: new Vector3(0.33, 0.36, 0.51) };
  }
  step(time: number, dt: number, p: VectorLike | undefined, reserved: boolean) {
    const { x, z } = this.center;
    const porter = this.id === 'porter';
    // Start yielding at the turn from the apron. A returning porter needs
    // time to face the bay before a running pilot reaches the corridor.
    const near = !!p && Math.abs(p.x - x) < 6.4 && Math.abs(p.z - threshold.z) < 1.78;
    const atEnd = porter
      ? near
      : (time + this.delay) % (this.id === 'socket' ? 24 : 14) > (this.id === 'socket' ? 18 : 7);
    // A blocked visitor returns to its last clear endpoint. Keep a short
    // reservation so a stationary obstruction cannot cause rapid reversals.
    if (this.wait > 0) this.wait = Math.max(0, this.wait - dt);
    if (this.wait === 0) this.retreat = undefined;
    const stop = this.retreat ?? (atEnd ? this.to : this.from);
    const dz = Math.max(-dt * 0.77, Math.min(dt * 0.77, stop - z));
    this.speed = 0;
    this.yielding = (porter && near) || this.retreat !== undefined;
    if (reserved || Math.abs(dz) < 1e-6) return;
    const turn = (dz > 0 ? Math.PI : 0) - this.yaw;
    const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += Math.max(-dt * 5, Math.min(dt * 5, angle));
    if (Math.abs(angle) > 0.15) return;
    if (
      p &&
      Math.abs(p.x - x) < 1.08 &&
      Math.abs(p.z - z - dz) < 1.2 &&
      Math.abs(p.z - z - dz) < Math.abs(p.z - z)
    ) {
      this.yielding = true;
      if (!porter && this.id !== 'socket' && this.retreat === undefined) {
        this.retreat = atEnd ? this.from : this.to;
        this.wait = 3;
      }
      return;
    }
    this.center.z += dz;
    this.travel += Math.abs(dz);
    this.speed = Math.abs(dz) / dt;
  }
}

export type Population = 'standard' | 'crowded' | 'empty' | 'pair';

export class Concourse implements Deck {
  readonly rimeLift: RimeLift | null;
  readonly layout: BoardingLayout;
  readonly door = new PressureDoor();
  readonly floor;
  readonly walls;
  readonly obstacles;
  readonly id: string;
  readonly surface: boolean;
  readonly wing: PublicWing | null;
  readonly port: BoardingPort;
  readonly connection;
  readonly terminal;
  readonly site: PortSite;
  readonly service = directory.body;
  readonly residents: Pedestrian[];
  readonly population: Population;
  readonly socket = new Pedestrian('socket', 6.36, 3.05, 4.15, 0);
  readonly pip: (typeof contacts)[0];
  private readonly socketActive: boolean;
  readonly movingSocket = { ...contacts[1], body: this.socket.body };
  readonly contacts: readonly WorkshopTarget[];
  readonly pad: WalkablePad;
  constructor(
    site: PortSite,
    population: Population = 'standard',
    pad: WalkablePad = orbitalSite(site) ? walkingPorts[site].ports[0] : 'pad-2',
    emergency = false,
    layout: BoardingLayout = peregrine,
    port: BoardingPort = walkingPorts[site],
  ) {
    this.layout = layout;
    this.population = population;
    this.site = site;
    this.port = port;
    this.terminal = port.standard
      ? null
      : orbitalSite(site)
        ? orbitalHalls[site]
        : site === 'rime'
          ? rime
          : terminalAt(this.port.station);
    const supported: readonly string[] = this.port.ports;
    const index = supported.indexOf(pad);
    if (index < 0) throw new Error('Unsupported walking pad');
    this.pad = pad;
    this.id = `${this.port.station}/${pad}`;
    this.wing =
      port.standard || orbitalSite(site)
        ? null
        : new PublicWing(site, emergency, this.terminal?.padX[index] ?? 0);
    this.surface = !!this.wing || port.standard === 'surface';
    this.connection = this.surface
      ? null
      : berthAccess(
          port.station,
          pad,
          this.terminal && 'roomZ' in this.terminal ? this.terminal : null,
        );
    this.floor = [...serviceDeck.floor, ...rooms, ...(this.surface ? apron : [])];
    this.walls = [...hall, wall(14.55, 0, 3.1, 0.16), wall(20.95, 0, 2.1, 0.16)];
    if (this.terminal || this.connection) {
      this.walls.push(
        wall(15.6, this.terminal?.mouth ?? -9.25, 5.4, 0.16),
        wall(21.7, this.terminal?.mouth ?? -9.25, 0.8, 0.16),
      );
    } else this.walls.push(wall(17.5, -9.25, 9.2, 0.16));
    if (!this.surface) this.walls.push(wall(18, 0, 3.8, 0.16, 0.46));
    else {
      for (const x of [16.1, 19.9])
        for (let i = 0; i < 10; i++)
          this.walls.push(
            box(x, y + 0.35 - ((i + 0.5) * (y - apronY)) / 10, 1 + i * 2, 0.14, 1.22, 2),
          );
    }
    const quiet = !this.surface && (population === 'empty' || population === 'pair');
    const empty = (quiet && population === 'empty') || !!this.connection?.link || !!port.standard;
    this.residents = quiet ? [] : [new Pedestrian('porter', 11.92, -4.6, -5.7, 0)];
    const count = this.surface ? 2 : population === 'crowded' ? 5 : 0;
    for (let i = 0; i < count; i++) {
      const lane = i % 2 === 0;
      this.residents.push(
        new Pedestrian(
          `visitor-${i}`,
          14.18 + 1.64 * i,
          lane ? -6.98 : -1.1,
          lane ? -6 : -2.64,
          i * 3,
        ),
      );
    }
    const base = deckFixtures.filter((b) =>
      this.surface
        ? !workshopObstacles.includes(b)
        : b !== contacts[1].body && (!empty || b !== contacts[0].body),
    );
    this.obstacles = [
      ...layout.hull,
      ...base,
      ...this.walls,
      this.service,
      this.door.blocker,
      ...this.residents.map((r) => r.body),
    ];
    this.socketActive = !this.surface && !empty;
    if (this.socketActive) this.obstacles.push(this.socket.body);
    this.pip =
      site === 'helios'
        ? { ...contacts[0], body: wall(19.15, -3.48, 0.68, 0.51, 0.6) }
        : contacts[0];
    if (this.wing && site === 'helios') this.obstacles.push(this.pip.body);
    const fixtures: WorkshopTarget[] = [];
    this.rimeLift = null;
    if (this.terminal?.site === 'rime') {
      const padX = this.terminal.padX[index];
      if (padX === undefined) throw Error('Missing Rime pad');
      const built = rimeDeck(padX);
      this.rimeLift = new RimeLift(padX);
      fixtures.push(...built.contacts);
      this.floor.push(...built.floor, ...this.rimeLift.floor);
      this.obstacles.push(...built.obstacles, ...this.rimeLift.obstacles);
    } else if (this.connection) {
      this.floor.push(...this.connection.floor);
      this.obstacles.push(...this.connection.walls);
    } else if (this.terminal) {
      const terminal = terminalHall(this.terminal, pad);
      this.floor.push(...terminal.floorPlan);
      this.obstacles.push(...terminal.walls);
    }
    if (this.wing) {
      this.obstacles.push(...this.wing.obstacles);
    }
    this.contacts =
      port.standard === 'surface'
        ? [directory]
        : this.wing
          ? [
              ...(this.wing && site === 'helios' ? [this.pip] : []),
              directory,
              this.wing.front,
              this.wing.side,
              ...fixtures,
            ]
          : empty
            ? [contacts[2], directory]
            : [this.pip, this.movingSocket, contacts[2], directory];
  }

  step(time: number, dt: number, p: VectorLike | undefined, reserved: boolean, speaker?: Box) {
    this.rimeLift?.sync(time);
    this.door.step(dt, p);
    this.wing?.step(time, dt, p, !!speaker && this.wing.attendant.body === speaker);
    if (this.socketActive) {
      this.socket.step(time, dt, p, reserved);
    }
    for (const resident of this.residents) resident.step(time, dt, p, resident.body === speaker);
  }
  sheltered(p: VectorLike) {
    // The pressure door separates the open pad from the corridor and lounge.
    return (
      (!this.surface && p.z < -9.25) ||
      (!!this.terminal && p.z < this.terminal.mouth) ||
      (p.x >= threshold.x && p.z <= 0)
    );
  }

  get berthName() {
    if (this.pad === 'port-west') return 'West Berth';
    if (this.pad === 'port-east') return 'East Berth';
    if (this.pad === 'freight-1') return 'Freight Berth';
    if (this.surface) return `Pad 0${this.pad.at(-1)}`;
    return this.pad === 'hangar-1' ? 'Survey Hangar 1' : 'Berth 01';
  }

  get berthLabel() {
    if (!this.surface) return `${this.port.name} / ${this.berthName}`;
    return `${this.port.name} / 0${this.pad.at(-1)}`;
  }

  room(p: VectorLike | undefined) {
    if (p && this.wing) {
      const { x, z, sideX } = this.wing.location;
      if (p.z <= z && p.z >= z - 11) {
        if (Math.abs(p.x - x) < 7) return this.wing.name;
        if (this.site !== 'rime' && Math.abs(p.x - sideX) < 7)
          return this.site === 'haven' ? 'Supply depot' : 'Emergency power';
      }
    }
    if (p && this.site === 'rime' && p.z < rime.mouth) {
      const x = p.x + (this.pad === 'pad-1' ? -50 : 50);
      if (x < -101) return 'Juniper · Night relay';
      if (x < -90) return 'Relay skybridge';
      if (x > 90) return 'Freight depot';
      if (x < -48 && p.z < -78) return 'Relay access';
      if (x < -34 && x > -49 && p.z < -75) return 'Night Shift Café';
    }
    if (p && this.connection && p.z < -9.25) {
      const { hub, dz, junction } = this.connection;
      if (Math.abs(p.x - hub) > 3 && p.z >= junction - 2) return 'Berth link';
      if (!this.terminal) return 'Station exchange';
      return p.z + dz >= this.terminal.front ? 'Boarding gallery' : this.terminal.name;
    }
    if (p && this.terminal && p.z < this.terminal.mouth)
      return p.z >= this.terminal.front
        ? 'Boarding gallery'
        : 'roomZ' in this.terminal
          ? this.terminal.name
          : `${this.terminal.name} terminal`;
    if (!p || p.x < 8.5) return this.berthName;
    if (p.x < 13) return 'Pressure corridor';

    if (p.z > 0) return p.z < 20 ? 'Apron ramp' : 'Public apron';
    return 'Observation lounge';
  }
}
