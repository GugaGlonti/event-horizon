import { Vector3, type VectorLike } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { eclipseLevel, keel, liftGallery } from '@/engine/stations/eclipse';
import { mantaPads } from '@/engine/stations/mantaHangar';
import { mantaOrigin } from '@/engine/stations/mantaLounge';
import { apronGate, mantaLifts, wingGate } from '@/engine/stations/mantaPromenade';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime, rimeDeck } from '@/engine/stations/rime';

import { berthAccess } from './berthAccess';
import { type BoardingLayout, peregrine } from './boardingLayout';
import type { Deck, Tread } from './deck';
import { eclipseApron, eclipsePath, toHub } from './eclipseApron';
import { EclipseLift } from './eclipseLift';
import { foundryApron } from './foundryApron';
import { mantaApron } from './mantaApron';
import { MantaLifts } from './mantaLifts';
import { mantaWalk } from './mantaWalk';
import { cityFloor, deckSurface, type NativeApron, pierFloor, terminalApron } from './nativeApron';
import { orbitalHalls } from './orbitalWalk';
import { box, surveyDeckY as y } from './peregrineBoarding';
import { apronY, PublicWing } from './publicWing';
import { roamingResidentsEnabled } from './residentConfig';
import { RimeLift } from './rimeLift';
import { contacts, directory, freightCrate, type WorkshopTarget } from './surveyWorkshop';
import { terminalHall } from './terminalHall';
import {
  type BoardingPort,
  namedSite,
  orbitalSite,
  type PortSite,
  type WalkablePad,
  type WalkingDesign,
  walkingPorts,
} from './walkingPorts';

