import { useFrame } from '@react-three/fiber';
import { type RefObject, useContext, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, type Group, Quaternion, Vector3 } from 'three';
import { type CapitalId, capitalTypes, carrier } from '@/engine/combat/capital';
import { applyViewAir } from '@/engine/rendering/airPath';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { LitShipAsset } from '@/features/spacecraft/components/ShipEffects';
import { useShipAtmosphere } from './useShipAtmosphere';

export function CapitalVessel({
  session,
  id,
  hulls,
  effectTimeRef,
}: {
  effectTimeRef: RefObject<number>;
  session: FlightSession;
  id: CapitalId;
  hulls: Map<string, Group>;
}) {
  const field = useContext(FlightLightingContext);
  const ref = useRef<Group>(null),
    jets = useRef<Group>(null);
  const [present, setPresent] = useState(false);
  const spec = capitalTypes[id];
  const asset = useProductionAsset(present ? productionAsset(spec.asset) : undefined);
  const scratch = useMemo(() => ({ position: new Vector3(), orientation: new Quaternion() }), []);
  const tint = id === carrier ? '#62f9ff' : '#ff6238';
  useShipAtmosphere(session, ref);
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
    hulls.set(ship.id, ref.current);
    if (jets.current) {
      jets.current.scale.z = 0.5 + (ship.sections?.drive ?? 0) * 0.01;
    }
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
              onBeforeCompile={(shader) => applyViewAir(shader, field, true)}
              color={tint}
              blending={AdditiveBlending}
              transparent
              opacity={0.88}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
