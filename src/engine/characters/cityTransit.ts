import { Quaternion, Vector3, type VectorLike } from '@/engine/math/linear';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import {
  transitSize as size,
  type TransitLine,
  transitLine,
  transitPose,
} from '@/engine/planetary/urbanTransit';
import type { CharacterController } from './CharacterController';
import type { Tread } from './deck';
import type { WalkingFrame, WalkingObstacle } from './walkingScenery';

const identity = new Quaternion();
const edge = size.width / 2;
const east = edge + size.platformWidth;
const end = size.depth / 2;
const aperture = size.door / 2;
const platformEnd = size.platformDepth / 2;
const rampEnd = east + size.rampLength;
const rampGrade = (size.railHeight - size.pavement) / size.rampLength;
const shutterRise = size.shutterRise;

// Keep the moving fixtures out of unrelated patches. A city patch only spans
// a few dozen metres, even while the rider crosses several hundred metres.
export function cityTransit(
  city: SettlementDefinition,
  origin: Vector3,
  inverse: Quaternion,
  obstacles: WalkingObstacle[],
  time: number,
) {
  const line = transitLine(city);
  if (
    !line ||
    origin.x < line.x - 42 ||
    origin.x > line.x + rampEnd + 42 ||
    origin.z < line.b - 54 ||
    origin.z > line.a + 54
  )
    return;
  return new CityTransit(line, origin, inverse, obstacles, time);
}

// A patch owns local collision proxies, never a passenger list or a vehicle
// clock. A newly streamed patch reconstructs the exact same car immediately.
export class CityTransit {
  private readonly local;
  private readonly up;
  private readonly surface: Tread = { x: 0, z: 0, height: 0, grade: 0, width: 1, depth: 1 };
  private readonly p = new Vector3();
  private readonly shift = new Vector3();
  private readonly car;
  private readonly parts: { center: Vector3; x: number; y: number; z: number; gate: boolean }[] =
    [];
  private readonly gates: Vector3[] = [];
  private time: number;
  readonly line: TransitLine;
  private readonly origin: Vector3;
  private readonly inverse: Quaternion;

