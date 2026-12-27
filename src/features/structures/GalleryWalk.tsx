import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Mesh, PerspectiveCamera, type Scene } from 'three';
import { CharacterController, dogs, WalkingPose } from '@/engine/characters/CharacterController';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { type Gallery, stepGate } from '@/engine/stations/passengerGallery';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { readAppearance, standard } from '@/features/characters/pilotAppearance';
import { WalkingCamera } from '@/features/characters/walkingCamera';
import { walkingRig } from '@/features/characters/walkingRig';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { halfTurn, type Shop } from './fabrication';
import type { pilotShadow } from './pilotShadow';

function walk(gallery: Gallery) {
  const { fixedStep, maxFrameTime, maxSteps } = FLIGHT_STEP_CONFIG;
  const keys = new WalkingKeyboard();
  const controller = new CharacterController(gallery.deck, dogs['crew-pilot'], -0.83, -0.97);
  return {
    keys,
    controller,
    loop: new FixedStepLoop(fixedStep, maxFrameTime, maxSteps),
    tick(dt: number) {
      stepGate(gallery, controller.pose.position.z, dt);
      controller.step(keys.sample(), dt);
    },
    walkingCamera: new WalkingCamera(gallery.deck),
    pose: new WalkingPose(),
  };
}

export function GalleryWalk({
  gallery,
  shop,
  onError,
  shadowPass,
}: {
  gallery: Gallery;
  shop: Shop;
  shadowPass: ReturnType<typeof pilotShadow> | null;
  onError: (reason: string) => void;
}) {
  const run = useMemo(() => walk(gallery), [gallery]);
  const lease = useProductionAsset(productionAsset('crew-pilot'));
  const rig = useMemo(
    () =>
      lease.status === 'ready'
        ? walkingRig(
            lease.asset,
            gallery.deck,
            dogs['crew-pilot'].scale,
            false,
            readAppearance() ?? { ...standard, coat: 'Cinnamon', markings: 'Socks' },
          )
        : null,
    [lease, gallery],
  );
  const actor = useRef<Scene>(null),
    shadow = useRef<Mesh>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (lease.status === 'error') onError(lease.error);
  }, [lease, onError]);
  useEffect(() => {
    if (rig) return run.keys.listen();
  }, [rig, run]);
  useEffect(() => () => rig?.dispose(), [rig]);
  useFrame(({ camera, gl }, dt) => {
    if (!actor.current || !shadow.current) return;
    const { controller, loop, pose, tick, walkingCamera } = run;
    const alpha = loop.advance(dt, tick);
    pose.interpolate(controller.previous, controller.pose, alpha);
    const dog = actor.current;
    dog.position.copy(pose.position);
    dog.rotation.set(pose.incline, pose.yaw, pose.bank, 'YXZ');
    rig?.update(pose, dog.quaternion, reduced, dog.position.y, !controller.grounded);
    if (rig) shadowPass?.update(gl, dog);
    shadow.current.position.set(dog.position.x, 0.013, dog.position.z);
    shadow.current.rotation.set(-halfTurn, pose.yaw, 0, 'YXZ');
    walkingCamera.track(pose, reduced, dt);
    const { eye, target } = walkingCamera;
    camera.position.copy(eye);
    camera.lookAt(target.x, target.y, target.z);
    if (camera instanceof PerspectiveCamera && camera.fov !== 66) {
      camera.fov = 66;
      camera.updateProjectionMatrix();
    }
  }, -3);
  return (
    <>
      <scene ref={actor} dispose={null}>
        {rig && <primitive object={rig.scene} />}
      </scene>
      <mesh ref={shadow} material={shop.materials.shadow}>
        <planeGeometry args={[1.07, 1.69]} />
      </mesh>
    </>
  );
}
