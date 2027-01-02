import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef } from 'react';
import { type Group, type Material, type Mesh, PerspectiveCamera } from 'three';
import { STARTER_MODEL } from '@/engine/fleet/definitions';
import type { ShipFit } from '@/engine/fleet/fleetTypes';
import { focalPixels, projectedRadius, smoothLod } from '@/engine/rendering/renderLod';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { useSceneStore } from '@/stores/sceneStore';
import { EngineLighting } from '../engineLighting';
import { hullPorts, type ManeuverDemand } from '../rcs';
import type { EngineAppearance, JumpExhaustAppearance } from '../shipEffects';
import { fittedThrusters } from '../thrusterProfiles';
import type { ValveSound } from '../thrusterValves';
import type { SpacecraftModel } from '../useSpacecraftModels';
import { ApproachBeams } from './ApproachBeams';
import { MountedEquipment } from './MountedEquipment';
import { ShipEffects } from './ShipEffects';
import { ShipRegistration } from './ShipRegistration';
import { Thrusters } from './Thrusters';

interface StarfighterProps {
  modelRef: RefObject<Group | null>;
  maneuver: ManeuverDemand;
  valveAudio?: ValveSound;
  engineAppearance: RefObject<EngineAppearance>;
  jumpExhaust?: RefObject<JumpExhaustAppearance>;
  effectTimeRef: RefObject<number>;
  model: SpacecraftModel;
  visible: boolean;
  reducedMotion: boolean;
  effectPhase?: number;
  shadowDepth?: Material;
  landed?: () => boolean;
  distanceLod?: boolean;
  fit?: ShipFit | undefined;
  production?: LoadedProductionAsset | undefined;
  colors?: Readonly<Record<string, string>> | undefined;
  gear?: (() => number) | undefined;
}

/** Shared opaque hull and per-ship, depth-tested lighting/exhaust instances. */
export function Starfighter({
  modelRef,
  maneuver,
  valveAudio,
  engineAppearance,
  jumpExhaust,
  effectTimeRef,
  model,
  visible,
  reducedMotion,
  effectPhase = 0,
  shadowDepth,
  landed,
  distanceLod = false,
  production,
  fit,
  colors,
  gear,
}: StarfighterProps) {
  const levels = useRef<(Mesh | null)[]>([]);
  const hull = fit?.model ?? STARTER_MODEL;
  const upgraded = fit?.equipment.includes('oversteer-jets') ?? false;
  const engineLighting = useMemo(
    () =>
      new EngineLighting(
        model.engines,
        production ? hullPorts(production) : [],
        model.lighting.markers,
        fittedThrusters(hull, upgraded),
      ),
    [model.engines, model.lighting, production, hull, upgraded],
  );
  const effects = useRef(1);
  useFrame(({ camera, size }) => {
    if (!distanceLod || !modelRef.current?.visible || !(camera instanceof PerspectiveCamera))
      return;
    model.focal.value =
      focalPixels(size.height, camera.projectionMatrix.elements[5]) *
      useSceneStore.getState().graphics.shipDetail;
    const pixels = projectedRadius(
      model.radius,
      camera.position.distanceTo(modelRef.current.position),
      model.focal.value,
    );
    const [full, medium, far] = levels.current;
    if (full) full.visible = pixels > 21;
    if (medium) medium.visible = pixels > 3 && pixels < 52;
    if (far) far.visible = pixels > 0.42 && pixels < 11;
    effects.current = smoothLod(1.3, 8, pixels);
  }, -0.25);
  return (
    <group name="lab:visit" ref={modelRef} visible={visible}>
      {hull === 'tern' && shadowDepth && (
        <pointLight position={[0, 1.3, 0]} color={0xb4dcff} intensity={12} distance={5.3} />
      )}
      {production ? (
        <ProductionAsset
          asset={production}
          surfaceEffect={engineLighting}
          colors={colors}
          lod={distanceLod ? 'auto' : 0}
          shadow={shadowDepth}
          clip="LandingGear"
          progress={gear}
        />
      ) : distanceLod ? (
        model.lod.map(({ geometry, material }, index) => (
          <mesh
            key={material.uuid}
            ref={(mesh) => {
              levels.current[index] = mesh;
            }}
            geometry={geometry}
            material={material}
            dispose={null}
            visible={false}
          />
        ))
      ) : (
        <mesh
          geometry={model.geometry}
          material={model.material}
          dispose={null}
          userData={shadowDepth ? { starCaster: 3, starPlayer: true } : {}}
          castShadow={Boolean(shadowDepth)}
          receiveShadow={Boolean(shadowDepth)}
          customDepthMaterial={shadowDepth}
        />
      )}
      {production && fit && (
        <MountedEquipment fit={fit} hull={production.entry} engineLighting={engineLighting} />
      )}
      {production && fit?.registration && (
        <ShipRegistration text={fit.registration} hull={production.entry} />
      )}
      {engineLighting.ports.length > 0 && (
        <Thrusters
          lighting={engineLighting}
          modelRef={modelRef}
          demand={maneuver}
          audio={valveAudio}
          reduced={reducedMotion}
          clock={effectTimeRef}
          jump={jumpExhaust}
        />
      )}
      <ShipEffects
        engineLighting={engineLighting}
        model={model}
        lodOpacity={effects}
        modelRef={modelRef}
        engineAppearance={engineAppearance}
        jumpExhaust={jumpExhaust}
        effectTimeRef={effectTimeRef}
        reducedMotion={reducedMotion}
        phase={effectPhase}
        gear={gear}
        landed={landed}
      />
      {production && gear && (
        <ApproachBeams markers={model.lighting.markers} signals={engineLighting.signals} />
      )}
    </group>
  );
}
