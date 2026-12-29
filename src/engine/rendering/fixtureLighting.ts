import { Color, Matrix4, type Mesh, type Object3D, Vector3, Vector4 } from 'three';
import { enclosureInputs } from './indirectShader';
import { smoothLod } from './renderLod';

type XYZ = readonly [number, number, number];
export type LightBounds = readonly [XYZ, XYZ];
export interface ServiceRooms {
  centers: Vector4; // clinic x, service x, shared front z, shutter opening height
  size: Vector4; // floor, half width, depth, door half width
}
export interface Lamp {
  id: string;
  at: XYZ;
  paint: string;
  range: number;
  output: number;
  // A positive length follows a strip along Z. Negative values denote an XZ ring radius.
  strip?: number;
  aim?: XYZ;
  bounds?: LightBounds;
  circuit?: number; // independent safety supply below zero
}

export function circuitPower(supply: number, circuit: number) {
  if (circuit < 0) return 1;
  const threshold = 0.94 - 0.16 * circuit;
  return smoothLod(threshold - 0.095, threshold, supply);
}
const slots = 8;
const vectors = () => ({ value: Array.from({ length: slots }, () => new Vector4(0, 0, 0, 0)) });
export function fixtureInputs() {
  return {
    ...enclosureInputs(),
    uLampCount: { value: 0 },
    uSharedLampFrame: { value: false },
    uPointGroup: { value: false },
    uFieldLow: { value: new Vector3() },
    uFieldHigh: { value: new Vector3() },
    uLampFrame: { value: Array.from({ length: slots }, () => new Matrix4()) },
    uLampPosition: vectors(),
    uLampPower: vectors(),
    uLampAxis: vectors(),
    uLampMin: vectors(),
    uLampMax: vectors(),
    uLampRooms: vectors(),
    uLampSize: vectors(),
  };
}
type Inputs = ReturnType<typeof fixtureInputs>;
interface Source extends Lamp {
  key: string;
  color: Color;
  bank: FixtureBank;
  score: number;
  power: number;
  selected: boolean;
  gain: number;
}

// Groups are owned by the geometry producer. Store positions in its rigid local frame,
// so one inverse per group handles body rotation, walking cameras and origin changes.
export class FixtureBank {
  readonly lamps: Source[] = [];
  readonly inverse = new Matrix4();
  frame: Object3D | null = null;
  supply = 1;
  brightness = 1;
  rooms?: ServiceRooms;
  // Half-width, height inside the solid, rear and front in bank coordinates.
  solidDeck?: {
    bounds: Vector4;
    ceiling?: Vector4;
    // Raised circular surfaces, with centre and inscribed radius.
    discs?: readonly Vector4[];
    mesh: Mesh | null;
  };
  // Half-width, floor, back and front. A nonzero aperture describes an open vault.
  enclosure?: { bounds: Vector4; top: number; aperture: number };
  private readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  add(lamp: Lamp) {
    this.lamps.push({
      ...lamp,
      key: `${this.name}/${lamp.id}`,
      color: new Color(lamp.paint).multiplyScalar(lamp.output),
      bank: this,
      power: 0,
      score: 0,
      selected: false,
      gain: 0,
    });
  }
}

