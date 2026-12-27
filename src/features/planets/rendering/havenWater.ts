import type { MeshStandardMaterial } from 'three';
import { havenBands, havenBanks, havenSurface, type SeaDatum } from '@/engine/planetary/urbanWater';
import type { Point } from '@/features/stations/terminalGeometry';
import { bouquet, palm } from './havenBotany';
import type { UrbanKit } from './urbanKit';

// All Haven materials use the same metre stations. Reject entire bounding boxes before
// looking up the surrounding pair, just as in the CPU water query.
const sections = new Float32Array(havenBands.flat(2));
const searchSteps = Math.ceil(Math.log2(Math.max(...havenBands.map((band) => band.length))));
function clipTests() {
  let index = 0;
  return havenBands
    .map((band) => {
      const start = index;
      index += band.length;
      const west = Math.min(...band.map(([x]) => x)).toFixed(2);
      const east = Math.max(...band.map(([x]) => x)).toFixed(2);
      const north = Math.min(...band.map((s) => s[1])).toFixed(2);
      const south = Math.max(...band.map((s) => s[2])).toFixed(2);
      return `if(vBasin.x>=${west}&&vBasin.x<=${east}&&vBasin.y>=${north}&&vBasin.y<=${south}
      && insideHaven(vBasin,${start},${index - 1})) discard;`;
    })
    .join('\n');
}
const cutouts = clipTests();

