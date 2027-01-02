import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useRef, useState } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  type Group,
  type InstancedBufferGeometry,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  Quaternion,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { capitalTypes, isCapital } from '@/engine/combat/capital';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import { applyViewAir } from '@/engine/rendering/airPath';
import { useAtmosphericBatch } from '@/engine/rendering/atmosphericBatch';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import type { FlightSession } from '@/features/flight/FlightSession';
import { GunSleeves, sleeveProfile } from '../gunSleeves';
import { missileBody } from '../missileBody';
import {
  gunSignature,
  MissileWake,
  ribbonFragment,
  ribbonVertex,
  shotSignature,
  signatures,
  trailSlots,
  trailSteps,
  type WeaponRibbons,
} from '../weaponVisuals';

const plane = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
const up = new Vector3(0, 1, 0);
const gel = new Color('#45caff');
const limit = 60000 ** 2;

function resources(ribbons: WeaponRibbons) {
  return {
    sleeves: new GunSleeves(),
    ribbons,
    missile: missileBody(),
    wakes: Array.from({ length: trailSlots }, () => new MissileWake()),
    p: new Vector3(),
    q: new Vector3(),
    a: new Vector3(),
    b: new Vector3(),
    d: new Vector3(),
    base: new Vector3(),
    logical: new Vector3(),
    rotation: new Quaternion(),
    rot: new Quaternion(),
    scale: new Vector3(),
    matrix: new Matrix4(),
    tint: new Color(),
    frame: 0,
    version: -1,
    previousTime: -1,
    hidden: false,
    uniforms: { uClock: { value: 0 } },
  };
}

function pose(session: FlightSession, ship: CombatShip, position: Vector3, rotation: Quaternion) {
  if (ship === session.combat.simulation.player) {
    position.copy(session.renderPosition);
    rotation.copy(session.orientation);
  } else {
    session.presentShip(ship, position, rotation);
    position.sub(session.origin.position);
  }
}

/** All energy paths are drawn in one depth-tested batch. Read the actual fixed-tick
 * shot, never predict a hit or extend a rail past its recorded endpoint. */
