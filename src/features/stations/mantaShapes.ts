import {
  BufferGeometry,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Uint8BufferAttribute,
} from 'three';
import { RimeBuilder } from './rimeBuilder';

// The upper byte selects a finish in the single opaque lounge draw.
export const plaster = 0xf5ebdf,
  stone = 0xefe3d5,
  brass = 0x1d79d5b,
  chrome = 0x1d7d4cb,
  bronze = 0x1654935,
  ebony = 0x272126,
  bulb = 0x2ffe5b6,
  strip = 0x2ffad56,
  oak = 0x3a55127,
  walnut = 0x362351f,
  red = 0x4c43e29,
  velvet = 0x47e1913,
  glass = 0x5bad8e9;

type Point = readonly [number, number, number];
type Profile = readonly (readonly [number, number])[];

export class LoungeBuilder extends RimeBuilder {
  part(name: string, key: string | number = 0) {
    this.source(`mantaLounge/${name}#${key}`);
  }
  sheet(m: number, u: number, v: number, point: (i: number, j: number) => Point) {
    const g = new BufferGeometry(),
      pos: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= u; i++) {
      for (let j = 0; j <= v; j++) {
        pos.push(...point(i, j));
        if (i && j) {
          const a = i * (v + 1) + j;
          indices.push(a - v - 2, a - 1, a, a - v - 2, a, a - v - 1);
        }
      }
    }
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return this.add(m, g);
  }

  revolve(m: number, x: number, z: number, profile: Profile, n = 40, start = 0, end = Math.PI * 2) {
    return this.sheet(m, n, profile.length - 1, (i, j) => {
      const a = start + ((end - start) * i) / n,
        [r, y] = profile[j] ?? [0, 0];
      return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
    });
  }

  // Pack scalar surface data once and retain index ranges for inspection.
  private bins = { shell: new Batch(), glass: new Batch(), deck: new Batch() };
  private collect() {
    const bins = this.bins;
    this.measure((g, kind) => {
      if (typeof kind !== 'number') throw Error('Missing Manta finish');
      const target = kind === glass ? bins.glass : kind === 0 ? bins.deck : bins.shell;
      target.append(g, kind);
    });
  }
  batches(detail: () => void) {
    this.collect();
    const bins = this.bins;
    const shellIndices = bins.shell.count;
    detail();
    this.collect();
    const shell = bins.shell.geometry();
    shell.userData.shellIndices = shellIndices;
    return {
      shell,
      glass: bins.glass.geometry(),
      deck: bins.deck.geometry(),
    };
  }
}

class Batch {
  private points: number[] = [];
  private normals: number[] = [];
  private paint: number[] = [];
  private indices: number[] = [];
  private sources: { id: string; start: number }[] = [];
  get count() {
    return this.indices.length;
  }
  append(g: BufferGeometry, paint: number) {
    const first = this.points.length / 3,
      p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    if (import.meta.env.DEV && g.userData.owner !== this.sources.at(-1)?.id)
      this.sources.push({ id: g.userData.owner, start: this.indices.length });
    for (let i = 0; i < p.count; i++) {
      this.points.push(p.getX(i), p.getY(i), p.getZ(i));
      this.normals.push(
        Math.round(n.getX(i) * 127),
        Math.round(n.getY(i) * 127),
        Math.round(n.getZ(i) * 127),
      );
      this.paint.push((paint >> 16) & 255, (paint >> 8) & 255, paint & 255, paint >> 24);
    }
    for (let i = 0; i < (g.index?.count ?? p.count); i++)
      this.indices.push(first + (g.index?.getX(i) ?? i));
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    g.setAttribute('normal', new Int8BufferAttribute(this.normals, 3, true));
    g.setAttribute('finish', new Uint8BufferAttribute(this.paint, 4));
    g.setIndex(this.indices);
    if (import.meta.env.DEV) g.userData.sources = this.sources;
    return g;
  }
}
