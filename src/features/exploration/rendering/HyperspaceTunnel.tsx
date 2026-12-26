import { useFrame } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import {
  type AmbientLight,
  type Group,
  type Mesh,
  Object3D,
  type PointLight,
  type ShaderMaterial,
  type SpotLight,
  Vector2,
  Vector3,
} from 'three';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { hyperspaceLaneProgress } from '@/features/exploration/hyperspaceLane';
import {
  sampleTunnelLights,
  type TunnelLightSample,
} from '@/features/exploration/hyperspaceLighting';
import {
  createTunnelCourseSample,
  sampleTunnelCourse,
  sampleTunnelMotion,
  TUNNEL_STORM,
  TUNNEL_STREAMS,
  TUNNEL_VOLUME,
  type TunnelMotionSample,
} from '@/features/exploration/hyperspaceTunnelMotion';
import {
  jumpExposure,
  jumpFlash,
  jumpKick,
  jumpStretch,
} from '@/features/exploration/hyperspaceVisuals';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useExplorationStore } from '@/stores/explorationStore';

const vertex = /* glsl */ `
  varying vec2 vUv;
  uniform float uMaskDepth;
  void main() { vUv = uv; gl_Position = vec4(position.xy, uMaskDepth, 1.0); }
`;
const fragment = /* glsl */ `
  uniform float uFlowTime, uOpacity, uExposure, uMotion, uThroat;
  uniform float uCourse[${TUNNEL_VOLUME.steps}];
  uniform vec2 uLens, uDrift, uLightDirection, uPulse, uSpin;
  varying vec2 vUv;
  vec3 gradient(vec3 cell) {
    vec3 hash = fract(cell * vec3(0.1031, 0.1030, 0.0973));
    hash += dot(hash, hash.yxz + 33.33);
    return fract((hash.xxy + hash.yxx) * hash.zyx) * 2.0 - 1.0;
  }
  float lobe(vec3 cell, vec3 offset) {
    float falloff = max(0.6 - dot(offset, offset), 0.0);
    falloff *= falloff;
    return falloff * falloff * dot(gradient(cell), offset);
  }
  // Rounded gradient lobes on a tetrahedral lattice avoid the blocky silhouettes of value noise.
  float cloudNoise(vec3 p) {
    vec3 cell = floor(p + dot(p, vec3(1.0 / 3.0)));
    vec3 a = p - cell + dot(cell, vec3(1.0 / 6.0));
    vec3 order = step(a.yzx, a);
    vec3 reverseOrder = 1.0 - order.zxy;
    vec3 nearCorner = min(order, reverseOrder);
    vec3 farCorner = max(order, reverseOrder);
    return clamp(0.5 + 16.0 * (
      lobe(cell, a) +
      lobe(cell + nearCorner, a - nearCorner + 1.0 / 6.0) +
      lobe(cell + farCorner, a - farCorner + 1.0 / 3.0) +
      lobe(cell + 1.0, a - 0.5)
    ), 0.0, 1.0);
  }

  // Perspective accelerates the streaks toward the edges. Seed their shape by position in
  // the flow, so every streak holds together as it flies by and patterns freeze on pause.
  float lightStreams(vec2 ray, float speed, float lanes, float radius, float width, float seed) {
    float r = length(ray);
    if (r <= 0.08) return 0.0;
    float heading = atan(ray.y, ray.x + 0.00001) / 6.2831853;
    float depth = radius / r;
    float line = heading * lanes + log2(1.0 + r * 3.0) * 0.72;
    float lane = mod(floor(line), lanes);
    vec3 channel = 0.5 + 0.5 * gradient(vec3(lane, seed, -11.0));
    float travelSpeed = speed * mix(0.83, 1.17, channel.x);
    float spacing = mix(125.0, 205.0, channel.y);
    float travel = (depth - uFlowTime * travelSpeed) / spacing + channel.z;
    vec3 streak = 0.5 + 0.5 * gradient(vec3(lane, floor(travel), seed));
    float head = mix(0.03, 0.23, streak.x);
    float tail = head + mix(0.26, 0.68, streak.y);
    float packet = fract(travel);
    float passage = smoothstep(head, head + 0.11, packet)
      * (1.0 - smoothstep(head + 0.12, tail, packet));
    float position = fract(line);
    float across = position - mix(0.16, 0.84, streak.z);
    float blur = across / (width * mix(0.57, 1.32, streak.y));
    float glow = exp2(-3.0 * blur * blur) + 0.23 * exp2(-0.41 * blur * blur);
    float visible = smoothstep(0.08, 0.38, r) * (1.0 - smoothstep(1.55, 2.55, r));
    float edge = smoothstep(0.0, 0.14, min(position, 1.0 - position));
    float brightness = smoothstep(0.08, 0.3, streak.y) * (0.17 + streak.x * streak.x);
    return edge * glow * passage * visible * brightness;
  }

  void main() {
    if (uOpacity <= 0.0) discard;
    vec2 ray = (vUv * 2.0 - 1.0 + uDrift) * uLens;
    vec2 throat = ray - vec2(uThroat, 0.0);
    vec3 direction = normalize(vec3(ray, 1.0));
    float pathScale = 1.0 / direction.z;
    float footprint = max(length(dFdx(direction)), length(dFdy(direction)));
    vec2 lightDirection = normalize(uLightDirection);
    mat2 spin = mat2(uSpin.x, uSpin.y, -uSpin.y, uSpin.x);
    float cloudTravel = -uFlowTime * ${TUNNEL_STORM.cloudSpeed}.0;
    float wispTravel = -uFlowTime * ${TUNNEL_STORM.wispSpeed}.0;
    vec3 volume = vec3(0.0);
    float transmission = 1.0;
    float depth = ${TUNNEL_VOLUME.nearDepth};
    // Sample depth planes shared with the CPU's course samples. Opaque rays stop early.
    for (int step = 0; step < ${TUNNEL_VOLUME.steps}; step++) {
      float range = depth * pathScale;
      vec2 local = ray * depth - vec2(uCourse[step], 0.0);
      float radius = length(local);
      // The open eye stays volume-free. Each slice carries the same helical storm bands.
      if (radius > 3.1) {
        float z = depth + cloudTravel;
        vec2 wall = spin * local;
        float bank = cloudNoise(vec3(wall * 0.081, z * 0.046));
        float winding = 0.62 * log2(radius / depth)
          + depth * 0.0105 + uFlowTime * 0.102 + (bank - 0.5) * 0.26;
        vec2 spiral = mat2(cos(winding), sin(winding), -sin(winding), cos(winding)) * (wall / radius);
        // The third angular harmonic forms three broad arms. A lower harmonic varies their strength.
        float crest = spiral.x * (4.0 * spiral.x * spiral.x - 3.0) * 0.88
          + dot(spiral, vec2(0.10, 0.065));
        float ribbon = smoothstep(-0.88, 0.93, crest);
        float wallEdge = radius - (5.9 - bank * 2.2);
        float boundary = smoothstep(0.0, 3.6, wallEdge);
        float resolve = 1.0 - smoothstep(0.1, 0.45, footprint * range);
        // The narrow features run farther along the tunnel than across it.
        float filament = cloudNoise(
          vec3(wall * 0.34 + vec2(bank, -bank) * 0.7, (depth + wispTravel) * 0.025)
        );
        filament = mix(0.5, filament, resolve);
        float billow = bank + (filament - 0.5) * 0.18;
        float cloud = ribbon * (0.24 + 0.76 * smoothstep(0.26, 0.77, billow));
        float nearAir = smoothstep(3.0, 7.0, range) * (1.0 - smoothstep(23.0, 52.0, range));
        float wisp = ribbon * smoothstep(0.46, 0.82, filament) * nearAir * uMotion;
        float cloudDensity = 0.22 * cloud;
        float wispDensity = 0.17 * wisp;
        float density = cloudDensity + wispDensity;
        float opacity = 1.0 - exp(-boundary * density * range * ${TUNNEL_VOLUME.stepGrowth - 1});
        vec2 radial = local / radius;
        float key = pow(max(0.0, dot(radial, lightDirection)), 2.0);
        float fill = pow(max(0.0, dot(radial, -lightDirection)), 2.0);
        float rim = exp(-abs(wallEdge - 1.3) * 0.22);
        float edgeLight = smoothstep(0.17, 0.95, ribbon) * (0.29 + rim * 0.71);
        float backlight = edgeLight * (0.25 + 0.75 * smoothstep(0.30, 0.76, billow))
          * (0.44 + key * (0.62 + uPulse.x * 0.44) + fill * uPulse.y * 0.24);
        vec3 stormLight = mix(vec3(0.057, 0.17, 0.65), vec3(0.24, 0.75, 1.32), key);
        vec3 bankColor = vec3(0.006, 0.01, 0.045) + stormLight * (0.095 + backlight);
        vec3 wispColor = mix(vec3(0.14, 0.34, 0.94), vec3(0.6, 1.14, 1.45), key);
        vec3 scatter = mix(bankColor, wispColor, wispDensity / max(density, 0.001));
        volume += transmission * opacity * scatter;
        transmission *= 1.0 - opacity;
      }
      if (transmission < 0.025) break;
      depth *= ${TUNNEL_VOLUME.stepGrowth};
    }
    float eye = dot(throat, throat);
    vec3 color = volume + transmission * vec3(0.002, 0.005, 0.024);
    vec3 eyeLight = vec3(0.013, 0.045, 0.21) * exp(-eye * 18.0)
      + vec3(0.026, 0.22, 0.69) * exp(-eye * 130.0)
      + vec3(0.19, 0.8, 1.35) * exp(-eye * 580.0)
      + vec3(2.4, 3.0, 3.8) * exp(-eye * 5100.0);
    color += mix(0.52, 1.0, transmission) * eyeLight;
    if (uMotion > 0.0) {
      // Start both layers at the distant eye and guide the near ends toward the local course.
      float bend = uThroat - uCourse[${TUNNEL_STREAMS.slice}] / ${TUNNEL_STREAMS.depth};
      vec2 streamRay = throat + vec2(bend * smoothstep(0.16, 1.12, length(throat)), 0.0);
      float haze = lightStreams(throat, ${TUNNEL_STORM.streamSpeed}.0, 17.0, 17.0, 0.21, 2.7);
      float streaks = lightStreams(streamRay, ${TUNNEL_STORM.streakSpeed}.0, 31.0, 22.0, 0.082, 9.1);
      // Soft veils fill the middle distance, with faster, brighter streaks in the foreground.
      vec3 rush = vec3(0.035, 0.17, 0.58) * haze + vec3(0.28, 0.82, 1.32) * streaks;
      color += rush * smoothstep(0.72, 1.0, uOpacity) * (1.0 - 0.65 * uExposure);
    }
    // One spatial wipe runs forward on entry and backward on exit, beneath the white peak.
    // Both endpoints are exact, preserving the opaque handoff.
    float screenRadius = clamp(length(vUv * 2.0 - 1.0) / 1.414214, 0.0, 1.0);
    float mask = mix(uOpacity, smoothstep(screenRadius * 0.76, screenRadius * 0.76 + 0.24, uOpacity), uMotion);
    float crest = 4.0 * mask * (1.0 - mask);
    color += vec3(0.12, 0.38, 0.7) * crest * uExposure * 1.4;
    color *= 1.0 + uExposure * 0.65;
    gl_FragColor = vec4(color, mask);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A depth-tested mask preserves the nearby ship/cockpit while occluding the distant world. */
export function HyperspaceTunnel({ session }: { session: FlightSession }) {
  const hullLight = useContext(FlightLightingContext)?.uTunnelKey.value;
  const group = useRef<Group>(null);
  const warmed = useRef(false);
  const material = useRef<ShaderMaterial>(null);
  const flash = useRef<Mesh>(null);
  const flashMaterial = useRef<ShaderMaterial>(null);
  const light = useRef<AmbientLight>(null);
  const reflection = useRef<SpotLight>(null);
  const fill = useRef<PointLight>(null);
  const right = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(), []);
  const back = useMemo(() => new Vector3(), []);
  const aim = useMemo(() => new Object3D(), []);
  const lamps = useMemo<TunnelLightSample>(() => ({ x: 8, y: 2.4, z: 5, pulse: 0, fill: 0 }), []);
  const motion = useMemo<TunnelMotionSample>(() => ({ flowTime: 0, spinCos: 1, spinSin: 0 }), []);
  const course = useMemo(createTunnelCourseSample, []);
  const reduced = useReducedMotion();
  const flashUniforms = useMemo(() => ({ uExposure: { value: 0 } }), []);
  const uniforms = useMemo(
    () => ({
      uFlowTime: { value: 0 },
      uCourse: { value: new Float32Array(TUNNEL_VOLUME.steps) },
      uThroat: { value: 0 },
      uSpin: { value: new Vector2(1, 0) },
      uMaskDepth: { value: -0.477 },
      uOpacity: { value: 0 },
      uMotion: { value: 1 },
      uExposure: { value: 0 },
      uLens: { value: new Vector2(1, 1) },
      uDrift: { value: new Vector2() },
      uLightDirection: { value: new Vector2(1, 0) },
      uPulse: { value: new Vector2() },
    }),
    [],
  );
  useFrame(({ camera }) => {
    const jump = session.exploration.jump;
    if (!group.current) return;
    // Link the actual hull/cockpit and shadow variants behind the chart. The
    // idle clock gives zero exposure and zero light, even after an aborted jump.
    const chart = useExplorationStore.getState().overlay === 'galaxy';
    const warm = chart && !warmed.current && !jump.busy;
    warmed.current = chart;
    group.current.visible = jump.busy || warm;
    if (!group.current.visible) {
      hullLight?.set(0, 0, 0, 0);
      return;
    }
    const time = reduced ? 0 : jump.flightElapsed + (jump.variation % 1000) * 0.1;
    sampleTunnelLights(time, reduced, lamps);
    sampleTunnelMotion(time, reduced, motion);
    const target = material.current?.uniforms;
    if (target?.uCourse && target.uThroat) {
      const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
      sampleTunnelCourse(session.journey.chartRoute, progress, reduced, course);
      target.uCourse.value.set(course.offsets);
      target.uThroat.value = course.throat;
    }
    // Match the logarithmic depth of an 80 m foreground boundary.
    if (target?.uMaskDepth)
      target.uMaskDepth.value = (2 * Math.log2(81)) / Math.log2(camera.far + 1) - 1;
    if (target?.uFlowTime) target.uFlowTime.value = motion.flowTime;
    if (target?.uSpin) target.uSpin.value.set(motion.spinCos, motion.spinSin);
    if (target?.uLightDirection) target.uLightDirection.value.set(lamps.x, lamps.y);
    if (target?.uPulse) target.uPulse.value.set(lamps.pulse, lamps.fill);
    if (target?.uDrift) {
      const { sway, heave, rattle } = session.journey.turbulence;
      target.uDrift.value.set(
        reduced ? 0 : sway * 0.085 + rattle * 0.016,
        reduced ? 0 : heave * 0.071 - rattle * 0.012,
      );
    }
    if (target?.uOpacity) target.uOpacity.value = jump.coverage;
    if (target?.uMotion) target.uMotion.value = reduced ? 0 : 1;
    const exposure = jumpExposure(jump, reduced);
    // Reuse the exact bank that drives the cloud shader and the shadowed spotlight.
    // Leave the short white crossing flash to the existing exposure envelope.
    hullLight?.set(lamps.x, lamps.y, lamps.pulse, jump.coverage * (1 - exposure));
    const crossingFlash = jumpFlash(jump, reduced);
    if (target?.uExposure) target.uExposure.value = crossingFlash;
    if (flash.current) flash.current.visible = crossingFlash > 0;
    if (flashMaterial.current?.uniforms.uExposure)
      flashMaterial.current.uniforms.uExposure.value = crossingFlash;
    uniforms.uLens.value.set(
      1 / camera.projectionMatrix.elements[0],
      1 / camera.projectionMatrix.elements[5],
    );
    if (light.current) {
      light.current.color.setRGB(
        0.07 + exposure * 0.93,
        0.3 + exposure * 0.7,
        0.55 + exposure * 0.45,
      );
      light.current.intensity =
        jump.coverage * 0.08 +
        (1 - jump.coverage) * (reduced ? 0 : jumpStretch(jump) * 0.6) +
        exposure * 1.8;
    }
    if (reflection.current) {
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      back.set(0, 0, 1).applyQuaternion(camera.quaternion);
      aim.position.copy(session.renderPosition).addScaledVector(up, 0.4);
      aim.updateMatrixWorld();
      reflection.current.position
        .copy(session.renderPosition)
        .addScaledVector(right, lamps.x)
        .addScaledVector(up, lamps.y)
        .addScaledVector(back, lamps.z);
      const blueRed = 0.1 + lamps.pulse * 0.12;
      const blueGreen = 0.62 + lamps.pulse * 0.12;
      reflection.current.color.setRGB(
        blueRed + (1 - blueRed) * exposure,
        blueGreen + (1 - blueGreen) * exposure,
        1,
      );
      reflection.current.intensity =
        jump.coverage * (120 + lamps.pulse * 700) +
        (reduced ? 0 : jumpStretch(jump) * 18) +
        exposure * 1400;
      reflection.current.shadow.needsUpdate = !session.exploration.isSuspended;
      if (fill.current) {
        fill.current.position
          .copy(session.renderPosition)
          .addScaledVector(right, -lamps.x * 0.7)
          .addScaledVector(up, -lamps.y * 0.5)
          .addScaledVector(back, 2);
        const brakingGlow =
          jump.phase === 'EXITING' && jump.arrivalReady && !reduced ? jumpKick(jump) * 55 : 0;
        fill.current.intensity =
          jump.coverage * (10 + lamps.fill * 35) + exposure * 120 + brakingGlow;
      }
    }
  });
  return (
    <group ref={group} visible={false}>
      <ambientLight ref={light} color="#649de3" intensity={0} />
      <primitive object={aim} />
      <spotLight
        ref={reflection}
        target={aim}
        color="#8bcaff"
        intensity={0}
        distance={32}
        angle={1.05}
        penumbra={0.9}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-camera-near={0.5}
        shadow-camera-far={32}
        shadow-bias={-0.0002}
        shadow-normalBias={0.018}
        shadow-autoUpdate={false}
      />
      <pointLight ref={fill} color="#326de8" intensity={0} distance={28} />
      <mesh renderOrder={10} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          ref={material}
          vertexShader={vertex}
          fragmentShader={fragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh ref={flash} renderOrder={40} frustumCulled={false} visible={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          ref={flashMaterial}
          uniforms={flashUniforms}
          transparent
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
          vertexShader={`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`}
          fragmentShader={`
            uniform float uExposure;
            void main() {
              // A brief crossing flash seals the thick beams' gaps and overexposes the hull.
              // Beam buildup stays in the star shader; the world mask remains independent.
              gl_FragColor = vec4(vec3(1.0), uExposure);
            }
          `}
        />
      </mesh>
    </group>
  );
}
