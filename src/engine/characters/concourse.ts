import { Vector3, type VectorLike } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { inSection, sections } from '@/engine/stations/combatSections';
import { arrivals, eclipseDeck, listeningDome, structuralPod } from '@/engine/stations/eclipse';
import { heliosCrew } from '@/engine/stations/helios';
import { mantaPads } from '@/engine/stations/mantaHangar';
import { gateFreight, mantaOrigin } from '@/engine/stations/mantaLounge';
import { apronGate, mantaLifts, wingGate } from '@/engine/stations/mantaPromenade';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime, rimeDeck } from '@/engine/stations/rime';
import { firingLine, trainingSite } from '@/engine/stations/trainingFacility';
import { ArrivalsCast, type CastLayout } from './arrivalsCast';
import { berthAccess } from './berthAccess';
import { type BoardingLayout, peregrine } from './boardingLayout';
import type { Deck, Tread } from './deck';
import { eclipseApron, toHub } from './eclipseApron';
import { foundryApron } from './foundryApron';
import { practiceTargets, RangePlate, type ShootingRange } from './groundTargets';
import { mantaApron } from './mantaApron';
import { MantaLifts } from './mantaLifts';
import { mantaWalk } from './mantaWalk';
import { cityFloor, deckSurface, type NativeApron, pierFloor, terminalApron } from './nativeApron';
import { orbitalHalls } from './orbitalWalk';
import { box, surveyDeckY as y } from './peregrineBoarding';
import { apronY, PublicWing } from './publicWing';
import { roamingResidentsEnabled } from './residentConfig';
import { ResidentContact } from './residentTraffic';
import { RimeLift } from './rimeLift';
import { terminalHall, terminalPadX } from './terminalHall';
import {
  type BoardingPort,
  namedSite,
  orbitalSite,
  type PortSite,
  type WalkablePad,
  type WalkingDesign,
  walkingPorts,
} from './walkingPorts';
import { crewContact, crewProfiles, freightCrate, type StationTarget } from './walkingTargets';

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
// corridor near the pilot.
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
  constructor(
    id: string,
    x: number,
    from: number,
    to: number,
    delay: number,
    floor = y,
    center?: Vector3,
  ) {
    this.id = id;
    this.from = from;
    this.to = to;
    this.delay = delay;
    this.center = center ?? new Vector3(x, floor + 0.36, from);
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
    case 'training':
      return {
        floor: trainingSite.surfaces.map((t) => ({ ...t, height: t.height + y })),
        walls: trainingSite.solids.map((part) =>
          box(part.x, y + part.y, part.z, part.w, part.h, part.d),
        ),
      };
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
  readonly mantaLifts?: MantaLifts;
  readonly rimeLift: RimeLift | null;
  readonly layout: BoardingLayout;
  readonly door: PressureDoor;
  readonly plan: NativeApron;
  readonly crate?: ReturnType<typeof freightCrate>;
  readonly workers: Pedestrian[] = [];
  readonly staff: ResidentContact[] = [];
  readonly floor;
  readonly walls;
  readonly range?: ShootingRange;
  readonly obstacles;
  readonly id: string;
  readonly surface: boolean;
  readonly wing: PublicWing | null;
  readonly port: BoardingPort;
  readonly connection;
  readonly terminal;
  readonly site: PortSite | undefined;
  readonly design: WalkingDesign;
  readonly entrance: string;
  readonly street: boolean;
  readonly residents: Pedestrian[];
  readonly population: Population;
  readonly cast?: ArrivalsCast;
  readonly socket?: Pedestrian;
  readonly pip?: ReturnType<typeof crewContact<'pip'>>;

  readonly movingSocket?: ReturnType<typeof crewContact<'socket'>>;
  readonly contacts: readonly StationTarget[];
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
    demoCrew = false,
    cast?: CastLayout,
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
    this.floor = [...plan.floor, ...(this.street ? apron : [])];
    this.walls = [...plan.walls];
    if (design === 'training') {
      const plates: RangePlate[] = [];
      const dispensers: VectorLike[] = [];
      const racks: NonNullable<ShootingRange['racks']>[number][] = [];
      const materials = new Map<Box, 'concrete' | 'ground' | 'metal'>();
      trainingSite.solids.forEach((part, i) => {
        const solid = this.walls[i];
        if (!solid) return;
        materials.set(
          solid,
          part.kind === 'wall'
            ? 'concrete'
            : part.kind === 'rock' || part.kind === 'log'
              ? 'ground'
              : 'metal',
        );
        if (part.kind === 'rack')
          racks.push({ x: part.x, y, z: part.z, weapon: part.x < 0 ? 'pistol' : 'rifle' });
        if (part.kind === 'target')
          plates.push(new RangePlate(String(plates.length + 1).padStart(2, '0'), solid));
        if (part.kind === 'counter' && part.d > 3)
          dispensers.push({ x: part.x, y, z: part.z - 1.6 });
      });
      const update = practiceTargets(this.walls, plates, y);
      this.range = {
        sections,
        line: firingLine,
        plates,
        dispensers,
        materials,
        racks,
        update,
        armory: { x: 0, z: -24, halfWidth: 8, halfDepth: 7, y },
        medical: { x: -4, y, z: -22 },
      };
    }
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
    this.obstacles = [...layout.hull, ...this.walls, ...this.residents.map((r) => r.body)];
    if (this.door.installed) this.obstacles.push(this.door.blocker);
    const fixtures: StationTarget[] = [];
    if (this.terminal?.site === 'helios') {
      const padX = terminalPadX(this.terminal, entrance);
      if (cast) {
        this.cast = new ArrivalsCast(cast, padX, this.obstacles);
        this.obstacles.push(...this.cast.solids);
        fixtures.push(...this.cast.speakers);
        const actor = this.cast.speakers.find((a) => a.id === 'socket');
        if (actor && cast === 'rehearsal') {
          const center = actor.body.center;
          if (!(center instanceof Vector3)) throw Error('Missing movable contact anchor');
          this.socket = new Pedestrian('socket', center.x, center.z, center.z - 1.1, 0, y, center);
        }
      } else
        for (const id of ['pip', 'socket', 'juniper'] as const) {
          const { x, z } = heliosCrew[id];
          const [width, height, depth] = crewProfiles[id].size;
          fixtures.push(crewContact(id, wall(x - padX, z, width, depth, height)));
        }
    }
    this.obstacles.push(...fixtures.map((f) => f.body));
    if (this.wing) fixtures.push(this.wing.front, this.wing.side);
    if (this.wing?.shop) fixtures.push(this.wing.shop);
    this.rimeLift = null;
    if (manta) {
      const berth = mantaPads[index];
      if (!berth || berth.id !== entrance) throw Error('Missing Manta pad');
      const [x, height, z] = berth.position;
      const floor = mantaOrigin[1] - height;
      const [cx, cz] = gateFreight.case;
      this.crate = freightCrate(box(cx - x, floor + 0.39, cz - z, 0.98, 0.78, 1.02));
      this.obstacles.push(this.crate.body);
      if (population === 'standard' || population === 'crowded') {
        for (const post of gateFreight.staff) {
          const worker = new Pedestrian(post.id, post.x - x, post.z - z, post.z - z, 0, floor);
          worker.yaw = Math.PI;
          this.workers.push(worker);
          this.staff.push(
            new ResidentContact(`${port.station}/${post.id}`, post.name, post.id, worker.body),
          );
          this.obstacles.push(worker.body);
        }
      }
      if (demoCrew && population !== 'empty') {
        const [px, pz] = gateFreight.pair;
        this.socket = new Pedestrian('socket', px - x, pz - z + 2.6, pz - z + 3.7, 0, floor);
        this.movingSocket = crewContact('socket', this.socket.body);
        const size = crewProfiles.pip.size;
        this.pip = crewContact('pip', box(px - x, floor + size[1] / 2, pz - z, ...size));
        fixtures.push(this.pip, this.movingSocket);
        this.obstacles.push(this.pip.body, this.movingSocket.body);
      }
      this.mantaLifts = new MantaLifts(x, z);
      const path = mantaWalk(berth.id, x, z);
      this.floor.push(...path.floor, ...this.mantaLifts.floor);
      this.obstacles.push(...path.walls, ...this.mantaLifts.obstacles);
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
    } else if (this.terminal && site !== 'eclipse') {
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
    this.door.step(dt, p);
    this.wing?.step(time, dt, p, !!speaker && this.wing.attendant.body === speaker);
    if (this.socket) {
      this.socket.step(time, dt, p, reserved || this.cast?.reserved === 'socket');
    }
    for (const resident of this.residents) resident.step(time, dt, p, resident.body === speaker);
  }
  onApron(p: Pick<VectorLike, 'x' | 'z'> & { y?: number }) {
    if (this.site === 'eclipse') {
      const hub = toHub(this.entrance, p);
      return hub.z < arrivals.front && hub.x > listeningDome.x + listeningDome.radius;
    }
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
    if (this.design === 'training') return Math.abs(p.x) < 8 && Math.abs(p.z + 24) < 7;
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
    return this.port.spotName ?? 'Berth 01';
  }

  get berthLabel() {
    if (!this.surface || this.design === 'bare' || this.pad !== this.entrance)
      return `${this.port.name} / ${this.berthName}`;
    return `${this.port.name} / 0${this.pad.at(-1)}`;
  }

  room(p: VectorLike | undefined) {
    if (this.design === 'training' && p) {
      const area = sections.find((s) => inSection(s, p.x, p.z));
      if (area) return `${area.letter} · ${area.name}`;
      if (p.x < -21 && p.z >= -36) return 'Combat promenade';
      if (p.x > 21) return 'Movement course';
      if (p.z <= firingLine + 5) return 'Firing range';
      if (this.sheltered(p)) return 'Armory';
      if (p.z < -15) return 'Central yard';
    }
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
      if (this.wing.inShop(p)) return 'Gun shop';
      const { x, z, sideX } = this.wing.location;
      if (p.z <= z && p.z >= z - 11) {
        if (Math.abs(p.x - x) < 7) return this.wing.name;
        if (this.site !== 'rime' && Math.abs(p.x - sideX) < 7)
          return this.site === 'haven' ? 'Supply depot' : 'Emergency power';
      }
    }
    if (p && this.site === 'rime' && p.z < rime.mouth) {
      const x = p.x + (this.entrance === 'pad-1' ? -50 : 50);
      if (x < -101) return 'Night relay';
      if (x < -90) return 'Relay skybridge';
      if (x > 90) return 'Freight depot';
      if (x < -48 && p.z < -78) return 'Relay access';
      if (x < -34 && x > -49 && p.z < -75) return 'Night Shift Café';
    }
    if (p && this.site === 'eclipse' && this.terminal) {
      const hub = toHub(this.entrance, p);
      if (this.onApron(p)) return this.berthName;
      if (hub.z < -structuralPod.side && hub.x > -structuralPod.end) return 'Arrivals gallery';
      if (hub.x < listeningDome.x + listeningDome.radius) return 'Listening dome';
      if (hub.x < -structuralPod.end) return 'Receiver passage';
      if (hub.z < structuralPod.side) return 'Structural pod';
      return hub.z < eclipseDeck.roomZ - 6 ? 'Transfer bridge' : this.terminal.name;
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
