import {
  BodySweep,
  CharacterController,
  dogs,
  neutralWalk,
  type WalkingInput,
} from '@/engine/characters/CharacterController';
import { type Deck, type Tread, treadHeight } from '@/engine/characters/deck';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { ElevatorController, elevatorDoorClear } from './elevator';
import { localX, localZ, orientedBox, place, rotate } from './structureFrame';
import {
  type Assembly,
  type Drive,
  type Piece,
  type Point,
  seamBoxes,
  tread,
} from './structureKit';
import { stationServices } from './structureServices';

// Select the support closest to the feet, never a deck overhead or a drop to a lower level.
interface Surface extends Tread {
  turn?: number;
}
export function levelSupport(
  floors: readonly Surface[],
  x: number,
  z: number,
  feet: number,
  tangent?: Tread,
) {
  let nearest: Surface | undefined;
  let gap = 0.35;
  for (const t of floors) {
    const dx = x - t.x,
      dz = z - t.z;
    const u = t.turn ? localX(dx, dz, t.turn) : dx,
      v = t.turn ? localZ(dx, dz, t.turn) : dz;
    if (Math.abs(u) > t.width / 2 + 1e-7 || Math.abs(v) > t.depth / 2 + 1e-7) continue;
    const d = Math.abs(treadHeight(t, t.z + v) - feet);
    if (d < gap) {
      nearest = t;
      gap = d;
    }
  }
  // CharacterController samples one paw at a time. Return the tangent through that paw.
  if (nearest?.turn && nearest.grade && tangent) {
    tangent.height =
      nearest.height - nearest.grade * localZ(x - nearest.x, z - nearest.z, nearest.turn);
    tangent.z = z;
    tangent.x = x;
    tangent.grade = nearest.grade;
    return tangent;
  }
  return nearest;
}

interface Actuator {
  turn: number;
  source: Drive;
  origin: Point;
  key: string;
  mutex: string | undefined;
  chamber?: { kPa: number };
  progress: number;
  target: boolean;
  moving: { box: { center: Vector3; half: Box['half'] }; start: Point; delta: Point }[];
  platform?: Surface;
  elevator?: ElevatorController;
  gates?: { index: number; center: Vector3; start: Point; delta: Point; half: Box['half'] }[];
  slab?: Box & { center: Vector3; half: Box['half'] };
}
const identity = new Quaternion();
const body = dogs['crew-pilot'];

