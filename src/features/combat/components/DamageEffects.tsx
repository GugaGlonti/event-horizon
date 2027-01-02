import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useRef, useState } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { isCapital } from '@/engine/combat/capital';
import { applyViewAir } from '@/engine/rendering/airPath';
import { effectOrder, useAtmosphericBatch } from '@/engine/rendering/atmosphericBatch';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { orbitalEffectOrder } from '@/engine/rendering/planetDepth';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';
import { ArmourPreparation } from '../armourPreparation';
import { shieldFragment, shieldVertex } from '../contactShaders';
import { HullArmour } from '../hullArmour';
import { type HullBreakup, wreckFragment, wreckVertex } from '../hullBreakup';
import { chipLimit, type ImpactParticles, impactProfiles } from '../impactParticles';
import { contactCapacity as capacity, ImpactState } from '../impactState';

const hot = new Color('#ff6e29');
function buffers() {
  return {
    state: new ImpactState(),
    waves: new Float32Array(4 * capacity),
    styles: new Float32Array(4 * capacity),
    armour: new HullArmour(),
    preparation: new ArmourPreparation(),
    p: new Vector3(),
    normal: new Vector3(),
    base: new Vector3(),
    rotation: new Quaternion(),
    matrix: new Matrix4(),
  };
}
function wreckFrame(wreck: HullBreakup, mesh: Mesh, session: FlightSession) {
  const sim = session.combat.simulation;
  const age = wreck.local && session.destruction ? session.destruction.age : sim.time - wreck.time;
  if (age >= 5.25) wreck.count = 0;
  mesh.visible = wreck.count > 0 && age >= 0 && age < 5.25;
  if (!mesh.visible) return;
  mesh.position
    .copy(wreck.anchor)
    .sub(session.origin.position)
    .addScaledVector(wreck.velocity, age);
  mesh.quaternion.copy(wreck.rotation);
  if (mesh.material instanceof ShaderMaterial && mesh.material.uniforms.uAge)
    mesh.material.uniforms.uAge.value = age;
  if (mesh.material instanceof ShaderMaterial && mesh.material.uniforms.uScale)
    mesh.material.uniforms.uScale.value = wreck.uniforms.uScale.value;
  if (wreck.dirty) {
    if (mesh.material instanceof ShaderMaterial)
      mesh.material.uniforms.uRupture?.value.copy(wreck.rupture);
    mesh.geometry.setDrawRange(0, wreck.count);
    for (const name of wreckAttributes) mesh.geometry.getAttribute(name).needsUpdate = true;
    wreck.dirty = false;
  }
}
const wreckAttributes = ['position', 'aCentre', 'aPaint'];

