import { useFrame } from '@react-three/fiber';
import { type ComponentProps, type RefObject, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  type Group,
  type Mesh,
  type ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { EngineLighting } from '../engineLighting';
import { aircraftMarkers, LampLighting, sampleSignals } from '../navigationLights';
import { MAX_RCS_PORTS, type ManeuverDemand } from '../rcs';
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

interface FlightEffects {
  model: SpacecraftModel;
  modelRef: RefObject<Group | null>;
  engineLighting: EngineLighting;
  maneuver: ManeuverDemand;
  engineAppearance: RefObject<EngineAppearance>;
  jumpExhaust: RefObject<JumpExhaustAppearance> | undefined;
  effectTimeRef: RefObject<number>;
  reducedMotion: boolean;
  phase: number;
  gear: (() => number) | undefined;
  landed: (() => boolean) | undefined;
  lodOpacity: RefObject<number>;
}

export function ShipEffects(props: FlightEffects) {
  const { model, jumpExhaust, engineLighting } = props;
  const attributes = useMemo(
    () =>
      createShipEffectAttributes(
        model.engines,
        model.lighting,
        Boolean(jumpExhaust),
        engineLighting.ports,
      ),
    [model, jumpExhaust, engineLighting],
  );
  return (
    <EffectBatch
      attributes={attributes}
      flight={props}
      lighting={engineLighting}
      phase={props.phase}
      effectTimeRef={props.effectTimeRef}
      reducedMotion={props.reducedMotion}
    />
  );
}

/** Capitals and single-hull previews use the flight batch without drive instances. */
export function LitShipAsset({
  effectTimeRef,
  phase = 0,
  parked = false,
  ...props
}: Omit<ComponentProps<typeof ProductionAsset>, 'surfaceEffect'> & {
  effectTimeRef?: RefObject<number>;
  phase?: number;
  parked?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const hull = useRef<Group>(null);
  const entry = props.asset.entry;
  const { lighting, attributes } = useMemo(() => {
    const markers = aircraftMarkers(entry);
    const scale = entry.category === 'capital' ? 14 : 1;
    return {
      lighting: new LampLighting(markers, scale),
      attributes: createShipEffectAttributes([], { markers }, false, [], scale),
    };
  }, [entry]);
  useFrame(() => {
    if (hull.current) lighting.frame.value = hull.current.matrixWorld;
  });
  return (
    <group ref={hull}>
      <ProductionAsset {...props} surfaceEffect={lighting} />
      <EffectBatch
        attributes={attributes}
        effectTimeRef={effectTimeRef}
        phase={phase}
        parked={parked}
        reducedMotion={reducedMotion}
        lighting={lighting}
      />
    </group>
  );
}

function EffectBatch({
  lighting,
  attributes,
  flight,
  parked = false,
  phase,
  reducedMotion,
  effectTimeRef,
}: {
  lighting: LampLighting;
  attributes: ReturnType<typeof createShipEffectAttributes>;
  flight?: FlightEffects;
  parked?: boolean;
  phase: number;
  reducedMotion: boolean;
  effectTimeRef: RefObject<number> | undefined;
}) {
  const material = useRef<ShaderMaterial>(null);
  const emitter = useRef<Mesh>(null);
  const engineLighting = flight?.engineLighting;
  const uniforms = useMemo(
    () => ({
      uRcs: engineLighting?.rcs ?? { value: new Float32Array(MAX_RCS_PORTS * 4) },
      uTime: { value: 0 },
      uLodOpacity: { value: 1 },
      uPower: { value: 0 },
      uThermal: { value: new Vector4() },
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
      uSignals: { value: new Vector4() },
    }),
    [phase, engineLighting],
  );
  useFrame(({ size, clock, invalidate }) => {
    if (!material.current) return;
    if (flight && !flight.modelRef.current?.visible && !flight.jumpExhaust) return;
    const target = material.current.uniforms;
    const worldTime = effectTimeRef?.current ?? clock.elapsedTime;
    const signals = target.uSignals?.value;
    if (signals instanceof Vector4) {
      sampleSignals(
        signals,
        worldTime + phase,
        reducedMotion,
        flight?.gear?.() ?? 0,
        flight?.landed?.() ?? parked,
      );
      lighting.signals.copy(signals);
    }
    if (target.uViewportHeight) target.uViewportHeight.value = Math.max(1, size.height);
    if (!flight || !engineLighting) {
      if (!effectTimeRef && !reducedMotion) invalidate();
      return;
    }
    const { modelRef, jumpExhaust, lodOpacity, engineAppearance, maneuver } = flight;
    if (!modelRef.current) return;
    if (emitter.current) emitter.current.visible = lodOpacity.current > 0;
    if (target.uLodOpacity) target.uLodOpacity.value = lodOpacity.current;
    const { power, tint, speed, continuous } = engineAppearance.current;
    const renderedPower = visualEnginePower(power);
    const speedFactor = exhaustSpeedFactor(speed);
    const jump = jumpExhaust?.current;
    const time = jump?.time ?? worldTime + (jump?.timeOffset ?? 0);
    engineLighting.frame.value = modelRef.current.matrixWorld;
    engineLighting.update(
      time,
      renderedPower,
      tint,
      jump?.white ?? 0,
      jump?.time != null,
      reducedMotion,
      continuous,
    );
    if (!modelRef.current.visible) return;
    engineLighting.updatePorts(maneuver, time, reducedMotion);
    if (target.uRcs) target.uRcs.value = engineLighting.rcs.value;
    if (target.uThermal) target.uThermal.value.copy(engineLighting.thermal);
    if (target.uTime) target.uTime.value = time % 1024;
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
