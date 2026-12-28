import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type CityLayout, generateCityLayout } from '@/engine/planetary/cityLayout';
import { approachPaving } from '@/engine/planetary/cityPaving';
import type { Street } from '@/engine/planetary/cityPlan';
import { foundationSupport, roadSupport } from '@/engine/planetary/citySupports';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { lightSurface, type SurfaceLight } from '@/engine/rendering/surfaceLighting';

import { Fabricator, paintShop } from '@/features/structures/fabrication';
import { retainingPanel } from '@/features/structures/kits/infrastructure';
import { streetDrain } from '@/features/structures/kits/streets';
import { clipHaven } from './havenWater';
import { instanceSelection } from './inspectionInstances';
import { urbanSite } from './urbanBuildings';

// Three uses the instance basis for both displacement and lighting. Keep it
// orthogonal, extending X by the true hypotenuse and shifting the origin so
// that the top (+0.5 Y) remains at the surveyed plan coordinates.
export function roadMatrix(road: Street, matrix: Matrix4) {
  const {
    center: [x, y, z],
    size: [l, h, w],
    orientation: [, sy, , cy],
  } = road;
  const c = 1 - 2 * sy * sy,
    s = 2 * sy * cy;
  const grade = road.grade ?? 0;
  const shift = h * grade * 0.5;
  return span(x + c * shift, y, z - s * shift, c, s, l, h, w, grade, matrix);
}

type Item = { spansWater?: boolean; id: string; matrix: Matrix4; tint: number };
const sides = [-1, 1];
const concrete = 0x938e82,
  steel = 0x46525a,
  safety = 0xe18744;

