import {
  type BufferGeometry,
  DataTexture,
  LinearFilter,
  type MeshStandardMaterial,
  Vector2,
} from 'three';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import type { GridLighting } from './CityLights';

// One bounded irradiance mask, in city metres. Project the actual luminous
// quads onto the walk and use the foot collision silhouettes for contact shade.
// Lighting remains a function of the city grid, even on a static batch.
export function streetFinish(plan: UrbanPlan, geometry: BufferGeometry[], grid: GridLighting) {
  const n = 256,
    scale = 4,
    [cx, cy, cz] = plan.street;
  const data = new Uint8Array(n * n * 4);
  const u = (x: number) => (x - cx) * scale + n / 2;
  const v = (z: number) => (z - cz) * scale + n / 2;
  for (const {
    center: [x, y, z],
    yaw,
    size: [w, h, d],
  } of plan.solids) {
    if (y - h * 0.5 > cy + 0.35) continue;
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      a = u(x),
      b = v(z);
    const r = (0.5 * Math.hypot(w, d) + 2) * scale;
    for (let j = Math.max(0, Math.floor(b - r)); j <= Math.min(n - 1, b + r); j++)
      for (let i = Math.max(0, Math.floor(a - r)); i <= Math.min(n - 1, a + r); i++) {
        const dx = i - a + 0.5,
          dz = j - b + 0.5;
        const edge = Math.max(
          0,
          Math.abs(dx * c - dz * s) / scale - w * 0.5,
          Math.abs(dx * s + dz * c) / scale - d * 0.5,
        );
        const k = (i + j * n) * 4 + 3;
        data[k] = Math.max(data[k] ?? 0, Math.round(222 / (1 + edge * edge * 5)));
      }
  }
  for (const g of geometry) {
    if (g.userData.urbanMaterial !== 1) continue;
    const p = g.getAttribute('position'),
      color = g.getAttribute('color'),
      index = g.index;
    if (!index) continue;
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t),
        b = index.getX(t + 1),
        c = index.getX(t + 2);
      const x = p.getX(a),
        z = p.getZ(a),
        h = p.getY(a) - cy;
      if (h < 0.2 || h > 7 || Math.abs(cx - x) > 35 || Math.abs(cz - z) > 35) continue;
      const dx = p.getX(b) - x,
        dy = p.getY(b) - p.getY(a),
        dz = p.getZ(b) - z;
      const ex = p.getX(c) - x,
        ey = p.getY(c) - p.getY(a),
        ez = p.getZ(c) - z;
      const area = Math.hypot(dy * ez - dz * ey, dz * ex - dx * ez, dx * ey - dy * ex) * 0.5;
      if (area < 0.012) continue;
      const power = Math.min(75, (area * 68) / (1 + h * 0.32));
      const l = u(x + (dx + ex) / 3),
        m = v(z + (dz + ez) / 3),
        r = scale * (2 + h * 0.8);
      const red = color.getX(a),
        green = color.getY(a),
        blue = color.getZ(a);
      for (let j = Math.max(0, Math.floor(m - r)); j <= Math.min(n - 1, m + r); j++)
        for (let i = Math.max(0, Math.floor(l - r)); i <= Math.min(n - 1, l + r); i++) {
          const f = Math.max(0, 1 - ((i - l) ** 2 + (j - m) ** 2) / (r * r));
          const k = (i + n * j) * 4,
            weight = power * f * f;
          data[k] = Math.min(255, (data[k] ?? 0) + red * weight);
          data[k + 1] = Math.min(255, (data[k + 1] ?? 0) + green * weight);
          data[k + 2] = Math.min(255, (data[k + 2] ?? 0) + blue * weight);
        }
    }
  }
  const map = new DataTexture(data, n, n);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const finish: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    lightSurface(shader, grid.incident);
    shader.uniforms.uStreet = { value: map };
    shader.uniforms.uWalkOrigin = { value: new Vector2(cx, cz) };
    shader.uniforms.uNight = grid.night;
    shader.uniforms.uGrid = grid.supply;
    shader.vertexShader =
      'varying vec3 vStreet; uniform vec2 uWalkOrigin;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     vStreet=vec3(position.xz-uWalkOrigin,position.y-.4);`,
      );
    shader.fragmentShader =
      'varying vec3 vStreet; uniform sampler2D uStreet;uniform float uNight,uGrid;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     vec2 ground=vStreet.xy;
     vec2 tile=fract(ground*vec2(.55,.82));
     float grit=fract(52.982*fract(dot(floor(ground*45.),vec2(.06711,.005837))));
     float foot=1.-smoothstep(.01,.12,abs(vStreet.z));
     float joint=1.-smoothstep(.0,.015,min(abs(tile.x-.5),abs(tile.y-.5)));
     float fade=1.-smoothstep(24.,31.,max(abs(ground.x),abs(ground.y)));
     vec4 bounce=texture2D(uStreet,ground/64.+.5)*fade;
     float contact=1.-smoothstep(.04,1.7,vStreet.z);
     diffuseColor.rgb*=1.-.55*bounce.a*contact-.06*contact;
     diffuseColor.rgb*=1.+foot*((grit-.5)*.084-.095*joint);
     surfaceSpill+=bounce.rgb*uGrid*(.068+uNight*.22)*contact;

   `,
      );
  };
  return { finish, map };
}
