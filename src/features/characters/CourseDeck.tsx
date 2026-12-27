import { useMemo } from 'react';
import { BufferAttribute, Object3D, SRGBColorSpace } from 'three';
import { shutterZone } from '@/engine/characters/ChamberAirlock';
import { tetherAnchor } from '@/engine/characters/ChamberTether';
import { type Deck, deckThickness } from '@/engine/characters/deck';
import { chamberLimits, practiceMark } from '@/engine/characters/GravityChamber';
import { sealedChamber } from '@/engine/realms/walkingCourse';

const amber = '#ffb958';
const teal = '#60f4cc';
const blue = '#82d5fe';
const steel = '#416172';

function Panel({
  at,
  size,
  color,
  lit = false,
}: {
  at: [number, number, number];
  size: [number, number, number];
  color: string;
  lit?: boolean;
}) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      {lit ? (
        <meshBasicMaterial color={color} />
      ) : (
        <meshStandardMaterial color={color} roughness={0.75} />
      )}
    </mesh>
  );
}

export function CourseSky() {
  const stars = useMemo(() => {
    const positions = new Float32Array(3600);
    for (let i = 0; i < 1200; i++) {
      const y = 1 - (2 * (i + 0.5)) / 1200;
      const r = 56 * Math.sqrt(1 - y * y);
      positions.set([r * Math.cos(i * 2.39996), 56 * y, r * Math.sin(i * 2.39996)], 3 * i);
    }
    return new BufferAttribute(positions, 3);
  }, []);
  return (
    <>
      <points>
        <bufferGeometry>
          <primitive object={stars} attach="attributes-position" />
        </bufferGeometry>
        <pointsMaterial color="#c2e6ff" size={0.115} sizeAttenuation fog={false} />
      </points>
      <mesh position={[-10, 9, -35]}>
        <sphereGeometry args={[9, 48, 32]} />
        <meshStandardMaterial color="#4477ac" roughness={1} fog={false} />
      </mesh>
    </>
  );
}

function ShutterStripes() {
  const vertices = useMemo(() => {
    const points = [];
    const width = (shutterZone.halfWidth * 2) / 19;
    for (let i = 0; i < 19; i++) {
      const x = i * width - shutterZone.halfWidth;
      points.push(
        x,
        0,
        0,
        x + 0.14,
        0,
        0.22,
        x + 0.3,
        0,
        0.22,
        x,
        0,
        0,
        x + 0.3,
        0,
        0.22,
        x + 0.16,
        0,
        0,
      );
    }
    return new Float32Array(points);
  }, []);
  return (
    <mesh position={[0, 0.007, shutterZone.edge - 0.22]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[vertices, 3]} />
      </bufferGeometry>
      <meshBasicMaterial color={amber} />
    </mesh>
  );
}

function Stencil({ label, color }: { label: string; color: string }) {
  const panel = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#071822';
      context.fillRect(0, 0, 512, 96);
      context.fillStyle = color;
      context.font = 'bold 54px monospace';
      context.textAlign = 'center';
      context.fillText(label, 256, 66, 464);
    }
    return canvas;
  }, [label, color]);
  return (
    <mesh>
      <planeGeometry args={[1.65, 0.31]} />
      <meshBasicMaterial>
        <canvasTexture attach="map" args={[panel]} colorSpace={SRGBColorSpace} />
      </meshBasicMaterial>
    </mesh>
  );
}

