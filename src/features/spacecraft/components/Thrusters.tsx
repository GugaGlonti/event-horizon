import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo } from 'react';
import type { Group } from 'three';
import type { EngineLighting } from '../engineLighting';
import type { ManeuverDemand } from '../rcs';
import type { JumpExhaustAppearance } from '../shipEffects';
import { createThrusterMeshes } from '../thrusterMeshes';
import type { ValveSound } from '../thrusterValves';

interface Props {
  lighting: EngineLighting;
  modelRef: RefObject<Group | null>;
  demand: ManeuverDemand;
  audio: ValveSound | undefined;
  reduced: boolean;
  clock: RefObject<number>;
  jump: RefObject<JumpExhaustAppearance> | undefined;
}

export function Thrusters({ lighting, modelRef, demand, audio, reduced, clock, jump }: Props) {
  const meshes = useMemo(() => createThrusterMeshes(lighting.jets), [lighting]);
  useEffect(() => () => meshes.dispose(), [meshes]);
  useFrame(({ camera }) => {
    const hull = modelRef.current;
    if (!hull) return;
    const distance = camera.position.distanceTo(hull.position);
    meshes.group.visible = hull.visible && distance < 100;
    // Valve sounds still reach the pilot when the cockpit hides the exterior.
    if (!meshes.group.visible && !audio) return;
    const time = jump?.current.time ?? clock.current + (jump?.current.timeOffset ?? 0);
    lighting.updatePorts(demand, time, reduced, hull.quaternion, audio);
    if (meshes.group.visible) meshes.update(hull.quaternion, distance);
  });
  return <primitive object={meshes.group} dispose={null} />;
}
