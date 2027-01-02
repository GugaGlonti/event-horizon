import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import {
  DoubleSide,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  type PointLight,
} from 'three';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import { type GroundArsenal, jawSocket } from '@/engine/characters/groundArsenal';
import type { Canister } from '@/engine/characters/throwables';
import { grenades, type Throwable } from '@/engine/characters/throwableTypes';
import { Vector3 } from '@/engine/math/linear';
import { AreaPlume } from './AreaPlume';
import type { HangarVisit } from './hangarVisit';
import { MuzzleHeat } from './MuzzleHeat';

const ribs = [0, 1, 2, 3, 4, 5];
function Shell({ kind }: { kind: Throwable }) {
  const tint = grenades[kind].color;
  const orb = kind === 'he' || kind === 'gravity';
  return (
    <>
      <mesh>
        {orb ? (
          <sphereGeometry args={[0.067, 12, 10]} />
        ) : (
          <cylinderGeometry args={[0.05, 0.05, 0.14, 10]} />
        )}
        <meshStandardMaterial
          color={tint}
          metalness={0.44}
          roughness={0.36}
          emissive={tint}
          emissiveIntensity={0.29}
        />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position-y={s * (orb ? 0.038 : 0.065)}>
          <cylinderGeometry args={[0.055, 0.055, 0.018, 12]} />
          <meshStandardMaterial color="#19252e" />
        </mesh>
      ))}
      {kind === 'flash' || kind === 'smoke' || kind === 'he'
        ? ribs.map((i) => (
            <group key={i} rotation-y={(Math.PI * i) / 3}>
              {kind === 'he' ? (
                <mesh>
                  <torusGeometry args={[0.067, 0.004, 4, 14]} />
                  <meshStandardMaterial color="#311e1e" />
                </mesh>
              ) : (
                <mesh position-z={0.05}>
                  <boxGeometry args={[0.019, 0.078, 0.01]} />
                  <meshBasicMaterial color={kind === 'smoke' ? '#243039' : '#fff7b2'} />
                </mesh>
              )}
            </group>
          ))
        : [-1, 0, 1].map((i) => (
            <mesh
              key={i}
              position-y={i * 0.032}
              rotation-x={Math.PI / 2 + i * (kind === 'gravity' ? 0.7 : 0)}
            >
              <torusGeometry args={[kind === 'gravity' ? 0.084 : 0.052, 0.007, 6, 16]} />
              <meshBasicMaterial color={kind === 'fire' ? '#562715' : tint} />
            </mesh>
          ))}
      <mesh position-y={0.076}>
        <cylinderGeometry args={[0.023, 0.022, 0.015, 8]} />
        <meshBasicMaterial color={tint} />
      </mesh>
    </>
  );
}

function Arc({ gun, visit, scale }: { gun: GroundArsenal; visit: HangarVisit; scale: number }) {
  const dots = useRef<InstancedMesh>(null),
    end = useRef<Group>(null),
    ring = useRef<Mesh>(null);
  const s = useMemo(() => ({ part: new Object3D(), mouth: new Vector3() }), []);
  useFrame(() => {
    const batch = dots.current,
      marker = end.current,
      edge = ring.current;
    if (!batch || !marker || !edge) return;
    const t = gun.throws;
    const pose = visit.access.walker?.pose;
    batch.count = 0;
    marker.visible = false;
    if (!t.ready || !pose?.aiming || visit.wheel.open || visit.focus) {
      t.count = 0;
      return;
    }
    if (!t.plan(pose, jawSocket(s.mouth, pose, scale), scale, visit.shoulder < 0)) return;
    const color = t.unsafe ? '#ff664a' : '#83ffdc';
    (batch.material as MeshBasicMaterial).color.set(color);
    (edge.material as MeshBasicMaterial).color.set(color);
    for (let i = 0; i < t.count; i++) {
      const p = t.path[i];
      if (!p) continue;
      s.part.position.copy(p);
      s.part.scale.setScalar(0.023 + (0.024 * i) / t.count);
      s.part.updateMatrix();
      batch.setMatrixAt(batch.count++, s.part.matrix);
    }
    batch.instanceMatrix.needsUpdate = true;
    marker.visible = true;
    marker.position.copy(t.preview.point);
    edge.scale.setScalar(grenades[t.ready].radius);
  }, -0.21);
  return (
    <>
      <instancedMesh ref={dots} args={[undefined, undefined, 151]} frustumCulled={false}>
        <icosahedronGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <group ref={end} visible={false}>
        <mesh ref={ring} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.988, 1, 80]} />
          <meshBasicMaterial transparent opacity={0.8} side={DoubleSide} depthWrite={false} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.24, 0.32, 30]} />
          <meshBasicMaterial color="#fff4c2" side={DoubleSide} />
        </mesh>
        <mesh position-y={0.23}>
          <octahedronGeometry args={[0.13]} />
          <meshBasicMaterial color="#ffd074" />
        </mesh>
      </group>
    </>
  );
}

