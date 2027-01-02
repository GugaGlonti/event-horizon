import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  type BufferGeometry,
  Color,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  type PointLight,
  Vector3,
} from 'three';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import { firearms } from '@/engine/characters/groundWeapons';
import { glow } from './EnergyModel';
import { MuzzleHeat } from './MuzzleHeat';

const forward = new Vector3(0, 0, 1);
const hot = new Color('#fff6de');
const sparks = Array.from({ length: 9 }, (_, i) => i);
export function EnergyEffects({
  gun,
  visible,
  reduced,
  local,
  muzzle,
}: {
  gun: GroundArsenal;
  visible: () => boolean;
  reduced: boolean;
  local: boolean;
  muzzle: Vector3;
}) {
  const traces = useRef<InstancedMesh>(null),
    flash = useRef<Mesh>(null),
    light = useRef<PointLight>(null);
  const impact = useRef<Group>(null);
  const s = useMemo(
    () => ({
      part: new Object3D(),
      dir: new Vector3(),
      color: new Color(),
    }),
    [],
  );
  useFrame(() => {
    const batch = traces.current,
      fire = flash.current,
      hit = impact.current;
    if (!batch || !fire || !hit) return;
    fire.visible = hit.visible = false;
    if (light.current) light.current.intensity = 0;
    batch.count = 0;
    if (!visible()) return;
    const age = gun.time - gun.lastShot,
      w = firearms[gun.lastModel];
    const { part, dir, color } = s;
    const source = gun.model === gun.lastModel && gun.gripWeight > 0.9 ? muzzle : gun.muzzle;
    for (const r of gun.rounds) {
      if (!r.id) continue;
      const plasma = r.spec.energy === 'Plasma';
      const radius = plasma ? (r.spec.fragments > 1 ? 0.028 : 0.062) : 0.022;
      dir.copy(r.velocity).normalize();
      part.position.copy(r.point).addScaledVector(dir, plasma ? 0 : -0.34);
      part.quaternion.setFromUnitVectors(forward, dir);
      part.scale.set(radius, radius, plasma ? radius : 0.35);
      part.updateMatrix();
      batch.setMatrixAt(batch.count, part.matrix);
      batch.setColorAt(batch.count++, color.set(glow[r.spec.energy]).multiplyScalar(2.2));
    }
    color.set(glow[w.energy]);
    if (w.energy === 'Laser' && age < 0.093) {
      dir.subVectors(gun.beamEnd, source);
      const length = dir.length();
      part.position.copy(source).addScaledVector(dir, 0.5);
      part.quaternion.setFromUnitVectors(forward, dir.normalize());
      part.scale.set(gun.lastModel === 'patrol' ? 0.012 : 0.024, 0.013, length / 2);
      part.updateMatrix();
      batch.setMatrixAt(batch.count, part.matrix);
      batch.setColorAt(batch.count++, color);
    }
    if (batch.count) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
    if (age < 0.071) {
      fire.visible = true;
      fire.position.copy(source);
      dir.copy(gun.direction);
      fire.quaternion.setFromUnitVectors(forward, dir);
      const size = (reduced ? 0.025 : 0.065) * w.recoil * (1 - age / 0.071);
      fire.scale.set(size, size, size * 2.7);
      (fire.material as MeshBasicMaterial).color.copy(color).lerp(hot, 0.52);
      if (light.current && !reduced) {
        light.current.position.copy(source);
        light.current.color.copy(color);
        light.current.intensity = (1 - age / 0.071) * 2.6 * w.recoil;
      }
    }
    const elapsed = gun.time - gun.impactTime;
    if (elapsed < 1.6) {
      hit.visible = true;
      hit.position.copy(gun.impact);
      const metal = gun.impactKind === 'metal',
        molten = gun.impactEnergy === 'Plasma';
      for (let i = 1; i < hit.children.length; i++) {
        const bit = hit.children[i] as Mesh<BufferGeometry, MeshBasicMaterial>;
        bit.visible = !reduced && elapsed < 0.27;
        if (!bit.visible) continue;
        bit.material.color.setHex(
          molten
            ? 0xff662c
            : metal
              ? i % 2
                ? 0xffdc7c
                : 0xff9358
              : gun.impactKind === 'ground'
                ? 0xb89168
                : 0x9ea4af,
        );
        bit.position.set(
          Math.sin(i * 17) * elapsed,
          elapsed * ((i % 4) - 4 * elapsed),
          Math.cos(i * 17) * elapsed,
        );
        bit.scale.set(0.012, metal ? 0.045 : 0.02, molten ? 0.034 : 0.014);
        bit.rotation.z = i + elapsed * 11;
      }
    }
  }, -0.24);
  return (
    <>
      <instancedMesh ref={traces} args={[undefined, undefined, 25]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh ref={flash}>
        <icosahedronGeometry />
        <meshBasicMaterial
          toneMapped={false}
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {local && <pointLight ref={light} distance={3.5} intensity={0} />}
      {local && !reduced && <MuzzleHeat gun={gun} visible={visible} muzzle={muzzle} />}
      <group ref={impact}>
        <mesh>
          <icosahedronGeometry args={[0.037]} />
          <meshBasicMaterial color="#211a18" />
        </mesh>
        {sparks.map((i) => (
          <mesh key={i}>
            <icosahedronGeometry />
            <meshBasicMaterial toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}
