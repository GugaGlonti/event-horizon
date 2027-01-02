import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  type MeshStandardMaterial,
  Vector3,
} from 'three';

// Receiver coordinates are in metres, with the bite bar at zero and the bore along -Z.
// Keep the transform and paint usable as an inexpensive panel on distant racks.
export const rubber = '#131d29',
  cloth = '#303f4a',
  iron = '#344657',
  steel = '#91a5b1',
  edge = '#c7d1d1',
  brass = '#d79445',
  recess = '#080f18';
type Section = 'rail' | 'plate' | 'tube' | 'pin' | 'strip';
export interface EquipmentPart {
  matrix: Matrix4;
  color: Color;
  lit: boolean;
  section: Section;
  taper: number;
  finish: number;
}

export function fittingsBuilder() {
  const parts: EquipmentPart[] = [];
  const size = new Vector3();
  function add(
    section: Section,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: string,
    pitch = 0,
    taper = 1,
    lit = false,
  ) {
    const matrix = new Matrix4().makeRotationX(pitch);
    matrix.scale(size.set(w, h, d)).setPosition(x, y, z);
    const finish =
      paint === rubber || paint === recess
        ? 0
        : paint === cloth
          ? 1
          : paint === steel || paint === edge || paint === iron || paint === brass
            ? 2
            : 3;
    parts.push({ matrix, color: new Color(paint), lit, section, taper, finish });
  }
  return {
    parts,
    // Fore-to-aft chamfered section with a narrower muzzle end.
    rail: (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      taper = 1,
    ) => add('rail', x, y, z, w, h, d, c, 0, taper),
    // Cut corners in profile, useful for the cheek plates and cell housings.
    plate: (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      pitch = 0,
    ) => add('plate', x, y, z, w, h, d, c, pitch),
    strip: (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      pitch = 0,
      lit = false,
    ) => add('strip', x, y, z, w, h, d, c, pitch, 1, lit),
    bore: (
      x: number,
      y: number,
      z: number,
      diameter: number,
      d: number,
      c: string,
      taper = 1,
      lit = false,
    ) => add('tube', x, y, z, diameter, diameter, d, c, 0, taper, lit),
    pin: (x: number, y: number, z: number, w: number, diameter: number, c: string) =>
      add('pin', x, y, z, w, diameter, diameter, c),
  };
}

const square = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const bevel = [
  [-0.68, -1],
  [0.68, -1],
  [1, -0.68],
  [1, 0.68],
  [0.68, 1],
  [-0.68, 1],
  [-1, 0.68],
  [-1, -0.68],
] as const;
const ring = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)] as const,
  );
const tube = ring(14),
  hex = ring(6);

// Bake each rigid assembly into one draw. Cache only CPU data. Every mounted
// mesh owns its GPU attributes, including the independent Chapter I prop.
function bake(parts: EquipmentPart[]) {
  const points: number[] = [],
    colors: number[] = [],
    finishes: number[] = [],
    indices: number[] = [];
  const p = new Vector3();
  for (const part of parts) {
    const { matrix, color, section, taper, lit, finish } = part;
    const cross =
      section === 'tube' ? tube : section === 'pin' ? hex : section === 'strip' ? square : bevel;
    const n = cross.length,
      offset = points.length / 3;
    for (const sign of [-1, 1]) {
      const radius = sign < 0 ? taper * 0.5 : 0.5;
      for (const [a, b] of cross) {
        if (section === 'plate' || section === 'pin') p.set(sign * 0.5, a * radius, b * radius);
        else p.set(a * radius, b * radius, sign * 0.5);
        p.applyMatrix4(matrix);
        points.push(p.x, p.y, p.z);
        colors.push(color.r, color.g, color.b);
        finishes.push(lit ? 4 : finish);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      indices.push(
        offset,
        offset + i + 1,
        offset + i,
        offset + n,
        offset + n + i,
        offset + n + i + 1,
      );
    }
    for (let i = 0; i < n; i++) {
      const a = offset + i,
        b = offset + ((i + 1) % n);
      indices.push(a, b, b + n, a, b + n, a + n);
    }
  }
  return {
    points: new Float32Array(points),
    colors: new Float32Array(colors),
    finishes: new Uint8Array(finishes),
    indices: new Uint16Array(indices),
  };
}
const baked = new WeakMap<EquipmentPart[], ReturnType<typeof bake>>();
export function equipmentGeometry(parts: EquipmentPart[]) {
  let data = baked.get(parts);
  if (!data) {
    data = bake(parts);
    baked.set(parts, data);
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  geometry.setAttribute('position', new BufferAttribute(data.points, 3));
  geometry.setAttribute('color', new BufferAttribute(data.colors, 3));
  geometry.setAttribute('finish', new BufferAttribute(data.finishes, 1));
  return geometry;
}

// Flat shading preserves the breaks between polished edges, broad panels
// and recesses. Surface response is selected per part in the same batch.
export const equipmentShading: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader =
    'attribute float finish; varying float vFinish;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvFinish=finish;',
    );
  shader.fragmentShader =
    'varying float vFinish;\n' +
    shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=vFinish<0.5?0.76:vFinish<1.5?0.95:vFinish<2.5?0.34:0.51;',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor=vFinish>1.5 && vFinish<2.5?0.54:0.06;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(vFinish>3.5?1.1:0.12);',
      );
};
