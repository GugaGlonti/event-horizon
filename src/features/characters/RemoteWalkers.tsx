import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { standard } from '@/engine/characters/appearance';
import { boardingLayouts } from '@/engine/characters/boardingLayout';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { opponents } from '@/engine/characters/groundEnemy';
import { AccessPose, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { STARTER_MODEL } from '@/engine/fleet/definitions';
import { Vector3 } from '@/engine/math/linear';
import type { ShipState } from '@/engine/network/protocol';
import { readPatrol, readPistol, readPose, type WalkActor } from '@/engine/network/walking';
import { productionAsset } from '@/features/assets/assetCatalogue';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { RemoteFrame } from '@/features/multiplayer/remoteFrame';
import { canopyPanel, prepareCanopy } from './boardingCanopy';
import { type EnemyView, Opponent } from './CombatSection';
import { ConcourseScene } from './ConcourseScene';
import { Sidearm } from './Sidearm';
import { surfaceSuit } from './surfaceSuit';
import { walkingRig } from './walkingRig';

type Props = { session: FlightSession; reduced: boolean; hulls: ReadonlyMap<string, Group> };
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
      if (ship.id === snapshot.playerId || !actor || !frame.set(session.renderWorld, actor))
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
  hulls,
  session,
  ship,
  asset,
  reduced,
}: Props & { ship: ShipState; asset: LoadedProductionAsset }) {
  const root = useRef<Group>(null),
    actor = useRef<Group>(null);
  const layout = boardingLayouts[ship.fit?.model ?? STARTER_MODEL];
  const site = useMemo(() => {
    const { stationId, portId } = ship.docking;
    const berth =
      stationId && portId && walkingBerth(stationId, portId, session.renderWorld.definition);
    return berth
      ? new Concourse(berth.key, 'standard', berth.pad, false, layout, berth.site)
      : null;
  }, [ship, layout, session]);
  const rig = useMemo(
    () =>
      walkingRig(
        asset,
        site ?? { id: 'remote', layout, floor: [], obstacles: [] },
        1,
        true,
        standard,
      ),
    [asset, site, layout],
  );
  const gun = useMemo(
    () => new GroundArsenal(site ?? { id: 'remote', floor: [], obstacles: [] }, ship.id),
    [site, ship.id],
  );
  const [patrol, setPatrol] = useState<EnemyView>();
  const patrolClock = useRef(0);
  const canopy = useRef<ReturnType<typeof prepareCanopy>>(null);
  useEffect(
    () => () => {
      canopy.current?.open(0);
      canopy.current = null;
    },
    [],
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
    walking: false,
    t: 1,
  }));
  useFrame((_, dt) => {
    const walk = session.multiplayer.network.latest?.ships.find((s) => s.id === ship.id)?.walk;
    const sample = walk?.actor;
    const group = root.current,
      pilot = actor.current;
    if (!group || !pilot) return;
    group.visible = false;
    if (!walk || !sample || !view.frame.set(session.renderWorld, sample)) {
      canopy.current?.open(0);
      return;
    }
    group.visible = true;
    const { center, rotation } = view.frame;
    group.position.copy(center).sub(session.origin.position);
    group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    if (sample !== view.last) {
      const prior = view.last;
      const walking = walk.mode === 'walking';
      const smooth =
        prior &&
        view.walking === walking &&
        sample.rotation.every((v, i) => v === prior.rotation[i]);
      view.walking = walking;
      view.from.interpolate(view.to, view.to, 0);
      readPose(view.to, sample.pose);
      readPistol(gun, walk.pistol);
      if (walk.patrol) {
        const view = patrol ?? {
          profile: opponents.dog,
          pose: new WalkingPose(),
          hp: 100,
          hit: -10,
          downAt: -1,
          body: { center: new Vector3(), half: new Vector3(0.27, 0.51, 0.56) },
          state: 'Patrol',
          gun: new GroundArsenal(
            { id: 'remote', floor: [], obstacles: [] },
            'hostile',
            undefined,
            [],
            opponents.dog.rig,
          ),
        };
        readPatrol(view, walk.patrol);
        patrolClock.current = sample.pose.time;
        if (!patrol) setPatrol(view);
      } else if (patrol) setPatrol(undefined);
      if (!walk.pistol) {
        gun.bag.carried.pistol = 'pistol';
        gun.bag.carried.rifle = 'rifle';
      }
      view.t = smooth ? 0 : 1;
      view.last = sample;
    }
    view.t = Math.min(1, view.t + dt * 20);
    const p = view.pose.interpolate(view.from, view.to, view.t);
    pilot.position.copy(p.position);
    pilot.rotation.set(p.incline, p.yaw, p.bank, 'YXZ');
    suit.current?.update(sample.rotating ? walk.suit : undefined);
    if (walk.mode === 'walking') {
      canopy.current?.open(0);
      rig.update(p, pilot.quaternion, reduced, undefined, false, false, undefined, gun);
    } else {
      // The server sends elapsed route seconds in the transfer pose. Use
      // the same interpolated clock for the paws, actor and canopy.
      const ride = view.ride;
      const route = ride.jumpPath(sample.anchor, walk.returning, surveyDeckY, layout);
      route.sample(ride, p.time);
      const hull = hulls.get(ship.id);
      if (canopy.current?.panel !== (hull && canopyPanel(hull))) {
        canopy.current?.open(0);
        canopy.current = hull ? prepareCanopy(hull, layout) : null;
      }
      const motion = rig.ride(ride, reduced ? 0 : session.renderWorld.time, route, hull);
      pilot.position.copy(motion.position);
      // The observer has no terrain patch. Preserve the authoritative
      // offset from the nominal deck on the approach and landing.
      if (ride.groundRun || ride.flight > 0) pilot.position.y += p.position.y - ride.position.y;
      pilot.rotation.set(motion.incline, motion.yaw, motion.bank, 'YXZ');
      canopy.current?.open(motion.canopy);
    }
    if (site) {
      site.door.setFraction(walk.door);
    }
  }, -0.4);
  return (
    <group userData-profileGroup={import.meta.env.DEV && 'characters'} ref={root}>
      {patrol && (
        <Opponent
          enemy={patrol}
          session={session}
          reduced={reduced}
          clockTime={() => patrolClock.current}
        />
      )}
      <Sidearm
        session={session}
        distance={() => view.frame.worldPoint.distanceTo(session.viewerPosition)}
        scene={rig.scene}
        gun={gun}
        pose={view.pose}
        visible={() => view.walking}
        reduced={reduced}
      />
      <group ref={actor} dispose={null}>
        <primitive object={rig.scene} />
      </group>
      {site && !ship.walk?.actor?.roaming && <ConcourseScene site={site} />}
    </group>
  );
}
