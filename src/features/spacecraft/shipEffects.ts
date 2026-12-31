import { MathUtils } from 'three';
import { lampColors, lampNames, signalGLSL } from './navigationLights';
import { MAX_RCS_PORTS, type RcsPort } from './rcs';
import type { EngineMount, HullLighting } from './spacecraftLighting';

export const SPARKS_PER_ENGINE = 144;
const wakeSegments = 8;
export const MAX_ENGINE_POWER = 5;
const EXTRA_PLUME_POWER = 1.4;

export interface EngineAppearance {
  /** A continuous drive has no secondary ignition when its plume brightens. */
  readonly continuous?: boolean;
  power: number;
  tint: number;
  speed: number;
}

export interface JumpExhaustAppearance {
  time: number | null;
  timeOffset: number;
  power: number;
  speed: number;
  tint: number;
  white: number;
  drive: number;
  trailStrength: number;
  wake: number;
  wakeLength: number;
  wakeBendX: number;
  wakeBendY: number;
  wakeTailTint: number;
  wakeTailWhite: number;
  sparks: number;
  burstAge: number;
  burstSpread: number;
}

export function visualEnginePower(power: number) {
  return Number.isFinite(power) ? Math.min(MAX_ENGINE_POWER, Math.max(0, power)) : 0;
}

export function exhaustSpeedFactor(speed: number) {
  const metresPerSecond = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  return metresPerSecond / (metresPerSecond + 350);
}

export function exhaustPlumeLength(power: number, speedFactor: number) {
  const thrust = Math.min(1, power);
  const boost = Math.min(1, (power - thrust) / EXTRA_PLUME_POWER);
  return thrust * (1.05 + speedFactor * 1.12 + boost * 1.85);
}

/** Normal throttle spans 0..1; boost has a distinct, brighter exhaust envelope. */
export function engineEffectPower(throttle: number, boosting: boolean) {
  const power = Math.min(1, visualEnginePower(throttle));
  return boosting ? EXTRA_PLUME_POWER + power : power;
}

/** Reuse the blue / amber / crimson ramp. Load already follows the drive spool,
 * so a fast ship with its engines cut cools even while it still has momentum. */
export function sampleContinuousExhaust(
  out: EngineAppearance,
  enginePower: number,
  speed: number,
  amberSpeed: number,
  maximumSpeed: number,
) {
  const load = Math.min(1, visualEnginePower(enginePower));
  out.speed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const amber = MathUtils.smoothstep(out.speed, 0, amberSpeed);
  const crimson = MathUtils.smoothstep(out.speed, amberSpeed, maximumSpeed);
  out.tint = MathUtils.smoothstep(load, 0, 1) * (amber + crimson);
  out.power = load + EXTRA_PLUME_POWER * (out.tint / 2);
}

/** Presentation-only boost blend; the shared effect clock freezes it with flight. */
export class EngineBoostAnimation {
  private progress = 0;
  private time: number | null = null;

  get boostMix() {
    return this.progress * this.progress * (3 - 2 * this.progress);
  }

  /** Combat tops out at amber. Numeric Sublight boost levels continue to crimson. */
  exhaustTint(boostLevel: number | 'combat') {
    return this.boostMix * (boostLevel === 'combat' ? 1 : 1 + boostLevel);
  }

  update(throttle: number, boosting: boolean, time: number, reducedMotion = false) {
    const target = boosting ? 1 : 0;
    if (reducedMotion || this.time === null || time < this.time) {
      this.progress = target;
    } else {
      const step = (time - this.time) / 0.4;
      this.progress += Math.max(-step, Math.min(step, target - this.progress));
    }
    this.time = time;
    const normal = engineEffectPower(throttle, false);
    return normal + (engineEffectPower(throttle, true) - normal) * this.boostMix;
  }
}