export function structureWalk(assembly: Assembly, start = 0, externalFeet?: () => number) {
  const services = stationServices(assembly);
  const floors: Surface[] = [],
    obstacles: Box[] = assembly.seams.flatMap(seamBoxes);
  const drives: Actuator[] = [];
  const bindings = new Map<Piece, Actuator>();
  const cameraOnly: Box[] = [];
  for (const room of assembly.sections) {
    const { plan, turn = 0 } = room;
    const key = room.key ?? plan.id;
    for (const f of plan.floor) {
      const [x, height, z] = place([f.x, f.height, f.z], room);
      floors.push({ ...f, x, height, z, turn });
    }
    for (const b of plan.obstacles) obstacles.push(orientedBox(b, room));
    const local = new Map<string, Actuator>();
    const chambers = new Map<string, { kPa: number }>();
    for (const source of plan.drives) {
      const origin = place(source.at, room);
      const drive: Actuator = {
        source,
        turn,
        key: `${key}/${source.id}`,
        origin,
        mutex: source.interlock ? `${key}/${source.interlock}` : undefined,
        progress: 0,
        target: false,
        moving: [],
      };
      if (source.platform) {
        drive.elevator = new ElevatorController(source.platform, source.seconds, (t) => {
          change(drive, t);
          return drive.progress === t;
        });
      }
      if (source.interlock && source.pressureKPa !== undefined) {
        drive.chamber = chambers.get(source.interlock) ?? { kPa: source.pressureKPa };
        chambers.set(source.interlock, drive.chamber);
      }
      const carrier = source.platform ?? source.tram;
      if (carrier) {
        const { width, depth } = carrier;
        drive.platform = { ...tread(...origin, width, depth), turn };
        drive.slab = {
          center: new Vector3(origin[0], origin[1] - 0.09, origin[2]),
          axis: { x: Math.cos(turn), z: -Math.sin(turn) },
          half: new Vector3(width / 2, 0.09, depth / 2),
        };
        cameraOnly.push(drive.slab);
      }
      local.set(source.id, drive);
      drives.push(drive);
    }
    for (const piece of plan.pieces) {
      const drive = piece.drive ? local.get(piece.drive) : undefined;
      if (drive) bindings.set(piece, drive);
      if (!piece.solid) continue;
      const [x, h, d] = piece.at;
      const [ox, oy, oz] = piece.solidOffset ?? [0, 0, 0];
      const at = place([x + ox, h + oy, d + oz], room);
      const solid = {
        center: new Vector3(...at),
        axis: { x: Math.cos(turn), z: -Math.sin(turn) },
        half: new Vector3(...piece.solid).multiplyScalar(0.5),
      };
      obstacles.push(solid);
      if (drive && piece.travel) {
        if (piece.landing !== undefined && drive.elevator) {
          // A cleared leaf is hidden inside its pocket. Park the barrier in
          // the header so a wide split door cannot block the aisle beside it.
          const delta: Point = [0, piece.solid[1], 0];
          drive.gates ??= [];
          drive.gates.push({
            index: piece.landing,
            center: solid.center,
            start: at,
            delta,
            half: solid.half,
          });
          const t = Number(elevatorDoorClear(drive.elevator.opening(piece.landing)));
          solid.center.set(at[0] + delta[0] * t, at[1] + delta[1] * t, at[2] + delta[2] * t);
        } else drive.moving.push({ box: solid, start: at, delta: rotate(piece.travel, turn) });
      }
    }
  }
  const moving = drives.flatMap((d) => (d.platform ? [d.platform] : []));
  const all = [...floors, ...moving];
  const section = assembly.sections[start];
  if (!section) throw new RangeError('Invalid starting section');
  const [x, h, z] = section.plan.spawn;
  let feet = h + section.y;
  const tangent = tread(0, 0, 0, 1, 1);
  const deck: Deck = {
    id: 'structure-lab',
    floor: all,
    obstacles,
    sample: (x, z) => levelSupport(all, x, z, externalFeet?.() ?? feet, tangent),
  };
  // DeckCamera snapshots sloped treads. Keep moving slabs as live boxes instead.
  const flat = floors.filter((f) => !f.turn);
  for (const f of floors)
    if (f.turn) {
      const n = f.grade ? Math.ceil(f.depth / 0.25) : 1;
      for (let i = 0; i < n; i++) {
        const dz = f.depth * ((i + 0.5) / n - 0.5);
        const [dx, , z] = rotate([0, 0, dz], f.turn);
        cameraOnly.push({
          center: { x: f.x + dx, y: f.height - f.grade * dz - 0.09, z: f.z + z },
          half: {
            x: f.width / 2,
            y: 0.09 + (Math.abs(f.grade) * f.depth) / (2 * n),
            z: f.depth / (2 * n),
          },
          axis: { x: Math.cos(f.turn), z: -Math.sin(f.turn) },
        });
      }
    }
  const cameraDeck: Deck = { id: deck.id, floor: flat, obstacles: [...obstacles, ...cameraOnly] };
  const [sx, , sz] = place([x, h, z], section);
  const yaw = (section.turn ?? 0) + (section.plan.spawnYaw ?? 0);
  const pilot = new CharacterController(deck, body, sx, sz, yaw);
  pilot.pose.orbit = pilot.previous.orbit = yaw;
  const p = pilot.pose.position;
  const offset = new Vector3();
  const sweep = new BodySweep();
  const obstacle: Box[] = [];
  function distance(d: Actuator) {
    const [x, y, z] = d.origin;
    if (d.source.tram)
      return Math.hypot(
        p.y - y,
        localX(p.x - x, p.z - z, d.turn),
        Math.min(
          Math.abs(localZ(p.x - x, p.z - z, d.turn)),
          Math.abs(localZ(p.x - x, p.z - z, d.turn) - d.source.tram.dz),
        ),
      );
    if (d.elevator && d.platform) {
      const { width, depth, rise } = d.elevator.platform;
      const radius = Math.hypot(p.x - x, p.z - z);
      if (radius > d.source.range) return Infinity;
      if (aboard(d.platform) && Math.abs(feet - d.platform.height) < 0.025) return radius;

      // A landing switch is reachable only from its own doorway. Use closed
      // leaf positions so the call zone stays fixed as the doors retract.
      const spacing = rise / d.elevator.last;
      const level = Math.round((feet - y) / spacing);
      if (level < 0 || level > d.elevator.last || Math.abs(feet - y - level * spacing) > 0.025)
        return Infinity;
      const u = localX(p.x - x, p.z - z, d.turn);
      const v = localZ(p.x - x, p.z - z, d.turn);
      if (!d.gates) {
        // Open platforms have opposite approaches at their two stops.
        return Math.abs(u) <= width / 2 && (level ? -v : v) >= depth / 2 - 0.22 ? radius : Infinity;
      }
      for (const { index, start, half } of d.gates) {
        if (index !== level) continue;
        const gx = localX(start[0] - x, start[2] - z, d.turn);
        const gz = localZ(start[0] - x, start[2] - z, d.turn);
        if (half.x < half.z) {
          if (Math.sign(gx) * u >= width / 2 - 0.22 && Math.abs(v - gz) <= half.z) return radius;
        } else if (Math.sign(gz) * v >= depth / 2 - 0.22 && Math.abs(u - gx) <= half.x)
          return radius;
      }
      return Infinity;
    }
    return Math.hypot(p.x - x, p.z - z, p.y - y);
  }
  function nearby() {
    let nearest: Actuator | undefined,
      best = Infinity;
    for (const d of drives) {
      if (d.source.kind === 'auto') continue;
      const gap = distance(d);
      if (gap <= d.source.range && gap < best) {
        best = gap;
        nearest = d;
      }
    }
    return nearest;
  }
  function setPosition(d: Actuator, t: number) {
    for (const { box, start, delta } of d.moving) {
      box.center.x = start[0] + delta[0] * t;
      box.center.y = start[1] + delta[1] * t;
      box.center.z = start[2] + delta[2] * t;
    }
    if (d.platform && d.slab && d.source.tram) {
      d.slab.center.x = d.platform.x = d.origin[0] + Math.sin(d.turn) * d.source.tram.dz * t;
      d.platform.z = d.origin[2] + Math.cos(d.turn) * d.source.tram.dz * t;
      d.slab.center.z = d.platform.z;
    }
    if (d.platform && d.slab && d.source.platform) {
      d.platform.height = d.origin[1] + d.source.platform.rise * t;
      d.slab.center.y = d.platform.height - 0.09;
    }
  }
  let riding: Actuator | undefined;
  const resting = { ...neutralWalk };
  // The footprint matches the four paw probes used by CharacterController.
  function aboard(platform: Surface) {
    const c = Math.abs(Math.cos(pilot.pose.yaw - (platform.turn ?? 0))),
      s = Math.abs(Math.sin(pilot.pose.yaw - (platform.turn ?? 0)));
    return (
      Math.abs(localX(p.x - platform.x, p.z - platform.z, platform.turn)) + 0.09 * c + 0.22 * s <=
        platform.width / 2 + 1e-7 &&
      Math.abs(localZ(p.x - platform.x, p.z - platform.z, platform.turn)) + 0.09 * s + 0.22 * c <=
        platform.depth / 2 + 1e-7
    );
  }
  function change(d: Actuator, next: number) {
    const platform = d.platform;
    const margin = d.source.tram ? 0.08 : 0.28;
    const above =
      platform &&
      Math.abs(localX(p.x - platform.x, p.z - platform.z, platform.turn)) <
        platform.width / 2 + margin &&
      Math.abs(localZ(p.x - platform.x, p.z - platform.z, platform.turn)) <
        platform.depth / 2 + margin;
    const rider = above && Math.abs(platform.height - feet) < 0.025;
    // Do not move a partial footprint across the sill or descend onto the pilot.
    if (rider && (!pilot.grounded || !aboard(platform))) return;
    const dy = (d.source.platform?.rise ?? 0) * (next - d.progress);
    const dz = (d.source.tram?.dz ?? 0) * (next - d.progress);
    const tx = dz * Math.sin(d.turn),
      tz = dz * Math.cos(d.turn);
    if (
      dz &&
      rider &&
      sweep.sweep(
        body,
        obstacles,
        pilot.pose,
        p.x + tx,
        p.y,
        p.z + tz,
        pilot.pose.yaw,
        pilot.pose.incline,
      )
    )
      return;
    if (
      dz &&
      platform &&
      !rider &&
      Math.abs(feet - platform.height) < 0.3 &&
      Math.abs(localX(p.x - platform.x, p.z - platform.z, platform.turn)) <
        platform.width / 2 + 0.24 &&
      Math.abs(localZ(p.x - platform.x, p.z - platform.z, platform.turn) - dz) <
        platform.depth / 2 + 0.08
    )
      return;
    if (above && !rider && platform.height > p.y && platform.height + dy < p.y + body.height + 0.22)
      return;
    for (const { box, start, delta } of d.moving) {
      const { center: c, half: a } = box;
      const x = start[0] + delta[0] * next,
        y = start[1] + delta[1] * next,
        z = start[2] + delta[2] * next;
      // Sweep the pilot by the opposite displacement in the current box frame.
      // A retracting leaf may slide alongside a pilot waiting flush with the door.
      if (
        rider &&
        dz &&
        Math.abs(localZ(delta[0], delta[2], d.turn) - (d.source.tram?.dz ?? 0)) < 1e-6
      )
        continue;
      obstacle[0] = box;
      if (
        sweep.sweep(
          body,
          obstacle,
          pilot.pose,
          p.x + c.x - x,
          p.y + c.y - y,
          p.z + c.z - z,
          pilot.pose.yaw,
          pilot.pose.incline,
        )
      )
        return;
      // Leave space to turn around while a door is closing.
      if (
        next < d.progress &&
        p.y < y + a.y &&
        p.y + body.height > y - a.y &&
        Math.abs(p.x - x) < a.x + 0.64 &&
        Math.abs(p.z - z) < a.z + 0.64 &&
        Math.abs(p.x - x) <= Math.abs(p.x - c.x) &&
        Math.abs(p.z - z) <= Math.abs(p.z - c.z) &&
        Math.abs(p.y + 0.42 - y) <= Math.abs(p.y + 0.42 - c.y)
      )
        return;
    }
    setPosition(d, next);
    if (rider && !pilot.reframe(identity, offset.set(tx, dy, tz))) {
      setPosition(d, d.progress);
      return;
    }
    if (rider) feet += dy;
    if (dz && rider) riding = next > 0 && next < 1 ? d : undefined;
    d.progress = next;
  }
  function updateElevator(d: Actuator, elevator: ElevatorController, dt: number) {
    let blocked = false;
    if (d.gates) {
      for (const { index, start, half } of d.gates) {
        if (index !== elevator.floor || Math.abs(feet - start[1]) > half.y + 0.1) continue;
        const dx = p.x - start[0],
          dz = p.z - start[2];
        if (
          Math.abs(localX(dx, dz, d.turn)) < half.x + 0.72 &&
          Math.abs(localZ(dx, dz, d.turn)) < half.z + 0.72
        )
          blocked = true;
      }
    }
    elevator.step(dt, blocked, d.progress, d.target);
    if (d.gates) {
      for (const { index, center, start, delta } of d.gates) {
        const t = Number(elevatorDoorClear(elevator.opening(index)));
        center.set(start[0] + delta[0] * t, start[1] + delta[1] * t, start[2] + delta[2] * t);
      }
    }
  }
  function step(input: WalkingInput, dt: number, use = false, floor?: number) {
    services.tick(dt);
    const selected =
      (use || floor !== undefined) && !riding && pilot.grounded ? nearby() : undefined;
    const fixture =
      use && pilot.grounded && !riding
        ? services.near(p, selected ? distance(selected) : Infinity)
        : undefined;
    const engaged = services.active;
    if (engaged && use) services.leave();
    else if (!engaged && fixture) services.activate(fixture);
    const active = engaged || fixture ? undefined : selected;
    for (const d of drives) {
      const { kind, range } = d.source;
      if (kind === 'switch' && d.source.needs?.some((u) => !services.powered(u))) d.target = false;
      if (kind === 'auto') d.target = distance(d) < range;
      else if (active === d) {
        if (d.elevator && d.platform && d.source.platform?.doorSeconds) {
          const lift = d.elevator;
          const inside = aboard(d.platform) && Math.abs(feet - d.platform.height) < 0.025;
          const here = Math.round(((feet - d.origin[1]) * lift.last) / d.source.platform.rise);
          if (inside) lift.request(floor ?? lift.next);
          else if (use) lift.request(here);
          continue;
        }
        if (!use) continue;
        const missing = d.source.needs?.find((u) => !services.powered(u));
        if (missing) {
          services.say(`${missing} offline`);
          continue;
        }
        if (d.source.tram && d.platform) {
          if (d.progress > 0 && d.progress < 1) continue;
          const here =
            Math.abs(localZ(p.x - d.platform.x, p.z - d.platform.z, d.turn)) <= d.source.range;
          if (here && !aboard(d.platform)) {
            services.say('Board the tram');
            continue;
          }
        }
        d.target = !d.target;
        if (d.target && d.mutex)
          for (const peer of drives) if (peer !== d && peer.mutex === d.mutex) peer.target = false;
      }
    }
    for (const d of drives) {
      const { seconds } = d.source;
      if (
        d.target &&
        d.mutex &&
        drives.some((peer) => peer !== d && peer.mutex === d.mutex && peer.progress > 0)
      )
        continue;
      // Equalize only between fully seated leaves. Both adjacent compartments
      // remain pressurized. This fixture has no link to flight atmosphere.
      if (d.target && d.chamber && d.source.pressureKPa !== undefined && d.progress === 0) {
        const difference = d.source.pressureKPa - d.chamber.kPa;
        if (Math.abs(difference) > 4 * dt) {
          d.chamber.kPa += Math.sign(difference) * 4 * dt;
          continue;
        }
        d.chamber.kPa = d.source.pressureKPa;
      }
      if (d.elevator) {
        updateElevator(d, d.elevator, dt);
        continue;
      }
      const next = d.target
        ? Math.min(1, d.progress + dt / seconds)
        : Math.max(0, d.progress - dt / seconds);
      if (next !== d.progress) change(d, next);
    }
    if (riding || services.active) {
      resting.pitch = input.pitch;
      resting.orbit = input.orbit;
      resting.recenter = input.recenter;
      pilot.step(resting, dt);
    } else {
      pilot.step(input, dt);
      if (pilot.grounded && services.powered('power'))
        for (const belt of services.belts) {
          const [x, y, z] = belt.at;
          if (
            Math.abs(localX(x - p.x, z - p.z, belt.turn)) > belt.width / 2 ||
            Math.abs(y - p.y) > 0.04 ||
            Math.abs(localZ(x - p.x, z - p.z, belt.turn)) > belt.depth / 2
          )
            continue;
          const dz = -belt.speed * dt * Math.cos(belt.turn),
            dx = -belt.speed * dt * Math.sin(belt.turn);
          if (
            !sweep.sweep(
              body,
              obstacles,
              pilot.pose,
              p.x + dx,
              p.y,
              p.z + dz,
              pilot.pose.yaw,
              pilot.pose.incline,
            )
          )
            pilot.reframe(identity, offset.set(dx, 0, dz));
          break;
        }
    }
    feet = p.y - pilot.pose.airborneHeight;
  }
  return {
    pilot,
    deck,
    cameraDeck,
    drives,
    bindings,
    step,
    nearby,
    services,
    get riding() {
      return riding;
    },
    elevatorPrompt() {
      const d = nearby();
      if (!d?.elevator || !d.platform || !d.source.platform?.doorSeconds) return '';
      const lift = d.elevator;
      const aboardCar = aboard(d.platform) && Math.abs(feet - d.platform.height) < 0.025;
      const level = `Floor ${lift.floor + 1}`;
      if (lift.held) return 'Clear the doorway';
      if (lift.target !== lift.floor) {
        const direction = lift.target > lift.floor ? '↑' : '↓';
        const motion = lift.door ? 'Closing' : direction;
        return `${motion} · Floor ${lift.target + 1}`;
      }
      if (lift.door < 1) return `${level} · Opening`;
      if (lift.platform.dwell) return `${level} · Automatic → ${lift.next + 1}`;
      if (aboardCar) return `${level} · E → ${lift.next + 1} · 1–${lift.last + 1} Choose floor`;
      return Math.abs(feet - d.platform.height) < 0.025
        ? `${level} · Step inside`
        : 'E · Call elevator';
    },
    fixture() {
      const d = nearby();
      return services.near(p, d ? distance(d) : Infinity);
    },
  };
}
export type StructureRun = ReturnType<typeof structureWalk>;
