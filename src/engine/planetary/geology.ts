import type { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceNoise as noise, range } from './surfaceNoise';

export function ridgeRange(x: number, y: number, z: number, seed: number, warp: number) {
  const wx = x + warp * 3;
  const wz = z - warp * 2;
  const primary = 1 - Math.abs(2 * noise(wx, y, wz, seed + 107) - 1);
  const tributary = 1 - Math.abs(2 * noise(wx * 2.8, y * 2.3, wz * 3.1, seed + 177) - 1);
  return primary ** 3 * (0.55 + 0.45 * tributary ** 2);
}

/** Seeded impact basins, with smooth cell-edge falloff and irregular debris around the rims. */
export function impactRelief(x: number, y: number, z: number, seed: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const cx = x - i - 0.5,
    cy = y - j - 0.5,
    cz = z - k - 0.5;
  const shape = noise(i, j, k, seed + 383);
  const radius = 0.19 + shape * 0.23;
  const distance = Math.hypot(cx, cy, cz) / radius;
  if (distance > 1.16) return 0;
  const floor = 1 - range(0.25, 0.94, distance);
  const rim = range(0.62, 0.94, distance) * (1 - range(0.94, 1.16, distance));
  return rim * (0.07 + shape * 0.09) - floor * (0.1 + shape * 0.085);
}

export function surveyRegionHeight(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  height: number,
  localRelief: number,
) {
  const latitude = Math.asin(Math.max(-1, Math.min(1, direction.y)));
  const longitude = Math.atan2(direction.z, direction.x);
  const east = (longitude - 2.25) * body.radius;
  const north = (latitude - 0.02) * body.radius;
  const distance = Math.hypot(east, north);
  if (distance >= 32000) return height;
  const seed = body.terrain?.seed ?? 1;
  const spur = noise(east / 1450, north / 1100, 0, seed + 79);
  const ravine = Math.abs(noise(east / 1920 + spur * 0.55, north / 970, 0, seed + 201) - 0.5);
  const crest = east + 5500 + north * 0.13 + 490 * Math.sin(north / 1320);
  const trunk = Math.exp(-((crest / 2050) ** 2) - (north / 13200) ** 4);
  const peaks = 0.72 + 0.28 * Math.cos((north - 720) / 710) ** 2;
  const shoulders = Math.exp(-(((crest + 1050 + Math.sin(north / 840) * 780) / 3600) ** 2));
  const spurRidge = east + 9350 - north * 0.21 + 650 * Math.sin(north / 1100);
  const westernSpurs = Math.exp(-((spurRidge / 1260) ** 2) - ((north - 2400) / 8900) ** 4);
  const foothills = Math.exp(-(((crest - 2950) / 2600) ** 2) - ((north - 8100) / 8200) ** 4);
  const crestRock = noise(east / 244 + spur, north / 312, 0, seed + 563) - 0.5;
  const rockWall =
    1 - range(0.045, 0.31, Math.abs(noise(east / 490, north / 550, 0, seed + 571) - 0.5));
  const stone =
    trunk * (peaks * 827 + crestRock * 165 + rockWall * 48) +
    shoulders * (47 + spur * 207) +
    westernSpurs * (230 + spur * 575) +
    foothills * (90 + 390 * spur);
  // Alternate a high abrupt face with long corries inside the authored ridge envelope.
  const escarpment =
    range(-570, -390, crest + 260 * Math.sin(north / 950)) *
    (1 - range(960, 1840, crest)) *
    Math.exp(-((north / 8000) ** 4));
  const cirque = Math.exp(-((crest / 970) ** 2) - ((north - 4150) / 1230) ** 2);
  const eastCorries =
    Math.exp(
      -(((crest - 2380 - 480 * Math.sin(north / 1300)) / 1230) ** 2) - ((north - 4900) / 6400) ** 4,
    ) *
    (0.28 + 0.72 * Math.cos((north - 600) / 1450) ** 2);
  const spireA = Math.max(0, 1 - Math.hypot((crest - 100) / 690, (north - 3100) / 1650));
  const spireB = Math.max(0, 1 - Math.hypot((spurRidge + 130) / 980, (north - 5050) / 1850));
  const erosion =
    (1 - range(0.012, 0.13, ravine)) * (0.06 + 0.94 * Math.max(trunk, westernSpurs)) * 266;
  const tiers = Math.sin(north / 186 + east / 512 + spur * 4) * Math.max(trunk, westernSpurs) * 28;
  const hills = (noise(east / 3100, north / 2600, 0, seed + 423) - 0.5) * 85;
  const estuary = Math.exp(-(((east + 3000) / 980) ** 2));
  const headland = Math.exp(-(((east - 2800) / 1800) ** 2));
  const shoreline =
    north + 3700 + 780 * Math.sin(east / 2100) + hills * 9 + headland * 650 - estuary * 680;
  const lowlandRoll =
    (noise(east / 870, north / 1100, 0, seed + 601) - 0.5) * 62 +
    (noise(east / 330, north / 410, 0, seed + 317) - 0.5) * 17;
  const plain =
    (body.ocean?.level ?? 300) +
    Math.max(-180, Math.min(152, shoreline * 0.039)) +
    hills +
    lowlandRoll;

  // The headwaters cut toward the southern coast. The bed descends through the shared liquid
  // datum at the estuary. A separate closed basin creates an inland lake at the same datum.
  const downstream = range(2500, -6900, north);
  const channelAxis = east + 2200 + 500 * Math.sin(north / 1300);
  const channel =
    Math.exp(-((channelAxis / (110 + downstream * 215)) ** 2)) *
    range(5300, 1700, north) *
    range(-11200, -7000, north) *
    (38 + downstream * 88);
  const lake = Math.exp(-(((east - 4930) / 1160) ** 2) - ((north - 1100) / 720) ** 2) * 219;
  const southernGap = Math.exp(-((crest / 1820) ** 2) - ((north + 5000) / 1150) ** 2) * 157;
  const raw =
    plain +
    stone +
    escarpment * 104 +
    spireA ** 1.14 * 221 +
    spireB ** 1.26 * 310 -
    cirque * 290 -
    eastCorries * 238 -
    erosion +
    tiers +
    localRelief -
    channel -
    lake -
    southernGap;
  const relief = body.terrain?.relief ?? 1400;
  const shoulder = relief * 0.88;
  const headroom = relief - shoulder;
  // Preserve a pointed profile instead of slicing summits flat at the relief bound.
  const reference =
    raw > shoulder ? shoulder + headroom * (1 - Math.exp((shoulder - raw) / headroom)) : raw;
  return height + (reference - height) * (1 - range(21500, 32000, distance));
}
