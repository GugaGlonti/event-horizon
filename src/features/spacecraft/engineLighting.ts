import { Matrix4, Vector4 } from 'three';
import type { AssetSurfaceEffect } from '@/features/assets/ProductionAsset';
import { MAX_RCS_PORTS, type ManeuverDemand, portPower, type RcsPort } from './rcs';
import { exhaustColorGLSL } from './shipEffects';
import type { EngineMount } from './spacecraftLighting';

/** One set per ship, shared by its hull LODs, baffles and exhaust. */
export class EngineLighting implements AssetSurfaceEffect {
  readonly key: string;
  readonly frame = { value: new Matrix4() };
  readonly mounts: { value: Vector4[] };
  // Metal temperature, retained tint, ignition flare, plasma brightness.
  readonly thermal = new Vector4(0, 0, 0, 1);
  // Current thrust light, color, hyperspace white and residual metal glow.
  private readonly light = { value: new Vector4() };
  private time: number | null = null;
  private running = false;
  private boosting = false;

  readonly ports: readonly RcsPort[];
  readonly rcs = { value: new Float32Array(MAX_RCS_PORTS * 4) };

  constructor(engines: readonly EngineMount[], ports: readonly RcsPort[] = []) {
    this.ports = ports;
    for (const [index, port] of ports.entries()) port.position.toArray(this.rcs.value, index * 4);
    this.mounts = { value: engines.map(({ x, y, z, radius }) => new Vector4(x, y, z, radius)) };
    this.key = `engine-light-${engines.length}-${ports.length}`;
  }

  updatePorts(demand: ManeuverDemand, time: number, reduced: boolean) {
    // Paired valves share a rhythm. Small corrections pulse, full burns stay open.
    const pulse = reduced ? 0 : 1 - Math.sin(time * 32 + 0.7 * Math.sin(time * 13));
    for (let i = 0; i < this.ports.length; i++) {
      const port = this.ports[i];
      if (port) this.rcs.value[i * 4 + 3] = portPower(port, demand, pulse);
    }
  }

  update(
    time: number,
    power: number,
    tint: number,
    white: number,
    jumping: boolean,
    reduced: boolean,
    continuous = false,
  ) {
    const dt = this.time === null ? -1 : time - this.time;
    this.time = time;
    const thrust = Math.min(1, power);
    const boost = Math.min(1, Math.max(0, (power - 1) / 1.4));
    const load = thrust * 0.52 + boost * 0.48;
    const heat = this.thermal;
    // The jump already has its own two timed ignition bursts and cooling curve.
    if (reduced || jumping || dt < 0 || dt > 1) {
      heat.set(load, tint, 0, 1);
    } else {
      const ignite =
        (!this.running && power > 0.12) || (!continuous && !this.boosting && power > 1.12);
      heat.z = ignite ? 1 : heat.z * Math.exp(-dt / 0.15);
      const cooling = load < heat.x;
      heat.x += (load - heat.x) * (1 - Math.exp(-dt / (cooling ? 0.65 : 0.21)));
      // A throttle cut changes the plasma color before the collar has cooled.
      if (load >= heat.x - 0.01) heat.y = tint;
    }
    this.running = power > (this.running ? 0.035 : 0.12);
    this.boosting = power > (this.boosting ? 1.01 : 1.12);
    heat.w = reduced ? 1 : 1 + 0.055 * Math.sin(time * 17) + 0.04 * Math.sin(time * 29);
    const energy = (0.52 * thrust + 0.38 * boost + 0.32 * white + 0.28 * heat.z) * heat.w;
    this.light.value.set(energy, tint, white, heat.x);
  }