// Compile the same kit parts once per city. The city lighting pass needs
// vertex colours and normals, but none of the close-up lab textures.
function kitPart(b: Fabricator) {
  const parts: BufferGeometry[] = [];
  for (const node of b.finish().children) {
    if (node instanceof Mesh) {
      node.geometry.deleteAttribute('profile');
      node.geometry.deleteAttribute('uv');
      parts.push(node.geometry);
    }
  }
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

// The grade runs along +X. Scale the Y column independently of the
// incline so the eaves and bearings retain their vertical thickness.
function span(
  x: number,
  y: number,
  z: number,
  c: number,
  s: number,
  w: number,
  h: number,
  d: number,
  grade = 0,
  matrix = new Matrix4(),
) {
  return matrix.set(
    c * w,
    -c * h * grade,
    s * d,
    x,
    grade * w,
    h,
    0,
    y,
    -s * w,
    s * h * grade,
    c * d,
    z,
    0,
    0,
    0,
    1,
  );
}

// Static for the lifetime of an intact city. Damage affects the buildings,
// leaving their footings, the street network and the raised lots in place.
export function cityConstruction(
  city: SettlementDefinition,
  layout: Pick<CityLayout, 'roads' | 'foundations'>,
  inspection = false,
  light?: SurfaceLight,
) {
  const root = new Group();
  root.name = 'lab:roads';
  const site = urbanSite(city.id);
  if (!city.survey || !site) return root;
  const polar = site === 'rime',
    maritime = site === 'haven';
  const stone = polar ? 0xc0c7ca : maritime ? 0xd9cdae : 0xd9c2a1;
  const skirt = polar ? 0x606f81 : maritime ? 0x4e807d : 0x9f8271;
  const trim = polar ? safety : maritime ? 0x74c9b7 : 0xbd7d49;
  const boxes: Item[] = [],
    shafts: Item[] = [],
    panels: Item[] = [],
    drains: Item[] = [];
  const foundations = layout.foundations ?? generateCityLayout(city).foundations ?? [];

  let spansWater = false;
  const apron = approachPaving(city, foundations);
  if (apron) {
    boxes.push({
      spansWater,
      id: 'foundation/Approach slab#apron',
      matrix: span(
        0,
        apron.height - 0.196,
        apron.centerZ,
        1,
        0,
        apron.halfWidth * 2,
        0.358,
        apron.halfLength * 2,
      ),
      tint: steel,
    });
  }

  function pier(
    key: string,
    x: number,
    z: number,
    top: number,
    bottom: number,
    width: number,
    c: number,
    s: number,
    reach: number,
  ) {
    const h = top - bottom;
    if (h < 9) return;
    const foot = Math.min(h * 0.22, width * 0.75);
    shafts.push({
      spansWater,
      id: `foundation/Pier#${key}`,
      matrix: span(x, (top + bottom) / 2, z, c, s, width, h, width),
      tint: polar ? concrete : stone,
    });
    boxes.push({
      spansWater,
      id: `foundation/Footing#${key}`,
      matrix: span(x, bottom + foot / 2, z, c, s, width * 1.41, foot, width * 1.41),
      tint: steel,
    });
    boxes.push({
      spansWater,
      id: `foundation/Bearing#${key}`,
      matrix: span(x, top - foot / 2, z, c, s, width * 1.18, foot, width * 1.18),
      tint: skirt,
    });
    // Inclined struts carry the overhanging ends of long bridge spans.
    const arm = Math.min(reach, h * 0.26, 28);
    if (arm > width * 0.75 && h > 18) {
      const size = Math.max(1.05, width * 0.29);
      for (const sign of sides) {
        const u = arm * sign * 0.5;
        const matrix = span(x + c * u, top - arm * 0.5, z - s * u, c, s, 1, 1, 1);
        matrix
          .multiply(new Matrix4().makeRotationZ(sign * Math.PI * 0.25))
          .scale(new Vector3(arm * Math.SQRT2, size, size * 1.26));
        boxes.push({ spansWater, id: `foundation/Brace#${key}/${sign}`, matrix, tint: skirt });
      }
    }
    if (h > 40)
      boxes.push({
        spansWater,
        id: `foundation/Collar#${key}`,
        matrix: span(x, top - foot * 1.12, z, c, s, width * 0.942, foot * 0.26, width * 0.942),
        tint: trim,
      });
  }

  for (const f of foundations) {
    spansWater = f.kind === 'public' || f.kind === 'marine' || f.kind === 'port';
    const {
      id,
      center: [x, y, z],
      width: w,
      depth: d,
      yaw,
    } = f;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const { raised, slab, piers } = foundationSupport(city, f);
    // Keep the inspection/paving triangles as the only exposed top.
    boxes.push({
      spansWater,
      id: `foundation/${raised ? 'Girder' : 'Retaining wall'}#${id}`,
      matrix: span(x, y - slab * 0.5 - 0.035, z, c, s, w, slab, d),
      tint: skirt,
    });
    if (slab > 1) {
      boxes.push({
        spansWater,
        id: `foundation/Coping#${id}`,
        matrix: span(x, y - 0.22, z, c, s, w + 0.17, 0.354, d + 0.17),
        tint: stone,
      });
    }
    if (!raised) continue;
    for (const p of piers) pier(p.key, p.x, p.z, p.top, p.bottom, p.width, p.c, p.s, p.reach);
    // Raised public decks get Kit 18's braced fascia and edge beacon.
    if (slab < 5.4 || f.kind === 'lot' || f.kind === 'thermal') continue;
    for (const side of sides)
      for (const edge of [0, 1]) {
        const a = side * (edge ? s : c),
          b = side * (edge ? -c : s);
        const run = edge ? d : w,
          offset = (edge ? w : d) * 0.5 - 0.54,
          n = Math.ceil(run / 40);
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n - 0.5) * run;
          panels.push({
            spansWater,
            id: `foundation/Retaining panel#${id}/${side}-${edge}-${i}`,
            matrix: span(
              x + a * u + b * offset,
              y + 0.78,
              z - b * u + a * offset,
              a,
              b,
              run / (n * 36.46),
              0.94,
              1,
            ),
            tint: 0xffffff,
          });
        }
      }
  }

  for (const [i, road] of layout.roads.entries()) {
    spansWater = !!road.bridge;
    const {
      center: [x, , z],
      size: [l, , w],
      orientation: [, sy, , cy],
    } = road;
    const c = 1 - 2 * sy * sy,
      s = 2 * sy * cy,
      grade = road.grade ?? 0;
    const { top, clear, slab, fills, piers } = roadSupport(city, road, i);
    // Keep the upper bearing face exactly aligned with the paved surface.
    const shift = 0.5 * slab * grade;
    boxes.push({
      spansWater,
      id: `street/Roadbed#${i}`,
      matrix: span(x + c * shift, top - 0.037 - slab * 0.5, z - s * shift, c, s, l, slab, w, grade),
      tint: clear > 5 ? steel : skirt,
    });
    const setback = Math.min(0.18 * l, w * 0.68);
    for (const side of sides) {
      const offset = side * (w * 0.5 - 0.16);
      boxes.push({
        spansWater,
        id: `street/Kerb#${i}/${side}`,
        matrix: span(
          x + s * offset,
          top - 0.097,
          z + c * offset,
          c,
          s,
          l - setback * 2,
          0.31,
          0.32,
          grade,
        ),
        tint: stone,
      });
    }
    if (l > 17 && w > 5 && (i % 3 === 0 || i < 5)) {
      const u = l * 0.5 - setback - 2.1,
        v = (i % 2 ? -1 : 1) * (w * 0.5 - 0.62);
      drains.push({
        spansWater,
        id: `street/Drain#${i}`,
        matrix: span(
          x + c * u + s * v,
          top + 0.004 + u * grade,
          z - s * u + c * v,
          c,
          s,
          1,
          1,
          1,
          grade,
        ).multiply(new Matrix4().makeRotationY(Math.PI * 0.5)),
        tint: 0xffffff,
      });
    }
    for (const f of fills)
      boxes.push({
        spansWater,
        id: `street/Embankment#${f.key}`,
        matrix: span(f.x, f.y, f.z, c, s, f.length, f.rise, w * 0.925, grade),
        tint: concrete,
      });
    for (const p of piers) pier(p.key, p.x, p.z, p.top, p.bottom, p.width, p.c, p.s, p.reach);
  }

  // The shared inspection mask has 2048 bits. Split only when necessary.
  const colour = new Color();
  function batch(g: BufferGeometry, items: Item[]) {
    if (!items.length) {
      g.dispose();
      return;
    }
    root.userData.bytes =
      (root.userData.bytes ?? 0) +
      (g.index?.array.byteLength ?? 0) +
      Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0) +
      items.length * (maritime ? 77 : 76);
    for (let start = 0; start < items.length; start += 2048) {
      const slice = items.slice(start, start + 2048),
        ids = slice.map((item) => item.id);
      const mask = inspection ? instanceSelection(ids) : undefined;
      const mat = new MeshStandardMaterial({
        vertexColors: g.hasAttribute('color'),
        metalness: 0.09,
        roughness: 0.78,
      });
      mat.onBeforeCompile = (shader) => {
        if (light) lightSurface(shader, light);
        if (maritime) clipHaven(shader, true, city.radius * 0.64, true);
        mask?.compile(shader);
      };
      mat.customProgramCacheKey = () =>
        `construction/${inspection}/${maritime ? city.radius : 'land'}`;
      const geometry = maritime && start > 0 ? g.clone() : g;
      if (maritime)
        geometry.setAttribute(
          'spansWater',
          new InstancedBufferAttribute(
            Uint8Array.from(slice, (item) => (item.spansWater ? 1 : 0)),
            1,
          ),
        );
      const mesh = new InstancedMesh(geometry, mat, slice.length);
      mesh.name = 'lab:roads';
      mesh.userData = {
        ids,
        mask,
        detailRadius: items === drains ? 0.5 : items === panels ? 2.7 : 0,
      };
      slice.forEach(({ matrix, tint }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, colour.setHex(tint));
      });
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }
  batch(new BoxGeometry(), boxes);
  batch(new CylinderGeometry(0.423, 0.5, 1, 8), shafts);
  const shop = paintShop(
    polar ? 'Signature' : maritime ? 'Pelagos Haven' : 'Port Helios',
    'Daylight',
    false,
  );
  const b = new Fabricator(shop);
  if (panels.length) {
    retainingPanel(b, polar || maritime ? trim : shop.trim, 0, 1);
    batch(kitPart(b).translate(0, 0, -1), panels);
  }
  if (drains.length) {
    streetDrain(b, 0, 0);
    batch(kitPart(b), drains);
  }
  shop.dispose();
  return root;
}

export function disposeConstruction(root: Group) {
  const geometries = new Set<BufferGeometry>();
  for (const mesh of root.children)
    if (mesh instanceof InstancedMesh) {
      mesh.dispose();
      mesh.material.dispose();
      geometries.add(mesh.geometry);
    }
  for (const g of geometries) g.dispose();
}
