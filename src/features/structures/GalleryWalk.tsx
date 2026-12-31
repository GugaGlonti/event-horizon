import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Mesh, PerspectiveCamera, type Scene } from 'three';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { dogs, WalkingPose } from '@/engine/characters/CharacterController';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import type { StructureRun } from '@/engine/stations/structureWalk';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { readAppearance, standard } from '@/features/characters/pilotAppearance';
import { clipFor } from '@/features/characters/studyClip';
import { WalkingCamera } from '@/features/characters/walkingCamera';
import { walkingRig } from '@/features/characters/walkingRig';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { halfTurn, type Shop } from './fabrication';
import { furniturePose } from './furniturePose';
import type { pilotShadow } from './pilotShadow';

function walk(gallery: StructureRun) {
  const { fixedStep, maxFrameTime, maxSteps } = FLIGHT_STEP_CONFIG;
  const keys = new WalkingKeyboard();
  const controller = gallery.pilot;
  const lift = gallery.drives.find((d) => d.source.platform?.doorSeconds)?.elevator;
  const mix = lift ? new FlightAudioMix() : null;
  let arrival = lift?.floor;
  let use = false;
  let floor: number | undefined;
  return {
    keys,
    clear() {
      use = false;
      floor = undefined;
      mix?.dispose();
    },
    interact(e: KeyboardEvent) {
      if (
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        if (!mix?.context) mix?.unlock();
        if (e.code === 'KeyE') use = true;
        if (/^(Digit|Numpad)[1-4]$/.test(e.code)) floor = Number(e.code.at(-1)) - 1;
      }
    },
    controller,
    loop: new FixedStepLoop(fixedStep, maxFrameTime, maxSteps),
    tick(dt: number) {
      gallery.step(keys.sample(), dt, use, floor);
      if (lift && lift.floor !== arrival) {
        arrival = lift.floor;
        const context = mix?.context;
        if (
          context?.state === 'running' &&
          mix?.alerts &&
          document.hasFocus() &&
          !document.hidden
        ) {
          const tone = context.createOscillator();
          const gain = context.createGain();
          const now = context.currentTime;
          tone.frequency.value = 660;
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
          tone.connect(gain).connect(mix.alerts);
          tone.onended = () => {
            tone.disconnect();
            gain.disconnect();
          };
          tone.start(now);
          tone.stop(now + 0.61);
        }
      }
      floor = undefined;
      use = false;
    },
    walkingCamera: new WalkingCamera(gallery.cameraDeck),
    pose: new WalkingPose(),
  };
}

export function GalleryWalk({
  gallery,
  shop,
  onError,
  shadowPass,
}: {
  gallery: StructureRun;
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
  const furniture = useMemo(
    () =>
      rig && lease.status === 'ready'
        ? furniturePose(
            rig.scene,
            ['Sit', 'Idle', 'Blink'].flatMap((name) => clipFor(lease.asset, name) ?? []),
          )
        : null,
    [rig, lease],
  );
  useEffect(() => () => furniture?.dispose(), [furniture]);
  const actor = useRef<Scene>(null),
    shadow = useRef<Mesh>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (lease.status === 'error') onError(lease.error);
  }, [lease, onError]);
  useEffect(() => {
    if (!rig) return;
    const stop = run.keys.listen();
    window.addEventListener('keydown', run.interact);
    window.addEventListener('blur', run.clear);
    document.addEventListener('visibilitychange', run.clear);
    return () => {
      stop();
      window.removeEventListener('keydown', run.interact);
      window.removeEventListener('blur', run.clear);
      document.removeEventListener('visibilitychange', run.clear);
      run.clear();
    };
  }, [rig, run]);
  useEffect(() => () => rig?.dispose(), [rig]);
  useFrame(({ camera, gl }, dt) => {
    if (!actor.current || !shadow.current) return;
    const { controller, loop, pose, tick, walkingCamera } = run;
    const alpha = loop.advance(dt, tick);
    pose.interpolate(controller.previous, controller.pose, alpha);
    const dog = actor.current;
    furniture?.apply(gallery, pose, dt, reduced);
    dog.position.copy(pose.position);
    dog.rotation.set(pose.incline, pose.yaw, pose.bank, 'YXZ');
    if (!gallery.services.active?.pose)
      rig?.update(pose, dog.quaternion, reduced, dog.position.y, !controller.grounded);
    if (rig) shadowPass?.update(gl, dog, dog.position.y - pose.airborneHeight);
    shadow.current.position.set(
      dog.position.x,
      dog.position.y - pose.airborneHeight + 0.013,
      dog.position.z,
    );
    shadow.current.rotation.set(
      -halfTurn + pose.incline,
      pose.yaw,
      gallery.services.active ? 0 : pose.bank,
      'YXZ',
    );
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
