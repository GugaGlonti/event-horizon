import { quayTrees } from '@/engine/planetary/havenStreet';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { bouquet, palm } from './havenBotany';
import { cafes } from './havenCafe';
import { bridge, lagoon, pier } from './havenMarina';
import type { UrbanKit } from './urbanKit';

const gold = '#c69151',
  chrome = '#b2af9e',
  ink = '#21383c',
  stone = '#eddbc2',
  teal = '#164442';
const cedar = ['#ae7045', '#ae724b', '#b87951', '#b9815c', '#b17854', '#af704b'];

function boardwalk(k: UrbanKit, near: boolean) {
  const { m, light } = k;
  k.source('urban/Teak promenade#quay');
  m.box('#cbbb9d', -9.5, -0.74, 2.5, 23, 1.48, 41);
  m.box(ink, -1.561, 0.005, 2.5, 5.113, 0.01, 41);
  m.box(stone, 1.51, 0.005, 2.5, 1.01, 0.012, 41);
  m.box('#866958', 1.188, 0.013, 2.5, 0.113, 0.012, 41);
  m.box('#59534c', 0.987, 0.015, 2.5, 0.091, 0.012, 41);
  const boards = near ? 164 : 1;
  for (let i = 0; i < boards; i++) {
    const pitch = 41 / boards,
      z = -18 + pitch * (i + 0.5);
    const color = cedar[(i + Math.floor(Math.sin(i * 5) * 3 + 3)) % 6] ?? '#a77352';
    m.face(
      color,
      [-4, 0.012, z - pitch * 0.48],
      [-4, 0.012, z + pitch * 0.48],
      [0.94, 0.012, z + pitch * 0.48],
      [0.94, 0.012, z - pitch * 0.48],
    );
    if (near) {
      m.face(
        chrome,
        [0.949, 0.024, z - 0.027],
        [0.949, 0.024, z + 0.027],
        [1.028, 0.024, z + 0.027],
        [1.028, 0.024, z - 0.027],
      );
      const seam = i % 2 ? -1.373 : -2.704;
      m.face(
        ink,
        [seam, 0.014, z - 0.12],
        [seam, 0.014, z + 0.12],
        [seam + 0.013, 0.014, z + 0.12],
        [seam + 0.013, 0.014, z - 0.12],
      );
    }
  }
  if (near) {
    // Thin sky-facing and water-facing bands on the brass handrail.
    light.box('#f5cd87', 1.878, 1.036, 2.5, 0.015, 0.017, 41);
    light.box('#58a09d', 1.893, 0.667, 2.5, 0.014, 0.011, 41);
    for (let i = 0; i < 7; i++) {
      const v = -15.92 + i * 1.76;
      m.box(teal, 2.144, 0.579, v, 0.316, 0.311, 1.37);
      m.box(gold, 2.144, 0.738, v, 0.333, 0.032, 1.39);
      for (const d of [-0.47, 0, 0.47]) bouquet(m, 2.179, 0.782, v + d, 0.35, true, 8, light);
    }
  }
  for (const h of [0.346, 0.67, 1.002])
    m.box(chrome, 1.911, h, 2.5, h > 0.9 ? 0.082 : 0.041, h > 0.9 ? 0.087 : 0.05, 41);
  m.box(teal, 2.024, -0.42, 2.5, 0.096, 0.68, 41);
  m.box(gold, 2.027, -0.17, 2.5, 0.127, 0.106, 41);
  for (let j = 0; j <= 21; j++) {
    const z = -17.918 + j * 1.94;
    m.drum(chrome, 1.912, z, 0.018, 1.056, 0.059, 0.058, near ? 10 : 5);
    if (near) {
      m.drum(ink, 1.912, z, 0.014, 0.052, 0.154, 0.16, 10);
      m.drum(gold, 1.912, z, 0.053, 0.134, 0.14, 0.103, 10);
      m.drum(gold, 1.912, z, 0.954, 1.061, 0.088, 0.083, 10);
      m.drum(ink, 1.912, z, 1.061, 1.098, 0.089, 0.056, 10);
      m.drum(gold, 1.912, z, 0.591, 0.702, 0.074, 0.074, 10);
    }
    if (j % 3 === 0) {
      m.drum(ink, 1.637, z + 0.66, 0.014, 0.223, 0.098, 0.091, 10);
      m.drum(gold, 1.637, z + 0.66, 0.223, 0.289, 0.148, 0.142, 10);
      light.drum('#ffcd84', 1.637, z + 0.66, 0.082, 0.148, 0.102, 0.102, 10);
    }
  }
}
export function havenDistrict(
  k: UrbanKit,
  city: UrbanKit,
  p: UrbanPlan,
  near: boolean,
  _landmark = true,
) {
  boardwalk(k, near);
  cafes(k, near);
  for (const [i, [x, z]] of quayTrees.entries()) {
    k.source(`urban/Palm garden#${i}`);
    k.m.drum(stone, x, z, -0.11, 0.63, 0.835, 0.926, 10);
    k.m.drum(teal, x, z, 0.63, 0.72, 0.95, 0.918, 10);
    palm(k.m, x, 0.68, z, 6.3, near);
    bouquet(k.m, x, 0.74, z, 1.173, true, near ? 32 : 8, k.light);
  }
  for (const {
    id,
    center: [x, , z],
  } of p.solids) {
    if (!id.startsWith('coast-palm-')) continue;
    city.source(`urban/Palm garden#${id}`);
    city.m.drum(stone, x, z, -0.11, 1.42, 1.33, 1.44, near ? 10 : 6);
    if (near) city.m.drum(teal, x, z, 1.42, 1.57, 1.47, 1.44, 10);
    palm(city.m, x, 1.55, z, 6.6, near);
    if (near) bouquet(city.m, x, 1.57, z, 1.55, true, 12, city.light);
  }
  pier(city, p.pad, near);
  bridge(city, p.pad);
  lagoon(city, p.pad);
}
