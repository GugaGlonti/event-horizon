import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { standard } from '@/engine/characters/appearance';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { AccessPose, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { STARTER_MODEL } from '@/engine/fleet/definitions';
import type { ShipState } from '@/engine/network/protocol';
import { readPose, type WalkActor } from '@/engine/network/walking';
import { productionAsset } from '@/features/assets/assetCatalogue';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { RemoteFrame } from '@/features/multiplayer/remoteFrame';
import { ConcourseScene } from './ConcourseScene';
import { SurveyDeck } from './SurveyDeck';
import { surfaceSuit } from './surfaceSuit';
import { Workshop } from './Workshop';
import { walkingRig } from './walkingRig';

type Props = { session: FlightSession; reduced: boolean };
export function RemoteWalkers(props: Props) {
  const { session } = props;
  const [visible, setVisible] = useState<ShipState[]>([]);
  const [frame] = useState(() => new RemoteFrame());
  const timer = useRef(0);
  useFrame((_, dt) => {
    timer.current -= dt;
    if (timer.current > 0) return;
    timer.current = 0.1;
    const snapshot = session.multiplayer.network.latest;
    if (!snapshot || !session.multiplayer.enabled || session.exploration.jump.busy) {
      if (visible.length) setVisible([]);
      return;
    }
    const nearby: { ship: ShipState; distance: number }[] = [];
    for (const ship of snapshot.ships) {
      const actor = ship.walk?.actor;
      if (ship.id === snapshot.playerId || !actor || !frame.set(session.exploration.world, actor))
        continue;
      const distance = frame.worldPoint.distanceToSquared(session.viewerPosition);
      if (distance <= 350 ** 2) nearby.push({ ship, distance });
    }
    const next = nearby
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 12)
      .map((n) => n.ship);
    if (
      next.length !== visible.length ||
      next.some(
        (s, i) =>
          s.id !== visible[i]?.id ||
          s.walk?.actor?.roaming !== visible[i]?.walk?.actor?.roaming ||
          s.docking.stationId !== visible[i]?.docking.stationId ||
          s.docking.portId !== visible[i]?.docking.portId ||
          s.fit?.model !== visible[i]?.fit?.model,
      )
    )
      setVisible(next);
  });
  return visible.length ? <Pilots {...props} ships={visible} /> : null;
}
function Pilots({ ships, ...props }: Props & { ships: ShipState[] }) {
  const state = useProductionAsset(productionAsset('crew-pilot'));
  return state.status === 'ready'
    ? ships.map((ship) => <RemotePilot key={ship.id} {...props} ship={ship} asset={state.asset} />)
    : null;
}
function RemotePilot({
  session,
  ship,
  asset,
  reduced,
}: Props & { ship: ShipState; asset: LoadedProductionAsset }) {
  const root = useRef<Group>(null),
    actor = useRef<Group>(null),
    lift = useRef<Group>(null),
    barrier = useRef<Group>(null),
    bridge = useRef<Group>(null);
  const layout = boardingLayouts[ship.fit?.model ?? STARTER_MODEL];
  const site = useMemo(() => {
    const { stationId, portId } = ship.docking;
    const berth = stationId && portId && walkingBerth(stationId, portId);
    return berth ? new Concourse(berth.key, 'standard', berth.pad, false, layout) : null;
  }, [ship, layout]);
  const rig = useMemo(
    () => walkingRig(asset, site ?? { id: 'remote', floor: [], obstacles: [] }, 1, true, standard),
    [asset, site],
  );
  const suit = useRef<ReturnType<typeof surfaceSuit> | null>(null);
  useLayoutEffect(() => {
    const kit = surfaceSuit(rig.scene);
    suit.current = kit;
    return () => {
      kit.dispose();
      suit.current = null;
    };
  }, [rig]);
  useEffect(() => () => rig.dispose(), [rig]);
  const [view] = useState(() => ({
    frame: new RemoteFrame(),
    from: new WalkingPose(),
    to: new WalkingPose(),
    pose: new WalkingPose(),
    ride: new AccessPose(),
    last: undefined as WalkActor | undefined,
    t: 1,
  }));
  useFrame((_, dt) => {
    const walk = session.multiplayer.network.latest?.ships.find((s) => s.id === ship.id)?.walk;
    const sample = walk?.actor;
    const group = root.current,
      pilot = actor.current;
    if (!group || !pilot) return;
    group.visible = false;
    if (!walk || !sample || !view.frame.set(session.exploration.world, sample)) return;
    group.visible = true;
    const { center, rotation } = view.frame;
    group.position.copy(center).sub(session.origin.position);
    group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    if (sample !== view.last) {
      const prior = view.last;
      const smooth = prior && sample.rotation.every((v, i) => v === prior.rotation[i]);
      view.from.interpolate(view.to, view.to, 0);
      readPose(view.to, sample.pose);
      view.t = smooth ? 0 : 1;
      view.last = sample;
    }
    view.t = Math.min(1, view.t + dt * 20);
    const p = view.pose.interpolate(view.from, view.to, view.t);
    pilot.position.copy(p.position);
    pilot.rotation.set(p.incline, p.yaw, p.bank, 'YXZ');
    suit.current?.update(sample.rotating ? walk.suit : undefined);
    const ride = view.ride;
    ride.sample(walk.progress, sample.anchor, walk.returning, surveyDeckY, layout);
    if (walk.mode === 'walking') rig.update(p, pilot.quaternion, reduced);
    else rig.ride(ride, reduced ? 0 : session.exploration.world.time);
    if (site) {
      site.door.setFraction(walk.door);
      if (lift.current) lift.current.position.y = ride.lift;
      if (barrier.current) barrier.current.visible = false;
      if (bridge.current) bridge.current.visible = false;
    }
  }, -1.9);
  return (
    <group ref={root}>
      <group ref={actor} dispose={null}>
        <primitive object={rig.scene} />
      </group>
      {site && !ship.walk?.actor?.roaming && (
        <>
          {!site.surface && <Workshop />}
          <ConcourseScene site={site} />
          <SurveyDeck
            layout={layout}
            landingY={surveyDeckY}
            field={false}
            lift={lift}
            barrier={barrier}
            bridge={bridge}
          />
        </>
      )}
    </group>
  );
}
