import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import {
  type AmbientLight,
  type Group,
  type Mesh,
  Object3D,
  type PointLight,
  type ShaderMaterial,
  type SpotLight,
  Vector3,
} from 'three';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import {
  sampleTunnelLights,
  type TunnelLightSample,
  tunnelTime,
} from '@/features/exploration/hyperspaceLighting';
import {
  jumpExposure,
  jumpFlash,
  jumpKick,
  jumpStretch,
} from '@/features/exploration/hyperspaceVisuals';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useExplorationStore } from '@/stores/explorationStore';
import { useSceneStore } from '@/stores/sceneStore';
import { createTunnelPass } from './tunnelPass';
import { maskFragment } from './tunnelShaders';

const vertex = /* glsl */ `
  varying vec2 vUv;
  uniform float uMaskDepth;
  void main() { vUv = uv; gl_Position = vec4(position.xy, uMaskDepth, 1.0); }
`;
/** A depth-tested mask preserves the nearby ship/cockpit while occluding the distant world. */
export function HyperspaceTunnel({
  session,
  draws,
  cinematic,
}: {
  session: FlightSession;
  draws: { calls: number; triangles: number };
  cinematic: boolean;
}) {
  const hullLight = useContext(FlightLightingContext)?.uTunnelKey.value;
  const group = useRef<Group>(null);
  const warmed = useRef(false);
  const arrivalWarmed = useRef(false);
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
  const pass = useMemo(createTunnelPass, []);
  useEffect(() => () => pass.dispose(), [pass]);
  const reduced = useReducedMotion();
  const flashUniforms = useMemo(() => ({ uExposure: { value: 0 } }), []);
  const uniforms = useMemo(
    () => ({
      uTunnelImage: { value: pass.texture },
      uMaskDepth: { value: -0.477 },
      uOpacity: { value: 0 },
      uMotion: { value: 1 },
      uExposure: { value: 0 },
    }),
    [pass],
  );
  useFrame(({ camera, gl, scene }) => {
    draws.calls = draws.triangles = 0;
    const jump = session.exploration.jump;
    if (!group.current) return;
    // Link the actual hull/cockpit and shadow variants behind the chart. The
    // idle clock gives zero exposure and zero light, even after an aborted jump.
    const chart =
      useExplorationStore.getState().overlay !== null && session.exploration.canOpenMap('galaxy');
    const warm = chart && !warmed.current && !jump.busy;
    warmed.current = chart;
    // Queue the destination's normal lighting variant while the crossing still
    // covers the world. The arrival gate owns the actual readiness decision.
    if (jump.phase !== 'EXITING') arrivalWarmed.current = false;
    else if (!arrivalWarmed.current && jump.arrivalReady) {
      arrivalWarmed.current = true;
      if (gl.extensions.has('KHR_parallel_shader_compile')) {
        group.current.visible = false;
        try {
          gl.compile(scene, camera);
        } finally {
          group.current.visible = true;
        }
      }
    }
    group.current.visible = jump.busy || warm;
    if (!group.current.visible) {
      hullLight?.set(0, 0, 0, 0);
      return;
    }
    const time = reduced ? 0 : tunnelTime(jump);
    sampleTunnelLights(time, reduced, lamps, jump.coverage === 1);
    const target = material.current?.uniforms;
    // Match the logarithmic depth of an 80 m foreground boundary.
    if (target?.uMaskDepth)
      target.uMaskDepth.value = (2 * Math.log2(81)) / Math.log2(camera.far + 1) - 1;
    if (target?.uOpacity) target.uOpacity.value = jump.coverage;
    if (target?.uMotion) target.uMotion.value = reduced ? 0 : 1;
    const exposure = jumpExposure(jump, reduced);
    // Reuse the exact bank that drives the cloud shader and the shadowed spotlight.
    // Leave the short white crossing flash to the existing exposure envelope.
    hullLight?.set(lamps.x, lamps.y, lamps.pulse, jump.coverage * (1 - exposure));
    const crossingFlash = jumpFlash(jump, reduced);
    if (target?.uExposure) target.uExposure.value = crossingFlash;
    if (flash.current) flash.current.visible = warm || crossingFlash > 0;
    if (flashMaterial.current?.uniforms.uExposure)
      flashMaterial.current.uniforms.uExposure.value = crossingFlash;
    if (warm || jump.coverage > 0) {
      pass.render(
        gl,
        camera,
        session,
        lamps,
        time,
        reduced,
        useSceneStore.getState().graphics.dpr,
        exposure,
        cinematic,
      );
      draws.calls = gl.info.render.calls;
      draws.triangles = gl.info.render.triangles;
    }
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
      aim.position
        .copy(session.renderPosition)
        .add(session.journey.shipOffset)
        .addScaledVector(up, 0.4);
      aim.updateMatrixWorld();
      reflection.current.position
        .copy(session.renderPosition)
        .add(session.journey.shipOffset)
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
          .add(session.journey.shipOffset)
          .addScaledVector(right, -lamps.x * 0.7)
          .addScaledVector(up, -lamps.y * 0.5)
          .addScaledVector(back, 2);
        const brakingGlow =
          jump.phase === 'EXITING' && jump.arrivalReady && !reduced ? jumpKick(jump) * 55 : 0;
        // Keep the upper hull legible as the brighter cloud passes underneath.
        const bounce = Math.max(0, -lamps.y) * 4 * (1 - exposure);
        fill.current.intensity =
          jump.coverage * (10 + lamps.fill * 35 + bounce) + exposure * 120 + brakingGlow;
      }
    }
  });
  return (
    <group userData-profileGroup={import.meta.env.DEV && 'effects'} ref={group} visible={false}>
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
          fragmentShader={maskFragment}
          toneMapped={false}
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