export function clipHaven(
  shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0],
  road: boolean,
  havenPad: number,
  surveyed = false,
) {
  shader.uniforms.uHavenSections = { value: sections };
  const crossing = surveyed
    ? road
      ? 'spansWater > .5'
      : 'lotSpan.x > 0. && lotSpan.y < 0.'
    : 'false';
  shader.vertexShader =
    (surveyed && road ? 'attribute float spansWater;\n' : '') +
    'varying vec2 vBasin;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      vBasin=(${crossing})?vec2(1e6):${road ? '(instanceMatrix*vec4(position,1.)).xz' : 'position.xz'}-vec2(0.,${havenPad.toFixed(5)});
      #include <project_vertex>`,
    );
  shader.fragmentShader =
    `varying vec2 vBasin;
    uniform vec3 uHavenSections[${sections.length / 3}];
    bool insideHaven(vec2 p, int lo, int hi) {
      for(int i=0;i<${searchSteps};i++){
        if(hi-lo<=1)break;
        int mid=(hi+lo)/2;
        if(p.x<uHavenSections[mid].x)hi=mid;else lo=mid;
      }
      vec3 a=uHavenSections[lo], b=uHavenSections[hi];
      vec2 limits=mix(a.yz,b.yz,(p.x-a.x)/(b.x-a.x));
      return p.y>=limits.x&&p.y<=limits.y;
    }\n` +
    shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>\n${cutouts}`,
    );
}

// Average the outward bank normals at a station so that coping and retaining wall meet
// without gaps, including the two T junctions where the ferry enters the harbour.
function bankCorners() {
  const corner = new Map<string, [number, number]>();
  for (const [x, z, u, v] of havenBanks) {
    const length = Math.hypot(u - x, v - z);
    for (const key of [`${x}/${z}`, `${u}/${v}`]) {
      const [a, b] = corner.get(key) ?? [0, 0];
      corner.set(key, [a + (v - z) / length, b + (x - u) / length]);
    }
  }
  for (const d of corner.values()) {
    const n = Math.hypot(...d);
    d[0] /= n;
    d[1] /= n;
  }
  return corner;
}
const corners = bankCorners();

export function drawHavenWater(city: UrbanKit, pad: number, near: boolean, datum?: SeaDatum) {
  city.source('urban/Retaining quays#haven');
  const { m, water, light } = city;
  for (const band of havenBands) {
    for (let i = 1; i < band.length; i++) {
      const a = band[i - 1],
        b = band[i];
      if (!a || !b) continue;
      // At the mouth a single chord across the sound would cut through
      // the spherical ocean. Share the same six intervals at both ends.
      const count = a[0] >= 198 && a[1] > -100 ? 6 : 1;
      const station = ([x, north, south]: readonly [number, number, number], i: number): Point => {
        const z = pad + north + ((south - north) * i) / count;
        return [x, havenSurface(datum, x, z), z];
      };
      for (let j = 0; j < count; j++)
        water.face('#17878a', station(a, j), station(a, j + 1), station(b, j + 1), station(b, j));
    }
  }
  for (const [i, [x, z, u, v]] of havenBanks.entries()) {
    const n = corners.get(`${x}/${z}`),
      t = corners.get(`${u}/${v}`);
    if (!n || !t) continue;
    const a = (h: number, d = 0): Point => [x + n[0] * d, h, pad + z + n[1] * d];
    const b = (h: number, d = 0): Point => [u + t[0] * d, h, pad + v + t[1] * d];
    if (x >= 198 && u >= 198 && z > -100 && v > -100) {
      // The outer sound has a natural bank. Stop the hard quay facing
      // before reaching ocean level, where a top edge would float.
      if (x >= 410 && u >= 410) continue;
      const left = havenSurface(datum, x, pad + z),
        right = havenSurface(datum, u, pad + v);
      m.face('#37595a', a(left - 4), b(right - 4), b(right + 1), a(left + 1));
      m.face('#d8b484', a(left + 1), b(right + 1), b(right + 1, 1.4), a(left + 1, 1.4));
      if (near ? i % 2 === 0 : i % 4 === 0) {
        // Recessed amber lead lights and planted shelves along the dredge.
        const side = x < u ? 1 : -1;
        const [px, py, pz] = a(left + 1, 2.4);
        m.drum('#d3bda1', px, pz, py - 2, py + 0.5, 2.8, 2.4, 8);
        light.drum(side > 0 ? '#ffbf6a' : '#77e4db', px, pz, py + 0.51, py + 0.73, 1.1, 1.12, 8);
        if (!near) continue;
        palm(m, px, py + 0.6, pz, 6 + 2 * Math.cos(x), false);
        bouquet(m, px, py + 0.73, pz, 2.12, true, 6);
      }
      continue;
    }
    const reef = x < -250 && z > 160;
    const garden = x > -153 && z > 125 && (z < 150 || x > 152 || i % 4 === 1);
    const cap = 0.09;
    // The stone facing and bronze setback run only along the exposed perimeter.
    // Back the sill down into the fill to close the outside at coarse terrain LOD.
    m.face('#37595a', a(-4), b(-4), b(-0.63), a(-0.63));
    m.face(reef ? '#a58764' : '#c6ad90', a(-0.63), b(-0.63), b(-0.12), a(-0.12));
    m.face(reef ? '#d2b380' : '#855737', a(-0.12), b(-0.12), b(cap), a(cap));
    m.face(reef ? '#f8d49a' : '#ead7ad', a(cap), b(cap), b(cap, 0.67), a(cap, 0.67));
    m.face(
      reef ? '#c09c67' : '#837e6e',
      a(cap, 0.67),
      b(cap, 0.67),
      b(0.055, 0.81),
      a(0.055, 0.81),
    );
    m.face(reef ? '#869148' : '#a09880', a(0.055, 0.81), b(0.055, 0.81), b(0.026, 4), a(0.026, 4));
    m.face('#706052', b(0.026, 4), a(0.026, 4), a(-8, 4.35), b(-8, 4.35));
    if (near && x < -187 && x > -740 && z > 164 && i % 4 === 0) {
      const [px, , pz] = a(0, 2.2);
      palm(m, px, 0.08, pz, 8 + 2 * Math.sin(i), false);
      bouquet(m, px, 0.08, pz, 2.2, true, 8);
    }
    if (!reef) {
      // Recessed navigation strips remain underneath bridge decks and the taxi shelf.
      const count = Math.ceil(Math.hypot(x - u, z - v) / 20);
      for (let j = 0; j < count; j++) {
        const f = (j + 0.5) / count;
        const s = (y: number, r: number): Point => [
          x + (u - x) * (f + r / count) - n[0] * 0.035,
          y,
          pad + z + (v - z) * (f + r / count) - n[1] * 0.035,
        ];
        light.face(
          i % 3 ? '#ffc672' : '#82f8db',
          s(-0.45, -0.13),
          s(-0.45, 0.13),
          s(-0.33, 0.13),
          s(-0.33, -0.13),
        );
        if (near) {
          for (const d of [-0.17, 0.17]) {
            m.face(
              '#4b4239',
              s(-1.3, d - 0.007),
              s(-1.3, d + 0.007),
              s(0.07, d + 0.007),
              s(0.07, d - 0.007),
            );
          }
        }
      }
      if (!garden) continue;
    }
    const [xx, , zz] = a(0, 2.38);
    const h = 1 + 0.38 * Math.cos(4 * i);
    m.drum(i % 3 ? '#917151' : '#ae895d', xx, zz, -0.8, h, 2.64, 1.42, 6);
    if (i % 3 === 0 || (garden && (near || i % 3 === 2)))
      palm(m, xx, h, zz, (garden ? 5 : 7) + 1.65 * Math.cos(i), false);
    if (garden) {
      const size = Math.hypot(u - x, v - z);
      for (const d of [-1, 1]) {
        const sx = xx + (d * 2.35 * (u - x)) / size,
          sz = zz + (d * 2.35 * (v - z)) / size;
        m.drum(i % 3 ? '#3e7952' : '#70a451', sx, sz, -0.32, 1.23, 1.67, 0.89, 6);
        m.face(
          i % 4 ? '#eb657d' : '#f8ac52',
          [sx - 0.63, 1.3, sz],
          [sx, 1.53, sz + 0.5],
          [sx + 0.63, 1.3, sz],
          [sx, 1.53, sz - 0.5],
        );
        if (near) bouquet(m, sx, 1.23, sz, 1.13, true, 6);
      }
    }
    if (near) bouquet(m, xx, h, zz, 2.18, i % 3 === 1, 8);
  }
}
