import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useRef } from 'react';
import {
  CanvasTexture,
  type Group,
  LinearFilter,
  type MeshBasicMaterial,
  type SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { portPose } from '@/engine/stations/stationGeometry';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';

const cornerRectangles = [
  [-1, 0.5, -0.92, 0.92],
  [-1, 0.92, -0.5, 1],
  [0.92, 0.5, 1, 0.92],
  [0.5, 0.92, 1, 1],
  [-1, -0.92, -0.92, -0.5],
  [-1, -1, -0.5, -0.92],
  [0.92, -0.92, 1, -0.5],
  [0.5, -1, 1, -0.92],
] as const;
const corners = new Float32Array(
  cornerRectangles.flatMap(([left, bottom, right, top]) => [
    left,
    bottom,
    0,
    right,
    bottom,
    0,
    right,
    top,
    0,
    left,
    bottom,
    0,
    right,
    top,
    0,
    left,
    top,
    0,
  ]),
);

export function DockingGuide({ session }: { session: FlightSession }) {
  const lighting = useContext(FlightLightingContext);
  const prepared = useRef(false);
  const group = useRef<Group>(null);
  const outline = useRef<Group>(null);
  const brackets = useRef<Group>(null);
  const frame = useRef<MeshBasicMaterial>(null);
  const label = useRef<SpriteMaterial>(null);
  const face = useRef(new Vector3());
  const offset = useRef(new Vector3());
  const display = useRef<{ context: CanvasRenderingContext2D; speedTenths: number | null } | null>(
    null,
  );

  useEffect(() => {
    const material = label.current;
    if (!material) return;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 56;
    const context = canvas.getContext('2d');
    if (!context) return;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    material.map = texture;
    material.needsUpdate = true;
    display.current = { context, speedTenths: null };
    return () => {
      display.current = null;
      material.map = null;
      texture.dispose();
    };
  }, []);

  useFrame(({ gl, scene, camera }) => {
    const root = group.current;
    if (!root || !brackets.current || !frame.current) return;
    root.visible = false;
    if (outline.current) outline.current.visible = false;
    if (useFlightStore.getState().phase !== 'flying' || session.exploration.jump.busy) return;
    const readout = session.stationReadout;
    if (!prepared.current && lighting && label.current?.map && readout.distance < 16000) {
      prepared.current = lighting.pacing.prepare(gl, scene, camera, root);
    }
    const approach = readout.approach;
    if (!approach?.offset || useFlightStore.getState().collisionWarning) return;
    const world = session.renderWorld;
    const station = session.combat.simulation.stations?.facility(readout.stationId);
    const port = station?.ports.find((item) => item.id === readout.portId);
    if (!station || !port) return;

    const pose = portPose(world, station, port);
    const { x, y, z, w } = pose.orientation;
    root.quaternion.set(x, y, z, w);
    root.position
      .fromArray(approach.offset)
      .applyQuaternion(root.quaternion)
      .add(pose.position)
      .sub(session.origin.position);
    if (outline.current && approach.cleared && approach.surface) {
      outline.current.visible = true;
      outline.current.position.copy(pose.position).sub(session.origin.position);
      outline.current.quaternion.copy(root.quaternion);
      outline.current.scale.setScalar(Math.min(port.clearance[0], port.clearance[2]) * 0.5);
    }
    camera.getWorldDirection(face.current);
    const depth = offset.current.subVectors(root.position, camera.position).dot(face.current);
    if (depth < 2) return;
    root.visible = true;
    root.quaternion.copy(camera.quaternion);
    root.scale.setScalar(depth * 0.017);
    const angle = pose.orientation.angleTo(session.orientation);
    brackets.current.scale.setScalar(1 + Math.min(angle / (Math.PI / 2), 1) * 0.65);
    frame.current.color.set(angle <= DOCKING_CONFIG.captureMaxAngle ? '#71ff87' : '#ffbd66');

    const speed = readout.closingSpeed;
    const speedTenths = Math.round(Math.abs(speed) * 10) * Math.sign(speed);
    const surface = display.current;
    const texture = label.current?.map;
    if (surface && texture && surface.speedTenths !== speedTenths) {
      surface.speedTenths = speedTenths;
      const direction = speedTenths < 0 ? 'OPENING' : 'CLOSING';
      const text = `${direction} ${(Math.abs(speedTenths) / 10).toFixed(1)} M/S`;
      const { context } = surface;
      context.clearRect(0, 0, 256, 56);
      context.fillStyle = '#07100c';
      context.fillRect(0, 8, 256, 40);
      context.fillStyle = '#ffbd66';
      context.fillRect(0, 8, 3, 40);
      context.font = '23px "Share Tech Mono", monospace';
      context.textBaseline = 'middle';
      context.fillText(text, 11, 28, 234);
      texture.needsUpdate = true;
    }
  });

  return (
    <>
      <group ref={outline} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={900}>
          <ringGeometry args={[0.95, 1, 48]} />
          <meshBasicMaterial
            color="#71ffbc"
            fog={false}
            transparent
            opacity={0.85}
            toneMapped={false}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      </group>
      <group ref={group} visible={false}>
        <group ref={brackets}>
          <mesh>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[corners, 3]} />
            </bufferGeometry>
            <meshBasicMaterial
              ref={frame}
              fog={false}
              color="#ffbd66"
              toneMapped={false}
              depthWrite={false}
            />
          </mesh>
        </group>
        <sprite position={[4.65, 0, 0]} scale={[5.8, 1.26875, 1]}>
          <spriteMaterial
            ref={label}
            fog={false}
            transparent
            toneMapped={false}
            depthWrite={false}
          />
        </sprite>
      </group>
    </>
  );
}
