import { useFrame } from '@react-three/fiber';
import {
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import {
  Color,
  Euler,
  type Group,
  type InstancedMesh,
  type Material,
  Matrix4,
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

function FrameRibs({ shadowDepth }: { shadowDepth: Material }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const axis = new Vector3(0, 1, 0);
    let index = 0;
    function rib(from: CockpitPoint, to: CockpitPoint, width = 0.065) {
      const start = new Vector3(...from),
        end = new Vector3(...to);
      const direction = end.clone().sub(start);
      const size = new Vector3(width, direction.length(), width * 1.4);
      const q = new Quaternion().setFromUnitVectors(axis, direction.normalize());
      const transform = new Matrix4().compose(start.add(end).multiplyScalar(0.5), q, size);
      target?.setMatrixAt(index++, transform);
    }
    const { sill, shoulder, brow, crown } = COCKPIT_CANOPY;
    for (const side of [-1, 1]) {
      const elbow = canopySide(shoulder, side);
      rib(canopySide(sill, side), elbow, 0.085);
      rib(elbow, canopySide(brow, side));
      rib(canopySide(brow, side), crown);
      rib(elbow, [side * 4.7, 0.2, -0.75], 0.045);
    }
    rib([0, 1.55, -0.4], crown, 0.045);
    target.instanceMatrix.needsUpdate = true;
    target.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, 9]}
      castShadow
      receiveShadow
      customDepthMaterial={shadowDepth}
    >
      <boxGeometry />
      <meshStandardMaterial color="#344653" metalness={0.35} roughness={0.32} />
    </instancedMesh>
  );
}

function Instruments({ shadowDepth, combat }: { shadowDepth: Material; combat: boolean }) {
  const panel = useRef<InstancedMesh>(null);
  const housing = useRef<InstancedMesh>(null);
  const cap = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const faces = panel.current,
      boxes = housing.current,
      caps = cap.current;
    if (!faces || !boxes || !caps) return;
    const m = new Matrix4();
    const color = new Color();
    const tilt = -Math.PI / 2 - 0.22;
    let index = 0;
    for (const side of [-1, 1]) {
      const pair = side < 0 ? 0 : 1;
      caps.setMatrixAt(pair, m.makeRotationX(Math.PI / 2).setPosition(side * 1.25, 0.5, -1.9));
      m.makeRotationFromEuler(new Euler(-0.22, 0, side * 0.08)).scale(
        new Vector3(0.65, 0.16, 0.58),
      );
      boxes.setMatrixAt(pair, m.setPosition(side * 0.83, -0.91, -1.5));
      boxes.setColorAt(pair, color.set('#17242d'));
      m.makeRotationX(tilt).scale(new Vector3(0.42, 0.27, 1));
      faces.setMatrixAt(index, m.setPosition(side * 0.83, -0.815, -1.47));
      faces.setColorAt(index++, color.set(side < 0 ? '#174c51' : '#3b3b27'));
      color.set(combat ? '#ff6a58' : side < 0 ? '#73c9c5' : '#d3b16b');
      for (let i = 0; i < 4; i++) {
        m.makeRotationX(tilt).scale(new Vector3(0.022, 0.09 + i * 0.024, 1));
        faces.setMatrixAt(index, m.setPosition(side * 0.83 - 0.15 + i * 0.1, -0.79, -1.37));
        faces.setColorAt(index++, color);
      }
    }
    // Preserve the instrument edge while extending the deck back under the pilot.
    m.makeRotationX(-0.2).setPosition(0, -1.08, -1.5);
    m.multiply(new Matrix4().makeTranslation(0, 0, 0.5)).scale(new Vector3(2.8, 0.2, 1.5));
    boxes.setMatrixAt(2, m);
    boxes.setColorAt(2, color.set('#172129'));
    for (const mesh of [boxes, caps, faces]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [combat]);
  return (
    <>
      <instancedMesh
        ref={cap}
        args={[undefined, undefined, 2]}
        castShadow
        receiveShadow
        customDepthMaterial={shadowDepth}
      >
        <cylinderGeometry args={[0.075, 0.075, 0.025, 12]} />
        <meshStandardMaterial color="#52616b" metalness={0.6} roughness={0.3} />
      </instancedMesh>
      <instancedMesh
        ref={housing}
        args={[undefined, undefined, 3]}
        castShadow
        receiveShadow
        customDepthMaterial={shadowDepth}
      >
        <boxGeometry />
        <meshStandardMaterial metalness={0.3} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={panel} args={[undefined, undefined, 10]}>
        <planeGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  );
}

export function CockpitFrame({
  frameRef,
  fitted,
  visible,
  session,
  shadowDepth,
  combatLighting,
  children,
}: {
  fitted: boolean;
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
          : session.renderWorld.time;
    if (target?.uLight)
      target.uLight.value =
        jump.coverage * 0.65 +
        (reduced ? 0 : jumpStretch(jump) * 0.25) +
        jumpExposure(jump, reduced) * 0.8;
  });
  return (
    <group userData-profileGroup={import.meta.env.DEV && 'ships'} ref={frameRef} visible={visible}>
      {children}
      {!fitted && (
        <>
          <Instruments shadowDepth={shadowDepth} combat={combatLighting} />
          <FrameRibs shadowDepth={shadowDepth} />
          <mesh position={[0, -0.96, -1.45]}>
            <boxGeometry args={[0.5, 0.012, 0.04]} />
            <meshBasicMaterial color={combatLighting ? '#ff5347' : '#74c9bf'} toneMapped={false} />
          </mesh>
        </>
      )}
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
