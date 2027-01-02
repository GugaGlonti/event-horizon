import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, type Group, type Mesh, SRGBColorSpace } from 'three';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import {
  type Firearm,
  firearms,
  isSidearm,
  magazine,
  models,
  type Slot,
} from '@/engine/characters/groundWeapons';
import { EquipmentMesh } from './EquipmentMesh';
import { assemblies, glow, receiverWidth } from './weaponParts';

export { glow, weaponBodies } from './weaponParts';

function serial(id: Firearm) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#19242c';
    c.fillRect(0, 0, 512, 112);
    c.fillStyle = '#edf5e6';
    c.font = 'bold 43px monospace';
    c.fillText(`SOLARA // ${firearms[id].name.toUpperCase()}`, 9, 46);
    c.fillStyle = '#ffbe52';
    c.font = 'bold 32px monospace';
    c.fillText(`EH-07${String(10 + models.indexOf(id))}   /   HOT EMITTER`, 9, 96, 490);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}
function Mark({ id }: { id: Firearm }) {
  const map = useMemo(() => serial(id), [id]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[receiverWidth(id) / 2 + 0.0022, 0.003, -0.117]} rotation-y={Math.PI / 2}>
      <planeGeometry args={[0.086, 0.018]} />
      <meshStandardMaterial map={map} roughness={0.44} metalness={0.4} />
    </mesh>
  );
}
export function Receiver({
  id,
  gun,
  reduced = false,
  display = false,
}: {
  id: Firearm;
  gun: GroundArsenal;
  reduced?: boolean;
  display?: boolean;
}) {
  const cell = useRef<Group>(null),
    guide = useRef<Mesh>(null),
    gauge = useRef<Mesh>(null),
    cycle = useRef<Group>(null),
    lens = useRef<Group>(null),
    vanes = useRef<Group>(null),
    emitter = useRef<Mesh>(null);
  const w = firearms[id],
    side = isSidearm(id),
    color = glow[w.energy],
    drum = id === 'outlaw';
  const built = assemblies.get(id);
  const displayedLevel = useRef(-1);
  const lastTime = useRef(-1);
  useFrame(() => {
    if (!built || !cell.current || !cycle.current || !gauge.current || !emitter.current) return;
    const level = magazine(gun.loadout, id);
    if (display && level === displayedLevel.current) return;
    displayedLevel.current = level;
    const active = !display && gun.model === id;
    const age = gun.lastModel === id && active ? gun.time - gun.lastShot : 10;
    const recoil = reduced ? 0 : Math.max(0, 1 - age / 0.115);
    const phase = reduced ? 1 : Math.min(1, age / w.interval);
    const stroke = Math.sin(Math.PI * phase);
    const changing = active && gun.state === 'reloading';
    const swap = changing ? Math.max(0, Math.min(1, 1 - gun.remaining / w.reload)) : 0;
    // Unseat the same cell, clear the guides, then feed its replacement from
    // the opposite side. Cancelling always returns the cell to the seated pose.
    const u = Math.min(1, Math.min(swap, 1 - swap) / 0.42);
    const draw = u * u * (3 - 2 * u);
    const lift = reduced ? 0 : draw;
    const dt =
      lastTime.current < 0 || lastTime.current > gun.time ? 1 : gun.time - lastTime.current;
    lastTime.current = gun.time;
    const pack = cell.current;
    // The drum clears the side of the frame first. A box cell releases
    // vertically. Ease either back onto its seat if the swap was interrupted.
    const lateral = (drum ? 0.19 : 0.067) * lift * Math.cos(Math.PI * swap);
    const vertical = 0.146 * (drum ? lift * lift : lift);
    const ease = changing || reduced || display ? 1 : 1 - Math.exp(-dt * 38);
    pack.position.x += (lateral - pack.position.x) * ease;
    pack.position.y += (built.cell.y - vertical - pack.position.y) * ease;
    pack.rotation.x = built.cell.angle;
    // The extractor follows the pack from the breech. It remains hidden
    // inside the cell well when seated and clears on a cancelled exchange.
    const slide = guide.current;
    if (slide) {
      const dx = pack.position.x;
      const dy = pack.position.y - built.cell.y;
      slide.visible = Math.hypot(dx, dy) > 0.001;
      if (slide.visible) {
        const back = drum ? 0.049 : 0.016;
        const top = drum ? 0 : -0.021;
        slide.position.set(dx / 2, (pack.position.y + top) / 2, built.cell.z + back);
        slide.rotation.z = Math.atan2(dx, top - pack.position.y);
        slide.scale.y = Math.hypot(dx, top - pack.position.y);
      }
    }
    if (drum) pack.rotation.z = ((w.capacity - level - (1 - phase)) * Math.PI) / 3;
    else pack.rotation.z += (lift * 0.19 - pack.rotation.z) * ease;
    if (drum)
      for (let i = 1; i < cell.current.children.length; i++) {
        const lamp = cell.current.children[i];
        if (lamp) lamp.visible = i <= level;
      }
    gauge.current.scale.z = level / w.capacity;
    const charge = active && w.charge ? Math.min(1, gun.charge / w.charge) : 0;
    if (id === 'nova') {
      // Contract the rings towards the centre of the fixed plasma chamber.
      const compression = reduced ? 0 : 0.22 * charge;
      cycle.current.scale.z = 1 - compression;
      cycle.current.position.z = -0.264 * compression;
    } else {
      cycle.current.position.z =
        id === 'cerberus' ? 0.082 * stroke : id === 'rifle' ? 0.103 * stroke : recoil * 0.017;
    }
    if (lens.current)
      lens.current.position.y = 0.047 - 0.012 * (1 - (display ? 1 : active ? gun.gripWeight : 0));
    const vent =
      active && !reduced
        ? Math.min(1, charge + gun.recoil * 0.36 + Math.max(0, 1 - age / 0.46) * 0.42)
        : 0;
    if (vanes.current) vanes.current.position.y = 0.011 * vent;
    emitter.current.scale.set(1 + 0.25 * charge, 1, 1 + 0.25 * charge);
  });
  if (!built) return null;
  return (
    <>
      <EquipmentMesh parts={built.body} />
      <Mark id={id} />
      <group ref={cycle}>
        <EquipmentMesh parts={built.cycle} />
      </group>
      {built.optic.length > 0 && (
        <group position-y={0.047} ref={lens}>
          <EquipmentMesh parts={built.optic} />
        </group>
      )}
      {built.vanes.length > 0 && (
        <group ref={vanes}>
          <EquipmentMesh parts={built.vanes} />
        </group>
      )}
      <mesh ref={guide} visible={false}>
        <boxGeometry args={[0.012, 1, 0.008]} />
        <meshStandardMaterial color="#94a7ac" metalness={0.48} roughness={0.39} />
      </mesh>
      <group ref={cell} position={[0, built.cell.y, built.cell.z]}>
        <EquipmentMesh parts={built.cell.parts} />
        {drum &&
          [0, 1, 2, 3, 4, 5].map((i) => (
            <mesh
              key={i}
              position={[
                0.037 * Math.cos((i * Math.PI) / 3),
                0.037 * Math.sin((i * Math.PI) / 3),
                0.05,
              ]}
              rotation-x={Math.PI / 2}
            >
              <cylinderGeometry args={[0.007, 0.007, 0.002, 10]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          ))}
      </group>
      <mesh ref={gauge} position={[0, 0.044, side ? -0.141 : -0.105]}>
        <boxGeometry args={[0.012, 0.003, side ? 0.063 : 0.071]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh ref={emitter} position={[0, 0, -w.barrel + 0.00035]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.009, 0.009, 0.0007, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </>
  );
}

// Only rebuild a receiver when the carried model changes.
export function CarriedModel({
  slot,
  gun,
  reduced,
}: {
  slot: Slot;
  gun: GroundArsenal;
  reduced: boolean;
}) {
  const [id, setId] = useState<Firearm | null>(gun.bag.carried[slot]);
  useFrame(() => {
    const next = gun.bag.carried[slot];
    if (next !== id) setId(next);
  });
  return id ? <Receiver key={id} id={id} gun={gun} reduced={reduced} /> : null;
}
