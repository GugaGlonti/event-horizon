import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  DoubleSide,
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  Vector4,
} from 'three';
import { surveyDeckY } from '@/engine/characters/deck';
import { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { useFixtureBank } from '@/engine/rendering/useFixtureBank';
import { useViewBatches } from '@/engine/rendering/useViewBatches';
import { mantaBay, mantaPads } from '@/engine/stations/mantaHangar';
import { discSegments, mantaPlatform } from '@/engine/stations/mantaPlatform';
import { doorHalf } from '@/engine/stations/mantaPromenade';
import type { FlightSession } from '@/features/flight/FlightSession';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { doorPocket } from './elevatorDoor';
import { stationElevatorFinish } from './elevatorFinish';
import { mantaBayShadow, mantaInterior } from './mantaBay';
import { counts, liftShadow, liftTransforms, type MovingPart, movingParts } from './mantaElevators';
import { mantaHull, mantaLip, vaultAngle } from './mantaHull';
import { bayPaint, galleryPaint, lipPaint, mantaPaint, thresholdPaint } from './mantaPaint';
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
// Compile the four-lamp calculation only for large receivers under repeated
// fixtures. Keep the general calculation for mixed lamps in the same draw.
const overheadLighting = { GROUP_POINT_LAMPS: 1 };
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
  const frame = useRef<Mesh>(null);
  const { parts, bank } = useMemo(() => {
    const bank = new FixtureBank('manta');
    const { radius, deck, rear, throat, aperture } = mantaBay;
    bank.enclosure = { bounds: new Vector4(radius, deck, rear, throat), top: radius, aperture };
    // Inset the continuous 155 × 196 m deck in mantaInterior.
    bank.solidDeck = {
      bounds: new Vector4(77.5, deck - 0.3, rear, throat),
      // landingDisc closes each platform with a 3 cm cap. Inset the
      // occluder by half its thickness and stay inside the polygon edges.
      discs: mantaPads.map(
        ({ id, position: [x, y, z] }) =>
          new Vector4(
            x,
            y + surveyDeckY - 0.015,
            z,
            mantaPlatform(id).radius * Math.cos(Math.PI / discSegments) - 0.15,
          ),
      ),
      mesh: null,
    };
    bank.supply = import.meta.env.DEV && session.scenario?.reserveLights ? 0 : 1;
    return {
      bank,
      parts: {
        hull: mantaHull(),
        shadowHull: mantaHull(true),
        shadowBay: mantaBayShadow(),
        leafShadow: new BoxGeometry(0.16, 3.96, 1.66).translate(0, 1.98, 0),
        liftShadow: liftShadow(),
        lip: mantaLip(),
        ...mantaInterior(bank),
        ...mantaPromenade(bank),
        ...movingParts(true),
      },
    };
  }, [session]);
  useFixtureBank(bank, frame);
  const viewer = useContext(FlightLightingContext);
  useLayoutEffect(() => {
    const deck = bank.solidDeck;
    if (!viewer || !deck?.mesh) return;
    const { radius, rear, throat } = mantaBay;
    // The 256-sided liner lies within 7 mm of the cylinder. Inset a
    // metre at the mezzanine openings and both ends of the barrel.
    return viewer.planetCover.mountVault({
      mesh: deck.mesh,
      deck: deck.bounds,
      lining: new Vector4(radius, radius * Math.cos(vaultAngle) + 1, rear + 1, throat - 1),
    });
  }, [bank, viewer]);
  const root = useRef<Group>(null);
  const viewBatches = useMemo(
    () => ({
      hull: parts.hull,
      gallery: parts.gallery,
      guide: parts.guide,
      bay: parts.bay,
      lamps: parts.lamps,
      thresholds: parts.thresholds,
      car: parts.car,
      carLight: parts.carLight,
      door: parts.door,
      indicator: parts.indicator,
    }),
    [parts],
  );
  useViewBatches(root, viewBatches);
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
    <group ref={root}>
      <mesh
        name="lab:ring"
        ref={frame}
        userData={{
          starCaster: 1,
          starProxy: parts.shadowHull,
          starShelter: [0, 0, 0, 76, 80, 109],
        }}
      >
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
            userData={{
              starRadius: 230,
              starCaster: key === 'door' || key === 'car' ? 2 : 0,
              starProxy:
                key === 'door' ? parts.leafShadow : key === 'car' ? parts.liftShadow : null,
            }}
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
            defines={overheadLighting}
            onBeforeCompile={galleryPaint}
            customProgramCacheKey={() => 'manta-gallery'}
          />
        </mesh>
        <mesh>
          <primitive attach="geometry" object={parts.guide} />
          <meshBasicMaterial
            color={bank.supply ? 0xffffff : 0x000000}
            alphaHash
            vertexColors
            toneMapped={false}
          />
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
          <mesh key={angle} rotation-y={angle} userData={{ starCaster: 2 }}>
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
        <mesh userData={{ starCaster: 2 }}>
          <primitive attach="geometry" object={parts.thresholds} />
          <meshStandardMaterial
            alphaHash
            vertexColors
            roughness={0.57}
            metalness={0.28}
            onBeforeCompile={thresholdPaint}
            customProgramCacheKey={() => 'manta-bulkhead'}
          />
        </mesh>
        <mesh
          ref={(mesh) => {
            if (bank.solidDeck) bank.solidDeck.mesh = mesh;
          }}
          userData={{ starCaster: 2, starProxy: parts.shadowBay }}
        >
          <primitive attach="geometry" object={parts.bay} />
          <meshStandardMaterial
            vertexColors
            alphaHash
            roughness={0.45}
            metalness={0.22}
            defines={overheadLighting}
            onBeforeCompile={bayPaint}
            customProgramCacheKey={() => 'manta-interior'}
          />
        </mesh>
        <mesh>
          <primitive attach="geometry" object={parts.lamps} />
          <meshBasicMaterial
            alphaHash
            vertexColors
            toneMapped={false}
            onBeforeCompile={(shader) => {
              if (!bank.supply)
                shader.vertexShader = shader.vertexShader.replace(
                  '#include <color_vertex>',
                  '#include <color_vertex>\nif(position.y>0.)vColor.rgb=vec3(0.);',
                );
            }}
            customProgramCacheKey={() => `manta-lamps/${bank.supply}`}
          />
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
    </group>
  );
}
