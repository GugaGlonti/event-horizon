import { Detailed } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { type Group, Matrix4 } from 'three';
import { type Firearm, firearms, longarms, sidearms } from '@/engine/characters/groundWeapons';
import { Receiver, weaponBodies } from './EnergyModel';
import { HangarPanels } from './HangarPanels';
import type { HangarVisit } from './hangarVisit';
import { assemblies } from './weaponParts';

const racks = [sidearms, longarms] as const;
const slotZ = (id: Firearm, index: number) => index - 2.5 + firearms[id].barrel / 2;

// Across the room, draw each rack in one batch. Clone transforms so the
// turntable and carried weapons keep their original local coordinates.
export function rackPanels(rack: readonly Firearm[]) {
  return rack.flatMap((id, index) => {
    const body = weaponBodies.get(id) ?? [];
    const parts = body.concat(assemblies.get(id)?.cycle ?? []);
    const offset = new Matrix4().makeTranslation(0, 0, slotZ(id, index));
    return parts.map((part) => ({ ...part, matrix: part.matrix.clone().premultiply(offset) }));
  });
}

export function ArmoryDisplay({ visit, reduced }: { visit: HangarVisit; reduced: boolean }) {
  const gun = visit.access.arsenal;
  const displays = useMemo(() => racks.map(rackPanels), []);
  const [id, setId] = useState<Firearm>('pistol');
  const root = useRef<Group>(null),
    table = useRef<Group>(null);
  useFrame(() => {
    if (!root.current || !table.current) return;
    const p = visit.access.walker?.pose.position;
    root.current.visible = !!p && Math.abs(p.x) < 10 && Math.abs(p.z + 24) < 12;
    if (!root.current.visible) return;
    const next = gun.bag.carried[gun.loadout.selected === 'rifle' ? 'rifle' : 'pistol'];
    if (next && next !== id) setId(next);
    table.current.rotation.y = reduced ? 0 : gun.time * 0.84;
    table.current.rotation.z = reduced ? 0 : 0.14 * Math.sin(gun.time * 1.1);
  });
  return (
    <group ref={root} position-y={visit.deck.range?.armory?.y ?? 0}>
      {racks.map((rack, i) => (
        <Detailed
          key={rack[0]}
          position={[i ? 6.31 : -6.31, 0.84, -26]}
          distances={[0, 5]}
          hysteresis={0.08}
        >
          <group>
            {rack.map((model, j) => (
              <group key={model} position-z={slotZ(model, j)}>
                <Receiver id={model} gun={gun} display reduced={reduced} />
              </group>
            ))}
          </group>
          <HangarPanels items={displays[i] ?? []} deck />
        </Detailed>
      ))}
      <group position={[3.96, 1.04, -23.65]}>
        <mesh>
          <cylinderGeometry args={[0.61, 0.64, 0.084, 40]} />
          <meshStandardMaterial color="#263643" metalness={0.66} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} position-y={0.047}>
          <torusGeometry args={[0.58, 0.009, 6, 40]} />
          <meshBasicMaterial color="#83ffdc" />
        </mesh>
        <mesh position-y={0.13}>
          <cylinderGeometry args={[0.068, 0.15, 0.18, 12]} />
          <meshStandardMaterial color="#516771" metalness={0.58} />
        </mesh>
        <mesh position-y={0.225}>
          <cylinderGeometry args={[0.081, 0.081, 0.017, 20]} />
          <meshBasicMaterial color="#79ead3" />
        </mesh>
        <group ref={table} position-y={0.37}>
          <group position-z={firearms[id].barrel / 2}>
            <Receiver key={id} id={id} gun={gun} reduced={reduced} display />
          </group>
        </group>
      </group>
    </group>
  );
}
