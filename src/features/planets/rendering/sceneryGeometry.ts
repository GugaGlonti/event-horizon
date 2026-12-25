import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ENVIRONMENT_ART, type EnvironmentArt } from '@/engine/planetary/environmentArt';
import type { SceneryKind } from '@/engine/planetary/scenery';
import { seededRandom } from '@/engine/planetary/seededRandom';

export function createSceneryGeometry(kind: SceneryKind, style: EnvironmentArt, distant = false) {
  const parts: BufferGeometry[] = [];
  const palette = ENVIRONMENT_ART[style];
  const random = seededRandom(kind === 'conifer' ? 1417 : 4591);
  const color = new Color();
  const axis = new Vector3(0, 1, 0);
  const start = new Vector3(),
    end = new Vector3(),
    direction = new Vector3();
  const rotation = new Quaternion();
  const rgb = new Color();
  const add = (original: BufferGeometry, hex: string, top = 1.16) => {
    const geometry = original.index ? original.toNonIndexed() : original;
    if (geometry !== original) original.dispose();
    geometry.deleteAttribute('uv');
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const colors = new Float32Array(positions.count * 3);
    color.set(hex);
    for (let i = 0; i < positions.count; i++) {
      const height = Math.min(1, Math.max(0, positions.getY(i)));
      const shade = 0.76 + 0.25 * height + 0.12 * Math.max(0, normals.getY(i));
      rgb.copy(color).multiplyScalar(shade * top);
      colors.set([rgb.r, rgb.g, rgb.b], i * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(geometry);
  };

  function branch(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    width: number,
    tone: string = palette.bark,
    taper = 0.49,
  ) {
    start.fromArray(a);
    end.fromArray(b);
    direction.subVectors(end, start);
    const limb = new CylinderGeometry(width * taper, width, direction.length(), 5);
    rotation.setFromUnitVectors(axis, direction.normalize());
    limb.applyQuaternion(rotation);
    limb.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    add(limb, tone);
  }

  function rounded(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    detail: number,
    tone: string,
    light = 1,
  ) {
    const shape = new IcosahedronGeometry(1, detail);
    const p = shape.getAttribute('position');
    const n = shape.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i),
        vy = p.getY(i),
        vz = p.getZ(i);
      const swell = 1 + 0.11 * Math.sin(vx * 4.1 + vz * 3.3) * Math.cos(vy * 3.7);
      direction.set(vx / width, vy / height, vz / depth).normalize();
      n.setXYZ(i, direction.x, direction.y, direction.z);
      p.setXYZ(i, x + vx * width * swell, y + vy * height * swell, z + vz * depth * swell);
    }
    add(shape, tone, light);
  }

  function crown(x: number, y: number, z: number, radius: number, height: number, cap: boolean) {
    const profile = cap
      ? [
          [0, 0],
          [0.67, 0],
          [1, 0.16],
          [0.88, 0.5],
          [0.48, 0.91],
          [0, 1],
        ]
      : [
          [0, 0],
          [0.76, 0],
          [1, 0.12],
          [0.73, 0.45],
          [0.36, 0.77],
          [0, 1],
        ];
    const rings = profile.map(([r = 0, h = 0]) => new Vector2(r * radius, h * height));
    const geometry = new LatheGeometry(rings, distant ? 5 : 8);
    geometry.rotateZ((x - 0.04) * 0.55).translate(x, y, z);
    add(geometry, cap ? palette.canopy : palette.pine, 0.98 + y * 0.16);
  }

  if (kind === 'broadleaf') {
    branch([0, -0.05, 0], [0.068, 0.42, -0.01], 0.075);
    branch([0.066, 0.36, -0.01], [-0.045, 0.76, 0.016], 0.048);
    if (style === 'bloom') {
      crown(-0.035, 0.61, 0, 0.52, 0.45, true);
      if (!distant) {
        branch([0.07, 0.36, -0.02], [0.26, 0.59, -0.19], 0.029);
        crown(0.25, 0.55, -0.17, 0.23, 0.22, true);
      }
    } else {
      rounded(-0.05, 0.78, 0.02, 0.4, 0.32, 0.38, distant ? 0 : 1, palette.canopy, 1.08);
      rounded(0.23, 0.66, -0.1, 0.28, 0.26, 0.27, 0, palette.canopy, 1.21);
      if (!distant) {
        branch([0.065, 0.36, 0], [0.235, 0.66, -0.105], 0.028);
        branch([0.021, 0.54, -0.003], [-0.285, 0.67, 0.16], 0.023);
        rounded(-0.26, 0.67, 0.16, 0.28, 0.21, 0.23, 0, palette.pine, 1.25);
      }
    }
  } else if (kind === 'conifer') {
    branch([0, -0.04, 0], [0.03, 0.82, 0.025], 0.057);
    if (distant) {
      crown(-0.025, 0.23, 0, 0.44, 0.47, false);
      crown(0.012, 0.45, 0.02, 0.31, 0.59, false);
    } else {
      crown(0.025, 0.19, 0.015, 0.48, 0.42, false);
      crown(-0.052, 0.35, 0.018, 0.38, 0.43, false);
      crown(0.037, 0.53, -0.01, 0.31, 0.39, false);
      crown(0.02, 0.71, 0.033, 0.22, 0.33, false);
    }
  } else if (kind === 'rock') {
    rounded(-0.1, 0.18, 0.04, 0.47, 0.52, 0.37, 0, palette.mineral);
    rounded(0.25, 0.13, -0.11, 0.29, 0.29, 0.33, 0, palette.mineral, 0.91);
  } else if (kind === 'deadwood') {
    branch([-0.49, 0.11, 0.08], [0.43, 0.27, -0.054], 0.075, palette.bark, 0.9);
    branch([-0.11, 0.19, 0.04], [0.18, 0.44, 0.12], 0.052);
    branch([0.16, 0.22, -0.03], [0.37, 0.39, -0.1], 0.036);
  } else if (kind === 'fungi') {
    branch([-0.18, -0.03, 0], [-0.13, 0.66, 0], 0.07, palette.bark, 0.85);
    crown(-0.13, 0.53, 0, 0.37, 0.31, true);
    branch([0.23, -0.03, 0.11], [0.24, 0.31, 0.095], 0.052, palette.bark, 0.93);
    rounded(0.23, 0.37, 0.09, 0.28, 0.135, 0.22, 0, palette.accent);
  } else if (kind === 'succulent') {
    branch([0, 0, 0], [-0.06, 0.87, 0.02], 0.159, palette.canopy, 0.73);
    rounded(-0.06, 0.83, 0.02, 0.116, 0.16, 0.117, 0, palette.canopy);
    branch([-0.02, 0.34, 0], [0.31, 0.47, 0.006], 0.089, palette.pine, 0.79);
    branch([0.31, 0.44, 0.004], [0.35, 0.67, 0.018], 0.078, palette.canopy, 0.71);
    rounded(0.35, 0.67, 0.018, 0.076, 0.081, 0.082, 0, palette.accent);
    branch([-0.03, 0.45, 0.01], [-0.29, 0.62, -0.09], 0.1, palette.pine, 0.6);
  } else if (kind === 'crystal') {
    branch([0.03, -0.2, 0.04], [-0.12, 0.99, 0], 0.2, palette.mineral, 0.065);
    branch([0.12, -0.18, 0.1], [0.36, 0.62, 0.16], 0.17, palette.accent, 0.09);
    branch([-0.13, -0.11, 0.08], [-0.39, 0.49, -0.16], 0.13, palette.accentSecondary, 0.06);
  } else if (kind === 'tuft' || kind === 'flowers') {
    const flowers = kind === 'flowers';
    const positions: number[] = [];
    for (let i = 0; i < (flowers ? 13 : 17); i++) {
      const angle = i * 2.39996,
        x = Math.cos(angle),
        z = Math.sin(angle);
      const width = 0.052 + random() * 0.07,
        height = 0.51 + random() * 0.47;
      const base = Math.sqrt(random()) * 0.46;
      positions.push(
        x * base - z * width,
        0,
        z * base + x * width,
        x * base + z * width,
        0,
        z * base - x * width,
        x * (base + 0.17),
        height,
        z * (base + 0.17),
      );
      if (flowers && i < 6) {
        const head = new BufferGeometry();
        const petals = [];
        const cx = x * (base + 0.17),
          cz = z * (base + 0.17);
        for (let j = 0; j < 10; j++) {
          const left = angle - (j * Math.PI) / 5;
          const right = left - Math.PI / 5;
          const r0 = j % 2 === 0 ? 0.149 : 0.075;
          const r1 = j % 2 === 0 ? 0.075 : 0.149;
          petals.push(
            cx,
            height + 0.035,
            cz,
            cx + Math.cos(left) * r0,
            height - 0.013,
            cz + Math.sin(left) * r0,
            cx + Math.cos(right) * r1,
            height - 0.013,
            cz + Math.sin(right) * r1,
          );
        }
        head.setAttribute('position', new BufferAttribute(new Float32Array(petals), 3));
        head.computeVertexNormals();
        add(head, i % 3 === 1 ? palette.accentSecondary : palette.accent);
      }
    }
    const leaves = new BufferGeometry();
    leaves.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    leaves.computeVertexNormals();
    add(leaves, palette.canopy, 1.2);
  } else {
    rounded(-0.1, 0.34, -0.065, 0.45, 0.41, 0.42, 0, palette.canopy, 1.14);
    rounded(0.25, 0.39, 0.11, 0.28, 0.31, 0.31, 0, palette.pine, 1.23);
    rounded(0.04, 0.48, 0.22, 0.29, 0.28, 0.26, 0, palette.canopy, 1.13);
  }

  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('Invalid scenery kit.');
  return geometry;
}
