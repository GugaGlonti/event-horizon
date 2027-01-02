import { useFrame } from '@react-three/fiber';
import {
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { type Group, PerspectiveCamera, Vector3 } from 'three';
import { standard } from '@/engine/characters/appearance';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { AccessPose } from '@/engine/characters/peregrineBoarding';
import { roamingResidentsEnabled } from '@/engine/characters/residentConfig';
import { STARTER_MODEL } from '@/engine/fleet/definitions';
import { Vector3 as Logical, Quaternion as LogicalRotation } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { radioView } from '@/engine/stations/rime';
import { portPose } from '@/engine/stations/stationGeometry';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SceneEffects } from '@/features/story/SceneEffects';
import { bindRig } from '@/features/story/sceneView';
import { useFlightStore } from '@/stores/flightStore';
import { useMouseStore } from '@/stores/mouseStore';
import { ArmoryDisplay } from './ArmoryDisplay';
import { SeatCradle, TestBarrier } from './BoardingEquipment';
import { canopyPanel, prepareCanopy } from './boardingCanopy';
import { CombatSection } from './CombatSection';
import { ConcourseScene } from './ConcourseScene';
import type { HangarVisit } from './hangarVisit';
import { Pedestrians } from './Pedestrians';
import { PublicWingScene } from './PublicWingScene';
import { cockpitMask } from './pilotAppearance';
import { RangeTargets } from './RangeTargets';
import { StationRounds, StreetResidents } from './ResidentRounds';
import { Sidearm } from './Sidearm';
import { StationCrew } from './StationCrew';
import { surfaceSuit } from './surfaceSuit';
import { WalkingCollision } from './WalkingCollision';
import { WalkingCamera } from './walkingCamera';
import { walkingRig } from './walkingRig';

type Props = {
  session: FlightSession;
  visit: HangarVisit;
  ship: RefObject<Group | null>;
  failed: boolean;
  reduced: boolean;
  attempt: number;
};

