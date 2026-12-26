import type { EngineMount, HullLighting } from './spacecraftLighting';

export const SPARKS_PER_ENGINE = 144;
const wakeSegments = 8;
export const MAX_ENGINE_POWER = 5;

export interface EngineAppearance {
  power: number;
  tint: number;
  speed: number;
}

export interface JumpExhaustAppearance {
  time: number | null;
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
  const boost = Math.min(1, (power - thrust) / 1.4);
  return thrust * (0.38 + speedFactor * 1.28 + boost * 0.24);
}

/** Normal throttle spans 0..1; boost has a distinct, brighter exhaust envelope. */
export function engineEffectPower(throttle: number, boosting: boolean) {
  const power = Math.min(1, visualEnginePower(throttle));
  return boosting ? 1.4 + power : power;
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
  lighting: HullLighting,
  withJumpWake = false,
) {
  const count =
    engines.length * (3 + SPARKS_PER_ENGINE + (withJumpWake ? wakeSegments : 0)) +
    lighting.markers.length;
  const origins = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const parameters = new Float32Array(count * 3);
  let index = 0;
  let sparkSeed = 0x9e3779b9;
  const add = (x: number, y: number, z: number, radius: number, kind: number, seed = 0) => {
    origins.set([x, y, z], index * 3);
    // Navigation lamps carry the faction tint. The shader blends the blue engine base on boost.
    if (kind === 1) lighting.color.toArray(colors, index * 3);
    else colors.set([0.018, 0.18, 1], index * 3);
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
  for (const { position } of lighting.markers) {
    add(position.x, position.y, position.z, 0.46, 1);
  }
  return { count, origins, colors, parameters };
}

export const shipEffectVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uPower, uPhase, uViewportHeight, uCombatLights;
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
    bool plume = kind > 1.5 && kind < 2.5;
    bool wake = kind > 4.5;
    bool spark = kind > 3.5 && !wake;
    bool nozzle = kind > 2.5 && !spark && !wake;
    // Leave a faint nozzle core at idle and grow the flame and halo off idle.
    float glowRamp = smoothstep(0.0, 0.5, uPower);
    float glowPower = min(uPower, 2.4);
    vec3 exhaustAxis = vec3(0.0, 0.0, 1.0);
    float streakLength = 0.0;
    float sparkSize = 1.0;
    if (wake) {
      vGain = uJumpWake * uMotion * 0.60;
      streakLength = uWakeLength;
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
        * strength * mix(0.47, 1.06, sparkHash(seed + 25.9)) * uSparkGain;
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
        reach *= 1.0 + uJumpWhite * 0.65 + uJumpDrive * 1.45;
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
      vGain = mix(0.012, 0.12 + glowPower * 0.32, glowRamp) * (1.0 + uJumpDrive * 0.31);
    } else if (plume) {
      origin.z += uPlumeLength * 0.5;
      radius *= 0.78 + uSpeedFactor * 0.22;
      vGain = min(uPower, 2.4) * 0.32 * glowRamp * (1.0 + uJumpDrive * 0.37);
    } else if (kind < 0.5) {
      radius *= 0.53 + glowPower * 0.15;
      vGain = (0.028 + glowPower * 0.09) * glowRamp * (1.0 + uJumpDrive * 0.71);
    }
    vec4 center = modelViewMatrix * vec4(origin, 1.0);
    float depth = max(0.1, -center.z);
    float unitsPerPixel = 2.0 * depth / (projectionMatrix[1][1] * uViewportHeight);
    float pixels = kind < 0.5 ? 3.2 * glowRamp : (kind < 1.5 ? 2.1 : 0.0);
    radius = max(radius, min(8.0, unitsPerPixel * pixels));
    if (kind > 0.5 && kind < 1.5) radius *= 1.0 + uCombatLights * 0.45;
    if (nozzle) {
      center = modelViewMatrix * vec4(origin + vec3(position.xy * radius, 0.0), 1.0);
    } else if (plume) {
      // Project a tight proxy for the ellipsoid, then pass the view ray in its scaled local frame.
      vec3 extent = vec3(radius, radius, max(0.045, uPlumeLength * 0.5));
      float bound = max(radius, extent.z);
      vec2 axis = modelViewMatrix[2].xy;
      vec2 proxy = sqrt(radius * radius + (extent.z * extent.z - radius * radius) * axis * axis);
      proxy *= depth / max(0.2, depth - bound);
      mat3 toLocal = transpose(mat3(modelViewMatrix));
      vPlumeEye = toLocal * (-center.xyz) / extent;
      center.xy += position.xy * proxy * 1.04;
      vPlumeRay = toLocal * center.xyz / extent;
      vPlumeDepth = depth;
      vGain *= smoothstep(0.65, 1.6, depth) * (1.0 - smoothstep(95.0, 240.0, depth));
    } else if (spark || wake) {
      vec3 aft = normalize((modelViewMatrix * vec4(exhaustAxis, 0.0)).xyz);
      vec3 side = cross(aft, normalize(-center.xyz));
      side = dot(side, side) > 0.0001 ? normalize(side) : vec3(1.0, 0.0, 0.0);
      float along = vUv.y * 0.5 + 0.5;
      if (spark) {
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
  uniform float uLodOpacity;
  uniform float uTime, uMotion, uCombatLights, uExhaustTint, uJumpWhite;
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
    if (vKind > 4.5) {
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
      vec3 bodyColor = mix(exhaustBodyColor(uExhaustTint) * 0.84,
        vec3(0.07, 0.49, 1.0), uJumpWhite);
      vec3 coreColor = mix(exhaustCoreColor(uExhaustTint) * 1.18,
        vec3(0.92, 0.98, 1.22), uJumpWhite);
      for (int sampleIndex = 0; sampleIndex < 8; sampleIndex++) {
        vec3 p = vPlumeEye + ray * sampleDepth;
        float along = p.z * 0.5 + 0.5;
        float flow = along * 23.0 - time * 45.0 + vSeed * 6.283185;
        vec2 swirl = vec2(sin(flow + p.y * 3.6), sin(flow * 1.47 - p.x * 4.2));
        float radius = (0.96 - along * 0.46) * (0.86 + swirl.y * 0.22);
        float radial = length(p.xy - swirl * (0.08 + along * 0.21)) / radius;
        float skirt = (1.0 - smoothstep(0.34, 1.06, radial))
          * (1.0 - smoothstep(0.55, 1.0, along));
        float hot = (1.0 - smoothstep(0.07, 0.56, radial))
          * (1.0 - smoothstep(0.14, 0.67, along));
        float density = (skirt * 0.67 + hot * 0.63) * smoothstep(0.0, 0.15, along)
          * (0.74 + swirl.x * 0.26);
        float weight = (1.0 - opacity) * (1.0 - exp(-density * stride * 2.8));
        if (weight > 0.013) firstGlow = min(firstGlow, sampleDepth);
        light += mix(bodyColor, coreColor, hot) * weight;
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
        float rim = smoothstep(0.40, 0.56, r2) * (1.0 - smoothstep(0.70, 0.95, r2));
        vec3 nozzle = exhaustColor(
          vec3(0.45, 0.8, 1.2), vec3(1.25, 0.92, 0.40), vec3(1.25, 0.18, 0.24), heat
        );
        nozzle = mix(nozzle, vec3(0.92, 1.03, 1.26), uJumpWhite);
        radiance = mix(nozzle, tint * 1.3, smoothstep(0.05, 0.55, r2))
          + rim * tint * 0.45;
      } else if (vKind > 0.5 && vKind < 1.5) {
        vec3 combatRed = vec3(1.0, 0.055, 0.03) * (halo * 1.5 + core * 0.9);
        radiance = mix(radiance, combatRed, uCombatLights);
      }
      gl_FragColor = vec4(radiance, edge * vGain * uLodOpacity);
    }
    #include <colorspace_fragment>
  }
`;
