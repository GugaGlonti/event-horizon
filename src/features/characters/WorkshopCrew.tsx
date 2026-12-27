import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, type Group, SkinnedMesh } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { dogs, walkStride } from '@/engine/characters/CharacterController';
import type { WorkshopTarget } from '@/engine/characters/surveyWorkshop';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { poseTransition } from '@/features/assets/poseTransition';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { HangarVisit } from './hangarVisit';
import { lightCoat } from './walkingRig';

type Actor = Extract<WorkshopTarget, { verb: 'talk' }>;
type Props = { session: FlightSession; visit: HangarVisit; reduced: boolean; attempt: number };

export function workshopRig(asset: LoadedProductionAsset, pip: boolean) {
  const scene = clone(asset.gltf.scene);
  const mixer = new AnimationMixer(scene);
  const head = scene.getObjectByName('Head');
  const clips = ['Idle', 'Listen', pip ? 'Happy' : 'Talk', 'Serious', 'Walk'].map((name) =>
    asset.gltf.animations.find((item) => item.name === name),
  );
  if (!head || clips.some((clip) => !clip)) return null;
  const actions = clips.flatMap((clip) => (clip ? [mixer.clipAction(clip).play()] : []));
  const materials = lightCoat(scene);
  const transition = poseTransition(scene);
  const base = head.quaternion.clone();
  let speaking = 0;
  let previousLine = -1;
  let start = 0;
  let attention = 0;
  let walking = 0;
  return {
    scene,
    update(
      t: number,
      dt: number,
      talking: boolean,
      reply: boolean,
      reduced: boolean,
      travel: number,
      speed: number,
    ) {
      const clock = t * (pip ? 1.03 : 0.83) + (pip ? 0.31 : 1.75);
      const line = !talking ? -1 : reply ? 3 : 2;
      if (line !== previousLine) {
        if (previousLine >= 0 && speaking > 0.001) transition.start(0.14);
        if (!talking) speaking = 0;
        start = t;
        previousLine = line;
      }
      // Deliver each line once, then listen until the pilot responds.
      const elapsed = (t - start) * (pip ? 1.06 : 0.93);
      const duration = actions[line]?.getClip().duration ?? 0;
      const smooth = reduced ? 1 : 1 - Math.exp(-12 * dt);
      speaking += ((talking && (reduced || elapsed < duration) ? 1 : 0) - speaking) * smooth;
      attention += ((talking ? 1 : 0) - attention) * smooth;
      walking += ((speed > 0 ? 1 : 0) - walking) * smooth;
      const listen = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 1.1);
      const rest = (1 - walking) * (1 - speaking);
      for (let index = 0; index < actions.length; index++) {
        const action = actions[index];
        if (!action) continue;
        const seconds = action.getClip().duration;
        if (index === 4) {
          action.weight = walking;
          action.time = ((travel / (walkStride * dogs['crew-socket'].scale)) % 1) * seconds;
        } else if (index < 2) {
          action.weight = rest * (index === 0 ? 1 - listen : listen);
          action.time = reduced ? 0.34 : clock % seconds;
        } else {
          action.weight = index === line ? speaking * (1 - walking) : 0;
          action.time = reduced ? 0.34 : Math.min(elapsed, seconds);
        }
        action.paused = true;
      }
      transition.restore();
      head.quaternion.copy(base);
      mixer.update(0);
      base.copy(head.quaternion);
      // The speaker raises its gaze from the crate or the work surface.
      head.rotation.x += (pip ? 0.21 : 0.09) * attention - 0.09 * (1 - attention);
      transition.apply(reduced ? 1 : dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      for (const material of materials) material.dispose();
      scene.traverse((part) => {
        if (part instanceof SkinnedMesh) part.skeleton.dispose();
      });
    },
  };
}

function Resident({ actor, session, visit, reduced, attempt }: Props & { actor: Actor }) {
  const pip = actor.id === 'pip';
  const state = useProductionAsset(
    productionAsset(pip ? 'crew-pip' : 'crew-socket'),
    false,
    attempt,
  );
  const rig = useMemo(
    () => (state.status === 'ready' ? workshopRig(state.asset, pip) : null),
    [state, pip],
  );
  const root = useRef<Group>(null);
  const { x, z } = actor.body.center;
  useEffect(() => {
    if (actor.id === 'juniper') return;
    visit.crew[actor.id] = rig ? 'ready' : state.status === 'loading' ? 'loading' : 'failed';
    return () => {
      visit.crew[actor.id] = 'loading';
      rig?.dispose();
    };
  }, [state, actor, visit, rig]);
  const lastTime = useRef<number>(undefined);
  useFrame(() => {
    const group = root.current;
    const player = visit.access.walker?.pose.position;
    if (!group || !rig || !group.parent?.visible) return;
    group.visible = !visit.outdoors?.roaming;
    if (!group.visible) return;
    const t = session.renderWorld.time;
    const dt = lastTime.current === undefined ? 1 : Math.max(0, t - lastTime.current);
    if (dt >= 0 && dt < 0.125 && (!player || player.distanceToSquared(actor.body.center) > 100))
      return;
    lastTime.current = t;
    const route = pip || visit.station?.surface ? null : visit.station?.socket;
    const here = actor.body.center.z;
    group.position.z = here;
    const talking = visit.focus?.target === actor;
    const attending =
      !!player && (talking || (visit.target === actor && visit.result?.target !== actor.id));
    const busy = pip ? -0.26 : -1.76;
    const desired =
      player && attending
        ? Math.atan2(x - player.x, here - player.z)
        : route?.speed
          ? route.yaw
          : busy + (reduced ? 0 : 0.34 * Math.sin(t * (pip ? 0.92 : 0.64)));
    const turn = desired - group.rotation.y;
    group.rotation.y +=
      Math.atan2(Math.sin(turn), Math.cos(turn)) * (reduced ? 1 : 1 - Math.exp(-9 * dt));
    rig.update(
      t,
      dt,
      talking,
      !!visit.focus?.reply,
      reduced,
      route?.travel ?? 0,
      route?.speed ?? 0,
    );
  }, -1.9);
  return rig ? (
    <group
      ref={root}
      position={[x, actor.body.center.y - actor.body.half.y, z]}
      rotation-y={Math.PI / 2}
    >
      <primitive object={rig.scene} />
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.009}
        scale={pip ? [0.16, 0.28, 1] : [0.19, 0.37, 1]}
      >
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial transparent depthWrite={false} color="#051418" opacity={0.54} />
      </mesh>
    </group>
  ) : null;
}

export function WorkshopCrew({ inside = false, ...props }: Props & { inside?: boolean }) {
  const site = props.visit.station;
  return site?.contacts.map((actor) =>
    actor.verb === 'talk' && actor.id !== 'juniper' && (site.wing?.side === actor) === inside ? (
      <Resident key={actor.id} actor={actor} {...props} />
    ) : null,
  );
}
