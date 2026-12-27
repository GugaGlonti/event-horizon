import { hasMarina, inMarina } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { urbanWater } from '@/engine/planetary/urbanWater';
import { havenCity } from '@/engine/stations/haven';

// Planimetric union at fixed cost. The highest priority visible use owns a
// sample once, even where an upper storey, a bridge and a path coincide.
// Empty lots, gaps and open ocean have no code. A second, independent grid
// measures grading, including any shoulders beyond these footprints.
const priority = { other: 1, vegetation: 2, water: 3, streets: 4, buildings: 5 };
export type LandUse = keyof typeof priority;
const resolution = 768;

export class SurveyArea {
  private cells = new Uint8Array(resolution * resolution);
  readonly cellSize: number;
  constructor(radius: number) {
    this.cellSize = (2 * radius) / resolution;
  }

  // Scan-convert only the bounding rectangle of each footprint. A clipped
  // half-open upper edge avoids double coverage on shared parcel boundaries.
  plot(use: LandUse, x: number, z: number, width: number, depth: number, yaw = 0, circle = false) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      dx = width / 2,
      dz = depth / 2;
    const rx = circle ? dx : Math.abs(c) * dx + Math.abs(s) * dz;
    const rz = circle ? dz : Math.abs(s) * dx + Math.abs(c) * dz;
    const index = (v: number) =>
      Math.max(0, Math.min(resolution, Math.ceil(v / this.cellSize + resolution / 2 - 0.5)));
    const lo = index(x - rx),
      hi = index(x + rx),
      north = index(z - rz),
      south = index(z + rz);
    const paint = priority[use];
    for (let i = north; i < south; i++) {
      const v = (i + 0.5 - resolution / 2) * this.cellSize - z;
      for (let j = lo; j < hi; j++) {
        const u = (j + 0.5 - resolution / 2) * this.cellSize - x;
        if (
          circle
            ? u * u + v * v > dx * dx
            : Math.abs(c * u - s * v) > dx || Math.abs(s * u + c * v) > dz
        )
          continue;
        const k = i * resolution + j;
        if ((this.cells[k] ?? 0) < paint) this.cells[k] = paint;
      }
    }
  }

  // Use the exact same wet test as the walking and flight queries. The
  // open sea isn't part of the footprint, only managed basins and canals.
  water(city: SettlementDefinition) {
    const basin = hasMarina(city);
    if (!basin && city.id !== havenCity) return;
    const contains = basin ? inMarina : urbanWater;
    const half = resolution / 2;
    const start = basin ? half : 0,
      end = basin ? half : resolution;
    for (let i = start; i < resolution; i++) {
      const z = (i + 0.5 - half) * this.cellSize;
      for (let j = 0; j < end; j++) {
        const k = i * resolution + j;
        if (
          (this.cells[k] ?? 0) < priority.water &&
          contains(city, (j + 0.5 - half) * this.cellSize, z)
        )
          this.cells[k] = priority.water;
      }
    }
  }

  result() {
    const totals = new Uint32Array(6);
    for (const category of this.cells) totals[category] = (totals[category] ?? 0) + 1;
    const m2 = (use: LandUse) => (totals[priority[use]] ?? 0) * this.cellSize ** 2;
    const buildings = m2('buildings'),
      streets = m2('streets'),
      vegetation = m2('vegetation'),
      water = m2('water'),
      other = m2('other');
    return {
      buildings,
      streets,
      vegetation,
      water,
      other,
      actual: buildings + streets + vegetation + water + other,
      cellSize: this.cellSize,
    };
  }
}