  constructor(
    line: TransitLine,
    origin: Vector3,
    inverse: Quaternion,
    obstacles: WalkingObstacle[],
    time: number,
  ) {
    this.line = line;
    this.origin = origin;
    this.inverse = inverse;
    this.local = inverse.clone().invert();
    this.up = new Vector3(0, 1, 0).applyQuaternion(this.local);
    this.time = time;
    this.car = transitPose(line, time);
    const axis = new Vector3(1, 0, 0).applyQuaternion(inverse);
    axis.y = 0;
    axis.normalize();
    // Lateral coordinates are relative to the centreline. Fixed z values
    // are in city metres, moving z values relative to the cabin centre.
    function fixture(x: number, y: number, z: number, w: number, h: number, d: number) {
      const center = new Vector3(line.x + x, y, z).sub(origin).applyQuaternion(inverse);
      obstacles.push({
        id: `transit/${obstacles.length}`,
        center,
        half: new Vector3(w / 2, h / 2, d / 2),
        axis,
      });
      return center;
    }
    const mobile = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      gate = false,
    ) => {
      this.parts.push({ center: fixture(x, y, z, w, h, d), x, y, z, gate });
    };
    mobile(-edge, 1.5, 0, 0.14, 3, size.depth);
    mobile(-edge + size.benchDepth / 2, 0.39, 0, size.benchDepth, 0.78, size.benchLength);
    mobile(0, size.height, 0, size.width, 0.2, size.depth);
    for (const s of [-1, 1]) {
      mobile(0, 1.5, s * end, size.width, 3, 0.14);
      mobile(edge, 1.5, (s * (end + aperture)) / 2, 0.14, 3, end - aperture);
    }
    mobile(edge, 1.5, 0, 0.14, 3, size.door, true);
    const { a, b, y, ramp } = line;
    for (const [index, z] of [a, b].entries()) {
      // The next walking patch rebuilds distant landing fixtures. Avoid
      // testing the other station's ramp rails against every paw and camera.
      if (Math.abs(origin.z - z) > 42 + platformEnd) continue;
      this.gates[index] = fixture(edge, y + 1.5, z, 0.14, 3, size.door);
      for (const s of [-1, 1]) {
        fixture(
          edge,
          y + 0.65,
          z + (s * (platformEnd + aperture)) / 2,
          0.16,
          1.3,
          platformEnd - aperture,
        );
        if (!ramp) continue;
        fixture((east + edge) / 2, y + 0.65, z + s * platformEnd, size.platformWidth, 1.3, 0.16);
        fixture(
          east,
          y + 0.65,
          z + (s * (platformEnd + size.rampWidth / 2)) / 2,
          0.16,
          1.3,
          platformEnd - size.rampWidth / 2,
        );
        // Keep the entire plinth inaccessible from below. Rail segments
        // follow the grade rather than forming an invisible 10 m wall.
        for (let i = 0; i < 12; i++) {
          const length = size.rampLength / 12;
          const h = y + 1.3 - i * length * rampGrade;
          fixture(east + (i + 0.5) * length, h / 2, z + (s * size.rampWidth) / 2, length, h, 0.16);
        }
      }
      if (ramp)
        fixture(
          (east + edge) / 2,
          (y - 0.2) / 2,
          z,
          size.platformWidth,
          y - 0.2,
          size.platformDepth,
        );
    }
    if (ramp) {
      // Only register nearby columns underneath the elevated span.
      const span = a - b + 12;
      const count = Math.ceil(span / 24);
      for (let i = 0; i < count; i++) {
        const z = b - 6 + ((i + 0.5) * span) / count;
        if (Math.abs(origin.z - z) <= 42) fixture(0, (y - 1) / 2, z, 2.848, y - 1, 2.848);
      }
    }
    if (line.site === 'rime') {
      // Continuous fence except at the two east-side landing gates.
      // Clip long fence runs to the tangent patch. Otherwise a 414 m box
      // tilted into a walking frame could float a metre above the curb.
      for (const side of [-1, 1]) {
        const inset = side < 0 ? -6 : platformEnd;
        const low = Math.max(b + inset, origin.z - 42);
        const high = Math.min(a - inset, origin.z + 42);
        if (high > low) fixture(side * edge, y + 0.65, (low + high) / 2, 0.16, 1.3, high - low);
      }
      for (const z of [a + 6, b - 6]) fixture(0, y + 0.65, z, size.width, 1.3, 0.16);
    }
    this.sync(time);
  }

  sync(time: number) {
    this.time = time;
    const c = transitPose(this.line, time, this.car);
    for (const part of this.parts) {
      part.center
        .set(c.x + part.x, c.y + part.y + (part.gate ? shutterRise * c.open : 0), c.z + part.z)
        .sub(this.origin)
        .applyQuaternion(this.inverse);
    }
    for (let i = 0; i < this.gates.length; i++) {
      this.gates[i]
        ?.set(
          c.x + edge,
          c.y + 1.5 + (c.stop === i ? shutterRise * c.open : 0),
          i === 0 ? this.line.a : this.line.b,
        )
        .sub(this.origin)
        .applyQuaternion(this.inverse);
    }
  }

  sample(x: number, z: number, referenceY?: number) {
    // Intersect a walking-frame vertical with the city plane, then the
    // incline if needed. This also supports a ferry over otherwise wet cells.
    const ref = referenceY ?? 0;
    const point = this.p.set(x, ref, z).applyQuaternion(this.local).add(this.origin);
    const { line, up } = this;
    let rise = (line.y - point.y) / up.y;
    const lateral = point.x - line.x + up.x * rise;
    const along = point.z + up.z * rise;
    if (lateral < -edge || lateral > rampEnd + 0.5) return;
    const stop = Math.min(Math.abs(along - line.a), Math.abs(along - line.b));
    const onCar = lateral <= edge && Math.abs(along - this.car.z) <= end;
    const onPlatform = lateral >= edge && lateral <= east && stop <= platformEnd;
    if (!onCar && !onPlatform) {
      if (!line.ramp || lateral < east - 0.1 || stop >= size.rampWidth / 2) return;
      rise = (line.y - point.y - rampGrade * (point.x - line.x - east)) / (up.y + rampGrade * up.x);
      const run = point.x - line.x + up.x * rise - east;
      if (run < 0 || run > size.rampLength) return;
    }
    if (referenceY !== undefined && Math.abs(rise) > 0.28) return;
    this.surface.x = x;
    this.surface.z = z;
    this.surface.height = ref + rise;
    return this.surface;
  }

  aboard(p: VectorLike) {
    const c = this.car;
    const q = this.p.copy(p).applyQuaternion(this.local).add(this.origin);
    return (
      Math.abs(q.x - c.x) < edge &&
      Math.abs(q.z - c.z) < end &&
      q.y >= c.y - 0.15 &&
      q.y < c.y + size.height
    );
  }

  carry(walker: CharacterController, time: number) {
    const { position, airborneHeight } = walker.pose;
    const aboard = this.aboard(position);
    const lateral = this.p.x - this.line.x - edge;
    const z = this.p.z;
    const level = Math.abs(this.p.y - airborneHeight - this.line.y) < 0.2;
    const previous = this.car.z;
    const previousStop = this.car.stop;
    const previousOpen = this.car.open;
    this.sync(time);
    const dz = aboard ? this.car.z - previous : 0;
    // The closing gate clears a straddling pilot to the side containing
    // its centre, before the shutter reaches even a jumping pilot's head.
    let dx = 0;
    if (
      level &&
      previousStop !== null &&
      previousOpen > 0 &&
      Math.abs(z - previous) < aperture + 0.1
    ) {
      const now = this.car.stop === previousStop ? this.car.open : 0;
      if (now < previousOpen) {
        const clearance = 0.74 * Math.min(1, (1 - now) * 2);
        if (Math.abs(lateral) < clearance) dx = (aboard ? -clearance : clearance) - lateral;
      }
    }
    if (dx || dz) walker.reframe(identity, this.shift.set(dx, 0, dz).applyQuaternion(this.inverse));
  }

  status(p: VectorLike) {
    const aboard = this.aboard(p);
    const { x, z, y } = this.p;
    const { name, a, b } = this.line;
    const first = Math.abs(z - a) < Math.abs(z - b);
    if (
      !aboard &&
      (x < this.line.x + edge ||
        x > this.line.x + east ||
        Math.abs(y - this.line.y) > 1.8 ||
        Math.abs(z - (first ? a : b)) > platformEnd)
    )
      return;
    if (aboard) return this.car.open === 1 ? `${name} · Walk off to exit` : name;
    if (this.car.stop === (first ? 0 : 1) && this.car.open === 1)
      return `${name} · Walk on to board`;
    const period = this.line.period;
    const phase = this.time - (first ? 0 : period / 2);
    const wait = 1 - phase + Math.ceil((phase - 1) / period) * period;
    return `${name} · ${Math.ceil(wait)} s`;
  }

  // The old clock is not restored from the fleet. Save the nearest safe
  // platform instead of an ungrounded position over water or the guideway.
  safeFrame(p: VectorLike, frame: WalkingFrame) {
    const aboard = this.aboard(p);
    const { x, y, z } = this.p;
    const { a, b } = this.line;
    const stop = Math.abs(z - a) < Math.abs(z - b) ? a : b;
    const sill =
      Math.abs(x - this.line.x - edge) < 0.84 &&
      Math.abs(z - stop) < aperture + 0.2 &&
      Math.abs(y - this.line.y) < 2;
    if (!aboard && !sill) return;
    const up = new Vector3(this.line.x + (edge + east) / 2, this.line.y, stop)
      .sub(this.origin)
      .applyQuaternion(this.inverse)
      .applyQuaternion(frame.rotation)
      .add(frame.center)
      .normalize();
    return new Quaternion()
      .setFromUnitVectors(frame.up, up)
      .multiply(frame.rotation)
      .normalize()
      .toArray();
  }
}
