import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { WalkingPose, walkStride } from '@/engine/characters/CharacterController';
import type { Concourse, Pedestrian } from '@/engine/characters/concourse';
import type { PublicWing } from '@/engine/characters/publicWing';
import { productionAsset } from '@/features/assets/assetCatalogue';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { type Appearance, standard } from './pilotAppearance';
import { walkingRig } from './walkingRig';

const liveries: Partial<Appearance>[] = [
  { coat: 'Cinnamon', harness: 'Cobalt', badge: 'Chrome', ears: 'Short' },
  { coat: 'Silver', harness: 'Orchid', markings: 'Mask' },
  { coat: 'Espresso', harness: 'Rescue', markings: 'Socks' },
  { coat: 'Cinnamon', harness: 'Lagoon', markings: 'Mask' },
  { coat: 'Silver', harness: 'Cobalt', ears: 'Short' },
  { coat: 'Espresso', harness: 'Orchid', badge: 'Jade' },
];

type Props = { site: Concourse; session: FlightSession; reduced: boolean };
function Worker({
  person,
  index,
  asset,
  site,
  session,
  reduced,
}: Props & {
  person: Pedestrian | PublicWing['attendant'];
  index: number;
  asset: LoadedProductionAsset;
}) {
  const ref = useRef<Group>(null);
  const pose = useMemo(() => new WalkingPose(), []);
  const rig = useMemo(
    () => walkingRig(asset, site, 1, true, { ...standard, ...liveries[index] }),
    [asset, index, site],
  );
  const scale = 0.76 + (index % 3) * 0.06;
  useEffect(() => () => rig.dispose(), [rig]);
  useFrame(() => {
    const group = ref.current;
    if (!group?.parent?.visible) return;
    const t = session.renderWorld.time;
    const player = session.visit?.access.walker?.pose.position;
    // Visitors behind the solid pressure wall do not need a mixer update.
    group.visible =
      !session.visit?.outdoors?.roaming &&
      (session.visit?.access.away ||
        group.parent.position.distanceToSquared(session.renderPosition) < 54 ** 2) &&
      !(
        player &&
        person !== site.wing?.attendant &&
        player.x < 8.3 &&
        site.door.installed &&
        !site.door.fraction &&
        index > 0
      );
    if (!group.visible) return;
    const distant = !player || player.distanceToSquared(person.center) > 100;
    if (distant && t - pose.time < 0.125 && t >= pose.time) return;
    pose.position.set(person.center.x, person.center.y - person.body.half.y, person.center.z);
    pose.time = t;
    const chatting = session.visit?.focus?.target.body === person.body;
    pose.yaw =
      chatting && player
        ? Math.atan2(person.center.x - player.x, person.center.z - player.z)
        : person.yaw;
    pose.travel = person.travel / (walkStride * scale);
    pose.speed = person.speed / scale;
    group.position.copy(pose.position);
    group.rotation.y = pose.yaw;
    rig.update(pose, group.quaternion, reduced);
  }, -1.9);
  return (
    <group ref={ref} scale={scale}>
      <primitive object={rig.scene} dispose={null} />
      <mesh position-y={0.018} rotation-x={-Math.PI / 2} scale={[0.21, 0.38, 1]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#091423" />
      </mesh>
    </group>
  );
}
export function Pedestrians({ inside = false, ...props }: Props & { inside?: boolean }) {
  const state = useProductionAsset(productionAsset('crew-pilot'));
  if (state.status !== 'ready') return null;
  if (inside)
    return props.site.wing ? (
      <Worker person={props.site.wing.attendant} index={4} asset={state.asset} {...props} />
    ) : null;
  return props.site.residents.map((p, i) => (
    <Worker key={p.id} person={p} index={i} asset={state.asset} {...props} />
  ));
}
