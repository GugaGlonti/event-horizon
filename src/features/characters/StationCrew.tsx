import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimationClip, AnimationMixer, type Group, SkinnedMesh } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { type ArrivalsCast, perchHeight } from '@/engine/characters/arrivalsCast';
import { dogs, walkStride } from '@/engine/characters/CharacterController';
import { surveyDeckY } from '@/engine/characters/deck';
import type { StationTarget } from '@/engine/characters/walkingTargets';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { poseTransition } from '@/features/assets/poseTransition';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { bindRig } from '@/features/story/sceneView';
import { castClips, expressionClips, stationClips } from './crewBindings';
import type { SpeechCue } from './DialogueAudio';
import { createPanels, HangarPanels } from './HangarPanels';
import type { HangarVisit } from './hangarVisit';
import { install } from './portParts';
import { clipFor } from './studyClip';
import { lightCoat } from './walkingRig';

type Actor = Extract<StationTarget, { verb: 'talk' }>;
type Props = { session: FlightSession; visit: HangarVisit; reduced: boolean; attempt: number };

export function crewRig(asset: LoadedProductionAsset, pip: boolean, cast?: Actor['id']) {
  const scene = clone(asset.gltf.scene);
  const mixer = new AnimationMixer(scene);
  const head = scene.getObjectByName('Head');
  const names = cast ? castClips(cast) : stationClips(pip);
  const clips = names.map((name) => clipFor(asset, name));
  if (!head || clips.some((clip) => !clip)) return null;
  // The face can speak over a seated or perched body without moving the feet.
  const bodyCount = cast === 'socket' ? 2 : 1;
  const actions = clips.flatMap((clip, i) => {
    if (!clip) return [];
    const facial = i >= bodyCount;
    const source = cast
      ? new AnimationClip(
          clip.name,
          clip.duration,
          clip.tracks.filter(
            (t) => /^(Head|Jaw|Eye(Rim)?[LR]|Lid[LR]|Ear[LR])\./.test(t.name) === facial,
          ),
        )
      : clip;
    return [mixer.clipAction(source).play()];
  });
  const materials = lightCoat(scene);
  if (cast) {
    // Soft reflected light from the Arrivals windows on the face and costume.
    for (const coat of materials)
      coat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float bounce = 0.46 + 0.43 * max(dot(normal,vec3(-0.54,0.42,0.73)),0.0);
        outgoingLight += diffuseColor.rgb * vec3(0.95,0.99,1.08) * bounce;
        #include <opaque_fragment>
      `,
        );
      };
  }
  const transition = poseTransition(scene);
  const base = head.quaternion.clone();
  let speaking = 0;
  let serial = 0;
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
      cue?: SpeechCue | null,
      gaze = 0,
      expression?: string,
      authoredElapsed?: number,
    ) {
      const clock = t * (pip ? 1.03 : 0.83) + (pip ? 0.31 : 1.75);
      const line = !talking
        ? -1
        : cast
          ? names.indexOf(expression ?? expressionClips[cue?.line.mood ?? 'neutral'])
          : reply
            ? 3
            : 2;
      if (line !== previousLine || serial !== (cue?.serial ?? 0)) {
        serial = cue?.serial ?? 0;
        if (previousLine >= 0 && speaking > 0.001) transition.start(0.14);
        if (!talking) speaking = 0;
        start = t;
        previousLine = line;
      }
      // Deliver each line once, then listen until the pilot responds.
      const elapsed = authoredElapsed ?? cue?.elapsed ?? (t - start) * (pip ? 1.06 : 0.93);
      const duration = actions[line]?.getClip().duration ?? 0;
      const smooth = reduced ? 1 : 1 - Math.exp(-12 * dt);
      const delivering = cue
        ? !cue.interrupted &&
          (cue.state === 'captions'
            ? elapsed < cue.captionSeconds
            : cue.state === 'playing' &&
              cue.timing?.talking[Math.floor(elapsed / cue.timing.seconds)])
        : elapsed < duration;
      speaking += ((talking && (reduced || delivering) ? 1 : 0) - speaking) * smooth;
      attention += ((talking ? 1 : 0) - attention) * smooth;
      walking += ((speed > 0 ? 1 : 0) - walking) * smooth;
      const listen = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 1.1);
      const rest = (1 - walking) * (1 - speaking);
      for (let index = 0; index < actions.length; index++) {
        const action = actions[index];
        if (!action) continue;
        const seconds = action.getClip().duration;
        if (cast) {
          if (index < bodyCount) {
            action.weight = cast !== 'socket' ? 1 : index === 0 ? 1 - walking : walking;
            action.time =
              index === 1
                ? ((travel / (walkStride * dogs['crew-socket'].scale)) % 1) * seconds
                : cast === 'pip'
                  ? seconds - 0.001
                  : reduced
                    ? 0.34
                    : clock % seconds;
          } else {
            action.weight =
              index === bodyCount
                ? line === bodyCount
                  ? 1
                  : 1 - speaking
                : index === line
                  ? speaking
                  : 0;
            action.time = reduced ? 0.34 : (index === line ? elapsed : clock) % seconds;
          }
        } else if (index === 4) {
          action.weight = walking;
          action.time = ((travel / (walkStride * dogs['crew-socket'].scale)) % 1) * seconds;
        } else if (index < 2) {
          action.weight = rest * (index === 0 ? 1 - listen : listen);
          action.time = reduced ? 0.34 : clock % seconds;
        } else {
          action.weight = index === line ? speaking * (1 - walking) : 0;
          action.time = reduced ? 0.34 : cue ? elapsed % seconds : Math.min(elapsed, seconds);
        }
        action.paused = true;
      }
      transition.restore();
      head.quaternion.copy(base);
      mixer.update(0);
      base.copy(head.quaternion);
      // The speaker raises its gaze from the crate or the work surface.
      head.rotation.x += (cast ? gaze : pip ? 0.21 : 0.09) * attention - 0.09 * (1 - attention);
      // Sit tips the shoulders back. Counter that pitch before adding the line reaction.
      if (cast === 'pip') head.rotation.x -= 0.36;
      if (!reduced && cue && !cast) {
        const mood = cue.line.mood;
        head.rotation.x += speaking * (mood === 'angry' ? -0.14 : mood === 'stressed' ? 0.12 : 0);
        head.rotation.z += speaking * (mood === 'happy' ? 0.14 : mood === 'serious' ? -0.06 : 0);
      }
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
  const cast = visit.station?.cast ? actor.id : undefined;
  const state = useProductionAsset(productionAsset(`crew-${actor.id}`), false, attempt);
  const rig = useMemo(
    () => (state.status === 'ready' ? crewRig(state.asset, pip, cast) : null),
    [state, pip, cast],
  );
  const root = useRef<Group>(null);
  const { x, z } = actor.body.center;
  useEffect(() => {
    visit.crew[actor.id] = rig ? 'ready' : state.status === 'loading' ? 'loading' : 'failed';
    return () => {
      visit.crew[actor.id] = 'loading';
      rig?.dispose();
    };
  }, [state, actor, visit, rig]);
  useEffect(() => {
    if (actor.id === 'socket' && rig && state.status === 'ready')
      return session.direction?.bind('socket', bindRig(rig.scene, state.asset.gltf.animations));
  }, [session, actor, rig, state]);
  const lastTime = useRef<number>(undefined);
  useFrame(() => {
    const group = root.current;
    const player = visit.access.walker?.pose.position;
    if (!group || !rig || !group.parent?.visible) return;
    group.visible = !visit.outdoors?.roaming;
    if (!group.visible) return;
    const scene =
      actor.id === 'socket' && session.direction?.directing ? session.direction : undefined;
    const pose = scene?.view.pose.socket;
    const t = scene ? scene.time / 120 : session.renderWorld.time;
    const dt = lastTime.current === undefined ? 1 : Math.max(0, t - lastTime.current);
    if (dt >= 0 && dt < 0.125 && (!player || player.distanceToSquared(actor.body.center) > 100))
      return;
    lastTime.current = t;
    const route = actor.id === 'socket' ? visit.station?.socket : null;
    const here = actor.body.center.z;
    group.position.x = x + (scene?.view.blocking?.socket ?? 0);
    group.position.z = here;
    const talking = !!scene || visit.focus?.target === actor;
    const attending =
      !!player && (talking || (visit.target === actor && visit.result?.target !== actor.id));
    const busy = pip ? -0.26 : -1.76;
    const desired =
      player && attending
        ? Math.atan2(x - player.x, here - player.z)
        : route?.speed
          ? route.yaw
          : busy + (reduced ? 0 : 0.34 * Math.sin(t * (pip ? 0.92 : 0.64)));
    if (scene) group.rotation.y = desired;
    const turn = desired - group.rotation.y;
    group.rotation.y +=
      Math.atan2(Math.sin(turn), Math.cos(turn)) * (reduced ? 1 : 1 - Math.exp(-9 * dt));
    const gaze =
      player && cast
        ? Math.max(
            -0.49,
            Math.min(
              0.39,
              Math.atan2(
                player.y + 0.665 * visit.access.pilot.scale - (surveyDeckY + actor.height),
                Math.max(0.5, Math.hypot(x - player.x, here - player.z) - 0.58),
              ),
            ),
          )
        : 0;
    scene?.view.rigs.socket?.restore();
    rig.update(
      t,
      scene?.preview && !scene.preview.playing ? 1 : dt,
      talking,
      !!visit.focus?.reply,
      scene?.view.reduced ?? reduced,
      route?.travel ?? 0,
      route?.speed ?? 0,
      talking && (!scene || session.speech.current?.path.space === 'lounge')
        ? session.speech.current
        : null,
      pose?.pitch ?? gaze,
      pose?.clip,
      pose ? t - pose.at / 120 : undefined,
    );
    if (scene && pose) scene.view.rigs.socket?.look(pose, Math.min(1, (scene.time - pose.at) / 18));
  }, -1.9);
  return rig ? (
    <group
      userData-profileGroup={import.meta.env.DEV && 'characters'}
      ref={root}
      position={[
        x,
        actor.body.center.y - actor.body.half.y + (cast === 'juniper' ? perchHeight : 0),
        z,
      ]}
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

function Dressing({ cast }: { cast: ArrivalsCast }) {
  const items = useMemo(() => {
    const { pieces, panel } = createPanels();
    for (const item of cast.props) {
      install(pieces, 'helios', item);
      if (item.key === 'relay') {
        const [x, y, z] = item.at;
        panel(x, y + perchHeight - 0.039, z, 0.64, 0.078, 0.24, '#ba8144');
      }
    }
    return pieces;
  }, [cast]);
  return <HangarPanels items={items} deck />;
}

export function StationCrew(props: Props) {
  const { visit } = props;
  const site = visit.station;
  const cast = site?.cast;
  const [present, setPresent] = useState(false);
  useFrame(() => {
    if (!cast) return;
    const p = visit.access.walker?.pose.position;
    const inside = !!p && !visit.outdoors?.roaming && p.z < (present ? -34 : -48);
    if (inside !== present) setPresent(inside);
  });
  if (cast && !present) return null;
  return (
    <>
      {cast && <Dressing cast={cast} />}
      {site?.contacts.map((actor) =>
        actor.verb === 'talk' ? <Resident key={actor.id} actor={actor} {...props} /> : null,
      )}
    </>
  );
}
