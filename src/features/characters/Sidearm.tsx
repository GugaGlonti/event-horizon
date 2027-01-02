import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type BufferGeometry,
  Euler,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { stances } from '@/engine/characters/animalTraversal';
import type { WalkingPose } from '@/engine/characters/CharacterController';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import { grips } from '@/engine/characters/groundGrip';
import { injectors, type Slot } from '@/engine/characters/groundWeapons';
import { Vector3 as Logical } from '@/engine/math/linear';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useFlightStore } from '@/stores/flightStore';
import { EnergyEffects } from './EnergyEffects';
import { CarriedModel } from './EnergyModel';
import { EquipmentMesh } from './EquipmentMesh';
import { cradles, factionPatch, handGrips, release, transferWeight } from './equipmentMounts';
import type { HangarVisit } from './hangarVisit';
import { PistolAudio } from './pistolAudio';
import { ThrowableEffects } from './ThrowableEffects';
import { bindWeaponRig, fittings, turnSidearm } from './weaponRig';

const steel = '#677687';
const up = new Vector3(0, 1, 0);
const along = new Vector3(0, 0, 1);
const slots = ['pistol', 'rifle'] as const;
function Carrier({
  slot,
  gun,
  marked = false,
}: {
  slot: Slot;
  gun: GroundArsenal;
  marked?: boolean;
}) {
  const [id, setId] = useState(gun.bag.carried[slot]);
  const latch = useRef<Group>(null);
  const mount = id && cradles.get(id);
  useFrame(() => {
    if (id !== gun.bag.carried[slot]) setId(gun.bag.carried[slot]);
    if (!latch.current || !mount) return;
    const t = gun.active === slot ? gun.gripWeight : 0;
    const open = release(t * t * (3 - 2 * t));
    latch.current.rotation.z = 2.86 * open;
  }, -0.23);
  if (!mount) return null;
  return (
    <>
      <EquipmentMesh parts={mount.base} />
      <group ref={latch} position={[-mount.rim, mount.low, 0]}>
        <EquipmentMesh parts={mount.lock} />
        {marked && (
          <group position={[-0.012, 0.025, -0.111]}>
            <EquipmentMesh parts={factionPatch} />
          </group>
        )}
      </group>
    </>
  );
}
export function Sidearm({
  scene,
  gun,
  pose,
  scale = 1,
  visible,
  reduced,
  visit,
  session,
  distance,
}: {
  scene: Object3D | undefined;
  gun: GroundArsenal;
  pose: WalkingPose;
  scale?: number;
  visible: () => boolean;
  reduced: boolean;
  visit?: HangarVisit;
  session?: FlightSession;
  distance?: () => number;
}) {
  const dose = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const id = gun.grip,
    fit = fittings[id],
    size = grips[id].size;
  const manual = id === 'gravel' || id === 'bramble';
  const binding = useMemo(() => (scene ? bindWeaponRig(scene, id) : null), [scene, id]);
  useFrame(() => binding?.restore(), -2.1);
  const hip = useRef<Group>(null),
    sling = useRef<Group>(null),
    harness = useRef<Group>(null);
  const transfer = useRef<Mesh>(null);
  const injectorMount = useRef<Group>(null);
  const root = useRef<Group>(null),
    long = useRef<Group>(null),
    weapon = useRef<Group>(null);
  const scratch = useMemo(
    () => ({
      anchor: new Logical(),
      aim: new Quaternion(),
      guide: new Quaternion(),
      rotation: new Euler(),
      muzzle: new Vector3(),
      link: new Vector3(),
      dir: new Vector3(),
      audio: new PistolAudio(),
    }),
    [],
  );
  useEffect(
    () => () => {
      scratch.audio.stop();
      if (visit) session?.audioMix.setImpairment(0);
    },
    [scratch, visit, session],
  );
  useFrame(() => {
    if (!root.current || !weapon.current || !long.current) return;
    const show = visible() && !!binding;
    if (visit)
      session?.audioMix.setImpairment(show ? (gun.throws.glare * gun.throws.flash) / 4 : 0);
    if (session)
      scratch.audio.sync(
        gun,
        session.audioMix,
        show &&
          useCombatStore.getState().sound &&
          useFlightStore.getState().phase === 'flying' &&
          !document.hidden &&
          document.hasFocus(),
        visit ? visit.sheltered || !visit.outdoors : !pose.gravity,
        distance?.() ?? 0,
      );
    root.current.visible = show;

    const hands = manual;
    if (transfer.current) transfer.current.visible = false;
    if (!show || !harness.current || !binding || !hip.current || !sling.current) return;
    const frame = root.current,
      carrier = harness.current;
    frame.position.copy(pose.position);
    frame.rotation.y = pose.yaw;
    const age = gun.time - gun.lastShot;
    const kick =
      reduced || gun.lastModel !== gun.model ? 0 : Math.max(0, 1 - age / 0.125) * gun.spec.recoil;
    const t = gun.active === 'melee' ? 0 : Math.min(1, Math.max(0, gun.gripWeight));
    const weight = t * t * (3 - 2 * t);
    const reload =
      gun.state === 'reloading' ? Math.sin((Math.PI * gun.remaining) / gun.spec.reload) : 0;
    const aim = gun.socketAt(scratch.anchor, pose, scale);
    const lift = id === 'crowbar' ? pose.airborneHeight : 0;
    let pitch = pose.aiming ? -pose.pitch - 0.105 : -0.16,
      yaw = lift && pose.aiming ? pose.orbit - pose.yaw : 0;
    const dir =
      age < 0.071
        ? scratch.dir.copy(gun.direction)
        : visit && pose.aiming
          ? scratch.dir.copy(visit.sight.point).sub(aim)
          : undefined;
    if (dir) {
      pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
      const delta = Math.atan2(-dir.x, -dir.z) - pose.yaw;
      yaw = Math.atan2(Math.sin(delta), Math.cos(delta));
    }
    const sway =
      reduced || pose.aiming || age < 0.12
        ? 0
        : 0.014 * Math.sin(pose.time * 2.7) +
          0.028 * Math.sin(pose.travel * 7) * Math.min(1, pose.speed);
    pitch +=
      sway +
      kick * 0.085 -
      (pose.aiming ? 0 : Math.min(1, pose.speed / 3) * 0.14) -
      reload * (reduced ? 0.06 : 0.235);
    // Limit low-ready depression on short animals, especially a crocodile's
    // long snout. The actual shot still checks the full swept barrel.
    const rest = grips[id];
    pitch = Math.max(
      pitch,
      pose.barrelFloor,
      -Math.asin(Math.min(0.96, (rest.height + lift - 0.12) / (rest.pivot + gun.barrel * size))),
    );
    yaw += sway * pose.strideRight;
    const contact = binding.update(
      frame,
      carrier,
      gun,
      pitch,
      yaw,
      hands ? weight : transferWeight(weight, false),
      reduced,
    );
    // The cobra's webbing rests on the coils while the neck folds forward.
    if (id === 'cowl') carrier.rotateX(stances.cowl.bend * pose.crouch);
    if (hands) {
      contact.copy(aim).sub(pose.position).applyAxisAngle(up, -pose.yaw);
      const restY = (id === 'gravel' ? 0.72 : 0.574) - stances[id].drop * pose.crouch;
      contact.y += (carrier.position.y - restY) * (1 - pose.crouch) - reload * 0.062;
      contact.z += kick * 0.028;
    }
    pitch = Math.max(
      pitch,
      -Math.asin(
        Math.min(0.96, Math.max(0, contact.y + lift - 0.075) / Math.max(0.01, gun.barrel * size)),
      ),
    );
    const { carried } = gun.bag;
    hip.current.visible = weapon.current.visible = !!carried.pistol;
    sling.current.visible = long.current.visible = !!carried.rifle;
    if (injectorMount.current) injectorMount.current.visible = !!carried.pistol || !!gun.injection;
    if (dose.current) {
      const item = gun.injection;
      dose.current.visible = !!item;
      if (item) {
        dose.current.material.color.setHex(item === 'medshot' ? 0x71ffab : 0xff9a32);
        dose.current.position.x =
          0.022 +
          (reduced
            ? 0
            : 0.032 * Math.cos(Math.PI * (1 - gun.applying / injectors[item].application)));
      }
    }
    for (const slot of slots) {
      const rifle = slot === 'rifle';
      const holder = rifle ? sling.current : hip.current;
      const mesh = rifle ? long.current : weapon.current;
      if (!mesh.visible) continue;
      const reach = gun.active === slot ? weight : 0;
      const w = transferWeight(reach, hands);
      const swing = Math.sin(Math.PI * w);
      mesh.position
        .copy(holder.position)
        .applyQuaternion(carrier.quaternion)
        .add(carrier.position)
        .lerp(contact, w);
      // Clear shoulders, ears and the long barrel before bringing the bar into contact.
      mesh.position.x +=
        (rifle ? -1 : 1) * swing * (hands ? (rifle ? 0.45 : 0.31) : rifle ? 0.21 : 0.156);
      mesh.position.y += swing * (rifle && !hands ? 0.115 : 0.088);
      mesh.position.z -= swing * (rifle ? 0.24 : 0.11);
      scratch.rotation.set(pitch, yaw, (reduced ? 0.08 : 0.36) * reload, 'YXZ');
      mesh.quaternion.copy(carrier.quaternion).multiply(holder.quaternion);
      scratch.aim.setFromEuler(scratch.rotation);
      if (rifle) mesh.quaternion.slerp(scratch.aim, w);
      else turnSidearm(mesh.quaternion, scratch.aim, w, scratch.guide);
      // Mouth carriers keep the receiver on the harness guide until the
      // bite closes. Retract the guide during the last part of the transfer.
      const rail = transfer.current;
      if (rail && w > 0 && w < 1) {
        rail.position
          .set(0, -0.045, rifle ? -0.306 : -0.084)
          .multiplyScalar(size)
          .applyQuaternion(holder.quaternion)
          .add(holder.position)
          .applyQuaternion(carrier.quaternion)
          .add(carrier.position);
        const link = scratch.link
          .set(rifle ? -0.055 : 0.055, 0, 0)
          .multiplyScalar(size)
          .applyQuaternion(mesh.quaternion)
          .add(mesh.position)
          .sub(rail.position);
        const stroke = Math.min(1, (1 - w) * 7, w * 12);
        rail.visible = true;
        rail.position.addScaledVector(link, stroke * 0.5);
        rail.scale.z = link.length() * stroke;
        rail.quaternion.setFromUnitVectors(along, link.normalize());
      }
      if (!reach) continue;
      binding.grasp(mesh, reach, rifle);
      // Effects follow the animated emitter. Flight of the shot, hit point
      // and obstruction tests still come from the authoritative arsenal.
      scratch.muzzle
        .set(0, 0, -gun.spec.barrel * size)
        .applyQuaternion(mesh.quaternion)
        .add(mesh.position)
        .multiplyScalar(frame.scale.x)
        .applyQuaternion(frame.quaternion)
        .add(frame.position);
    }
  }, -0.25);
  return (
    <>
      <group ref={root} scale={id === 'pilot' ? scale : 1} visible={false}>
        {!manual && (
          <mesh ref={transfer} visible={false}>
            <boxGeometry args={[0.023, 0.031, 1]} />
            <meshStandardMaterial color="#526675" metalness={0.63} roughness={0.39} />
          </mesh>
        )}
        <group ref={harness}>
          <group
            ref={hip}
            position={[...fit.hip]}
            scale={size}
            rotation={[-0.36, Math.PI, 0, 'YXZ']}
          >
            <Carrier gun={gun} slot="pistol" marked={id !== 'pilot'} />
          </group>
          <group
            ref={injectorMount}
            position={[fit.hip[0] - 0.031, fit.hip[1] + 0.059 * size, fit.hip[2] + 0.022]}
            scale={size}
          >
            <mesh rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.034, 0.034, 0.074, 10]} />
              <meshStandardMaterial color={steel} />
            </mesh>
            <mesh ref={dose} visible={false} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.029, 0.029, 0.087, 10]} />
              <meshBasicMaterial toneMapped={false} />
            </mesh>
          </group>
          <group
            ref={sling}
            position={[...fit.back]}
            rotation-x={manual ? 1.32 : id === 'crowbar' ? 0.16 : 0}
            scale={size}
          >
            <Carrier gun={gun} slot="rifle" />
          </group>
        </group>
        <group ref={long} scale={size}>
          {manual && <EquipmentMesh parts={handGrips.rifle} />}
          <CarriedModel slot="rifle" gun={gun} reduced={reduced} />
        </group>
        <group ref={weapon} scale={size}>
          {manual && <EquipmentMesh parts={handGrips.pistol} />}
          <CarriedModel slot="pistol" gun={gun} reduced={reduced} />
        </group>
      </group>
      <ThrowableEffects
        gun={gun}
        visit={visit}
        scale={scale}
        pose={pose}
        reduced={reduced}
        visible={visible}
      />
      <EnergyEffects
        gun={gun}
        muzzle={scratch.muzzle}
        visible={visible}
        reduced={reduced}
        local={!!visit}
      />
    </>
  );
}