function Field({ body, reduced, gun }: { body: Canister; reduced: boolean; gun: GroundArsenal }) {
  const kind = body.kind,
    color = body.spec.color,
    r = body.spec.radius;
  const smoke = kind === 'smoke',
    fire = kind === 'fire',
    gravity = kind === 'gravity';
  const root = useRef<Group>(null);
  const boundary = useMemo(() => {
    if (!fire) return;
    const points = new Float32Array(48 * 9);
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24,
        x = Math.cos(a),
        z = Math.sin(a);
      const reach = gun.throws.reach(body.point, x * r, z * r);
      for (const j of [9 * i + 3, ((i + 47) % 48) * 9 + 6]) {
        points[j] = x * reach;
        points[j + 2] = z * reach;
      }
    }
    return points;
  }, [body, fire, gun, r]);
  useFrame(() => {
    const group = root.current;
    if (!group) return;
    const t = body.age;
    const fade = Math.min(1, (Math.max(0.5, body.duration) - t) * 3);
    group.scale.setScalar(r * (reduced ? 1 : Math.min(1, 0.15 + t * (smoke ? 1.7 : 4))));
    for (const [i, child] of group.children.entries()) {
      const mesh = child as Mesh;
      const mat = mesh.material as MeshBasicMaterial;
      mat.opacity = Math.max(
        0,
        fade * (smoke ? 0.85 : fire ? 0.32 : gravity ? 0.46 : reduced ? 0.11 : 0.32),
      );

      if (!reduced && gravity) child.rotation.z = t * (i + 1) * 0.52;
    }
  });
  return (
    <group ref={root}>
      {smoke ? (
        <AreaPlume gun={gun} body={body} reduced={reduced} />
      ) : fire ? (
        <>
          <mesh>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                args={[boundary ?? new Float32Array(), 3]}
              />
            </bufferGeometry>
            <meshBasicMaterial color="#ef5414" transparent depthWrite={false} side={DoubleSide} />
          </mesh>
          <AreaPlume gun={gun} body={body} reduced={reduced} />
        </>
      ) : gravity ? (
        ribs.slice(0, 3).map((i) => (
          <mesh key={i} rotation-x={1.1 + i * 0.36}>
            <torusGeometry args={[1, 0.009, 5, 50]} />
            <meshBasicMaterial transparent color={color} depthWrite={false} />
          </mesh>
        ))
      ) : (
        <mesh>
          <icosahedronGeometry args={[1, 2]} />
          <meshBasicMaterial
            transparent
            color={color}
            wireframe={kind === 'emp'}
            depthWrite={false}
            side={DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}
function Live({ body, reduced, gun }: { body: Canister; reduced: boolean; gun: GroundArsenal }) {
  const root = useRef<Group>(null),
    marker = useRef<Mesh>(null);
  useFrame(() => {
    if (!root.current) return;
    root.current.position.copy(body.point);
    if (!body.active && !reduced) root.current.rotation.set(body.age * 7, body.age * 3, 0);
    else root.current.rotation.set(0, 0, 0);
    if (marker.current)
      marker.current.scale.x = Math.max(0.01, 1 - body.age / (body.spec.fuse || 5));
  });
  return (
    <group ref={root}>
      {body.active ? (
        <Field gun={gun} body={body} reduced={reduced} />
      ) : (
        <>
          <Shell kind={body.kind} />
          {!!body.spec.fuse && (
            <mesh ref={marker} position-y={0.115}>
              <boxGeometry args={[0.2, 0.018, 0.018]} />
              <meshBasicMaterial color="#ffca60" />
            </mesh>
          )}
        </>
      )}
    </group>
  );
}
export function ThrowableEffects({
  gun,
  visit,
  pose,
  scale,
  reduced,
  visible,
}: {
  gun: GroundArsenal;
  visit: HangarVisit | undefined;
  pose: WalkingPose;
  scale: number;
  reduced: boolean;
  visible: () => boolean;
}) {
  const grip = useRef<Group>(null),
    root = useRef<Group>(null),
    light = useRef<PointLight>(null);
  const t = gun.throws;
  const [key, setKey] = useState('');
  const distortion = t.pool.find(
    (b) => b.serial && b.active && (b.kind === 'gravity' || b.kind === 'fire'),
  );
  const s = useMemo(
    () => ({ mouth: new Vector3(), signature: '', fire: undefined as Canister | undefined }),
    [],
  );
  useFrame(() => {
    const group = root.current;
    if (!group || !grip.current) return;
    group.visible = visible();
    if (!group.visible) return;
    let next: string = t.ready ?? '';
    s.fire = undefined;
    for (const b of t.pool)
      if (b.serial) {
        next += b.kind + b.serial + (b.active ? 'a' : 'b');
        if (b.active && b.kind === 'fire') s.fire = b;
      }
    if (s.signature !== next) {
      s.signature = next;
      setKey(next);
    }
    grip.current.visible = !!t.ready;
    if (t.ready) {
      grip.current.position.copy(gun.socketAt(s.mouth, pose, scale));
      grip.current.rotation.set(
        0,
        pose.yaw,
        t.ready === 'gravity' && !reduced ? gun.time * 3 : Math.PI / 2,
      );
    }
    if (light.current) {
      light.current.intensity = s.fire ? 8 : 0;
      if (s.fire) {
        light.current.position.copy(s.fire.point);
        light.current.position.y += 0.45;
      }
    }
  }, -0.24);
  return (
    <group ref={root}>
      <group ref={grip} scale={scale}>
        {t.ready && <Shell kind={t.ready} />}
      </group>
      {visit && <Arc gun={gun} visit={visit} scale={scale} />}
      {visit && !reduced && <pointLight ref={light} distance={6} color="#ff8126" intensity={0} />}
      {visit && !reduced && distortion && (
        <MuzzleHeat gun={gun} visible={visible} field={distortion} />
      )}
      {key &&
        t.pool
          .filter((b) => b.serial)
          .map((b) => (
            <Live gun={gun} body={b} key={b.serial + b.kind + String(b.active)} reduced={reduced} />
          ))}
    </group>
  );
}
