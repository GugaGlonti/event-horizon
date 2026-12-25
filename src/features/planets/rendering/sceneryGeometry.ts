import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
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
      const shade = 0.88 + 0.27 * height + 0.17 * Math.max(0, normals.getY(i));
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
    const limb = new CylinderGeometry(width * taper, width, direction.length(), distant ? 3 : 5);
    rotation.setFromUnitVectors(axis, direction.normalize());
    limb.applyQuaternion(rotation);
    limb.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    add(limb, tone);
  }

  function trunk(height: number, flare: number, lean: number, twist: number) {
    if (distant) {
      branch([0, -0.07, 0], [lean, height, twist], flare * 0.73);
      return;
    }
    const path = new CatmullRomCurve3([
      new Vector3(0, -0.08, 0),
      new Vector3(lean * -1.5, height * 0.39, twist * 0.33),
      new Vector3(lean * 0.28, height * 0.72, twist * 0.1),
      new Vector3(lean, height, twist),
    ]);
    const profile = [
      [0, 0.1],
      [1, 0.65],
      [2, 0.48],
      [3, 0.33],
      [4, 0.21],
      [5, 0],
    ];
    const mesh = new LatheGeometry(
      profile.map(([i = 0, r = 0]) => new Vector2((i === 0 ? 1 : r) * flare, i / 5)),
      6,
    );
    const p = mesh.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const along = path.getPoint(p.getY(i), direction);
      p.setXYZ(i, p.getX(i) + along.x, along.y, p.getZ(i) + along.z);
    }
    mesh.computeVertexNormals();
    add(mesh, palette.bark, 1.15);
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
      const swell = 1 + 0.095 * Math.sin(vx * 4.6 + vz * 4.1) * Math.cos(vy * 4.3);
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
    const geometry = new LatheGeometry(rings, distant ? 5 : 7);
    if (!distant) {
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const angle = Math.atan2(p.getZ(i), p.getX(i));
        const lobe =
          1 +
          (cap ? 0.21 : 0.13) * Math.sin(angle * 3 + y * 14) +
          0.09 * Math.cos(angle * 5 + x * 10);
        const edge = Math.hypot(p.getX(i), p.getZ(i)) / radius;
        p.setXYZ(
          i,
          p.getX(i) * lobe,
          p.getY(i) + edge * height * 0.1 * Math.cos(angle * 3 + y * 11),
          p.getZ(i) * lobe,
        );
      }
      geometry.computeVertexNormals();
    }
    geometry.rotateZ((x - 0.04) * 0.55).translate(x, y, z);
    add(geometry, cap ? palette.canopy : palette.pine, 0.98 + y * 0.16);
  }

  if (kind === 'broadleaf' && style === 'coast') {
    trunk(0.82, 0.067, 0.13, -0.035);
    const points: number[] = [];
    const segments = distant ? 2 : 4;
    for (let leaf = 0; leaf < (distant ? 5 : 8); leaf++) {
      const angle = leaf * 2.39996323;
      const length = 0.44 + random() * 0.27;
      const arch = 0.5 + random() * 0.38;
      const vertex = (t: number, side: number) => {
        const w = Math.sin(t * Math.PI) * 0.093 * side;
        const r = t * length;
        return [
          0.13 + r * Math.cos(angle) - w * Math.sin(angle),
          0.8 + t * (arch - t) * 0.95 - Math.abs(w) * 0.44,
          -0.035 + r * Math.sin(angle) + w * Math.cos(angle),
        ];
      };
      let a = vertex(0, -1),
        b = vertex(0, 1);
      for (let segment = 1; segment <= segments; segment++) {
        const c = vertex(segment / segments, -1),
          d = vertex(segment / segments, 1);
        points.push(...a, ...b, ...c, ...c, ...b, ...d);
        a = c;
        b = d;
      }
    }
    const fronds = new BufferGeometry();
    fronds.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    fronds.computeVertexNormals();
    add(fronds, palette.canopy, 1.15);
  } else if (kind === 'broadleaf') {
    trunk(0.82, 0.105, -0.085, 0.037);
    if (style === 'bloom') {
      crown(-0.035, 0.61, 0, 0.48, 0.43, true);
      if (!distant) {
        branch([0.1, 0.36, -0.02], [0.34, 0.58, -0.16], 0.043, palette.bark, 0.62);
        crown(0.32, 0.52, -0.17, 0.24, 0.23, true);
        rounded(-0.24, 0.71, 0.19, 0.2, 0.113, 0.19, 0, palette.pine, 1.12);
      }
    } else {
      rounded(-0.066, 0.81, 0.036, 0.39, 0.255, 0.37, distant ? 0 : 1, palette.canopy, 1.1);
      rounded(0.24, 0.69, -0.11, 0.264, 0.203, 0.263, 0, palette.canopy, 1.16);
      if (!distant) {
        branch([0.083, 0.35, 0], [0.263, 0.685, -0.115], 0.041, palette.bark, 0.61);
        branch([0.03, 0.52, 0.013], [-0.32, 0.67, -0.145], 0.029);
        branch([0.035, 0.48, 0.068], [-0.04, 0.65, 0.258], 0.033);
        rounded(-0.29, 0.69, -0.1, 0.251, 0.195, 0.223, 0, palette.pine, 1.22);
        rounded(-0.046, 0.675, 0.247, 0.29, 0.198, 0.233, 0, palette.canopy, 0.91);
      }
    }
  } else if (kind === 'conifer') {
    trunk(0.89, 0.081, 0.038, 0.014);
    if (distant) {
      crown(0, 0.25, 0, 0.46, 0.78, false);
    } else {
      crown(-0.046, 0.22, 0.018, 0.49, 0.5, false);
      crown(0.041, 0.4, -0.015, 0.393, 0.43, false);
      crown(-0.021, 0.57, 0.016, 0.291, 0.37, false);
      crown(0.037, 0.72, 0.014, 0.195, 0.34, false);
    }
  } else if (kind === 'rock') {
    rounded(-0.069, 0.18, 0.043, 0.466, 0.67, 0.39, 0, palette.mineral);
    if (!distant) {
      rounded(0.24, 0.132, -0.105, 0.31, 0.36, 0.3, 0, palette.mineral, 0.83);
      rounded(0.13, 0.12, 0.22, 0.248, 0.39, 0.24, 0, palette.mineral, 1.09);
    }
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
    if (!distant)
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