export function CourseDeck({ deck }: { deck: Deck }) {
  // Directional targets must rebase and rotate along with the light sources.
  const target = useMemo(() => new Object3D(), []);
  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={['#d7efff', '#ad866b', 1.45]} />
      <directionalLight target={target} position={[5, 7, 3]} intensity={2.25} color="#ffe4c2" />
      <directionalLight target={target} position={[-2, 4, -5]} intensity={2.8} color="#6eeaff" />
      {deck.floor.map(({ x, z, height, grade, width, depth }) => {
        const length = depth * Math.hypot(1, grade);
        const marked = width < 4;
        const tint = x < 0 ? amber : x > 0 ? blue : teal;
        return (
          <group key={[x, z].join('/')} position={[x, height, z]} rotation-x={Math.atan(grade)}>
            <Panel
              at={[0, -deckThickness / 2, 0]}
              size={[width, deckThickness, length]}
              color={marked ? steel : '#263d4c'}
            />
            {marked && (
              <>
                <Panel
                  at={[0, 0.001, length / 2 - 0.037]}
                  size={[width - 0.1, 0.002, 0.04]}
                  color={tint}
                  lit
                />
                {[-1, 1].map((s) => (
                  <Panel
                    key={s}
                    at={[s * (width / 2 - 0.1), 0.002, 0]}
                    size={[0.035, 0.002, length]}
                    color={tint}
                    lit
                  />
                ))}
              </>
            )}
          </group>
        );
      })}
      {deck.obstacles.map(({ center: c, half: h }) => {
        const shell = h.x > 6 || h.z > 6;
        const door = c.z === -3.6;
        const crate = h.y === 0.48 || c.z === -6.8;
        const stripe = door ? (c.x < -1.3 ? amber : teal) : crate ? amber : blue;
        return (
          <group key={[c.x, c.y, c.z].join('/')} position={[c.x, c.y, c.z]}>
            <Panel
              at={[0, 0, 0]}
              size={[2 * h.x, 2 * h.y, 2 * h.z]}
              color={shell ? '#162738' : crate ? '#865335' : door ? '#285164' : steel}
            />
            {door && h.x > 1 && (
              <group position={[0, 0, h.z + 0.002]}>
                <Stencil label={c.x < 0 ? 'LOW  /  0.62 M' : 'SURVEY  /  01'} color={stripe} />
              </group>
            )}
            {crate && h.x > 1 && (
              <group position={[-0.5, -0.05, h.z + 0.002]}>
                <Stencil label="CARGO  /  P-8" color={stripe} />
              </group>
            )}
            {shell ? (
              <Panel
                at={[0, h.y - 0.12, 0]}
                size={[2 * h.x + 0.012, 0.047, 2 * h.z + 0.012]}
                color={blue}
                lit
              />
            ) : (
              <>
                <Panel
                  at={[0, h.y - 0.068, 0]}
                  size={[2 * h.x + 0.016, 0.065, 2 * h.z + 0.016]}
                  color="#172633"
                />
                <Panel
                  at={[0, door ? -h.y + 0.062 : h.y - 0.14, 0]}
                  size={[2 * h.x + 0.018, 0.029, 2 * h.z + 0.018]}
                  color={stripe}
                  lit
                />
                {[-1, 1].map((s) => (
                  <Panel
                    key={s}
                    at={[s * (h.x - 0.062), 0, 0]}
                    size={[0.076, h.y * 2 + 0.012, h.z * 2 + 0.025]}
                    color="#182c3a"
                  />
                ))}
              </>
            )}
          </group>
        );
      })}
      {deck === sealedChamber ? (
        <>
          <gridHelper args={[18, 36, '#527380', '#3a5567']} position-y={0.001} scale-x={14 / 18} />
          <group position={practiceMark.center.toArray()}>
            <mesh>
              <torusGeometry args={[practiceMark.radius, 0.015, 8, 64]} />
              <meshBasicMaterial color="#59eaff" />
            </mesh>
            {[0, 1, 2, 3].map((i) => (
              <group key={i} rotation-z={(i * Math.PI) / 2}>
                <Panel
                  at={[0, practiceMark.radius, 0]}
                  size={[0.04, 0.19, 0.04]}
                  color="#deffff"
                  lit
                />
                <mesh rotation-z={Math.PI / 4 - 0.23}>
                  <torusGeometry args={[practiceMark.radius + 0.065, 0.024, 6, 12, 0.46]} />
                  <meshBasicMaterial color="#59eaff" />
                </mesh>
              </group>
            ))}
            <mesh rotation-x={-Math.PI / 2} position-y={0.006 - practiceMark.center.y}>
              <ringGeometry args={[practiceMark.radius - 0.025, practiceMark.radius, 64]} />
              <meshBasicMaterial color="#59eaff" />
            </mesh>
          </group>
          <group position={tetherAnchor.toArray()}>
            <mesh>
              <torusGeometry args={[0.21, 0.04, 10, 32]} />
              <meshBasicMaterial color={amber} />
            </mesh>
          </group>
          {[chamberLimits.releaseRadius - 0.05, chamberLimits.releaseRadius, 2.38].map((radius) => (
            <mesh key={radius} rotation-x={-Math.PI / 2} position-y={0.005}>
              <ringGeometry args={[radius, radius + 0.025, 96]} />
              <meshBasicMaterial color={radius === 2.38 ? steel : blue} />
            </mesh>
          ))}
          <ShutterStripes />
          <group position={[0, 1.66, -8.69]}>
            <Stencil label="VACUUM / LOCK" color={amber} />
          </group>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Panel at={[s * 1.52, 1.35, -8.67]} size={[0.06, 2.7, 0.1]} color={amber} lit />
              <Panel at={[s * 6.82, 1, 0]} size={[0.025, 0.04, 17.8]} color={teal} lit />
              <Panel at={[s * 3.1, 0.005, 0]} size={[0.04, 0.008, 17.7]} color={amber} lit />
              {[-7, -4, -1, 2, 5, 8].map((z) => (
                <group key={z}>
                  <Panel at={[s * 6.8, 2, z]} size={[0.07, 4, 0.27]} color={steel} />
                  <Panel at={[s * 6.753, 2.65, z]} size={[0.04, 1.78, 0.09]} color={blue} lit />
                  <Panel at={[s * 3.6, 4.18, z]} size={[5.8, 0.03, 0.18]} color={blue} lit />
                  <Panel
                    at={[s * 3.95, 0.72 + (z + 7) * 0.16, -8.8]}
                    size={[3.8, 0.035, 0.06]}
                    color={steel}
                  />
                </group>
              ))}
            </group>
          ))}
        </>
      ) : (
        <>
          {[-1, 1].map((s) => (
            <group key={s}>
              {[-7, -3, 1, 5, 8].map((z) => (
                <group key={z} position={[s * 6.79, 0, z]}>
                  <Panel at={[0, 1.6, 0]} size={[0.18, 3.2, 0.27]} color={steel} />
                  <Panel at={[-s * 0.1, 1.67, 0]} size={[0.03, 1.34, 0.083]} color={blue} lit />
                </group>
              ))}
              <Panel at={[s * 5.8, 0.14, -1.1]} size={[2.4, 0.28, 0.2]} color={steel} />
              <Panel at={[s * 5.8, 0.44, -1]} size={[2.4, 0.025, 0.02]} color={amber} lit />
              <Panel at={[s * 1.1, 0.003, 5.1]} size={[0.035, 0.004, 7.4]} color={teal} lit />
              <Panel at={[s * 1.1, 0.453, -4.95]} size={[0.035, 0.004, 7.9]} color={teal} lit />
              {[2.1, 2.4, 6.6].map((z) => (
                <group key={z} position={[s * 0.155, 0.004, z]} rotation-y={-s * 0.56}>
                  <Panel at={[0, 0, 0]} size={[0.386, 0.003, 0.058]} color={teal} lit />
                </group>
              ))}
            </group>
          ))}
          <gridHelper args={[18, 36, '#527380', '#3a5567']} position-y={0.001} scale-x={14 / 18} />
          <gridHelper
            args={[14, 28, '#527380', '#3a5567']}
            position={[0, 0.451, -5]}
            scale-z={8 / 14}
          />
        </>
      )}
    </>
  );
}
