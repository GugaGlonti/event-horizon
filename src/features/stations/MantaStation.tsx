import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, type InstancedMesh, Matrix4, Vector4 } from 'three';
import { doorHalf } from '@/engine/stations/mantaPromenade';
import type { FlightSession } from '@/features/flight/FlightSession';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { doorPocket } from './elevatorDoor';
import { stationElevatorFinish } from './elevatorFinish';
import { mantaInterior } from './mantaBay';
import { counts, liftTransforms, type MovingPart, movingParts } from './mantaElevators';
import { mantaHull, mantaLip } from './mantaHull';
import { bayPaint, galleryPaint, lipPaint, mantaPaint } from './mantaPaint';
import { mantaPromenade } from './mantaPromenade';
import { mantaSigns } from './mantaSigns';

const glassTint: import('three').MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.a*=.16;',
  );
};
const slidingFinish = doorPocket(new Vector4(0, 0, 0, doorHalf), stationElevatorFinish);
const movingKeys = Object.keys(counts) as MovingPart[];
export function MantaStation({ session }: { session: FlightSession }) {
  const refs = useRef<Partial<Record<MovingPart, InstancedMesh | null>>>({});
  const animation = useMemo(() => {
    const matrix = new Matrix4();
    const put = (part: MovingPart, index: number, m: Matrix4) =>
      refs.current[part]?.setMatrixAt(index, m);
    return (time: number) => {
      liftTransforms(time, matrix, put);
      for (const key of movingKeys) {
        const mesh = refs.current[key];
        if (mesh) mesh.instanceMatrix.needsUpdate = true;
      }
    };
  }, []);
  useFrame(() => animation(session.renderWorld.time));
  const parts = useMemo(
    () => ({
      hull: mantaHull(),
      lip: mantaLip(),
      ...mantaInterior(),
      ...mantaPromenade(),
      ...movingParts(true),
    }),
    [],
  );
  const signs = useMemo(mantaSigns, []);
  useEffect(() => {
    const meshes = [...Object.values(parts), signs.geometry];
    const bytes = meshes.reduce(
      (n, g) =>
        n +
        (g.index?.array.byteLength ?? 0) +
        Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, 0),
      0,
    );
    const release = reserveVisualBytes(
      bytes + Math.ceil((signs.texture.image.width * signs.texture.image.height * 16) / 3),
    );
    return () => {
      release?.();
      for (const g of meshes) g.dispose();
      signs.texture.dispose();
    };
  }, [parts, signs]);
  return (
    <>
      <mesh name="lab:ring">
        <primitive attach="geometry" object={parts.hull} />
        <meshStandardMaterial
          color="#fff0db"
          alphaHash
          roughness={0.44}
          metalness={0.19}
          onBeforeCompile={mantaPaint}
          customProgramCacheKey={() => 'manta-shell'}
        />
      </mesh>
      <group name="lab:promenade">
        {movingKeys.map((key) => (
          <instancedMesh
            key={key}
            args={[parts[key], undefined, counts[key]]}
            frustumCulled={false}
            ref={(mesh) => {
              refs.current[key] = mesh;
            }}
          >
            {key === 'indicator' || key === 'carLight' ? (
              <meshBasicMaterial alphaHash vertexColors side={DoubleSide} toneMapped={false} />
            ) : (
              <meshStandardMaterial
                alphaHash
                vertexColors
                side={DoubleSide}
                metalness={0.28}
                roughness={0.36}
                onBeforeCompile={key === 'door' ? slidingFinish : stationElevatorFinish}
              />
            )}
          </instancedMesh>
        ))}
        <mesh>
          <primitive attach="geometry" object={parts.gallery} />
          <meshStandardMaterial
            side={DoubleSide}
            alphaHash
            vertexColors
            roughness={0.44}
            onBeforeCompile={galleryPaint}
            customProgramCacheKey={() => 'manta-gallery'}
          />
        </mesh>
        <mesh>
          <primitive attach="geometry" object={parts.guide} />
          <meshBasicMaterial alphaHash vertexColors toneMapped={false} />
        </mesh>
        <mesh>
          <primitive attach="geometry" object={parts.glass} />
          <meshBasicMaterial
            side={DoubleSide}
            forceSinglePass
            vertexColors
            transparent
            depthWrite={false}
            onBeforeCompile={glassTint}
          />
        </mesh>
      </group>
      <group name="lab:hangar">
        {[0, Math.PI].map((angle) => (
          <mesh key={angle} rotation-y={angle}>
            <primitive attach="geometry" object={parts.lip} />
            <meshStandardMaterial
              vertexColors
              alphaHash
              roughness={0.39}
              metalness={0.17}
              onBeforeCompile={lipPaint}
              customProgramCacheKey={() => 'manta-lip'}
            />
          </mesh>
        ))}
        <mesh>
          <primitive attach="geometry" object={parts.bay} />
          <meshStandardMaterial
            vertexColors
            alphaHash
            roughness={0.45}
            metalness={0.22}
            onBeforeCompile={bayPaint}
            customProgramCacheKey={() => 'manta-interior'}
          />
        </mesh>
        <mesh>
          <primitive attach="geometry" object={parts.lamps} />
          <meshBasicMaterial alphaHash vertexColors toneMapped={false} />
        </mesh>
        <mesh>
          <primitive attach="geometry" object={signs.geometry} />
          <meshBasicMaterial
            map={signs.texture}
            alphaTest={0.08}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
    </>
  );
}