export const threshold = { x: 10, z: -4.6 };
const wall = (x: number, z: number, w: number, d: number, h = 2.9) => box(x, y + h / 2, z, w, h, d);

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
  readonly installed: boolean;
  constructor(installed = true) {
    this.installed = installed;
  }
  private readonly reachX = 1.9;
  private readonly reachZ = 1.28;
  readonly range = Math.hypot(this.reachX, this.reachZ);
  readonly leaf = wall(threshold.x, threshold.z, 0.18, 2, 2.4);
  readonly center = new Vector3().copy(this.leaf.center);
  readonly blocker = { center: this.center, half: this.leaf.half };
  fraction = 0;
  private hold = 0;
  inReach(p: VectorLike) {
    return (
      this.installed &&
      Math.abs(p.x - threshold.x) < this.reachX &&
      Math.abs(p.z - threshold.z) < this.reachZ
    );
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
    this.fraction = this.installed ? value : 0;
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
    const near = !!p && Math.abs(p.x - x) < 6.4 && Math.abs(p.z - this.from) < 1.78;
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

function walkway(
  design: WalkingDesign,
  entrance: string,
  index: number,
  port: BoardingPort,
): NativeApron {
  switch (design) {
    case 'bare': {
      // Only the declared landing footprint is known to be clear. The host supplies the visible floor.
      if (!port.clearance) throw Error('Missing landing clearance');
      const [width, , length] = port.clearance;
      return { floor: [deckSurface(0, 0, width, length)], walls: [] };
    }
    case 'exchange':
      return { floor: pierFloor(), walls: [] };
    case 'city':
      return { floor: cityFloor(), walls: [] };
    case 'orbital':
      return mantaApron(entrance);
    case 'eclipse':
      return eclipseApron(entrance);
    case 'foundry':
      return foundryApron(entrance);
    default:
      return terminalApron(design, index === 1);
  }
}

export class Concourse implements Deck {
  readonly eclipseLift?: EclipseLift;
  readonly mantaLifts?: MantaLifts;
  readonly rimeLift: RimeLift | null;
  readonly layout: BoardingLayout;
  readonly door: PressureDoor;
  readonly plan: NativeApron;
  readonly radialPath?: ReturnType<typeof eclipsePath>;
  readonly crate: boolean;
  readonly floor;
  readonly walls;
  readonly obstacles;
  readonly id: string;
  readonly surface: boolean;
  readonly wing: PublicWing | null;
  readonly port: BoardingPort;
  readonly connection;
  readonly terminal;
  readonly site: PortSite | undefined;
  readonly design: WalkingDesign;
  readonly service?: Box;
  readonly entrance: string;
  readonly street: boolean;
  readonly residents: Pedestrian[];
  readonly population: Population;
  readonly socket?: Pedestrian;
  readonly pip?: (typeof contacts)[0];

  readonly movingSocket?: (typeof contacts)[1];
  readonly contacts: readonly WorkshopTarget[];
  readonly pad: WalkablePad;
  constructor(
    design: WalkingDesign,
    population: Population = 'standard',
    pad: WalkablePad = namedSite(design) && orbitalSite(design)
      ? walkingPorts[design].ports[0]
      : 'pad-2',
    emergency = false,
    layout: BoardingLayout = peregrine,
    port: BoardingPort | undefined = namedSite(design) ? walkingPorts[design] : undefined,
  ) {
    if (!port) throw Error('Missing station for walking');
    this.design = design;
    const site = namedSite(design) ? design : undefined;
    const manta = site === 'orbital';
    const entrance = port.entrance ?? pad;
    this.entrance = entrance;
    this.layout = layout;
    this.population = population;
    this.site = site;
    this.port = port;
    this.terminal =
      !site || site === 'orbital'
        ? null
        : orbitalSite(site)
          ? orbitalHalls[site]
          : site === 'rime'
            ? rime
            : terminalAt(this.port.station);
    const gates: readonly string[] = site ? walkingPorts[site].ports : [];
    const index = gates.indexOf(entrance);
    if (!port.ports.includes(pad) || (site && index < 0))
      throw new Error('Unsupported walking pad');
    this.pad = pad;
    this.id = `${this.port.station}/${pad}`;
    this.wing =
      !site || orbitalSite(site)
        ? null
        : new PublicWing(site, emergency, this.terminal?.padX[index] ?? 0);
    this.surface = !!this.wing || !!port.surface;
    this.street = !!this.wing || design === 'city';
    this.connection =
      manta || site === 'eclipse' || this.surface || design === 'bare'
        ? null
        : berthAccess(
            port.station,
            entrance,
            this.terminal && 'roomZ' in this.terminal ? this.terminal : null,
          );
    const plan = walkway(design, entrance, index, port);
    this.plan = plan;
    if (site === 'eclipse') this.radialPath = eclipsePath(entrance);
    this.floor = [...plan.floor, ...(this.street ? apron : [])];
    this.walls = [...plan.walls];
    // Only the insulated Rime shelter has a sliding weather seal.
    this.door = new PressureDoor(site === 'rime');
    if (this.door.installed) {
      this.walls.push(wall(10, -7.42, 0.24, 3.66), wall(10, -1.8, 0.24, 3.6));
    }
    if (this.wing) {
      for (const x of [16.1, 19.9])
        for (let i = 0; i < 10; i++)
          this.walls.push(
            box(x, y + 0.35 - ((i + 0.5) * (y - apronY)) / 10, 1 + i * 2, 0.14, 1.22, 2),
          );
    }
    const quiet = !roamingResidentsEnabled || population === 'empty' || population === 'pair';
    this.residents = quiet || !plan.porter ? [] : [new Pedestrian('porter', ...plan.porter, 0)];
    // Visitors wait near the sheltered side of the ramp, clear of the return lane.
    const count = quiet || !plan.porter ? 0 : population === 'crowded' ? 5 : this.wing ? 2 : 0;
    for (let i = 0; i < count; i++) {
      const queue = i % 2 === 0;
      this.residents.push(
        new Pedestrian(
          `visitor-${i}`,
          12.9 + 1.7 * i,
          queue ? -2.6 : -1.15,
          queue ? -1.25 : -2.6,
          i * 3,
        ),
      );
    }
    this.crate = manta && !!plan.maintenance;
    this.obstacles = [...layout.hull, ...this.walls, ...this.residents.map((r) => r.body)];
    if (this.door.installed) this.obstacles.push(this.door.blocker);
    if (this.crate) this.obstacles.push(freightCrate.body);
    const fixtures: WorkshopTarget[] = [];
    if (plan.maintenance) {
      const [mx, mz] = plan.maintenance;
      if (population !== 'empty') {
        this.socket = manta
          ? new Pedestrian('socket', 6.36, 3.05, 4.15, 0)
          : new Pedestrian('socket', mx - 1.9, mz, mz + 1.1, 0);
        this.movingSocket = { ...contacts[1], body: this.socket.body };
        this.pip = manta
          ? contacts[0]
          : { ...contacts[0], body: wall(mx + 1.9, mz + 0.2, 0.68, 0.51, 0.6) };
        fixtures.push(this.pip, this.movingSocket);
      }
      fixtures.push({ ...contacts[2], body: wall(mx, mz, 1.48, 0.86, 1.44) });
    }
    if (this.wing && site === 'helios' && plan.porter && population !== 'empty') {
      this.pip = { ...contacts[0], body: wall(19.15, -3.48, 0.68, 0.51, 0.6) };
      fixtures.push(this.pip);
    }
    if (plan.directory) {
      this.service = wall(...plan.directory, 1.48, 0.86, 1.44);
      fixtures.push({ ...directory, body: this.service });
    }
    this.obstacles.push(...fixtures.map((f) => f.body));
    if (this.wing) fixtures.push(this.wing.front, this.wing.side);
    this.rimeLift = null;
    if (manta) {
      const berth = mantaPads[index];
      if (!berth || berth.id !== entrance) throw Error('Missing Manta pad');
      const [x, , z] = berth.position;
      this.mantaLifts = new MantaLifts(x, z);
      const path = mantaWalk(x, z);
      this.floor.push(...path.floor, ...this.mantaLifts.floor);
      this.obstacles.push(...path.walls, ...this.mantaLifts.obstacles);
    } else if (site === 'eclipse') {
      this.eclipseLift = new EclipseLift(entrance);
      this.floor.push(this.eclipseLift.floor);
      this.obstacles.push(...this.eclipseLift.obstacles);
    } else if (this.terminal?.site === 'rime') {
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
      const terminal = terminalHall(this.terminal, entrance);
      this.floor.push(...terminal.floorPlan);
      this.obstacles.push(...terminal.walls);
    }
    if (this.wing) {
      this.obstacles.push(...this.wing.obstacles);
    }
    this.contacts = fixtures;
  }

  step(time: number, dt: number, p: VectorLike | undefined, reserved: boolean, speaker?: Box) {
    this.rimeLift?.sync(time);
    this.mantaLifts?.sync(time);
    this.eclipseLift?.sync(time);
    this.door.step(dt, p);
    this.wing?.step(time, dt, p, !!speaker && this.wing.attendant.body === speaker);
    if (this.socket) {
      this.socket.step(time, dt, p, reserved);
    }
    for (const resident of this.residents) resident.step(time, dt, p, resident.body === speaker);
  }
  onApron(p: Pick<VectorLike, 'x' | 'z'> & { y?: number }) {
    if (this.radialPath)
      return (p.y ?? y) < eclipseLevel - 1 && Math.hypot(p.x, p.z + keel.berth) >= keel.lobby;
    if (this.mantaLifts) return true;
    if (p.z >= -9.25) return true;
    return (
      p.x < 16.85 &&
      this.plan.floor.some(
        (t) => Math.abs(p.x - t.x) <= t.width / 2 && Math.abs(p.z - t.z) <= t.depth / 2,
      )
    );
  }

  sheltered(p: VectorLike) {
    return (
      !!this.mantaLifts ||
      (!!(this.terminal || this.connection) && !this.onApron(p)) ||
      (this.door.installed && p.x >= threshold.x && p.z <= 0 && p.z >= -9.25)
    );
  }

  get berthName() {
    if (this.port.spotName && (this.design === 'bare' || this.pad !== this.entrance))
      return this.port.spotName;
    if (this.mantaLifts) return mantaPads.find((p) => p.id === this.pad)?.name ?? this.pad;
    if (this.pad === 'port-west') return 'West Berth';
    if (this.pad === 'port-east') return 'East Berth';
    if (this.pad === 'freight-1') return 'Freight Berth';
    if (this.surface) return `Pad 0${this.pad.at(-1)}`;
    return this.pad === 'hangar-1' ? 'Survey Hangar 1' : 'Berth 01';
  }

  get berthLabel() {
    if (!this.surface || this.design === 'bare' || this.pad !== this.entrance)
      return `${this.port.name} / ${this.berthName}`;
    return `${this.port.name} / 0${this.pad.at(-1)}`;
  }

  room(p: VectorLike | undefined) {
    if (this.mantaLifts && p) {
      const { originX, originZ } = this.mantaLifts;
      if (
        Math.abs(p.x + originX - mantaOrigin[0]) < 12 &&
        Math.abs(p.z + originZ - mantaOrigin[2]) < 12
      )
        return 'Gate 01 Lounge';
      const x = p.x + originX;
      if (Math.abs(x) >= wingGate)
        return x < 0 ? 'West observation gallery' : 'East observation gallery';
      if (Math.abs(x) > apronGate) {
        const lift = mantaLifts.find((l) => l.side * x > 0 && Math.abs(l.z - p.z - originZ) < 3);
        if (lift) return `Lift ${lift.id}`;
      }
      return this.berthName;
    }
    if (p && this.wing) {
      const { x, z, sideX } = this.wing.location;
      if (p.z <= z && p.z >= z - 11) {
        if (Math.abs(p.x - x) < 7) return this.wing.name;
        if (this.site !== 'rime' && Math.abs(p.x - sideX) < 7)
          return this.site === 'haven' ? 'Supply depot' : 'Emergency power';
      }
    }
    if (p && this.site === 'rime' && p.z < rime.mouth) {
      const x = p.x + (this.entrance === 'pad-1' ? -50 : 50);
      if (x < -101) return 'Juniper · Night relay';
      if (x < -90) return 'Relay skybridge';
      if (x > 90) return 'Freight depot';
      if (x < -48 && p.z < -78) return 'Relay access';
      if (x < -34 && x > -49 && p.z < -75) return 'Night Shift Café';
    }
    if (p && this.radialPath && this.terminal) {
      if (this.onApron(p)) return this.berthName;
      if (this.eclipseLift?.aboard(p)) return 'Observatory lift';
      if (p.y < eclipseLevel - 1) return 'Boarding gallery';
      const hub = toHub(this.entrance, p);
      if (hub.z < liftGallery.side && Math.abs(hub.x) > 2.6) return 'Lift gallery';
      return hub.z < keel.roomZ - 6 ? 'Transfer bridge' : this.terminal.name;
    }
    if (p && this.connection && !this.onApron(p)) {
      const { hub, dz, junction } = this.connection;
      if (Math.abs(p.x - hub) > 3 && p.z >= junction - 2) return 'Berth link';
      if (!this.terminal) return 'Station exchange';
      return p.z + dz >= this.terminal.front ? 'Boarding gallery' : this.terminal.name;
    }
    if (p && this.terminal && !this.onApron(p))
      return p.z >= this.terminal.front
        ? 'Boarding gallery'
        : 'roomZ' in this.terminal
          ? this.terminal.name
          : `${this.terminal.name} terminal`;
    if (!this.street || !p || p.x < 10) return this.berthName;
    if (p.z > 0) return p.z < 20 ? 'Apron ramp' : 'Public apron';
    return this.door.installed ? 'Approach shelter' : 'Terminal apron';
  }
}
