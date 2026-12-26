import { useFrame } from '@react-three/fiber';
import { type ReactNode, type RefObject, useContext, useMemo, useRef } from 'react';
import {
  type Group,
  type Material,
  Quaternion,
  type ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { jumpExposure, jumpStretch } from '@/features/exploration/hyperspaceVisuals';
import { COCKPIT_CANOPY, type CockpitPoint, canopySide } from '@/features/flight/cockpitGeometry';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';

function CanopyRib({
  from,
  to,
  width = 0.065,
  shadowDepth,
}: {
  from: CockpitPoint;
  to: CockpitPoint;
  width?: number;
  shadowDepth: Material;
}) {
  const pose = useMemo(() => {
    const start = new Vector3(...from),
      end = new Vector3(...to);
    const direction = end.clone().sub(start);
    return {
      position: start.add(end).multiplyScalar(0.5),
      quaternion: new Quaternion().setFromUnitVectors(
        new Vector3(0, 1, 0),
        direction.clone().normalize(),
      ),
      length: direction.length(),
    };
  }, [from, to]);
  return (
    <mesh
      position={pose.position}
      quaternion={pose.quaternion}
      castShadow
      receiveShadow
      customDepthMaterial={shadowDepth}
    >
      <boxGeometry args={[width, pose.length, width * 1.4]} />
      <meshStandardMaterial color="#344653" metalness={0.35} roughness={0.32} />
    </mesh>
  );
}

export function CockpitFrame({
  frameRef,
  visible,
  session,
  shadowDepth,
  combatLighting,
  children,
}: {
  frameRef: RefObject<Group | null>;
  visible: boolean;
  session: FlightSession;
  shadowDepth: Material;
  combatLighting: boolean;
  children?: ReactNode;
}) {
  const glass = useRef<ShaderMaterial>(null);
  const reduced = useReducedMotion();
  const tunnelKey = useContext(FlightLightingContext)?.uTunnelKey.value;
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uLight: { value: 0 },
      uTunnelKey: { value: new Vector4(0, 0, 0, 0) },
    }),
    [],
  );
  useFrame(() => {
    const target = glass.current?.uniforms;
    // The tunnel updates this vector in place later in the same frame.
    if (target?.uTunnelKey && tunnelKey) target.uTunnelKey.value = tunnelKey;
    const jump = session.exploration.jump;
    if (target?.uTime)
      target.uTime.value = reduced
        ? 0
        : jump.busy
          ? jump.flightElapsed + (jump.variation % 1000) * 0.1
          : session.exploration.world.time;
    if (target?.uLight)
      target.uLight.value =
        jump.coverage * 0.65 +
        (reduced ? 0 : jumpStretch(jump) * 0.25) +
        jumpExposure(jump, reduced) * 0.8;
  });
  return (
    <group ref={frameRef} visible={visible}>
      {children}
      {[-1, 1].map((side) => (
        <group key={side}>
          <CanopyRib
            shadowDepth={shadowDepth}
            from={canopySide(COCKPIT_CANOPY.sill, side)}
            to={canopySide(COCKPIT_CANOPY.shoulder, side)}
            width={0.085}
          />
          <CanopyRib
            shadowDepth={shadowDepth}
            from={canopySide(COCKPIT_CANOPY.shoulder, side)}
            to={canopySide(COCKPIT_CANOPY.brow, side)}
          />
          <CanopyRib
            shadowDepth={shadowDepth}
            from={canopySide(COCKPIT_CANOPY.brow, side)}
            to={COCKPIT_CANOPY.crown}
          />
          {/* Continue the side rib past the widened boost and hyperspace views. */}
          <CanopyRib
            shadowDepth={shadowDepth}
            from={canopySide(COCKPIT_CANOPY.shoulder, side)}
            to={[side * 4.7, 0.2, -0.75]}
            width={0.045}
          />
          <mesh
            position={[side * 1.25, 0.5, -1.9]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
            customDepthMaterial={shadowDepth}
          >
            <cylinderGeometry args={[0.075, 0.075, 0.025, 12]} />
            <meshStandardMaterial color="#52616b" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh
            position={[side * 0.83, -0.91, -1.5]}
            rotation={[-0.22, 0, side * 0.08]}
            castShadow
            receiveShadow
            customDepthMaterial={shadowDepth}
          >
            <boxGeometry args={[0.65, 0.16, 0.58]} />
            <meshStandardMaterial color="#17242d" metalness={0.3} roughness={0.45} />
          </mesh>
          <mesh position={[side * 0.83, -0.815, -1.47]} rotation={[-Math.PI / 2 - 0.22, 0, 0]}>
            <planeGeometry args={[0.42, 0.27]} />
            <meshBasicMaterial color={side < 0 ? '#174c51' : '#3b3b27'} toneMapped={false} />
          </mesh>
          {[0, 1, 2, 3].map((index) => (
            <mesh
              key={index}
              position={[side * 0.83 - 0.15 + index * 0.1, -0.79, -1.37]}
              rotation={[-Math.PI / 2 - 0.22, 0, 0]}
            >
              <planeGeometry args={[0.022, 0.09 + index * 0.024]} />
              <meshBasicMaterial
                color={combatLighting ? '#ff6a58' : side < 0 ? '#73c9c5' : '#d3b16b'}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      ))}
      <CanopyRib
        shadowDepth={shadowDepth}
        from={[0, 1.55, -0.4]}
        to={COCKPIT_CANOPY.crown}
        width={0.045}
      />
      <group position={[0, -1.08, -1.5]} rotation={[-0.2, 0, 0]}>
        {/* Bring the deck back under the pilot while keeping its instrument edge in place. */}
        <mesh position={[0, 0, 0.5]} castShadow receiveShadow customDepthMaterial={shadowDepth}>
          <boxGeometry args={[2.8, 0.2, 1.5]} />
          <meshStandardMaterial color="#172129" roughness={0.45} metalness={0.3} />
        </mesh>
      </group>
      <mesh position={[0, -0.96, -1.45]}>
        <boxGeometry args={[0.5, 0.012, 0.04]} />
        <meshBasicMaterial color={combatLighting ? '#ff5347' : '#74c9bf'} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.05, -2.18]} renderOrder={25}>
        <planeGeometry args={[3.4, 2.6]} />
        <shaderMaterial
          ref={glass}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
          vertexShader={`
 #include <common>
 #include <logdepthbuf_pars_vertex>
 varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
 #include <logdepthbuf_vertex>
 }`}
          fragmentShader={`
            #include <logdepthbuf_pars_fragment>
            uniform float uTime, uLight;
            uniform vec4 uTunnelKey;
            varying vec2 vUv;
            void main() {
              #include <logdepthbuf_fragment>
              float edge = smoothstep(0.18, 0.5, abs(vUv.x - 0.5));
              float sweep = exp(-pow((vUv.x + vUv.y * 0.25 - sin(uTime * 0.65) * 0.65 - 0.5) * 9.0, 2.0));
              float instruments = exp(-pow((vUv.y - 0.14) * 28.0, 2.0)) * edge;
              float highlight = (sweep * edge * 0.055 + edge * 0.008) * uLight;
              if (uTunnelKey.w > 0.) {
                vec2 pane = (vUv - .5) * vec2(3.4, 2.6);
                float side = dot(pane, normalize(uTunnelKey.xy));
                vec2 border = min(vUv, 1. - vUv);
                float fade = smoothstep(0., .12, min(border.x, border.y));
                float glint = fade * smoothstep(.32, 1.28, side) * (.04 + .09 * uTunnelKey.z);
                highlight = mix(highlight, glint, uTunnelKey.w);
              }
              gl_FragColor = vec4(vec3(0.25, 0.64, 1.0), highlight + instruments * 0.022);
            }
          `}
        />
      </mesh>
    </group>
  );
}
