import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

/** A single finned round, with a ceramic nose, steel collar, safety band and hot nozzle. */
export function missileBody() {
  const vertices: number[] = [],
    colors: number[] = [];
  const point = (angle: number, r: number, y: number) => [
    r * Math.cos(angle),
    y,
    r * Math.sin(angle),
  ];
  const tint = new Color();
  function face(a: number[], b: number[], c: number[], d: number[], color: string) {
    vertices.push(...a, ...b, ...c, ...c, ...d, ...a);
    tint.set(color);
    for (let i = 0; i < 6; i++) colors.push(tint.r, tint.g, tint.b);
  }
  const rings = [
    [-1.6, 0, '#ffb152'],
    [-1.53, 0.225, '#273248'],
    [-1.28, 0.25, '#99a5af'],
    [-0.95, 0.25, '#eb902f'],
    [-0.78, 0.25, '#c7cfd1'],
    [0.76, 0.25, '#202938'],
    [1.04, 0.25, '#f6882c'],
    [1.16, 0.25, '#84909b'],
    [1.32, 0.23, '#303a43'],
    [1.76, 0.06, '#ff9b42'],
    [1.81, 0, '#ffcb83'],
  ] as const;
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      b = ((j + 1) * Math.PI) / 6;
    for (let i = 1; i < rings.length; i++) {
      const lo = rings[i - 1],
        hi = rings[i];
      if (!lo || !hi) continue;
      face(
        point(a, lo[1], lo[0]),
        point(a, hi[1], hi[0]),
        point(b, hi[1], hi[0]),
        point(b, lo[1], lo[0]),
        lo[2],
      );
    }
    if (j % 3 === 0)
      face(
        point(a, 0.235, -1.34),
        point(a, 0.64, -1.45),
        point(a, 0.64, -1.05),
        point(a, 0.235, -0.51),
        '#81919e',
      );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
