import type { RefObject } from 'react';
import type { Group, Material } from 'three';
import type { EngineAppearance, JumpExhaustAppearance } from '../shipEffects';
import type { SpacecraftModel } from '../useSpacecraftModels';
import { ShipEffects } from './ShipEffects';

interface StarfighterProps {
  modelRef: RefObject<Group | null>;
  engineAppearance: RefObject<EngineAppearance>;
  jumpExhaust?: RefObject<JumpExhaustAppearance>;
  effectTimeRef: RefObject<number>;
  model: SpacecraftModel;
  visible: boolean;
  reducedMotion: boolean;
  effectPhase?: number;
  shadowDepth?: Material;
  combatLighting?: boolean;
}

/** Shared opaque hull and per-ship, depth-tested lighting/exhaust instances. */
export function Starfighter({
  modelRef,
  engineAppearance,
  jumpExhaust,
  effectTimeRef,
  model,
  visible,
  reducedMotion,
  effectPhase = 0,
  shadowDepth,
  combatLighting = false,
}: StarfighterProps) {
  return (
    <group ref={modelRef} visible={visible}>
      <mesh
        geometry={model.geometry}
        material={model.material}
        dispose={null}
        castShadow={Boolean(shadowDepth)}
        receiveShadow={Boolean(shadowDepth)}
        customDepthMaterial={shadowDepth}
      />
      <ShipEffects
        model={model}
        modelRef={modelRef}
        engineAppearance={engineAppearance}
        jumpExhaust={jumpExhaust}
        effectTimeRef={effectTimeRef}
        reducedMotion={reducedMotion}
        phase={effectPhase}
        combatLighting={combatLighting}
      />
    </group>
  );
}
