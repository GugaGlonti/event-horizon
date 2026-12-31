import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, type Group, Quaternion, Vector3 } from 'three';
import { type CapitalId, capitalTypes, carrier } from '@/engine/combat/capital';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';

import { LitShipAsset } from '@/features/spacecraft/components/ShipEffects';

export function CapitalVessel({
  session,
  id,
  effectTimeRef,
}: {
  effectTimeRef: RefObject<number>;
  session: FlightSession;
  id: CapitalId;
}) {
  const ref = useRef<Group>(null),
    flash = useRef<Group>(null),
    jets = useRef<Group>(null);
  const [present, setPresent] = useState(false);
  const spec = capitalTypes[id];
  const asset = useProductionAsset(present ? productionAsset(spec.asset) : undefined);
  const scratch = useMemo(() => ({ position: new Vector3(), orientation: new Quaternion() }), []);
  const tint = id === carrier ? '#62f9ff' : '#ff6238';
  useFrame(() => {
    const sim = session.combat.simulation,
      ship = sim.ships.get(id);
    if (!!ship !== present) setPresent(!!ship);
    if (!ref.current) return;
    ref.current.visible = !!ship && !ship.health.destroyed && !session.exploration.jump.busy;
    if (!ship || !ref.current.visible) return;
    sim.present(ship, scratch.position, scratch.orientation);
    session.origin.toRender(scratch.position, ref.current.position);
    ref.current.quaternion.copy(scratch.orientation);
    if (flash.current) flash.current.visible = ship.hitFlash > 0.2 && ship.shieldHit;
    if (jets.current) jets.current.scale.z = 0.5 + (ship.sections?.drive ?? 0) * 0.01;
  }, -0.5);
  if (asset.status !== 'ready' || !present) return null;
  return (
    <group userData-profileGroup={import.meta.env.DEV && 'ships'} ref={ref} visible={false}>
      <LitShipAsset
        asset={asset.asset}
        phase={id === carrier ? 0.52 : 1.04}
        effectTimeRef={effectTimeRef}
      />
      <group ref={jets} position-z={spec.engine}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (id === carrier ? 8 : 5), 0, 3]} scale={[3, 3, 7]}>
            <sphereGeometry args={[1, 10, 6]} />
            <meshBasicMaterial
              color={tint}
              blending={AdditiveBlending}
              transparent
              opacity={0.88}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
      <group ref={flash}>
        <mesh scale={id === carrier ? [84, 33, 116] : [54, 29, 81]}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshBasicMaterial
            color={tint}
            transparent
            opacity={0.09}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}