  apply(shader: Parameters<AssetSurfaceEffect['apply']>[0], material: string) {
    const count = this.mounts.value.length;
    if (!count) return;
    Object.assign(shader.uniforms, {
      uRcs: this.rcs,
      uRcsAxis: { value: this.ports.map((port) => port.exhaust) },
      uEngineFrame: this.frame,
      uEngineMounts: this.mounts,
      uEngineLight: this.light,
      uEngineBaffle: { value: Number(material === 'Ion') },
      uMetalTint: { value: this.thermal },
    });
    // GLB parts have independent origins and quantization scales. Undo only the
    // rigid ship transform, keeping the part transforms in socket coordinates.
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uEngineFrame;
        varying vec3 vEnginePosition;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec3 partOffset = modelMatrix[3].xyz - uEngineFrame[3].xyz;
        vEnginePosition = transpose(mat3(uEngineFrame)) * (mat3(modelMatrix) * transformed + partOffset);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uEngineFrame;
        uniform vec4 uEngineMounts[${count}], uEngineLight, uMetalTint;
        uniform vec3 uRcsAxis[${this.ports.length || 1}];
        uniform vec4 uRcs[${MAX_RCS_PORTS}];
        uniform float uEngineBaffle;
        varying vec3 vEnginePosition;
        ${exhaustColorGLSL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 plasma = mix(exhaustBodyColor(uEngineLight.y), vec3(.12,.62,1.), uEngineLight.z);
        vec3 metal = mix(plasma, exhaustBodyColor(uMetalTint.y), (1. - uEngineLight.z) * smoothstep(.0,.32,uEngineLight.w));
        vec3 localNormal = transpose(mat3(viewMatrix) * mat3(uEngineFrame)) * normal;
        for (int i = 0; i < ${count}; ++i) {
          vec4 mount = uEngineMounts[i];
          vec3 p = (vEnginePosition - mount.xyz) / mount.w;
          float d2 = dot(p,p);
          if (d2 > 64.) continue;
          float radial = length(p.xy);
          float collar = (1. - smoothstep(1.05, 1.63, radial)) * (1. - smoothstep(.1, 1.7, abs(p.z)));
          // Ion is also used for navigation lamps. Only dim the recessed exhaust baffle.
          if (uEngineBaffle > .5 && radial < 1.2 && abs(p.z) < 2.) {
            float slots = smoothstep(-.7, -.1, cos(atan(p.y,p.x) * 12.));
            outgoingLight = (.072 + .43 * uEngineLight.w) * (.12 + .88 * slots) * metal;
          } else {
            vec3 incident = normalize(vec3(0.,0.,1.4) - p);
            float facing = max(0., dot(localNormal,incident));
            float falloff = exp(-d2 * .049) * (1. - smoothstep(36.,64.,d2));
            vec3 bounce = (.17 + .83 * facing) * (.32 + .62 * diffuseColor.rgb) * plasma;
            // The machined lip stays darker than the hot baffle behind it.
            outgoingLight += bounce * falloff * uEngineLight.x * (1. - .74 * collar);
            outgoingLight += metal * collar * uEngineLight.w * .068;
          }
        }
        // Stamp small recessed metal ports directly on the panel. Light only
        // the exhaust-facing side, so thin wings stay dark underneath.
        float portAA = clamp(.45 * length(fwidth(vEnginePosition)), .003, .045);
        float jetDetail = 1. - smoothstep(48., 100., vViewPosition.z);
        if (jetDetail > 0.) {
          for (int i = 0; i < ${this.ports.length}; ++i) {
            vec4 port = uRcs[i];
            vec3 delta = vEnginePosition - port.xyz;
            float d2 = dot(delta, delta);
            if (d2 > 1.44) continue;
            float facing = dot(localNormal, uRcsAxis[i]);
            float d = sqrt(d2);
            float rim = smoothstep(.042 - portAA, .055 + portAA, d);
            float socket = 1. - smoothstep(.078 - portAA, .078 + portAA, d);
            vec3 steel = outgoingLight * (.04 + .41 * rim) + vec3(.08,.11,.14) * rim;
            outgoingLight = mix(outgoingLight, steel, socket * smoothstep(0., .6, facing) * jetDetail);
            float spill = exp(-d2 * 5.) * (.24 + .8 * diffuseColor.g);
            outgoingLight += jetDetail * port.w * (vec3(.17,.57,1.) * spill * smoothstep(-.6,.5,facing)
              + vec3(1.,1.5,2.) * (1. - rim) * max(0., facing));
          }
        }
        #include <opaque_fragment>`,
      );
  }
}
