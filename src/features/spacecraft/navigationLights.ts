import { Color, Matrix4, Vector3, Vector4 } from 'three';
import type { AssetEntry } from '@/engine/assets/assetManifest';
import type { AssetSurfaceEffect } from '@/features/assets/ProductionAsset';

// Order is the shader channel index. The first seven are also fitted to capitals.
export const lampNames = [
  'port',
  'starboard',
  'tail',
  'dorsal',
  'ventral',
  'pulse-port',
  'pulse-starboard',
  'approach-port',
  'approach-starboard',
] as const;
export type LampName = (typeof lampNames)[number];
const red = new Color(0xff1006);
const white = new Color(0xd9eeff);
export const lampColors: Record<LampName, Color> = {
  port: red,
  starboard: new Color(0x0aff68),
  tail: new Color(0xfff4db),
  dorsal: red,
  ventral: red,
  'pulse-port': white,
  'pulse-starboard': white,
  'approach-port': white,
  'approach-starboard': white,
};

export interface HullMarker {
  readonly name: LampName;
  readonly position: Vector3;
  readonly normal: Vector3;
}

export function aircraftMarkers(asset: AssetEntry): HullMarker[] {
  return lampNames.flatMap((name, i) => {
    const point = asset.attachments.find((p) => p.name === `AP_light_${name}`);
    if (!point) return [];
    const normal =
      i === 3 || i === 4
        ? new Vector3(0, i === 3 ? 1 : -1, 0)
        : i === 2 || i >= 7
          ? new Vector3(0, 0, i === 2 ? 1 : -1)
          : new Vector3(Math.sign(point.translation[0]), 0, 0);
    return [{ name, position: new Vector3(...point.translation), normal }];
  });
}

function pulse(t: number, center: number, width: number) {
  return Math.exp(-(((t - center) / width) ** 2));
}

/** Red sweep, synchronized white double flash, landing lamps and reflector angle. */
export function sampleSignals(
  out: Vector4,
  time: number,
  reduced: boolean,
  gear: number,
  landed: boolean,
) {
  const t = time % 1.65;
  const beacon = reduced ? 0.32 : pulse(t, 0.33, 0.138);
  const flash = reduced || landed ? 0 : pulse(t, 0.99, 0.049) + pulse(t, 1.176, 0.047);
  return out.set(
    0.08 + 2.35 * beacon,
    3.35 * flash,
    gear * (landed ? 0.84 : 1.65),
    reduced ? -1 : t * ((2 * Math.PI) / 1.65),
  );
}

export const signalGLSL = /* glsl */ `
  uniform vec4 uSignals;
  float lampGain(int i) {
    if (i < 2) return 1.24;
    if (i == 2) return .93;
    return i < 5 ? uSignals.x : (i < 7 ? uSignals.y : uSignals.z);
  }
  float reflector(vec2 direction) {
    if (uSignals.w < 0.) return 0.;
    vec2 ray = vec2(sin(uSignals.w),cos(uSignals.w));
    return pow(max(0., dot(ray, direction)), 4.);
  }
`;

// Outer cutoff in hull metres, independent of the visible lens and sprite sizes.
export const lampRadius: Record<LampName, number> = {
  port: 2.45,
  starboard: 2.45,
  tail: 2.7,
  dorsal: 4.1,
  ventral: 4.1,
  'pulse-port': 2.85,
  'pulse-starboard': 2.85,
  'approach-port': 1.9,
  'approach-starboard': 1.9,
};

function spillGLSL(count: number) {
  return /* glsl */ `
    uniform vec4 uLampPositions[${Math.max(1, count)}];
    uniform vec3 uLampColors[${Math.max(1, count)}];
    vec3 lampSpill(vec3 point, vec3 panelNormal, vec3 paint) {
      vec3 bounce = vec3(0.);
      for (int i = 0; i < ${count}; ++i) {
        float gain = lampGain(i);
        if (gain < .002) continue;
        vec4 source = uLampPositions[i];
        vec3 delta = point - source.xyz;
        float d2 = dot(delta, delta);
        float range2 = source.w * source.w;
        if (d2 >= range2) continue;
        // Face the light with a soft transition on grazing panels. Keep the
        // upper and lower reflectors on their own side of the fuselage.
        float incidence = -dot(panelNormal,delta) * inversesqrt(max(d2,.0001));
        float wrap = smoothstep(-.72,.56,incidence);
        bool beacon = i == 3 || i == 4;
        if (beacon) {
          float up = i == 3 ? 1. : -1.;
          float exposed = smoothstep(-.38,.05,panelNormal.y*up);
          gain += 1.12 * reflector(delta.xz * inversesqrt(max(.0001,dot(delta.xz,delta.xz))));
          gain *= exposed * (1.-smoothstep(.45,1.55,-delta.y*up));
        }
        // Separate lens emission from light reflected by the surrounding paint.
        float q = d2 / range2;
        float fade = 1. - smoothstep(.3,1.,q);
        float pool = (beacon ? .43 : .29) * fade / (1. + 19. * q);
        vec3 finish = (.18 + .82 * wrap) * (.38 + .86 * paint);
        bounce += uLampColors[i] * gain * (2.7 * exp(-68.*d2) + pool * finish);
      }
      return bounce;
    }
  `;
}

export type LampShader = Pick<
  Parameters<AssetSurfaceEffect['apply']>[0],
  'uniforms' | 'vertexShader' | 'fragmentShader'
>;

/** One lamp circuit per hull. Capital fixtures use the same relative falloff as fighters. */
export class LampLighting implements AssetSurfaceEffect {
  readonly frame = { value: new Matrix4() };
  readonly signals = new Vector4();
  readonly key: string;
  private readonly lamps: Vector4[];
  private readonly colors: Color[];
  private readonly scale: number;

  constructor(markers: readonly HullMarker[], scale = 1) {
    this.scale = scale;
    this.colors = markers.map(({ name }) => lampColors[name]);
    this.lamps = markers.map(
      ({ position, name }) =>
        new Vector4(position.x / scale, position.y / scale, position.z / scale, lampRadius[name]),
    );
    this.key = `lamps-${markers.length}`;
  }

  apply(shader: LampShader, _material: string) {
    Object.assign(shader.uniforms, {
      uSignals: { value: this.signals },
      uLampPositions: { value: this.lamps },
      uLampColors: { value: this.colors },
      uHullFrame: this.frame,
      uLampScale: { value: this.scale },
    });
    // GLB parts have independent origins and quantization scales. Undo only the
    // rigid ship transform, keeping the part transforms in socket coordinates.
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uHullFrame;
        varying vec3 vHullPoint;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec3 partOffset = modelMatrix[3].xyz - uHullFrame[3].xyz;
        vHullPoint = transpose(mat3(uHullFrame)) * (mat3(modelMatrix) * transformed + partOffset);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uHullFrame;
        uniform float uLampScale;
        varying vec3 vHullPoint;
        ${signalGLSL}
        ${spillGLSL(this.lamps.length)}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 localNormal = transpose(mat3(viewMatrix) * mat3(uHullFrame)) * normal;
        float lampDetail = 1. - smoothstep(48., 100., vViewPosition.z / uLampScale);
        if (lampDetail > 0.) {
          outgoingLight += lampDetail * lampSpill(vHullPoint/uLampScale,localNormal,diffuseColor.rgb);
        }
        #include <opaque_fragment>`,
      );
  }
}