export function WeaponEffects({
  session,
  hulls,
  paths,
  reducedMotion,
}: {
  session: FlightSession;
  hulls: Map<string, Group>;
  paths: WeaponRibbons;
  reducedMotion: boolean;
}) {
  const field = useContext(FlightLightingContext);
  const [s] = useState(() => resources(paths));
  useEffect(() => () => s.missile.dispose(), [s]);
  const collars = useRef<InstancedMesh>(null);
  const missiles = useRef<InstancedMesh>(null),
    coils = useRef<InstancedMesh>(null);
  const pathsMesh = useRef<Mesh>(null);
  const geometry = useRef<InstancedBufferGeometry>(null),
    material = useRef<ShaderMaterial>(null);
  useFrame(({ camera }) => field?.flashes.begin(camera.position), -0.1);
  useFrame(({ camera }) => {
    const g = geometry.current,
      body = missiles.current,
      rings = coils.current;
    const flashes = field?.flashes;
    const sleeves = collars.current;
    if (sleeves) sleeves.count = 0;
    if (!g || !body || !rings) return;
    const sim = session.combat.simulation,
      origin = session.origin.position,
      local = session.multiplayer.network.latest?.playerId ?? sim.player.id;
    const { p, q, a, b, d, base, logical, rotation, rot, matrix, scale, ribbons, wakes } = s;
    body.count = rings.count = 0;
    g.instanceCount = 0;
    const hidden = session.exploration.jump.busy;
    const reset =
      (hidden && !s.hidden) || s.version !== session.resetVersion || sim.time < s.previousTime;
    s.hidden = hidden;
    s.previousTime = sim.time;
    s.version = session.resetVersion;
    if (reset) s.sleeves.clear();
    if (reset || sim.projectiles.length === 0) for (const wake of wakes) wake.id = -1;
    if (hidden) return;
    s.frame++;
    const clock = sim.time;
    if (material.current?.uniforms.uClock)
      material.current.uniforms.uClock.value = reducedMotion ? 0 : clock % 200;
    const attenuation = reducedMotion ? 0.22 : 1;
    for (const shot of sim.projectiles) {
      logical.lerpVectors(shot.previous, shot.position, sim.alpha);
      p.copy(logical).sub(origin);
      if (p.lengthSq() > limit) continue;
      const owner = sim.ships.get(shot.owner === local ? sim.player.id : shot.owner);
      const style = shotSignature(shot, owner);
      const color = style.color;
      if (shot.kind === 'missile') {
        d.copy(shot.heading);
        rot.setFromUnitVectors(up, d);
        scale.setScalar(1);
        matrix.compose(p, rot, scale);
        body.setMatrixAt(body.count++, matrix);
        b.copy(p).addScaledVector(d, -1.55);
        a.copy(b).addScaledVector(d, -style.length);
        ribbons.write(a, b, style.width, color, 1.3, 1);
        ribbons.write(b, b, 2, color, 1, 3);
        flashes?.offer(b, color, 10, 0.91 * attenuation);
        if (reducedMotion || p.distanceToSquared(camera.position) > 2400 ** 2) continue;
        let track: MissileWake | undefined, free: MissileWake | undefined;
        for (const w of wakes) {
          if (w.id === shot.id) {
            track = w;
            break;
          }
          if (!free && w.updated < s.frame - 1) free = w;
        }
        track ??= free;
        if (!track) continue;
        track.updated = s.frame;
        track.track(shot.id, logical, clock);
        for (let i = 0; i < track.count; i++) {
          if (!track.read(i, a)) break;
          a.sub(origin);
          if (a.distanceToSquared(p) < 3) continue;
          const fade = 1 - i / trailSteps;
          ribbons.write(a, b, 0.48 + i * 0.09, color, 0.59 * fade * fade, 2);
          b.copy(a);
        }
      } else {
        d.copy(shot.velocity).normalize();
        a.copy(p).addScaledVector(d, -style.length);
        b.copy(p).addScaledVector(d, 0.085 * style.length);
        ribbons.write(a, b, style.width, color, 1.17, style.style);
        if (shot.kind === 'flak') {
          ribbons.write(
            b,
            b,
            Math.max(0.63, 0.006 * p.distanceTo(camera.position)),
            color,
            0.72,
            3,
          );
        } else {
          a.addScaledVector(d, -style.length * 0.66);
          ribbons.write(a, b, style.width * 1.95, color, 0.29);
        }
        flashes?.offer(
          p,
          color,
          style.width * 4 + 4,
          attenuation * (shot.kind === 'flak' ? 0.085 : 0.42),
        );
      }
    }
    // Ship-relative origin stays attached to its hardpoint during high-speed travel.
    for (let k = sim.events.length - 1; k >= 0; k--) {
      const event = sim.events[k];
      if (!event || clock - event.time > 0.27) break;
      if (event.kind !== 'fired') continue;
      const ship = sim.ships.get(event.shipId === local ? sim.player.id : event.shipId);
      if (!ship || ship.health.destroyed) continue;
      pose(session, ship, base, rotation);
      if (base.lengthSq() > limit) continue;
      const age = Math.max(0, clock - event.time);
      const capital = isCapital(ship.id) ? capitalTypes[ship.id] : null;
      const mode = event.weapon;
      const style =
        mode === 1
          ? gunSignature(ship.id, ship.team, ship.config.fit)
          : mode === 2
            ? signatures.missile
            : mode === 3
              ? signatures.rail
              : signatures.flak;
      const power = Math.exp(-age * (mode === 1 && style !== signatures.arc && !capital ? 32 : 17));
      const span = capital ? 7 : 1;
      const side = d
        .fromArray(event.position)
        .sub(ship.position)
        .addScaledVector(q.copy(ship.velocity), age)
        .applyQuaternion(rot.copy(rotation).invert()).x;
      if (mode === 1) s.sleeves.fire(ship, side, event.time);
      if (capital) p.set(side < 0 ? -capital.span : capital.span, capital.height, -18);
      else if (mode === 1) {
        const mounts = ship.config.laser.hardpoints;
        let mount = mounts[0];
        for (const other of mounts)
          if (!mount || Math.abs(other[0] - side) < Math.abs(mount[0] - side)) mount = other;
        if (!mount) continue;
        p.fromArray(mount);
      } else p.set(0, mode === 2 ? -0.4 : 0, -6);
      p.applyQuaternion(rotation).add(base);
      const gain = power * attenuation;
      ribbons.write(p, p, span * (mode === 3 ? 4.7 : 1.75), style.color, gain * 1.35, 3);
      a.set(0, 0, -span * 1.37)
        .applyQuaternion(rotation)
        .add(p);
      ribbons.write(p, a, span * 0.74, style.color, gain);
      // A local bounce above the mount also reaches recessed cockpit frames.
      q.copy(p)
        .lerp(base, mode === 1 ? 0.06 : 0.37)
        .addScaledVector(d.copy(up).applyQuaternion(rotation), span * 0.72);
      flashes?.offer(q, style.color, span * (mode === 1 ? 7 : 10), gain * (mode === 3 ? 5 : 3.35));
    }
    for (const ship of sim.ships.values()) {
      if (ship.health.destroyed || ship.railgunCharge <= 0) continue;
      pose(session, ship, base, rotation);
      if (base.lengthSq() > limit) continue;
      const charge = Math.min(1, ship.railgunCharge / ship.config.railgun.chargeTime);
      d.set(0, 0, -1).applyQuaternion(rotation);
      for (let j = 0; j < 6; j++) {
        const power = Math.min(1, charge * 7 - j);
        if (power <= 0) break;
        p.copy(base).addScaledVector(d, 3.54 + j * 0.44);
        scale.setScalar(0.62 - j * 0.048);
        matrix.compose(p, rotation, scale);
        rings.setMatrixAt(rings.count, matrix);
        rings.setColorAt(rings.count++, s.tint.copy(gel).multiplyScalar(power));
      }
      ribbons.write(p, p, 2.4 * charge, gel, 0.96 * charge, 3);
      flashes?.offer(p, gel, 9, 2 * charge * charge * attenuation);
    }
    for (const trace of sim.tracers) {
      if (trace.age >= trace.lifetime) continue;
      const owner = sim.ships.get(trace.owner === local ? sim.player.id : trace.owner);
      if (owner) {
        pose(session, owner, base, rotation);
        p.set(0, 0, -6).applyQuaternion(rotation).add(base);
      } else p.copy(trace.start).sub(origin);
      if (p.lengthSq() > limit) continue;
      q.copy(trace.end).sub(origin);
      const fade = 1 - trace.age / trace.lifetime;
      a.copy(p);
      for (let j = 1; j <= 16; j++) {
        b.copy(p).lerp(q, (j / 16) ** 2);
        ribbons.write(a, b, 0.49, gel, Math.min(1, fade * 3), 2);
        ribbons.write(a, b, 1.8, gel, 0.48 * fade, 2);
        a.copy(b);
      }
      flashes?.offer(q, gel, 14, fade * 2 * attenuation);
    }
    if (sleeves) s.sleeves.update(sleeves, hulls, sim.ships, camera.position, clock, reducedMotion);
    if (body.count) body.instanceMatrix.needsUpdate = true;
    if (rings.count) {
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    }
    g.instanceCount = ribbons.count;
    if (ribbons.count)
      for (const name of attributes) {
        const attribute = g.getAttribute(name);
        if ('addUpdateRange' in attribute) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, 4 * ribbons.count);
          attribute.needsUpdate = true;
        }
      }
  });
  useAtmosphericBatch(session, pathsMesh, 29, 'aTail', 'aHead');
  useAtmosphericBatch(session, coils, 28);
  return (
    <group name="Weapon paths" userData-profileGroup={import.meta.env.DEV && 'effects'}>
      <mesh ref={pathsMesh} frustumCulled={false} renderOrder={29}>
        <instancedBufferGeometry ref={geometry} instanceCount={0}>
          <bufferAttribute attach="attributes-position" args={[plane, 3]} />
          <bufferAttribute attach="index" args={[indices, 1]} />
          <instancedBufferAttribute
            attach="attributes-aTail"
            args={[s.ribbons.tail, 4]}
            usage={DynamicDrawUsage}
          />
          <instancedBufferAttribute
            attach="attributes-aHead"
            args={[s.ribbons.head, 4]}
            usage={DynamicDrawUsage}
          />
          <instancedBufferAttribute
            attach="attributes-aTint"
            args={[s.ribbons.tint, 4]}
            usage={DynamicDrawUsage}
          />
        </instancedBufferGeometry>
        <shaderMaterial
          onBeforeCompile={(shader) => applyViewAir(shader, field, true)}
          ref={material}
          uniforms={s.uniforms}
          vertexShader={ribbonVertex}
          fragmentShader={ribbonFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
          side={DoubleSide}
          forceSinglePass
        />
      </mesh>
      <instancedMesh
        name="Muzzle collars"
        ref={collars}
        args={[undefined, undefined, COMBAT_ENTITY_LIMITS.ships * 2 + 4]}
        frustumCulled={false}
      >
        <latheGeometry args={[sleeveProfile, 12]} />
        <meshStandardMaterial
          onBeforeCompile={(shader) => applyViewAir(shader, field)}
          metalness={0.5}
          roughness={0.35}
          emissive="#171e28"
        />
      </instancedMesh>
      <instancedMesh
        ref={missiles}
        args={[s.missile, undefined, COMBAT_ENTITY_LIMITS.projectiles]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          onBeforeCompile={(shader) => applyViewAir(shader, field)}
          vertexColors
          metalness={0.44}
          roughness={0.38}
          emissive="#473e32"
          side={DoubleSide}
        />
      </instancedMesh>
      <instancedMesh
        ref={coils}
        args={[undefined, undefined, 6 * COMBAT_ENTITY_LIMITS.ships]}
        frustumCulled={false}
        renderOrder={28}
      >
        <torusGeometry args={[1, 0.06, 6, 32]} />
        <meshBasicMaterial
          onBeforeCompile={(shader) => applyViewAir(shader, field, true)}
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
}
const attributes = ['aTail', 'aHead', 'aTint'];