export function DamageEffects({
  session,
  hulls,
  impacts,
  reducedMotion,
}: {
  session: FlightSession;
  hulls: Map<string, Group>;
  impacts: ImpactParticles;
  reducedMotion: boolean;
}) {
  const field = useContext(FlightLightingContext);
  const [s] = useState(buffers);
  const shields = useRef<InstancedMesh>(null);
  useEffect(
    () => () => {
      s.armour.dispose();
      s.preparation.dispose();
    },
    [s],
  );
  const wrecks = useRef<(Mesh | null)[]>([]);
  const fragments = useRef<InstancedMesh>(null);
  // Capture before the slot pool reassigns lost hulls. Write paths after the
  // light list resets and before WeaponEffects uploads the shared ribbons.
  useFrame(() => s.state.sample(session, hulls, impacts, reducedMotion), -1.5);
  useFrame(({ camera, gl, scene }) => {
    const shield = shields.current,
      chips = fragments.current;
    if (!shield || !chips) return;
    shield.count = chips.count = 0;
    s.armour.begin();
    const sim = session.combat.simulation;
    const { p, rotation, matrix, base, normal } = s;
    const cockpit =
      useFlightStore.getState().cameraMode === 'cockpit' &&
      !session.inspection &&
      !session.visit?.access.away;
    const power = reducedMotion ? 0.19 : 1;
    let vents = 0;
    for (const c of s.state.contacts) {
      const age = sim.time - c.time + (session.destruction?.age ?? 0);
      if (c.world) {
        if (age < 0 || age > 1.45) {
          c.world = false;
          continue;
        }
        p.copy(c.point).sub(session.origin.position);
        if (p.distanceToSquared(camera.position) > 3000 ** 2) continue;
        if (!reducedMotion)
          impacts.spray(chips, p, c.normal, age, c.id, c.weapon, c.color, 1, false);
        field?.flashes.offer(p, c.color, 8, power * 4 * Math.exp(-age * 7));
        continue;
      }
      const ship = c.ship;
      if (!ship) continue;
      if (
        age < 0 ||
        (!c.penetrating && age > 1.1) ||
        sim.ships.get(ship.id) !== ship ||
        ship.health.destroyed ||
        ship.health.hull > c.hull + 0.001
      ) {
        c.ship = null;
        continue;
      }
      if (ship === sim.player) {
        base.copy(session.renderPosition);
        rotation.copy(session.orientation);
      } else {
        session.presentShip(ship, base, rotation);
        base.sub(session.origin.position);
      }
      const capital = isCapital(ship.id),
        scale = capital ? 11 : 1;
      const distance = base.distanceToSquared(camera.position);
      if (distance > 12000 ** 2) continue;
      const detail = !reducedMotion && distance < (capital ? 4000 : 820) ** 2;
      const profile = impactProfiles[c.weapon];
      if (c.penetrating && distance < (capital ? 2300 : 560) ** 2) {
        const root = hulls.get(ship.id);
        const model = root?.getObjectByName('LOD0') ?? root?.children[0];
        if (root && model) {
          s.state.locate(c, root, model);
          if (c.scar) s.armour.offer(root, model, c, distance, scale);
        }
      }
      const flash = power * Math.exp(-age * 7);
      if (c.shield && c.waveGain > 0.045 && age < 1.04) {
        const row = shield.count++;
        shield.setMatrixAt(row, matrix.compose(base, rotation, c.radii));
        c.wave.toArray(s.waves, row * 4);
        s.waves[row * 4 + 3] =
          (c.collapse ? -1 : 1) * Math.max(0.001, reducedMotion ? 0.52 + age * 0.5 : age);
        c.color.toArray(s.styles, row * 4);
        s.styles[row * 4 + 3] = profile.force * c.waveGain * (c.weapon === 'rail' ? -1 : 1);
        p.copy(c.wave).multiply(c.radii).applyQuaternion(rotation).add(base);
        normal.copy(c.wave).divide(c.radii).normalize().applyQuaternion(rotation);
        field?.flashes.offer(
          p,
          c.collapse ? hot : c.color,
          scale * 11,
          flash * 4 * profile.force * c.waveGain,
        );
        if (detail)
          impacts.spray(chips, p, normal, age, c.id, c.weapon, c.color, scale, true, c.collapse);
      }
      if (ship === sim.player && cockpit && age < 0.8) {
        const side = c.outward.x < 0 ? -1 : 1;
        p.set(side * 0.78, 0.14, -0.94)
          .applyQuaternion(rotation)
          .add(camera.position);
        field?.flashes.offer(
          p,
          c.shield && !c.collapse ? c.color : hot,
          3.8,
          flash * 2.7 * profile.force * c.waveGain,
        );
        if (detail && (c.collapse || !c.shield) && age < 0.59) {
          p.set(0.79 * side, -0.26, -1.47)
            .applyQuaternion(rotation)
            .add(camera.position);
          normal.set(-side, 0.78, -0.44).normalize().applyQuaternion(rotation);
          impacts.spray(chips, p, normal, age, c.id, 'pulse', hot, 0.31, true);
        }
      }
      if (c.shield && !c.scar) continue;
      p.copy(c.point).applyQuaternion(rotation).add(base);
      normal.copy(c.normal).applyQuaternion(rotation);
      if (detail && age < 1.45)
        impacts.spray(chips, p, normal, age, c.id, c.weapon, c.color, scale, false);
      field?.flashes.offer(p, age < 0.12 ? c.color : hot, scale * 6, flash * 4.6 * profile.force);
      const health = ship.health.hull / ship.health.config.hull;
      if (
        health < 0.75 &&
        age > 0.15 &&
        c.scar &&
        vents < 12 &&
        distance < (capital ? 3200 : 450) ** 2
      ) {
        const critical = health < 0.25 || (health < 0.5 && c.id % 2 === 0);
        if (detail)
          impacts.vent(p, normal, scale * (health < 0.25 ? 1.32 : 0.78), age, c.id, critical);
        if (critical) field?.flashes.offer(p, hot, scale * 3, 0.74 * power);
        vents++;
      }
    }
    for (let i = 0; i < s.state.fragments.length; i++) {
      const wreck = s.state.fragments[i]?.body,
        m = wrecks.current[i];
      if (!m || !wreck) continue;
      if (reducedMotion) {
        m.visible = false;
        continue;
      }
      wreckFrame(wreck, m, session);
      if (!m.visible) continue;
      const point = session.origin.toLogical(m.position, p);
      m.renderOrder = effectOrder(
        orbitalEffectOrder(session.renderWorld, session.origin, camera, point),
        9,
      );
      const age =
        wreck.local && session.destruction ? session.destruction.age : sim.time - wreck.time;
      const scale = wreck.uniforms.uScale.value,
        capital = scale > 1;
      const count = capital ? 6 : 4;
      for (let j = 0; j < count; j++) {
        const t = age - j * (capital ? 0.294 : 0.225);
        if (t < 0 || t >= 2.3) continue;
        const site = wreck.blasts[Math.round((j * (wreck.blasts.length - 1)) / (count - 1))];
        if (!site) continue;
        p.copy(site).applyQuaternion(m.quaternion).add(m.position);
        normal.subVectors(site, wreck.center);
        if (normal.lengthSq() < 0.001) normal.set(0, 1, 0);
        normal.normalize().applyQuaternion(m.quaternion);
        field?.flashes.offer(p, hot, scale * 12, 4 * Math.exp(-4 * t));
        if (t < 1.35)
          impacts.spray(
            chips,
            p,
            normal,
            t,
            j + 41,
            'missile',
            hot,
            scale * (capital ? 1.31 : 1.55),
            false,
          );
        if (t > 0.32) impacts.plume(p, scale * (1.9 + t), t / 2.3, j + 163, 0.68);
      }
    }
    if (chips.count) {
      chips.instanceMatrix.needsUpdate = true;
      if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
    }
    if (shield.count) {
      shield.instanceMatrix.needsUpdate = true;
      shield.geometry.getAttribute('aWave').needsUpdate = true;
      shield.geometry.getAttribute('aStyle').needsUpdate = true;
    }
    s.armour.finish(sim.time, reducedMotion);
    if (field) s.preparation.prepare(gl, scene, camera, field.pacing, hulls);
  }, -0.05);
  useAtmosphericBatch(session, shields, 17);
  return (
    <group name="Hull responses" userData-profileGroup={import.meta.env.DEV && 'effects'}>
      <instancedMesh
        name="Shield wave"
        ref={shields}
        args={[undefined, undefined, capacity]}
        frustumCulled={false}
        renderOrder={17}
      >
        <sphereGeometry args={[1, 56, 32]}>
          <instancedBufferAttribute
            attach="attributes-aStyle"
            args={[s.styles, 4]}
            usage={DynamicDrawUsage}
          />
          <instancedBufferAttribute
            attach="attributes-aWave"
            args={[s.waves, 4]}
            usage={DynamicDrawUsage}
          />
        </sphereGeometry>
        <shaderMaterial
          onBeforeCompile={(shader) => applyViewAir(shader, field, true)}
          side={DoubleSide}
          forceSinglePass
          vertexShader={shieldVertex}
          fragmentShader={shieldFragment}
          blending={AdditiveBlending}
          depthWrite={false}
          transparent
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        name="Armor fragments"
        ref={fragments}
        args={[undefined, undefined, chipLimit]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          onBeforeCompile={(shader) => applyViewAir(shader, field)}
          metalness={0.63}
          roughness={0.39}
          emissive="#371b0c"
        />
      </instancedMesh>
      {s.state.fragments.map(({ key, body: f }, i) => (
        <mesh
          key={key}
          name="Hull sections"
          ref={(m) => {
            wrecks.current[i] = m;
          }}
          visible={false}
          frustumCulled={false}
          renderOrder={9}
        >
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[f.positions, 3]}
              usage={DynamicDrawUsage}
            />
            <bufferAttribute
              attach="attributes-aCentre"
              args={[f.centres, 3]}
              usage={DynamicDrawUsage}
            />
            <bufferAttribute
              attach="attributes-aPaint"
              args={[f.colors, 3]}
              usage={DynamicDrawUsage}
            />
          </bufferGeometry>
          <shaderMaterial
            onBeforeCompile={(shader) => applyViewAir(shader, field)}
            vertexShader={wreckVertex}
            fragmentShader={wreckFragment}
            uniforms={f.uniforms}
            transparent
            side={DoubleSide}
            forceSinglePass
          />
        </mesh>
      ))}
    </group>
  );
}
