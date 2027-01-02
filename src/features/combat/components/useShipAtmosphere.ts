import { useFrame } from '@react-three/fiber';
import { type RefObject, useLayoutEffect, useMemo, useState } from 'react';
import { type Group, Mesh, Vector3 } from 'three';
import { effectOrder } from '@/engine/rendering/atmosphericBatch';
import { orbitalEffectOrder } from '@/engine/rendering/planetDepth';
import type { FlightSession } from '@/features/flight/FlightSession';

// Recollect when a pooled fighter changes its model or a capital asset loads.
// All lights, plumes and glass follow the same sky crossing as the hull.
export function useShipAtmosphere(session: FlightSession, ref: RefObject<Group | null>) {
  const parts = useMemo<{ mesh: Mesh; local: number }[]>(() => [], []);
  const [point] = useState(() => new Vector3());
  useLayoutEffect(() => {
    ref.current?.traverse((node) => {
      if (node instanceof Mesh && node.material.transparent)
        parts.push({ mesh: node, local: node.renderOrder });
    });
    return () => {
      for (const { mesh, local } of parts) mesh.renderOrder = local;
      parts.length = 0;
    };
  });

  useFrame(({ camera }) => {
    const ship = ref.current;
    if (!ship?.visible || !parts.length) return;
    session.origin.toLogical(ship.position, point);
    const order = orbitalEffectOrder(session.renderWorld, session.origin, camera, point);
    for (const { mesh, local } of parts) mesh.renderOrder = effectOrder(order, local);
  }, -0.25);
}
