import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BoxGeometry, type Group, Mesh, MeshStandardMaterial } from 'three';
import { options, standard } from '@/engine/characters/appearance';
import { WalkingPose, walkStride } from '@/engine/characters/CharacterController';
import type { ResidentWalker } from '@/engine/characters/residentTraffic';
import { recommendedSuit } from '@/engine/characters/surfacePilot';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { HangarVisit } from './hangarVisit';

const uniform = { courier: 'Orchid', inspector: 'Rescue', watch: 'Cobalt' } as const;

import { surfaceSuit } from './surfaceSuit';
import { walkingRig } from './walkingRig';

type Props = {
  visit: HangarVisit;
  session: FlightSession;
  reduced: boolean;
  asset: LoadedProductionAsset;
};

function Resident({
  visit,
  session,
  reduced,
  asset,
  actor,
  street = false,
}: Props & { actor: ResidentWalker; street?: boolean }) {
  const ref = useRef<Group>(null);
  const { route, pose: sample } = actor;
  const [pose] = useState(() => new WalkingPose());
  const scale = 0.8 + 0.045 * (route.coat % 4);
  const deck = street ? visit.deck : (visit.station ?? visit.deck);
  const rig = useMemo(
    () =>
      walkingRig(asset, deck, 1, true, {
        ...standard,
        coat: options.coat[route.coat % 4] ?? standard.coat,
        markings: options.markings[Math.floor(route.coat / 4) % 3] ?? standard.markings,
        ears: route.coat < 12 ? 'Short' : 'Folded',
        harness: uniform[route.duty],
        badge: options.badge[route.coat % 3] ?? standard.badge,
      }),
    [asset, deck, route.coat, route.duty],
  );
  const gaze = useMemo(() => {
    const head = rig.scene.getObjectByName('Head');
    return head && { head, base: head.quaternion.clone() };
  }, [rig]);
  const lastRoute = useRef(route);
  const parcel = useRef<Mesh | null>(null);
  const gear = useRef<ReturnType<typeof surfaceSuit> | null>(null);
  useLayoutEffect(() => {
    const chest = rig.scene.getObjectByName('Chest');
    const box =
      route.duty === 'courier'
        ? new Mesh(
            new BoxGeometry(0.29, 0.215, 0.126),
            new MeshStandardMaterial({ color: '#e48125', roughness: 0.7, emissive: '#361b05' }),
          )
        : null;
    if (box && chest) {
      box.position.set(0, -0.099, 0.244);
      chest.add(box);
      box.visible = false;
    }
    parcel.current = box;
    return () => {
      gear.current?.dispose();
      gear.current = null;
      parcel.current = null;
      box?.removeFromParent();
      box?.geometry.dispose();
      box?.material.dispose();
    };
  }, [rig, route.duty]);
  useEffect(() => () => rig.dispose(), [rig]);
  useFrame(() => {
    const group = ref.current;
    if (!group) return;
    const { access, outdoors } = visit;
    const p = !street && outdoors?.roaming ? undefined : access.walker?.pose.position;
    const time = session.renderWorld.time;
    if (
      !group.parent?.visible ||
      (!street &&
        !access.away &&
        group.parent.position.distanceToSquared(session.renderPosition) > 54 ** 2) ||
      (!street &&
        !visit.residents.onConcourse &&
        route.start.x > 13 &&
        route.start.z < 0 &&
        (p?.x ?? 0) < 8.3 &&
        visit.station?.door.installed &&
        !visit.station.door.fraction) ||
      (street
        ? !p
        : outdoors?.roaming && (route.duty === 'courier' || !visit.residents.apronVisible))
    ) {
      group.visible = false;
      return;
    }
    const elapsed = time - pose.time;
    if (
      group.visible &&
      lastRoute.current === route &&
      elapsed >= 0 &&
      elapsed < 0.12 &&
      (!p || p.distanceToSquared(pose.position) > 18 ** 2)
    )
      return;
    lastRoute.current = route;
    const { position } = sample;
    const previous = pose.yaw;
    pose.position.copy(position);
    pose.yaw = sample.yaw;
    pose.speed = sample.speed / scale;
    pose.travel = sample.travel / (walkStride * scale);
    pose.time = time;
    const turn = sample.yaw - previous;
    pose.turn =
      elapsed > 0 && elapsed < 0.3 ? Math.atan2(Math.sin(turn), Math.cos(turn)) / elapsed : 0;
    group.visible = true;
    group.position.copy(position);
    group.rotation.y = pose.yaw;
    if (gaze) gaze.head.quaternion.copy(gaze.base);
    rig.update(pose, group.quaternion, reduced);
    if (gaze) {
      gaze.base.copy(gaze.head.quaternion);
      if (!reduced) {
        const nod = sample.activity === 'converse' ? 0.055 * Math.sin(time * 5.2) : 0;
        gaze.head.rotation.x += sample.headPitch + nod;
      }
    }
    if (parcel.current) parcel.current.visible = sample.carrying;
    if (outdoors?.conditions) {
      const suit = recommendedSuit(outdoors.conditions);
      if (suit !== 'flight') gear.current ??= surfaceSuit(rig.scene);
      gear.current?.update(suit);
    }
  }, -1.89);
  return (
    <group
      userData-profileGroup={import.meta.env.DEV && 'characters'}
      ref={ref}
      name={route.id}
      scale={scale}
      visible={false}
    >
      <primitive object={rig.scene} dispose={null} />
      <mesh position-y={0.014} rotation-x={-Math.PI / 2} scale={[0.23, 0.41, 1]}>
        <circleGeometry args={[1, 16]} />
        <meshBasicMaterial transparent opacity={0.48} depthWrite={false} color="#071117" />
      </mesh>
    </group>
  );
}

export function StationRounds(props: Props) {
  const { residents } = props.visit;
  const shift = useSyncExternalStore(residents.subscribe, residents.deckShift, residents.deckShift);
  return shift.map((actor) => <Resident key={actor.contact.id} actor={actor} {...props} />);
}

export function StreetResidents(props: Props) {
  const { residents } = props.visit;
  const actors = useSyncExternalStore(residents.subscribe, residents.current, residents.current);
  return actors.map((actor) => <Resident key={actor.contact.id} actor={actor} {...props} street />);
}