export function BoardingScene({ session, visit, ship, failed, reduced, attempt }: Props) {
  const light = useContext(FlightLightingContext);
  const state = useProductionAsset(productionAsset('crew-pilot'), false, attempt);
  const look = useSyncExternalStore(session.fleet.subscribe, () =>
    visit.shared ? standard : session.fleet.offlineLook,
  );
  const pilot = useMemo(() => {
    if (state.status !== 'ready') return null;
    try {
      return walkingRig(
        state.asset,
        visit.deck,
        1,
        true,
        import.meta.env.DEV && session.developerTools && session.scenario?.walkingStart
          ? { ...standard, ...look, coat: 'Cinnamon', ears: 'Short' }
          : look,
        light,
        visit.access.pilot.scale,
      );
    } catch {
      return null;
    }
  }, [state, visit, look, session, light]);
  const suit = useRef<ReturnType<typeof surfaceSuit> | null>(null);
  useLayoutEffect(() => {
    if (!pilot || !look || !visit.outdoors?.conditions) return;
    const kit = surfaceSuit(pilot.scene);
    suit.current = kit;
    return () => {
      kit.dispose();
      suit.current = null;
    };
  }, [pilot, look, visit]);
  useLayoutEffect(() => {
    if (pilot && state.status === 'ready')
      return session.direction?.bind('pilot', bindRig(pilot.scene, state.asset.gltf.animations));
  }, [session, pilot, state]);
  const mask = useMemo(() => (pilot ? cockpitMask(pilot.scene) : null), [pilot]);
  useEffect(
    () => () => {
      mask?.dispose();
      pilot?.dispose();
    },
    [pilot, mask],
  );
  const layout = visit.access.layout;
  const root = useRef<Group>(null),
    rig = useRef<Group>(null),
    platformRef = useRef<Group>(null),
    deck = useRef<Group>(null);
  const seat = useRef<Group>(null),
    barrier = useRef<Group>(null);
  const shade = useRef<Group>(null);
  // The interior stays on its station after departure. Keep rotating sites
  // in the parent body frame without inheriting the ship's takeoff transform.
  const berth = useMemo(() => {
    const world = session.renderWorld;
    const bodyId = visit.station?.port.body ?? visit.field?.body.id;
    const body = world.definition.bodies.find((b) => b.id === bodyId);
    const parent = bodyId && world.positions.get(bodyId);
    if (!body || !parent) throw new Error('Missing lab body');
    const local = !!(visit.field || visit.station?.surface);
    const rotation = new LogicalRotation();
    const offset = new Logical();
    if (visit.field) {
      offset.copy(visit.field.frame.center);
      rotation.copy(visit.field.frame.rotation);
    } else {
      const [id, portId] = visit.deck.id.split('/');
      const station = world.definition.stations?.find((s) => s.id === id);
      const port = station?.ports.find((p) => p.id === portId);
      if (!station || !port) throw new Error('Missing laboratory berth');
      const pose = portPose(world, station, port);
      const inverse = local ? bodyRotation(body, world.time).invert() : new LogicalRotation();
      offset.copy(pose.position).sub(parent).applyQuaternion(inverse);
      rotation.copy(inverse).multiply(pose.orientation);
    }
    return {
      body,
      parent,
      local,
      rotation,
      offset,
      spin: new LogicalRotation(),
      height: session.boardingBlocker ? 0 : 1,
    };
  }, [session, visit]);
  const view = useMemo(
    () => ({
      access: new AccessPose(),
      rotation: new LogicalRotation(),
      walk: new WalkingPose(),
      walkingCamera: new WalkingCamera(visit.deck),
      point: new Vector3(),
      canopy: null as ReturnType<typeof prepareCanopy>,
    }),
    [visit],
  );
  useFrame(({ camera, size }, dt) => {
    if (
      !root.current ||
      !deck.current ||
      !platformRef.current ||
      !rig.current ||
      (!seat.current && layout.model !== 'tern') ||
      !barrier.current ||
      !shade.current ||
      !(camera instanceof PerspectiveCamera)
    )
      return;
    const owner = ship.current;
    const { access } = visit;
    const show =
      (session.combat.simulation.player.config.fit?.model ?? STARTER_MODEL) === layout.model &&
      !session.combat.simulation.player.health.destroyed;
    const parked = show && !session.boardingBlocker;
    root.current.visible = show;
    const lease = session.combat.simulation.stations?.leases.get(
      session.combat.simulation.player.id,
    );
    const deployed =
      parked ||
      (show &&
        lease &&
        `${lease.stationId}/${lease.portId}` === visit.deck.id &&
        (lease.approach === 'final' || session.controller.surface.phase === 'landing'));
    const platform = platformRef.current;
    berth.height = Math.max(
      0,
      Math.min(1, berth.height + (deployed ? 1 : -1) * Math.min(dt, 0.1) * 1.5),
    );
    deck.current.visible = berth.height > 0;
    const spin = berth.spin;
    if (berth.local) bodyRotation(berth.body, session.renderWorld.time, spin);
    platform.quaternion.set(spin.x, spin.y, spin.z, spin.w);
    platform.position
      .copy(berth.offset)
      .applyQuaternion(platform.quaternion)
      .add(berth.parent)
      .sub(session.origin.position);
    const q = view.rotation.copy(spin).multiply(berth.rotation);
    platform.quaternion.set(q.x, q.y, q.z, q.w);
    platform.visible =
      platform.position.distanceToSquared(session.renderPosition) < (visit.field ? 90 : 750) ** 2;
    if (parked) {
      platform.position.copy(session.renderPosition);
      platform.quaternion.copy(session.orientation);
    }
    deck.current.position.y = -6 * (1 - berth.height);
    root.current.position.copy(session.renderPosition);
    root.current.quaternion.copy(session.orientation);
    if (!show) return;
    const panel = owner && canopyPanel(owner);
    if (view.canopy?.panel !== panel) {
      view.canopy = owner && panel ? prepareCanopy(owner, layout) : null;
    }
    visit.rig =
      failed ||
      state.status === 'error' ||
      (state.status === 'ready' && !pilot) ||
      (!view.canopy && owner?.getObjectByName('LOD0'))
        ? 'failed'
        : pilot && view.canopy
          ? 'ready'
          : 'loading';
    const alpha = visit.shared ? visit.blend : session.combat.simulation.alpha;
    const sample = access.sample(view.access, alpha);
    const direction = session.direction;
    direction?.view.rigs.pilot?.restore();
    const pose =
      pilot && access.mode !== 'walking'
        ? pilot.ride(
            sample,
            reduced ? 0 : session.renderWorld.time,
            access.traversing ? access.approach : undefined,
            owner ?? undefined,
          )
        : sample;
    const actor = rig.current;
    if (visit.outdoors?.roaming) {
      const { frame } = visit.outdoors.current();
      const group = root.current;
      group.quaternion.set(spin.x, spin.y, spin.z, spin.w);
      group.position
        .copy(frame.center)
        .applyQuaternion(group.quaternion)
        .add(berth.parent)
        .sub(session.origin.position);
      q.copy(spin).multiply(frame.rotation);
      group.quaternion.set(q.x, q.y, q.z, q.w);
      platform.visible = session.renderViewer.distanceToSquared(session.renderPosition) < 500 ** 2;
    }
    const walker = access.mode === 'walking' ? access.walker : null;
    const p = walker ? view.walk.interpolate(walker.previous, walker.pose, alpha) : pose;
    view.canopy?.open(pose.canopy);
    // The fitted cockpit already owns the seated pilot and controls. The full
    // boarding seat intersects its instruments until the exterior takes over.
    const { cameraMode, fittedDeck } = useFlightStore.getState();
    const inside = !access.away && !session.inspection && cameraMode === 'cockpit' && !fittedDeck;
    mask?.set(inside);
    suit.current?.update(access.away ? visit.outdoors?.pilot.suit : undefined);
    actor.visible = !session.cabinActive && (access.away || inside || !!owner?.visible);
    if (seat.current?.parent) seat.current.parent.visible = inside || !!owner?.visible;
    const scale = access.pilot.scale;
    actor.scale.setScalar(scale);
    seat.current?.scale.setScalar(scale);
    shade.current.scale.setScalar(scale);
    actor.position.copy(p.position);
    actor.position.x += session.direction?.view.blocking?.pilot ?? 0;
    // The cradles are symmetric about the aisle. Keep the common ground route
    // and mirror only the last step between the aisle and the occupied seat.
    const starboard =
      session.shuttle?.station === 'copilot' && !walker && p.position.z < -0.9 && !pose.groundRun;
    if (starboard) actor.position.x = -actor.position.x;
    actor.rotation.set(p.incline, starboard ? -p.yaw : p.yaw, p.bank, 'YXZ');
    barrier.current.visible = visit.obstructed;
    const approach = access.approach;
    shade.current.visible = access.away && (!!walker || p.position.y < 0.1);
    shade.current.position.copy(actor.position);
    shade.current.position.y += 0.012 - (walker ? view.walk.airborneHeight : 0);
    shade.current.rotation.copy(actor.rotation);
    if (!walker) {
      shade.current.position.y = (pose.groundRun ? p.position.y : approach.floorY) + 0.014;
      shade.current.rotation.set(0, p.yaw, 0);
    }
    if (walker)
      pilot?.update(
        view.walk,
        actor.quaternion,
        direction?.directing ? direction.view.reduced : reduced,
        undefined,
        false,
        false,
        direction?.directing ? direction.time / 120 : undefined,
        access.arsenal,
      );
    if (!access.away) return;
    const { walkingCamera, point } = view;
    const { eye, target } = walkingCamera;
    const subject = visit.focus?.target;
    if (direction?.directing) {
      const shot = direction.view;
      eye.copy(shot.eye);
      target.copy(shot.target);
      const pose = shot.pose.pilot;
      if (pose) shot.rigs.pilot?.look(pose, Math.min(1, (direction.time - pose.at) / 18));
      if (direction.speaker && session.speech.current?.path.space === 'lounge')
        session.speech.current?.path.place(direction.speaker, p.position, eye, target, scale);
    } else if (subject) {
      const { x, z } = subject.body.center;
      if (subject.id === 'receiver' || subject.id === 'log') {
        const shift = visit.station?.entrance === 'pad-1' ? 50 : -50;
        eye.set(radioView.eye[0] + shift, radioView.eye[1] - 1.397, radioView.eye[2]);
        target.set(radioView.target[0] + shift, radioView.target[1] - 1.397, radioView.target[2]);
      } else if (subject.id === 'night-shift') {
        eye.set(x + 2.55, p.position.y + 1.6, z + 3.46);
        target.set(x - 1.6, p.position.y + 1.38, z);
      } else if (subject.verb === 'chat') {
        const angle = Math.atan2(p.position.x - x, p.position.z - z) + 0.56;
        target.set(x, subject.body.center.y - 0.09, z);
        eye.set(x + Math.sin(angle) * 2.1, subject.body.center.y + 0.58, z + Math.cos(angle) * 2.1);
      } else if (subject.verb === 'examine') {
        target.set(x, subject.body.center.y, z + 0.59);
        eye.set(x - 2.45, p.position.y + 1.53, z - 1.35);
      } else if (subject.verb === 'read') {
        target.set(x - 1, p.position.y + 0.93, z);
        eye.set(x - 1.4, p.position.y + 1.6, z + 4.4);
      } else if (visit.station?.cast && subject.verb === 'talk') {
        visit.station.cast.frame(subject, p.position, scale, eye, target);
        // Keep the lowered beak above the fixed-height briefing on short windows.
        if (subject.id === 'juniper')
          target.y -= Math.min(0.08, Math.max(0, 768 - size.height) * 0.0006);
        session.speech.current?.path.place(subject, p.position, eye, target, scale);
      } else {
        const pip = subject.id === 'pip';
        target.set(x - 0.1, p.position.y + subject.height - 0.23, z);
        const side = p.position.z <= z ? 1 : -1;
        eye.set(
          x - (pip ? 1.39 : 1.78),
          p.position.y + (pip ? 0.61 : 0.78),
          z + side * (pip ? 0.76 : 0.96),
        );
        session.speech.current?.path.place(subject, p.position, eye, target);
      }
    } else if (walker) {
      const aboard =
        visit.outdoors?.roaming &&
        visit.outdoors.current().city?.transit?.aboard(view.walk.position);
      const inLift = visit.station?.mantaLifts?.aboard(view.walk.position);
      const weapon = access.arsenal;
      visit.reducedMotion = reduced;
      const scope = weapon.drawn && weapon.scoped && view.walk.aiming;
      walkingCamera.track(
        view.walk,
        reduced,
        dt,
        view.walk.position.y,
        scale,
        aboard || inLift,
        visit.sight,
        visit.shoulder,
        weapon.barrel > 0,
        weapon.barrel,
        weapon.spec.range,
        scope && !visit.steady ? weapon.time : 0,
      );
      visit.walkingFov = scope
        ? (Math.atan(Math.tan((21 * Math.PI) / 180) / visit.zoom) * 360) / Math.PI
        : walkingCamera.fov;
      if (visit.inspecting && visit.atTurntable && visit.deck.range?.armory) {
        const y = visit.deck.range.armory.y + 1.41;
        target.set(3.96, y, -23.65);
        eye.set(2.84, y + 0.31, -23.64);
        visit.walkingFov = 32;
      }
    } else if (layout.model === 'tern') {
      // Trail the pilot through the open doorway, keeping the camera under the lintel.
      const outside = Math.min(1, Math.max(0, (p.position.z - 1.6) / 2.8));
      target.copy(actor.position);
      target.y += 0.49;
      eye.set(
        actor.position.x * (0.34 + 0.66 * outside),
        p.position.y + 1.23,
        p.position.z + 1.95 + outside * 0.48,
      );
      if (!approach.returning) walkingCamera.startFromShip();
    } else {
      target.copy(p.position);
      target.y += 0.43;
      // Keep the entire arc in view. Follow the takeoff and landing points
      // more closely than the vertical motion of the pilot in midair.
      const { side, returning, route, sill } = approach;
      const outside = Math.min(
        1,
        Math.max(0, returning ? (sill + 0.4 - pose.time) / 1.15 : (pose.time - 0.82) / 1.2),
      );
      const wide = outside * outside * (3 - 2 * outside);
      const rear = route === 'rear' && !approach.bow ? wide : 0;
      const nose = approach.bow ? wide : 0;
      target.x += (layout.seatX - target.x) * (0.33 - 0.23 * rear);
      target.y += (layout.seatY + 0.51 - target.y) * (0.22 + 0.08 * wide);
      target.z += (layout.seatZ - target.z) * 0.16;
      // Start underneath the wing when clearing the belly. Rise with the
      // launch instead of cutting between two viewpoints at takeoff.
      const rise = Math.min(1, Math.max(0, (pose.time - approach.takeoff + 0.34) / 0.66));
      const low = returning && approach.takeoff > 0.61 ? 1 - rise * rise * (3 - 2 * rise) : 0;
      eye
        .set(
          side * (2.6 + wide * 0.69 + rear * 0.85 - nose * 0.84),
          1.27 + wide * 0.46 + rear * 0.87 + Math.max(0, layout.sillY - 0.9),
          -1.65 - wide * 1.18 + rear * 4.7 - nose * 0.62,
        )
        .add(target);
      if (low) {
        target.lerp(p.position, low);
        target.y += 0.45 * low;
        eye.x += (target.x + side * 2.8 - eye.x) * low;
        eye.y += (target.y + 0.29 - eye.y) * low;
        eye.z += (target.z + (route === 'rear' ? 1.7 : -1.7) - eye.z) * low;
        walkingCamera.follow(target, eye.sub(target), Math.min(dt, 0.1));
      }
      if (!returning) {
        walkingCamera.startFromShip();
        const finish = Math.min(1, Math.max(0, 1 - (approach.duration - pose.time) / 0.88));
        const settle = reduced ? 0 : finish * finish * (3 - 2 * finish);
        target.lerp(p.position, settle);
        target.y += 0.43 * settle;
        eye.x += (p.position.x - eye.x) * settle;
        eye.y += (p.position.y + 1 - eye.y) * settle;
        eye.z += (p.position.z - 2.43 - eye.z) * settle;
      }
    }
    if (
      import.meta.env.DEV &&
      session.developerTools &&
      walker &&
      !subject &&
      !view.walk.aiming &&
      session.scenario?.walkingStart &&
      Math.abs(p.orbit - session.scenario.walkingStart.orbit) < 0.01 &&
      Math.abs(p.pitch - session.scenario.walkingStart.pitch) < 0.01 &&
      Math.hypot(
        p.position.x - session.scenario.walkingStart.x,
        p.position.z - session.scenario.walkingStart.z,
      ) < 0.06
    ) {
      if (
        session.scenario.id === 'rime-survey-hall' ||
        session.scenario.id === 'rime-survey-emergency'
      ) {
        eye.set(19.18, 1.49 - 1.397, -72.58);
        target.set(-5, 2.79 - 1.397, -73.9);
      }
      if (session.scenario.id === 'rime-survey-relay') {
        eye.set(radioView.eye[0] + 50, radioView.eye[1] - 1.397, radioView.eye[2]);
        target.set(radioView.target[0] + 50, radioView.target[1] - 1.397, radioView.target[2]);
      }
    }
    const group = root.current;
    if (walker && !reduced && access.arsenal.throws.shake) {
      const shake =
        access.arsenal.throws.shake * useMouseStore.getState().settings.blastShake * 0.001;
      eye.y += shake * Math.sin(access.arsenal.time * 83);
      eye.x += shake * Math.cos(access.arsenal.time * 59);
    }
    camera.position.copy(eye).applyQuaternion(group.quaternion).add(group.position);
    camera.up.set(0, 1, 0).applyQuaternion(group.quaternion);
    camera.lookAt(point.copy(target).applyQuaternion(group.quaternion).add(group.position));
    camera.updateMatrixWorld();
  }, -1.95);
  return (
    <>
      <group userData-profileGroup={import.meta.env.DEV && 'characters'} ref={root}>
        {roamingResidentsEnabled && state.status === 'ready' && visit.outdoors && (
          <StreetResidents asset={state.asset} session={session} visit={visit} reduced={reduced} />
        )}
        {layout.model !== 'tern' && !visit.outdoors && <SeatCradle seat={seat} layout={layout} />}
        {import.meta.env.DEV && session.developerTools && visit.station?.design === 'training' && (
          <WalkingCollision visit={visit} />
        )}
        <Sidearm
          session={session}
          visit={visit}
          reduced={reduced}
          scene={pilot?.scene}
          gun={visit.access.arsenal}
          pose={view.walk}
          scale={visit.access.pilot.scale}
          visible={() => visit.access.mode === 'walking'}
        />
        {visit.access.encounter && (
          <CombatSection encounter={visit.access.encounter} session={session} reduced={reduced} />
        )}
        {visit.deck.range?.armory && <ArmoryDisplay visit={visit} reduced={reduced} />}
        {visit.deck.range && (
          <RangeTargets range={visit.deck.range} time={() => visit.access.arsenal.time} />
        )}
        <group ref={rig} dispose={null}>
          {pilot && <primitive object={pilot.scene} />}
        </group>
        <group ref={shade}>
          <mesh rotation-x={-Math.PI / 2} scale={[0.22, 0.4, 1]}>
            <circleGeometry args={[1, 32]} />
            <meshBasicMaterial transparent opacity={0.45} color="#071117" depthWrite={false} />
          </mesh>
        </group>
      </group>
      <group
        userData-profileGroup={import.meta.env.DEV && 'station'}
        name="lab:visit"
        ref={platformRef}
      >
        {layout.model !== 'tern' && visit.outdoors && <SeatCradle seat={seat} layout={layout} />}
        {visit.station && (
          <>
            {session.direction && <SceneEffects direction={session.direction} />}
            <StationCrew session={session} visit={visit} reduced={reduced} attempt={attempt} />
            <ConcourseScene site={visit.station} local />
            {roamingResidentsEnabled && state.status === 'ready' && (
              <StationRounds
                asset={state.asset}
                session={session}
                visit={visit}
                reduced={reduced}
              />
            )}
            {visit.station.wing && (
              <PublicWingScene wing={visit.station.wing}>
                {roamingResidentsEnabled && (
                  <Pedestrians site={visit.station} session={session} reduced={reduced} inside />
                )}
              </PublicWingScene>
            )}
            {(visit.station.residents.length > 0 || visit.station.workers.length > 0) && (
              <Pedestrians site={visit.station} session={session} reduced={reduced} />
            )}
          </>
        )}
        <group ref={deck}>
          <TestBarrier barrier={barrier} />
        </group>
      </group>
    </>
  );
}
