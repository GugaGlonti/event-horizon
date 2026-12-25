import { type inlandLakes, outletBed } from '@/engine/planetary/inlandWater';
import { lodDither } from '@/engine/rendering/renderLod';
import { atmosphereScattering } from './atmosphereMaterial';

/** A small surface ribbon follows the same outlet cut used by the shared height query. */
export function waterfallRibbon(lake: ReturnType<typeof inlandLakes>[number], radius: number) {
  if (!lake.outlet) return null;
  const { outlet, direction, point } = lake;
  const rows = 32;
  const position = new Float32Array((rows + 1) * 6);
  const uv = new Float32Array((rows + 1) * 4);
  const index = new Uint16Array(rows * 6);
  const cursor = direction.clone();
  for (let row = 0; row <= rows; row++) {
    const progress = row / rows;
    const downstream = outlet.run * (progress * 1.16 - 0.08);
    const elevation = Math.min(
      point.lake.level + 0.25,
      outletBed(point.lake.level, outlet, downstream) + 2.25,
    );
    const halfWidth = outlet.width * (0.32 + progress * 0.15);
    for (let side = 0; side < 2; side++) {
      cursor
        .copy(direction)
        .multiplyScalar(radius)
        .addScaledVector(outlet.forward, outlet.lip + downstream)
        .addScaledVector(outlet.right, (2 * side - 1) * halfWidth)
        .normalize()
        .multiplyScalar(1 + elevation / radius);
      const vertex = row * 2 + side;
      position.set(cursor.toArray(), vertex * 3);
      uv.set([side, progress], vertex * 2);
    }
    if (row === rows) break;
    const base = row * 2;
    index.set([base, base + 1, base + 2, base + 2, base + 1, base + 3], row * 6);
  }
  return { position, uv, index };
}

export const waterfallVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uRadius;
  varying vec2 vFlow;
  varying vec3 vBody;
  void main(){
    vFlow = uv;
    vBody = mat3(modelMatrix) * position / uRadius;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
    #include <logdepthbuf_vertex>
  }
`;

export const waterfallFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform float uTerrainWeight;
  uniform vec3 uLight, uStarlight;
  varying vec2 vFlow;
  varying vec3 vBody;
  ${atmosphereScattering}
  ${lodDither}
  void main(){
    #include <logdepthbuf_fragment>
    if(uTerrainWeight<1. && lodNoise()>=uTerrainWeight) discard;
    float width = 1.-smoothstep(.31,.50,abs(vFlow.x-.5));
    float lip = smoothstep(.015,.16,vFlow.y);
    float tail = 1.-smoothstep(.79,1.,vFlow.y);
    float sheets = .5+.5*sin(vFlow.x*58. + sin(vFlow.y*9. - uAnimation.x*2.7)*1.6);
    float foam = smoothstep(.37,.87,sheets)*(.45+.55*sin(vFlow.y*34.-uAnimation.x*6.) );
    float day = smoothstep(-.075,.32,dot(normalize(vBody),uLight));
    vec3 runoff = mix(vec3(.115,.36,.33), vec3(.71,.92,.89),clamp(.24+foam*.51,0.,1.));
    vec3 color = aerialPerspective(runoff*(.055+.82*day)*uStarlight,vBody-uAirEye,uLight);
    gl_FragColor = vec4(color, width*lip*tail*(.63+.26*sheets));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
