import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef } from 'react';
import { AdditiveBlending, type Group, type Mesh, type ShaderMaterial, Vector2 } from 'three';
import {
  createShipEffectAttributes,
  type EngineAppearance,
  exhaustPlumeLength,
  exhaustSpeedFactor,
  type JumpExhaustAppearance,
  shipEffectFragment,
  shipEffectVertex,
  visualEnginePower,
} from '../shipEffects';
import type { SpacecraftModel } from '../useSpacecraftModels';

const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

export function ShipEffects({
  model,
  modelRef,
  engineAppearance,
  jumpExhaust,
  effectTimeRef,
  reducedMotion,
  phase,
  combatLighting,
  lodOpacity,
}: {
  model: SpacecraftModel;
  modelRef: RefObject<Group | null>;
  engineAppearance: RefObject<EngineAppearance>;
  jumpExhaust: RefObject<JumpExhaustAppearance> | undefined;
  effectTimeRef: RefObject<number>;
  reducedMotion: boolean;
  phase: number;
  combatLighting: boolean;
  lodOpacity: RefObject<number>;
}) {
  const material = useRef<ShaderMaterial>(null);
  const emitter = useRef<Mesh>(null);
  const attributes = useMemo(
    () => createShipEffectAttributes(model.engines, model.lighting, Boolean(jumpExhaust)),
    [model, jumpExhaust],
  );
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uLodOpacity: { value: 1 },
      uPower: { value: 0 },
      uExhaustTint: { value: 0 },
      uPlumeLength: { value: 0 },
      uSpeedFactor: { value: 0 },
      uJumpWhite: { value: 0 },
      uJumpDrive: { value: 0 },
      uJumpWake: { value: 0 },
      uWakeLength: { value: 0 },
      uWakeBend: { value: new Vector2() },
      uWakeTailTint: { value: 0 },
      uWakeTailWhite: { value: 0 },
      uSparkGain: { value: 1 },
      uBurstAge: { value: -1 },
      uBurstSpread: { value: 0 },
      uMotion: { value: 1 },
      uPhase: { value: phase },
      uViewportHeight: { value: 900 },
      uCombatLights: { value: 0 },
    }),
    [phase],
  );
  useFrame(({ size }) => {
    if (!material.current || !modelRef.current?.visible) return;
    const target = material.current.uniforms;
    if (emitter.current) emitter.current.visible = lodOpacity.current > 0;
    if (target.uLodOpacity) target.uLodOpacity.value = lodOpacity.current;
    const { power, tint, speed } = engineAppearance.current;
    const renderedPower = visualEnginePower(power);
    const speedFactor = exhaustSpeedFactor(speed);
    const jump = jumpExhaust?.current;
    if (target.uTime) target.uTime.value = (jump?.time ?? effectTimeRef.current) % 1024;
    if (target.uPower) target.uPower.value = renderedPower;
    if (target.uExhaustTint) target.uExhaustTint.value = tint;
    if (target.uPlumeLength)
      target.uPlumeLength.value = exhaustPlumeLength(renderedPower, speedFactor);
    if (target.uSpeedFactor) target.uSpeedFactor.value = speedFactor;
    if (jump) {
      if (target.uJumpWhite) target.uJumpWhite.value = jump.white;
      if (target.uJumpDrive) target.uJumpDrive.value = jump.drive;
      if (target.uJumpWake) target.uJumpWake.value = jump.wake;
      if (target.uWakeLength) target.uWakeLength.value = jump.wakeLength;
      if (target.uWakeBend) target.uWakeBend.value.set(jump.wakeBendX, jump.wakeBendY);
      if (target.uWakeTailTint) target.uWakeTailTint.value = jump.wakeTailTint;
      if (target.uWakeTailWhite) target.uWakeTailWhite.value = jump.wakeTailWhite;
      if (target.uSparkGain) target.uSparkGain.value = jump.sparks;
      if (target.uBurstAge) target.uBurstAge.value = jump.burstAge;
      if (target.uBurstSpread) target.uBurstSpread.value = jump.burstSpread;
    }
    if (target.uMotion) target.uMotion.value = reducedMotion ? 0 : 1;
    if (target.uCombatLights) target.uCombatLights.value = combatLighting ? 1 : 0;
    if (target.uViewportHeight) target.uViewportHeight.value = Math.max(1, size.height);
  });
  return (
    <mesh ref={emitter} frustumCulled={false} renderOrder={30}>
      <instancedBufferGeometry instanceCount={attributes.count}>
        <bufferAttribute attach="attributes-position" args={[quad, 3]} />
        <bufferAttribute attach="index" args={[indices, 1]} />
        <instancedBufferAttribute attach="attributes-aOrigin" args={[attributes.origins, 3]} />
        <instancedBufferAttribute attach="attributes-aColor" args={[attributes.colors, 3]} />
        <instancedBufferAttribute
          attach="attributes-aParameters"
          args={[attributes.parameters, 3]}
        />
      </instancedBufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={shipEffectVertex}
        fragmentShader={shipEffectFragment}
        transparent
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