function distanceSq(p: Vector3, lamp: Lamp) {
  const [x, y, z] = lamp.at;
  const half = lamp.strip ?? 0;
  if (half < 0) return (Math.hypot(p.x - x, p.z - z) + half) ** 2 + (p.y - y) ** 2;
  return (p.x - x) ** 2 + (p.y - y) ** 2 + Math.max(0, Math.abs(p.z - z) - half) ** 2;
}
export class FixtureField {
  readonly stats = { limit: 0, active: 0, safety: 0, output: 0, changes: 0 };
  // Sample the environment before slot selection. Rotating the view, switching
  // quality or hiding spill in the inspector must not act like a power cut.
  shelter = 0;
  illumination = 0;
  private readonly banks: FixtureBank[] = [];
  private readonly local = new Vector3();
  private readonly best: Source[] = [];
  private readonly live: Source[] = [];
  private readonly uniforms: Inputs;
  private world: object | null = null;
  constructor(uniforms: Inputs) {
    this.uniforms = uniforms;
  }
  mount(bank: FixtureBank, frame: Object3D) {
    bank.frame = frame;
    this.banks.push(bank);
    return () => {
      bank.frame = null;
      const i = this.banks.indexOf(bank);
      if (i >= 0) this.banks.splice(i, 1);
      for (const source of bank.lamps) source.power = 0;
    };
  }
  clear() {
    this.shelter = this.illumination = 0;
    this.uniforms.uCover.value.setScalar(0);
    this.uniforms.uDeck.value.setScalar(0);
    this.uniforms.uCeiling.value.setScalar(0);
    this.uniforms.uDisc.value.setScalar(0);
    for (const source of this.live) source.gain = 0;
    this.live.length = this.best.length = 0;
    this.publish();
  }
  private consider(source: Source, limit: number) {
    const list = this.best;
    let i = list.length;
    while (i > 0) {
      const other = list[i - 1];
      if (
        !other ||
        other.score > source.score ||
        (other.score === source.score && other.key < source.key)
      )
        break;
      i--;
    }
    if (i >= limit) return;
    if (list.length === limit) list.pop();
    for (let j = list.length; j > i; j--) {
      const previous = list[j - 1];
      if (previous) list[j] = previous;
    }
    list[i] = source;
  }
  update(
    eye: Vector3,
    level: number,
    dt: number,
    world: object,
    disabled = false,
    cameraLayers = 1,
  ) {
    const { live, best, local } = this;
    const limit = Math.min(slots, 2 + 2 * level);
    this.stats.limit = limit;
    if (this.world !== world || disabled) {
      this.clear();
      this.world = world;
    }
    const u = this.uniforms;
    u.uCover.value.setScalar(0);
    u.uDeck.value.setScalar(0);
    u.uCeiling.value.setScalar(0);
    u.uDisc.value.setScalar(0);
    this.shelter = this.illumination = 0;
    let nearest = Infinity;
    best.length = 0;
    for (const s of live) {
      s.selected = false;
      s.power = 0;
    }
    for (const bank of this.banks) {
      const frame = bank.frame;
      const lit = bank.brightness > 0;
      if (!frame || (!bank.enclosure && !lit)) continue;
      let node: Object3D | null = frame;
      while (node?.visible) node = node.parent;
      if (node) continue;
      local.copy(eye).applyMatrix4(bank.inverse.copy(frame.matrixWorld).invert());
      const roof = bank.enclosure;
      if (roof && local.lengthSq() < nearest) {
        nearest = local.lengthSq();
        const { x, y, z } = local;
        const b = roof.bounds;
        const side = roof.aperture > 0 ? b.x - Math.hypot(x, y) : b.x - Math.abs(x);
        const end = Math.min(z - b.z, b.w - z);
        const headroom = Math.min(side, y - b.y + 1, roof.top - y);
        const depth = roof.aperture > 0 ? b.x * 0.8 : 10;
        this.shelter = smoothLod(-1, 1, headroom) * smoothLod(-2, depth, end);
        u.uCoverFrame.value.copy(bank.inverse);
        u.uCover.value.copy(roof.bounds);
        u.uOpenings.value.set(roof.top, roof.aperture, 0, 0);
        const deck = bank.solidDeck;
        const mesh = deck?.mesh;
        // A part inspection can hide the slab or draw a subset of its triangles.
        u.uDeck.value.setScalar(0);
        u.uCeiling.value.setScalar(0);
        u.uDisc.value.setScalar(0);
        if (
          deck &&
          mesh &&
          headroom > 0 &&
          end > 0 &&
          (mesh.layers.mask & cameraLayers) !== 0 &&
          mesh.geometry.drawRange.start === 0 &&
          mesh.geometry.drawRange.count === Infinity &&
          !Array.isArray(mesh.material) &&
          mesh.material.depthWrite &&
          mesh.material.colorWrite &&
          mesh.material.alphaTest === 0 &&
          !mesh.material.clippingPlanes?.length &&
          !('alphaMap' in mesh.material && mesh.material.alphaMap) &&
          !('wireframe' in mesh.material && mesh.material.wireframe) &&
          mesh.material.visible &&
          mesh.material.opacity === 1 &&
          !mesh.material.transparent
        ) {
          let parent: Object3D | null = mesh;
          while (parent?.visible) parent = parent.parent;
          if (!parent) {
            u.uDeck.value.copy(deck.bounds);
            if (deck.ceiling) u.uCeiling.value.copy(deck.ceiling);
            if (deck.discs) {
              // Select once per camera. A conservative miss only costs shading.
              let bestDistance = Infinity;
              for (const disc of deck.discs) {
                const d2 = (x - disc.x) ** 2 + (z - disc.z) ** 2;
                if (y - disc.y > 0.4 && d2 < bestDistance && d2 < 4 * disc.w ** 2) {
                  bestDistance = d2;
                  u.uDisc.value.copy(disc);
                }
              }
            }
          }
        }
        if (bank.rooms) {
          u.uSuites.value.copy(bank.rooms.centers);
          u.uSuiteSize.value.copy(bank.rooms.size);
        } else u.uSuiteSize.value.setScalar(0);
      }
      if (!lit) continue;
      for (const source of bank.lamps) {
        const d2 = distanceSq(local, source);
        // Keep lights on surfaces in front of the chase camera, including pad approaches.
        const reach = source.range * 2 + (source.strip && source.strip > 0 ? 14 : 36);
        if (d2 >= reach * reach) continue;
        const power = bank.brightness * circuitPower(bank.supply, source.circuit ?? 5);
        const fraction = d2 / (source.range * source.range);
        if (fraction < 1) {
          const incident = (source.output * power * (1 - fraction) ** 2) / (1 + 6 * fraction);
          this.illumination = Math.max(this.illumination, incident);
        }
        if (disabled) continue;
        source.power = power * (1 - smoothLod(reach * 0.43, reach, Math.sqrt(d2)));
        if (source.power <= 0) continue;
        source.score =
          (source.power * source.output * (source.gain > 0 ? 1.2 : 1)) /
          (4 + d2 + source.range * source.range * 0.08);
        this.consider(source, limit);
      }
    }
    for (const s of best) s.selected = true;
    const step = Math.min(0.1, Math.max(0, dt)) * 5;
    for (let i = live.length - 1; i >= 0; i--) {
      const s = live[i];
      if (!s) continue;
      if (!s.selected) s.gain = Math.max(0, s.gain - step);
      if (s.power <= 0 || s.gain === 0 || i >= limit) {
        s.gain = 0;
        const last = live.pop();
        if (last && i < live.length) live[i] = last;
      }
    }
    for (const s of best) {
      if (!live.includes(s)) {
        if (live.length >= limit) continue;
        live.push(s);
        this.stats.changes++;
      }
      s.gain = Math.min(1, s.gain + step);
    }
    this.publish();
  }
  private publish() {
    const u = this.uniforms;
    const previous = this.stats.active;
    const first = this.live[0];
    u.uSharedLampFrame.value = !!first;
    // The field bounds already clip the group's common receiving volume.
    // Test every live slot, including fading sources and previous banks.
    u.uPointGroup.value = !!first && !first.bank.rooms && this.live.length >= 4;
    const min = u.uFieldLow.value.setScalar(first ? Infinity : 0);
    const max = u.uFieldHigh.value.setScalar(first ? -Infinity : 0);
    this.stats.active = u.uLampCount.value = this.live.length;
    this.stats.safety = this.stats.output = 0;
    for (let i = 0; i < Math.max(previous, this.live.length); i++) {
      const s = this.live[i];
      const frame = u.uLampFrame.value[i],
        position = u.uLampPosition.value[i],
        power = u.uLampPower.value[i],
        axis = u.uLampAxis.value[i],
        lo = u.uLampMin.value[i],
        hi = u.uLampMax.value[i],
        rooms = u.uLampRooms.value[i],
        size = u.uLampSize.value[i];
      if (!frame || !position || !power || !axis || !lo || !hi || !rooms || !size) continue;
      if (!s) {
        frame.identity();
        position.set(0, 0, 0, 0);
        power.set(0, 0, 0, 0);
        axis.set(0, 0, 0, 0);
        lo.set(0, 0, 0, 0);
        hi.set(0, 0, 0, 0);
        rooms.set(0, 0, 0, 0);
        size.set(0, 0, 0, 0);
        continue;
      }
      const strength = s.gain * s.power;
      this.stats.output += strength * s.output;
      if ((s.circuit ?? 5) < 0) this.stats.safety++;
      if (s.bank !== first?.bank) u.uSharedLampFrame.value = false;
      if (
        s.strip ||
        s.bank !== first?.bank ||
        s.bounds !== first.bounds ||
        s.aim !== first.aim ||
        s.range !== first.range
      )
        u.uPointGroup.value = false;
      frame.copy(s.bank.inverse);
      const [x, y, z] = s.at;
      const span = s.strip ?? 0,
        dx = s.range - Math.min(0, span),
        dz = s.range + Math.abs(span);
      const low = s.bounds?.[0],
        high = s.bounds?.[1];
      // Tight receiver bounds reject hidden layers and distant city geometry
      // before evaluating direction, range and the two doorway intersections.
      lo.set(
        Math.max(x - dx, low?.[0] ?? -Infinity),
        Math.max(y - s.range, low?.[1] ?? -Infinity),
        Math.max(z - dz, low?.[2] ?? -Infinity),
        0,
      );
      hi.set(
        Math.min(x + dx, high?.[0] ?? Infinity),
        Math.min(y + s.range, high?.[1] ?? Infinity),
        Math.min(z + dz, high?.[2] ?? Infinity),
        0,
      );
      min.set(Math.min(min.x, lo.x), Math.min(min.y, lo.y), Math.min(min.z, lo.z));
      max.set(Math.max(max.x, hi.x), Math.max(max.y, hi.y), Math.max(max.z, hi.z));
      position.set(...s.at, 1 / (s.range * s.range));
      power.set(s.color.r * strength, s.color.g * strength, s.color.b * strength, s.range);
      const dir = s.aim;
      axis.set(dir?.[0] ?? 0, dir?.[1] ?? 0, dir?.[2] ?? 0, s.strip ?? 0);
      if (s.bank.rooms) {
        rooms.copy(s.bank.rooms.centers);
        size.copy(s.bank.rooms.size);
      } else {
        rooms.set(0, 0, 0, 0);
        size.set(0, 0, 0, 0);
      }
    }
  }
}