/** Fixed-capacity nozzle, plume, spark and running-lamp sprites. */
export function createShipEffectAttributes(
  engines: readonly EngineMount[],
  lighting: Pick<HullLighting, 'markers'>,
  withJumpWake = false,
  ports: readonly RcsPort[] = [],
  lampScale = 1,
) {
  const count =
    engines.length * (3 + SPARKS_PER_ENGINE + (withJumpWake ? wakeSegments : 0)) +
    lighting.markers.length +
    ports.length;
  const origins = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const parameters = new Float32Array(count * 3);
  let index = 0;
  let sparkSeed = 0x9e3779b9;
  const add = (x: number, y: number, z: number, radius: number, kind: number, seed = 0) => {
    origins.set([x, y, z], index * 3);
    colors.set([0.018, 0.18, 1], index * 3);
    parameters.set([radius, kind, seed], index * 3);
    index++;
  };
  for (const [engine, mount] of engines.entries()) {
    // Kind 3 is a physical nozzle disc; kind 0 is its camera-facing optical halo.
    add(mount.x, mount.y, mount.z + 0.025, mount.radius * 0.94, 3);
    add(mount.x, mount.y, mount.z + 0.06, mount.radius * 2.6, 0);
    add(mount.x, mount.y, mount.z, mount.radius * 1.46, 2);
    if (withJumpWake) {
      // Adjacent strips share their vertices and seed without subdividing every spark.
      for (let segment = 0; segment < wakeSegments; segment++) {
        add(mount.x, mount.y, mount.z + 0.46, mount.radius * 1.2, 5 + segment, engine);
      }
    }
    for (let spark = 0; spark < SPARKS_PER_ENGINE; spark++) {
      // Seed widths once per hull. The distribution favors embers, with a few thick sparks.
      sparkSeed = (Math.imul(sparkSeed, 1664525) + 1013904223) >>> 0;
      const size = sparkSeed / 0x100000000;
      const radiusFactor = 0.06 + 0.245 * size * size;
      add(
        mount.x,
        mount.y,
        mount.z + 0.095 + mount.radius * 0.23,
        mount.radius * radiusFactor,
        4,
        engine * SPARKS_PER_ENGINE + spark,
      );
    }
  }
  for (const { name, position } of lighting.markers) {
    const channel = lampNames.indexOf(name);
    const radius =
      channel < 2 ? 0.61 : channel === 2 ? 0.43 : channel < 5 ? 0.875 : channel < 7 ? 0.935 : 0.745;
    add(position.x, position.y, position.z, radius * lampScale, 1, channel);
    lampColors[name].toArray(colors, (index - 1) * 3);
  }
  for (const [slot, { position, exhaust }] of ports.entries()) {
    add(position.x, position.y, position.z, 0.39, -1, slot);
    exhaust.toArray(colors, (index - 1) * 3);
  }
  return { count, origins, colors, parameters };
}

