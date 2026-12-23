import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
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
import { SYSTEMS } from '@/features/exploration/data/systems';
import { galaxyChartRoute, hyperspaceLaneProgress } from '@/features/exploration/hyperspaceLane';
import {
  sampleTunnelLights,
  type TunnelLightSample,
} from '@/features/exploration/hyperspaceLighting';
import {
  createTunnelCourseSample,
  sampleTunnelCourse,
  sampleTunnelMotion,
  TUNNEL_VOLUME,
  type TunnelMotionSample,
} from '@/features/exploration/hyperspaceTunnelMotion';
import {
  jumpExposure,
  jumpFlash,
  jumpKick,
  jumpStretch,
  jumpTurbulence,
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
  float hash(vec3 p) {
    p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    if (uOpacity <= 0.0) discard;
    vec2 ray = (vUv * 2.0 - 1.0 + uDrift) * uLens;
    float radius = max(length(ray), 0.025);
    vec2 radial = ray / radius;
    vec3 direction = normalize(vec3(ray, 1.0));
    float pathScale = 1.0 / direction.z;
    float footprint = max(length(dFdx(direction)), length(dFdy(direction)));
    float keyPool = pow(max(0.0, dot(radial, normalize(uLightDirection))), 3.0);
    float fillPool = pow(max(0.0, dot(radial, -normalize(uLightDirection))), 2.0);
    vec3 volume = vec3(0.0);
    float transmission = 1.0;
    float depth = ${TUNNEL_VOLUME.nearDepth};
    // Sample depth planes shared with the CPU's course samples. Opaque rays stop early.
    for (int step = 0; step < ${TUNNEL_VOLUME.steps}; step++) {
      float range = depth * pathScale;
      // Negative flowTime brings fixed cloud features toward the viewer.
      float z = depth - uFlowTime * 22.0;
      vec2 wall = mat2(uSpin.x, uSpin.y, -uSpin.y, uSpin.x)
        * (ray * depth - vec2(uCourse[step], 0.0));
      float twist = z * 0.018 + sin(z * 0.08) * 0.4;
      wall = mat2(cos(twist), sin(twist), -sin(twist), cos(twist)) * wall;
      vec3 p = vec3(wall, z * 0.35);
      float broad = noise(p * 0.42);
      float boundary = smoothstep(3.8, 6.2, length(wall) + (broad - 0.5) * 3.2);
      if (boundary > 0.001) {
        float detail = noise(p * 1.2 + vec3(broad, -broad, broad) * 0.9);
        detail = mix(0.5, detail, 1.0 - smoothstep(0.2, 0.8, footprint * range));
        float cloud = smoothstep(0.38, 0.8, broad * 0.65 + detail * 0.35);
        float density = boundary * cloud * 0.16;
        float opacity = 1.0 - exp(-density * range * 0.28);
        float innerLight = (1.0 - exp(-range * 0.1)) * exp(-range * 0.018) * 0.7;
        float light = 0.08 + keyPool * (0.2 + uPulse.x * 1.2)
          + fillPool * uPulse.y * 0.2 + innerLight;
        float shade = 0.25 + (1.0 - broad) * 0.8;
        float illumination = 0.2 + detail * detail * 1.8;
        vec3 scatter = vec3(0.001, 0.008, 0.024)
          + vec3(0.004, 0.45, 0.58) * cloud * illumination * shade * light * 1.6;
        volume += transmission * opacity * scatter;
        transmission *= 1.0 - opacity;
      }
      if (transmission < 0.025) break;
      depth *= ${TUNNEL_VOLUME.stepGrowth};
    }
    vec2 throat = ray - vec2(uThroat, 0.0);
    vec3 distant = vec3(0.002, 0.025, 0.065)
      + vec3(0.08, 0.65, 0.55) * exp(-dot(throat, throat) * 850.0) * (0.75 + uPulse.y * 0.15);
    vec3 color = volume + transmission * distant;
    color *= 1.0 - smoothstep(0.55, 1.7, radius) * 0.2;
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
  const group = useRef<Group>(null);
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
  const sourceId = useExplorationStore((state) => state.jump.sourceId);
  const destinationId = useExplorationStore((state) => state.jump.destinationId);
  const route = useMemo(() => {
    const source = SYSTEMS.find((system) => system.id === sourceId);
    const destination = SYSTEMS.find((system) => system.id === destinationId);
    return source && destination ? galaxyChartRoute(source, destination, SYSTEMS) : null;
  }, [sourceId, destinationId]);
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
    group.current.visible = jump.busy;
    if (!jump.busy) return;
    const time = reduced ? 0 : jump.flightElapsed + (jump.variation % 1000) * 0.1;
    sampleTunnelLights(time, reduced, lamps);
    sampleTunnelMotion(time, reduced, motion);
    const target = material.current?.uniforms;
    if (target?.uCourse && target.uThroat) {
      const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
      sampleTunnelCourse(route, progress, reduced, course);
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
    if (target?.uDrift)
      target.uDrift.value.set(
        reduced ? 0 : jumpTurbulence(jump, 0) * 0.035,
        reduced ? 0 : jumpTurbulence(jump, 1) * 0.035,
      );
    if (target?.uOpacity) target.uOpacity.value = jump.coverage;
    if (target?.uMotion) target.uMotion.value = reduced ? 0 : 1;
    const exposure = jumpExposure(jump, reduced);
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