export const shipEffectVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec4 uRcs[${MAX_RCS_PORTS}];
  uniform vec4 uThermal;
  uniform float uPower, uPhase, uViewportHeight;
  ${signalGLSL}
  uniform float uTime, uMotion, uPlumeLength, uSpeedFactor;
  uniform float uJumpWhite, uJumpWake, uSparkGain, uBurstAge, uBurstSpread;
  uniform float uJumpDrive, uWakeLength;
  uniform vec2 uWakeBend;
  attribute vec3 aOrigin, aColor;
  attribute vec3 aParameters;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vKind, vGain, vSeed, vSparkWhite;
  varying vec3 vPlumeEye, vPlumeRay;
  varying float vPlumeDepth;
  float sparkHash(float seed) {
    float value = fract(seed * 0.1031);
    value *= value + 33.33;
    return fract(value * (value + value));
  }
  void main() {
    vUv = position.xy;
    vColor = aColor;
    vKind = aParameters.y;
    vSeed = aParameters.z + uPhase + dot(aOrigin, vec3(0.103, 0.307, 0.157));
    vSparkWhite = uJumpWhite;
    vGain = 1.0;
    vPlumeEye = vPlumeRay = vec3(0.0);
    vPlumeDepth = 0.0;
    vec3 origin = aOrigin;
    float radius = aParameters.x;
    float kind = aParameters.y;
    bool jet = kind < -0.5;
    bool plume = kind > 1.5 && kind < 2.5;
    bool wake = kind > 4.5;
    bool spark = kind > 3.5 && !wake;
    bool nozzle = kind > 2.5 && !spark && !wake;
    // Leave a faint nozzle core at idle and grow the flame and halo off idle.
    float glowRamp = smoothstep(0.0, 0.5, uPower);
    float glowPower = min(uPower, 2.4);
    vec3 exhaustAxis = vec3(0.0, 0.0, 1.0);
    float flare = uThermal.z;
    float boost = smoothstep(1.0, 2.4, uPower);
    float streakLength = 0.0;
    float sparkSize = 1.0;
    if (jet) {
      vGain = uRcs[int(aParameters.z)].w;
      if (vGain < .015) {
        gl_Position = vec4(2.,2.,2.,1.);
        #include <logdepthbuf_vertex>
        return;
      }
      exhaustAxis = aColor;
      streakLength = .42 + 1.16 * vGain;
      radius *= .58 + .42 * vGain;
    } else if (wake) {
      vGain = uJumpWake * uMotion * 0.60;
      streakLength = uWakeLength;
      // Match the soft contrail width at both crossings, tightening at ignition.
      radius *= mix(1.38, 1.0, uJumpWhite);
      // Preserve the single straight quad on both crossings.
      bool curved = dot(uWakeBend, uWakeBend) > 0.000001;
      if (vGain < 0.002 || (!curved && kind > 5.5)) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #include <logdepthbuf_vertex>
        return;
      }
      if (curved) {
        float along = (kind - 5.0 + position.y * 0.5 + 0.5) / ${wakeSegments}.0;
        vUv.y = 2.0 * along - 1.0;
        origin.xy += uWakeBend * along * along;
      }
    } else if (spark) {
      // Burst timing is shared by small clusters. Every spark gets its own delay and lifetime.
      float slot = aParameters.z;
      bool pulse = uBurstAge >= 0.0
        && mod(slot, ${SPARKS_PER_ENGINE.toFixed(1)}) < 32.0 + uJumpDrive * 28.0;
      // Keep ignition and crossing bursts, leaving the steady jet mostly clear.
      float activity = max(flare, uJumpDrive);
      float fraction = min(1.0, 0.095 + 0.085 * boost + activity * 1.5);
      if (!pulse && (uMotion == 0.0 || glowRamp == 0.0 || sparkHash(slot + 8.3) > fraction)) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #include <logdepthbuf_vertex>
        return;
      }
      float cluster = floor(slot / 6.0) * 9.73 + uPhase * 17.3;
      float cadence = mix(6.8, 11.6, sparkHash(cluster + 2.3));
      float clock = uTime * cadence + sparkHash(cluster + 6.1);
      float burst = (pulse ? 0.0 : floor(clock) * 1.73) + cluster;
      float seed = burst + slot * 17.1;
      float strength = mix(0.67, 1.23, sparkHash(burst + 3.9));
      float streak = smoothstep(0.53, 0.92, sparkHash(seed + 12.1));
      float splinter = smoothstep(0.70, 0.99, sparkHash(seed + 15.4));
      float ignition = 0.018 + sparkHash(burst + 7.7) * 0.10 + sparkHash(seed + 11.2) * 0.12;
      float duration = mix(0.36, 0.70, sparkHash(seed + 14.6)) + streak * 0.055;
      float pulseDelay = uBurstSpread > 1.0 ? 0.31 : 0.14;
      float age = pulse
        ? clamp((uBurstAge - sparkHash(slot + 9.1) * pulseDelay) * 1.16, 0.0, 1.0)
        : clamp((fract(clock) - ignition) / duration, 0.0, 1.0);
      vSeed = streak;
      float detail = 1.0 - smoothstep(45.0, 135.0, length(modelViewMatrix[3].xyz));
      float sparkMask = smoothstep(0.0, 0.16, mix(0.31, 1.16, detail) - sparkHash(slot + 21.3))
        * smoothstep(0.0, 0.19, (0.42 + uSpeedFactor * 0.62 + uJumpDrive * 0.38) * strength
          - sparkHash(seed + 4.0));
      float life = smoothstep(0.0, 0.13, age)
        * (1.0 - smoothstep(mix(0.53, 0.79, sparkHash(seed + 19.3)), 1.0, age));
      vGain = uMotion * glowRamp * sqrt(min(1.0, uPower)) * sparkMask * life
        * strength * mix(0.47, 1.06, sparkHash(seed + 25.9)) * uSparkGain
        * mix(0.51, 1.0, activity);
      if (pulse) {
        vGain = uMotion * life * (0.56 + streak * 0.40);
        vSparkWhite = 1.0;
      }
      if (vGain < 0.002) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #include <logdepthbuf_vertex>
        return;
      }
      float angle = sparkHash(seed) * 6.283185;
      vec2 fan = vec2(cos(angle), sin(angle));
      float spread = 0.067 + uSpeedFactor * 0.26 + splinter * uSpeedFactor * 0.57;
      spread *= mix(0.27, 1.18, sparkHash(seed + 8.3)) * mix(1.0, 0.26, uJumpWhite);
      float reach = (0.25 + uPlumeLength * 0.64) * mix(0.23, 1.28, sparkHash(seed + 2.0));
      if (pulse) {
        spread = uBurstSpread * mix(0.68, 3.5, sparkHash(seed + 8.3));
        reach = mix(1.4, 4.3, sparkHash(seed + 2.0));
      } else {
        reach *= 0.87 + flare * 0.5 + uJumpWhite * 0.21;
      }
      vec2 sideways = vec2(-fan.y, fan.x) * (sparkHash(seed + 23.8) - 0.5)
        * (0.09 + uSpeedFactor * 0.21);
      float travel = age * (pulse ? 2.0 - age : 1.24 - 0.24 * age);
      vec2 axialSpread = fan * spread;
      exhaustAxis = vec3(axialSpread + sideways * (2.0 * travel), reach);
      origin += vec3((axialSpread + sideways * travel) * travel, reach * travel);
      origin.xy += fan * sparkHash(seed + 10.1) * radius * 1.55;
      sparkSize = mix(0.54, 1.40, sparkHash(seed + 5.7));
      radius *= mix(1.0, 1.45, streak) * mix(1.0, 0.66, age) * sparkSize;
      streakLength = (0.052 + streak * 0.065 + uSpeedFactor * (0.12 + streak * 0.43))
        * mix(0.62, 1.36, sparkHash(seed + 29.5)) * (1.0 - age * 0.47)
        * (pulse ? 1.55 + uJumpDrive : 1.0 + uJumpWhite * 0.65 + uJumpDrive * 1.8);
    } else if (nozzle) {
      vGain = 1.0;
    } else if (plume) {
      origin.z += uPlumeLength * 0.43;
      radius *= 0.87 + uSpeedFactor * 0.14 + boost * 0.09 + flare * 0.14;
      vGain = (0.82 * min(uPower, 1.0) + 0.11 * boost + 0.26 * flare) * glowRamp
        * uThermal.w * (1.0 + uJumpDrive * 0.24);
    } else if (kind < 0.5) {
      radius *= 0.85 + glowPower * 0.22 + flare * 0.25;
      vGain = (0.09 + glowPower * 0.055 + flare * 0.14) * glowRamp * uThermal.w
        * (1.0 + uJumpDrive * 0.71);
    }
    vec4 center = modelViewMatrix * vec4(origin, 1.0);
    float depth = max(0.1, -center.z);
    float unitsPerPixel = 2.0 * depth / (projectionMatrix[1][1] * uViewportHeight);
    float pixels = kind < 0.5 ? 3.2 * glowRamp : (kind < 1.5 ? 2.1 : 0.0);
    radius = max(radius, min(8.0, unitsPerPixel * pixels));
    if (kind > 0.5 && kind < 1.5) {
      int channel = int(aParameters.z);
      vec3 eye = normalize(transpose(mat3(modelViewMatrix)) * -center.xyz);
      float facing = channel < 2 ? sign(origin.x) * eye.x * .68 - eye.z * .36 :
        channel == 2 ? eye.z : channel == 3 ? eye.y : channel == 4 ? -eye.y :
        channel < 7 ? .37 : -eye.z;
      vGain = lampGain(channel);
      if (channel == 3 || channel == 4) vGain = max(vGain, 1.58 * reflector(eye.xz));
      vGain *= smoothstep(-.48, .24, facing);
      if (vGain < .003) {
        gl_Position = vec4(2.,2.,2.,1.);
        return;
      }
      // Clear the recessed lenses without allowing a light through the far side.
      center.xyz += normalize(-center.xyz) * min(depth*.08, aParameters.x*.17);
      radius *= 1. + .084 * vGain;
    }
    if (nozzle) {
      vPlumeEye = transpose(mat3(modelViewMatrix)) * normalize(-center.xyz);
      center = modelViewMatrix * vec4(origin + vec3(position.xy * radius, 0.0), 1.0);
    } else if (plume) {
      // Perspective shifts the near end away from the screen centre. Bound the
      // projected displacement (delta.xy + slope * delta.z) at the nearest depth.
      vec3 extent = vec3(radius, radius, max(0.045, uPlumeLength * 0.5));
      vec3 axis = modelViewMatrix[2].xyz;
      vec2 slope = center.xy / depth;
      vec2 projectedAxis = axis.xy + slope * axis.z;
      float r2 = radius * radius;
      float stretch = extent.z * extent.z - r2;
      float depthRadius = sqrt(r2 + stretch * axis.z * axis.z);
      vec2 proxy = sqrt(r2 * (1.0 + slope * slope) + stretch * projectedAxis * projectedAxis);
      proxy *= depth / max(0.1, depth - depthRadius);
      mat3 toLocal = transpose(mat3(modelViewMatrix));
      vPlumeEye = toLocal * (-center.xyz) / extent;
      center.xy += position.xy * proxy;
      vPlumeRay = toLocal * center.xyz / extent;
      vPlumeDepth = depth;
      vGain *= smoothstep(0.65, 1.6, depth) * (1.0 - smoothstep(95.0, 240.0, depth));
    } else if (spark || wake || jet) {
      vec3 aft = normalize((modelViewMatrix * vec4(exhaustAxis, 0.0)).xyz);
      vec3 side = cross(aft, normalize(-center.xyz));
      side = dot(side, side) > 0.0001 ? normalize(side) : vec3(1.0, 0.0, 0.0);
      float along = vUv.y * 0.5 + 0.5;
      if (jet) {
        vGain *= 1. - smoothstep(48., 100., depth);
        // Keep a small visible throat when looking along the nozzle axis.
        vec3 view = normalize(-center.xyz);
        center.xyz += cross(view, side) * along * .22 * pow(abs(dot(view, aft)), 6.);
      } else if (spark) {
        radius = max(radius, min(0.14, unitsPerPixel * mix(0.61, 1.35, vSeed) * sparkSize));
        vGain *= 1.0 - smoothstep(90.0, 240.0, depth);
      } else {
        radius *= 0.93 + 0.95 * along;
      }
      center.xyz += aft * along * streakLength
        + side * position.x * radius;
    } else {
      center.xy += position.xy * radius;
    }
    if (spark || wake) vGain *= smoothstep(0.6, 1.8, -center.z);
    vGain *= 1.0 - smoothstep(1800.0, 4500.0, depth);
    // Let hardware clip sparks crossing the near plane; moving individual vertices offscreen
    // would turn a close flyby into a stretched triangle across the view.
    gl_Position = spark || wake || center.z < -0.1
      ? projectionMatrix * center : vec4(2.0, 2.0, 2.0, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

export const exhaustColorGLSL = /* glsl */ `
  vec3 exhaustColor(vec3 blue, vec3 amber, vec3 crimson, float tint) {
    return mix(mix(blue, amber, clamp(tint, 0.0, 1.0)), crimson, clamp(tint - 1.0, 0.0, 1.0));
  }
  vec3 exhaustBodyColor(float tint) {
    return exhaustColor(vec3(0.018, 0.14, 1.0), vec3(1.0, 0.34, 0.02), vec3(0.96, 0.012, 0.068), tint);
  }
  vec3 exhaustCoreColor(float tint) {
    return exhaustColor(vec3(0.37, 0.66, 1.0), vec3(1.0, 0.65, 0.20), vec3(1.0, 0.065, 0.14), tint);
  }
`;

export const shipEffectFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec4 uThermal;
  uniform float uLodOpacity;
  uniform float uTime, uMotion, uExhaustTint, uJumpWhite, uPower;
  uniform float uWakeTailTint, uWakeTailWhite;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vKind, vGain, vSeed, vSparkWhite;
  varying vec3 vPlumeEye, vPlumeRay;
  varying float vPlumeDepth;
  ${exhaustColorGLSL}
  void main() {
    #include <logdepthbuf_fragment>
    if (vGain < 0.002) discard;
    float time = uTime * uMotion;
    if (vKind < -.5) {
      float t = vUv.y * .5 + .5;
      float flow = t * 19. - time * 37. + vSeed * 5.;
      float noise = sin(flow) * .6 + sin(flow * 1.81 + vUv.x * 8.) * .4;
      float x = abs(vUv.x + .14 * noise * t);
      float width = .19 + sqrt(t) * (.66 + noise * .15);
      float mist = exp(-2. * x * x / (width * width)) * (1. - smoothstep(.1, 1., t));
      float core = exp(-68. * x * x) * (1. - smoothstep(.04, .52, t));
      float halo = exp(-5. * x * x - 11. * t);
      float alpha = mist * (.65 + noise * .18) + core + .53 * halo;
      vec3 color = mix(vec3(.15,.55,1.), vec3(.92,.99,1.), min(1., core + .42 * mist));
      gl_FragColor = vec4(color, alpha * sqrt(vGain) * uLodOpacity);
    } else if (vKind > 4.5) {
      float along = vUv.y * 0.5 + 0.5;
      float eddy = sin(along * 16.0 - time * 12.0 + vSeed * 4.0);
      float radial = abs(vUv.x + eddy * along * 0.23);
      float haze = exp(-radial * radial * 3.9) * (1.0 - smoothstep(0.62, 1.0, radial));
      float spine = exp(-radial * radial * 27.0) * (1.0 - along);
      float alpha = haze * smoothstep(0.0, 0.07, along)
        * (1.0 - smoothstep(0.17, 1.0, along)) * (0.83 + eddy * 0.17);
      float tint = mix(uExhaustTint, uWakeTailTint, along);
      float white = mix(uJumpWhite, uWakeTailWhite, along);
      vec3 skirt = mix(exhaustBodyColor(tint), vec3(0.035, 0.36, 1.0), white);
      vec3 core = mix(exhaustCoreColor(tint), vec3(0.82, 0.96, 1.0), white);
      vec3 color = mix(skirt, core, spine);
      gl_FragColor = vec4(color, alpha * vGain * uLodOpacity);
    } else if (vKind > 3.5) {
      float along = vUv.y * 0.5 + 0.5;
      float across = abs(vUv.x) / mix(0.38, 0.93, along);
      float heat = exp(-across * across * 3.1) * (1.0 - smoothstep(0.86, 1.0, abs(vUv.x)));
      float head = smoothstep(0.0, mix(0.64, 0.40, vSeed), along)
        * (1.0 - smoothstep(0.72, 1.0, along));
      vec3 body = mix(exhaustCoreColor(uExhaustTint), vec3(0.20, 0.64, 1.0), vSparkWhite);
      vec3 hot = exhaustColor(vec3(0.67, 0.85, 1.0), vec3(1.0, 0.88, 0.57),
        vec3(1.0, 0.34, 0.44), uExhaustTint);
      hot = mix(hot, vec3(0.94, 0.98, 1.0), vSparkWhite);
      vec3 color = mix(body, hot, heat * along * (0.54 + vSeed * 0.28));
      gl_FragColor = vec4(color, heat * head * vGain * uLodOpacity);
    } else if (vKind > 1.5 && vKind < 2.5) {
      // Intersect in unit-sphere coordinates and integrate the compact plasma front to back.
      float rayScale = length(vPlumeRay);
      vec3 ray = vPlumeRay / rayScale;
      vec3 closest = cross(vPlumeEye, ray);
      float chord = 1.0 - dot(closest, closest);
      if (chord <= 0.0) discard;
      float reach = sqrt(chord);
      float centre = -dot(vPlumeEye, ray);
      float nearHit = max(0.0, centre - reach);
      float farHit = centre + reach;
      if (farHit <= nearHit) discard;
      float stride = (farHit - nearHit) / 8.0;
      float sampleDepth = nearHit + stride * 0.5;
      float firstGlow = farHit;
      float opacity = 0.0;
      vec3 light = vec3(0.0);
      vec3 bodyColor = mix(exhaustBodyColor(uExhaustTint), vec3(.045,.42,1.), uJumpWhite);
      vec3 coreColor = mix(exhaustCoreColor(uExhaustTint), vec3(.78,.97,1.), uJumpWhite);
      float boost = smoothstep(1.0, 2.4, uPower);
      for (int sampleIndex = 0; sampleIndex < 8; sampleIndex++) {
        vec3 p = vPlumeEye + ray * sampleDepth;
        float along = p.z * 0.5 + 0.43;
        // A tight axial jet inside a slower, independently seeded turbulent sheath.
        float flow = along * 15.0 - time * 16.0 + vSeed * 9.0;
        vec2 swirl = vec2(sin(flow + p.y * 3.6), sin(flow * 1.47 - p.x * 4.2));
        float taper = 1.0 - along * .74;
        float radial = length(p.xy - swirl * (.025 + along * .17)) / taper;
        float shear = sin(flow * 2.1 + radial * 6. + swirl.y * 1.8);
        float skirt = 1. - smoothstep(.16, .91 + .14 * shear, radial);
        float cells = .5 + .5 * cos(along * 21. - .35 * swirl.x);
        float pinch = boost * cells * cells;
        float axial = length(p.xy - swirl * .022) / taper;
        float core = 1. - smoothstep(.035, .46 - .17 * pinch, axial);
        float hot = core * (.88 - .36 * boost + .71 * pinch) * (1. - smoothstep(.13,.84,along));
        float flame = smoothstep(-.06,.025,along) * (1. - smoothstep(.32,.93,along));
        // Let the contrail show through before the ray leaves the plasma volume.
        flame *= 1. - smoothstep(.72, 1., dot(p,p));
        float density = (skirt * (.54 + .20 * shear + .14 * swirl.y)
          + core * (1.7 + pinch * 2.8)) * flame;
        float weight = (1.0 - opacity) * (1.0 - exp(-density * stride * 2.8));
        if (weight > 0.013) firstGlow = min(firstGlow, sampleDepth);
        vec3 column = mix(bodyColor * .68, coreColor, core);
        light += mix(column, vec3(1.4,1.48,1.6), min(1., hot * hot)) * weight;
        opacity += weight;
        sampleDepth += stride;
        if (opacity > 0.97) break;
      }
      if (opacity * vGain < 0.002) discard;
      #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
        if (vIsPerspective > 0.5) {
          float depth = firstGlow * vPlumeDepth / rayScale;
          gl_FragDepth = log2(1.0 + depth) * logDepthBufFC * 0.5;
        }
      #endif
      gl_FragColor = vec4(light / opacity, opacity * vGain * uLodOpacity);
    } else {
      float r2 = dot(vUv, vUv);
      if (r2 > 1.0) discard;
      float edge = 1.0 - smoothstep(0.65, 1.0, r2);
      float halo = exp(-r2 * 5.0);
      float core = exp(-r2 * 42.0);
      float heat = vKind < 0.5 || vKind > 2.5 ? uExhaustTint : 0.0;
      vec3 tint = exhaustColor(vColor, vec3(1.0, 0.35, 0.016), vec3(1.0, 0.012, 0.075), heat);
      vec3 hot = exhaustColor(
        vec3(0.82, 0.95, 1.0), vec3(1.0, 0.79, 0.41), vec3(1.0, 0.27, 0.32), heat
      );
      if (vKind < 0.5 || vKind > 2.5) {
        tint = mix(tint, vec3(0.13, 0.64, 1.0), uJumpWhite);
        hot = mix(hot, vec3(0.94, 0.98, 1.0), uJumpWhite);
      }
      vec3 radiance = tint * halo * 0.8 + hot * core * 1.6;
      if (vKind > 2.5) {
        // A recessed hot throat behind a stationary segmented injector ring.
        vec2 throat = vUv + vPlumeEye.xy * .31;
        float r = length(vUv);
        float bore = length(throat);
        float aa = clamp(fwidth(r), .012, .16);
        float slots = .5 + .5 * cos(atan(vUv.y, vUv.x) * 12.);
        float vanes = smoothstep(.16,.42,slots);
        float ring = 1. - smoothstep(.052, .052 + aa, abs(r - .82));
        float lip = 1. - smoothstep(.018, .018 + aa, abs(bore - .55));
        float load = min(1.,uPower);
        float pulse = uThermal.w * (1. + .08 * sin(time * 5. + vSeed * 9.));
        vec3 metal = mix(tint, exhaustBodyColor(uThermal.y), (1. - uJumpWhite) * smoothstep(.0,.32,uThermal.x));
        float chamber = exp(-bore * bore * 8.) * (1. - smoothstep(.5,.82,r));
        vec3 arc = mix(hot, vec3(1.25,1.3,1.45), smoothstep(.45,2.4,uPower));
        radiance = metal * ring * (.06 + .94 * vanes) * (.15 + .72 * uThermal.x);
        radiance += tint * lip * (.085 + load * .22);
        radiance += mix(tint, arc, load) * chamber * (.115 + .85 * load + .38 * uThermal.z);
        radiance *= pulse * pulse;
      } else if (vKind > 0.5 && vKind < 1.5) {
        // Apply the falloff in alpha after conversion to display space.
        radiance = vColor;
        edge *= 1.7 * exp(-123. * r2) + .42 * core + .084 * halo;
      }
      gl_FragColor = vec4(radiance, edge * vGain * uLodOpacity);
    }
    #include <colorspace_fragment>
  }
`;
