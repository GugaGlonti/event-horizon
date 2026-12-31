import { useFrame } from '@react-three/fiber';
import { memo, type RefObject, useCallback, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending,
  Color,
  type Group,
  type InstancedMesh,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { capitalIds, isCapital } from '@/engine/combat/capital';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import { leadTime } from '@/engine/combat/targeting';
import { STARTER_MODEL, shipModel } from '@/engine/fleet/definitions';
import type { ShipFit } from '@/engine/fleet/fleetTypes';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { shipColors } from '@/features/fleet/shipColors';
import type { FlightSession } from '@/features/flight/FlightSession';
import { ManeuverEffects } from '@/features/flight/maneuverEffects';
import { authoredSpacecraft } from '@/features/spacecraft/authoredSpacecraft';
import { Starfighter } from '@/features/spacecraft/components/Starfighter';
import { type EngineTrail, EngineTrailEmitter } from '@/features/spacecraft/engineTrail';
import { EngineBoostAnimation, sampleContinuousExhaust } from '@/features/spacecraft/shipEffects';
import type { SpacecraftModel, SpacecraftModels } from '@/features/spacecraft/useSpacecraftModels';
import { useCombatStore } from '@/stores/combatStore';
import { useFlightStore } from '@/stores/flightStore';
import { ENCOUNTER_CONFIG } from '../config';
import { syncEnemySlots } from '../enemySlots';
import { AsteroidInstances } from './AsteroidInstances';
import { CapitalVessel } from './CapitalVessel';
import { ExplosionEffects } from './ExplosionEffects';
import { WeaponEffects } from './WeaponEffects';

function EnemySlot({
  session,
  slots,
  slot,
  hull,
  effectTimeRef,
  reducedMotion,
  trail,
  guestHulls,
}: {
  session: FlightSession;
  slots: ReadonlyArray<string | null>;
  slot: number;
  hull: SpacecraftModel;
  effectTimeRef: RefObject<number>;
  reducedMotion: boolean;
  trail: EngineTrail;
  guestHulls?: Map<string, Group> | undefined;
}) {
  const model = useRef<Group>(null);
  // An unfitted guest flies the same starter hull as FlightWorld. Empty
  // slots and NPCs must not acquire a production model.
  type Appearance = ShipFit | 'starter' | undefined;
  const published = useRef<Appearance>(undefined);
  const [appearance, setAppearance] = useState<Appearance>();
  const fit = appearance === 'starter' ? undefined : appearance;
  const entry = appearance
    ? productionAsset(shipModel(fit?.model ?? STARTER_MODEL).asset)
    : undefined;
  const asset = useProductionAsset(entry);
  const production = asset.status === 'ready' ? asset.asset : undefined;
  const spacecraft = useMemo(
    () => (production && entry ? authoredSpacecraft(hull, entry) : hull),
    [production, entry, hull],
  );
  const colors = useMemo(() => fit && shipColors(fit.model, fit.appearance), [fit]);
  const gear = useCallback(() => {
    const id = slots[slot];
    const ship = id && session.combat.simulation.ships.get(id);
    return Number(!!ship && session.landingGear.down(ship));
  }, [session, slots, slot]);
  const [maneuver] = useState(() => new ManeuverEffects());
  const engineAppearance = useRef({ power: 0.3, tint: 0, speed: 0, continuous: false });
  const engineBoost = useRef(new EngineBoostAnimation());
  const [trailEmitter] = useState(() => new EngineTrailEmitter());
  const scratch = useMemo(() => ({ position: new Vector3(), orientation: new Quaternion() }), []);
  useFrame(() => {
    if (!model.current) return;
    model.current.visible = false;
    model.current.position.set(0, 0, 0);
    const id = slots[slot];
    const ship = id ? session.combat.simulation.ships.get(id) : undefined;
    if (guestHulls && ship && id) {
      if (production?.entry.id === shipModel(ship.config.fit?.model ?? STARTER_MODEL).asset)
        guestHulls.set(id, model.current);
      else guestHulls.delete(id);
    }
    const next = ship?.config.fit ?? (ship?.team === 'player' ? 'starter' : undefined);
    if (published.current !== next) {
      published.current = next;
      setAppearance(next);
    }
    if (ship && !isCapital(ship.id) && !session.exploration.jump.busy && !ship.health.destroyed) {
      session.presentShip(ship, scratch.position, scratch.orientation);
      session.origin.toRender(scratch.position, model.current.position);
      if (model.current.position.lengthSq() > 60000 ** 2) {
        model.current.position.set(0, 0, 0);
        trailEmitter.stop();
        return;
      }
      model.current.visible = true;
      model.current.quaternion.copy(scratch.orientation);
      const controller = ship.controller;
      const engine = engineAppearance.current;
      engine.continuous = controller.flightMode === 'travel';
      if (engine.continuous)
        sampleContinuousExhaust(
          engine,
          controller.enginePower,
          controller.speed,
          controller.throttleSpeed,
          controller.travelMaxSpeed,
        );
      else {
        engine.power = engineBoost.current.update(
          controller.enginePower,
          controller.isBoosting,
          effectTimeRef.current,
          reducedMotion,
        );
        engine.tint = engineBoost.current.exhaustTint('combat');
        engine.speed = controller.speed;
      }
      maneuver.sample(
        controller,
        scratch.orientation,
        effectTimeRef.current,
        session.resetVersion,
        ship.transferring || ship.controller.surface.phase === 'landed',
      );
      trailEmitter.sample(
        trail,
        ship.transferring || model.current.position.lengthSq() > 5_000 ** 2 ? null : ship,
        spacecraft.engines,
        scratch.position,
        scratch.orientation,
        engineAppearance.current,
        ship.velocity,
      );
    } else trailEmitter.stop();
  }, -0.5);
  return (
    <Starfighter
      modelRef={model}
      maneuver={maneuver}
      engineAppearance={engineAppearance}
      effectTimeRef={effectTimeRef}
      model={spacecraft}
      production={production}
      fit={fit}
      colors={colors}
      gear={gear}
      visible={false}
      reducedMotion={reducedMotion}
      effectPhase={(slot + 1) * 0.371}
      landed={() => {
        const id = slots[slot];
        return (
          !!id && session.combat.simulation.ships.get(id)?.controller.surface.phase === 'landed'
        );
      }}
      distanceLod
    />
  );
}

const remoteSlots = Array.from({ length: COMBAT_ENTITY_LIMITS.ships - 1 }, (_, i) => i);
const slots = Array.from({ length: ENCOUNTER_CONFIG.maximumEnemies }, (_, i) => i);

// Camera, berth and player damage changes rerender FlightWorld. The fixed pool
// reads live ships in useFrame and each slot publishes its own appearance.
export const CombatScene = memo(function CombatScene({
  session,
  spacecraft,
  effectTimeRef,
  reducedMotion,
  trail,
  guestHulls,
}: {
  session: FlightSession;
  spacecraft: SpacecraftModels;
  effectTimeRef: RefObject<number>;
  reducedMotion: boolean;
  trail: EngineTrail;
  guestHulls?: Map<string, Group> | undefined;
}) {
  const enemySlots = useMemo<Array<string | null>>(
    () => Array(ENCOUNTER_CONFIG.maximumEnemies).fill(null),
    [],
  );
  const pilotSlots = useMemo<Array<string | null>>(() => Array(remoteSlots.length).fill(null), []);
  useFrame(() => {
    const ships = session.combat.simulation.ships;
    syncEnemySlots(enemySlots, ships);
    for (let slot = 0; slot < pilotSlots.length; slot++) {
      const id = pilotSlots[slot];
      if (id && (!ships.has(id) || ships.get(id)?.team !== 'player')) {
        guestHulls?.delete(id);
        pilotSlots[slot] = null;
      }
    }
    for (const [id, ship] of ships) {
      if (
        isCapital(id) ||
        ship === session.combat.simulation.player ||
        ship.team !== 'player' ||
        pilotSlots.includes(id)
      )
        continue;
      const index = pilotSlots.indexOf(null);
      if (index >= 0) pilotSlots[index] = id;
    }
  }, -1);
  const bolts = useRef<InstancedMesh>(null);
  const halos = useRef<InstancedMesh>(null);
  const scratch = useMemo(
    () => ({
      object: new Object3D(),
      color: new Color(),
      forward: new Vector3(0, 0, 1),
      direction: new Vector3(),
    }),
    [],
  );
  useFrame(() => {
    const simulation = session.combat.simulation;
    const { object, color, forward, direction } = scratch;
    const hidden = session.exploration.jump.busy;
    if (bolts.current && halos.current) {
      let count = 0;
      if (!hidden)
        for (const shot of simulation.projectiles) {
          if (shot.kind === 'missile') continue;
          object.position
            .lerpVectors(shot.previous, shot.position, simulation.alpha)
            .sub(session.origin.position);
          if (object.position.lengthSq() > 60000 ** 2) continue;
          direction.copy(shot.velocity).normalize();
          object.quaternion.setFromUnitVectors(forward, direction);
          object.scale.set(
            isCapital(shot.owner) ? 1.4 : shot.kind === 'flak' ? 0.4 : 0.32,
            isCapital(shot.owner) ? 1.4 : shot.kind === 'flak' ? 0.4 : 0.32,
            isCapital(shot.owner) ? 29 : shot.kind === 'flak' ? 5 : 9,
          );
          object.updateMatrix();
          bolts.current.setMatrixAt(count, object.matrix);
          object.scale.set(object.scale.x * 3, object.scale.y * 3, object.scale.z * 2.5);
          object.position.addScaledVector(direction, -6);
          object.updateMatrix();
          halos.current.setMatrixAt(count, object.matrix);
          color.set(
            shot.kind === 'flak' ? '#ffcc7c' : shot.team === 'player' ? '#8dffb4' : '#ff7854',
          );
          bolts.current.setColorAt(count, color);
          halos.current.setColorAt(count++, color);
        }
      bolts.current.count = count;
      halos.current.count = count;
      bolts.current.instanceMatrix.needsUpdate = true;
      halos.current.instanceMatrix.needsUpdate = true;
      if (bolts.current.instanceColor) bolts.current.instanceColor.needsUpdate = true;
      if (halos.current.instanceColor) halos.current.instanceColor.needsUpdate = true;
    }
  });
  return (
    <>
      {capitalIds.map((id) => (
        <CapitalVessel
          effectTimeRef={effectTimeRef}
          session={session}
          id={id}
          key={id}
        />
      ))}
      {slots.map((slot) => (
        <EnemySlot
          key={slot}
          slot={slot}
          slots={enemySlots}
          session={session}
          hull={slot % 2 === 0 ? spacecraft.striker : spacecraft.insurgent}
          effectTimeRef={effectTimeRef}
          reducedMotion={reducedMotion}
          trail={trail}
        />
      ))}
      {remoteSlots.map((slot) => (
        <EnemySlot
          key={`pilot-${slot}`}
          slot={slot}
          slots={pilotSlots}
          guestHulls={guestHulls}
          session={session}
          hull={spacecraft.player}
          effectTimeRef={effectTimeRef}
          reducedMotion={reducedMotion}
          trail={trail}
        />
      ))}
      <instancedMesh
        userData-profileGroup={import.meta.env.DEV && 'effects'}
        ref={bolts}
        args={[undefined, undefined, 192]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        userData-profileGroup={import.meta.env.DEV && 'effects'}
        ref={halos}
        args={[undefined, undefined, 192]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial
          blending={AdditiveBlending}
          transparent
          opacity={0.14}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <AsteroidInstances session={session} />
      <ExplosionEffects session={session} reducedMotion={reducedMotion} />
      <WeaponEffects session={session} />
      <CombatProjection session={session} />
    </>
  );
});

function CombatProjection({ session }: { session: FlightSession }) {
  const last = useRef({
    readout: useCombatStore.getState().readout,
    width: 0,
    height: 0,
    mode: '',
  });
  const scratch = useMemo(
    () => ({
      point: new Vector3(),
      lead: new Vector3(),
      relative: new Vector3(),
      velocity: new Vector3(),
      cameraDirection: new Vector3(),
    }),
    [],
  );
  useFrame(({ camera, size }) => {
    const state = useCombatStore.getState();
    const flight = useFlightStore.getState();
    const simulation = session.combat.simulation;
    const target = simulation.targetId ? simulation.ships.get(simulation.targetId) : null;
    if (!target || flight.phase !== 'flying' || session.exploration.jump.busy) {
      if (state.marker) useCombatStore.setState({ marker: null });
      return;
    }
    if (
      last.current.readout === state.readout &&
      last.current.width === size.width &&
      last.current.height === size.height &&
      last.current.mode === flight.cameraMode
    )
      return;
    Object.assign(last.current, {
      readout: state.readout,
      width: size.width,
      height: size.height,
      mode: flight.cameraMode,
    });
    camera.updateMatrixWorld();
    const { point, lead, relative, velocity, cameraDirection } = scratch;
    relative.subVectors(target.position, simulation.player.position);
    const weapon = simulation.player.weapon;
    const projectile =
      weapon === 4 ? simulation.player.config.flak : simulation.player.config.laser;
    velocity
      .copy(target.velocity)
      .addScaledVector(
        scratch.velocity.set(
          simulation.player.velocity.x,
          simulation.player.velocity.y,
          simulation.player.velocity.z,
        ),
        -projectile.velocityInheritance,
      );
    const time =
      weapon === 1 || weapon === 4
        ? leadTime(
            relative,
            velocity,
            projectile.speed,
            Math.min(projectile.lifetime, projectile.range / projectile.speed),
          )
        : 0;
    lead.copy(target.position).addScaledVector(velocity, time).sub(session.origin.position);
    lead.project(camera);
    point.copy(target.position).sub(session.origin.position);
    cameraDirection.copy(point).applyMatrix4(camera.matrixWorldInverse);
    const aft = cameraDirection.z > 0;
    point.project(camera);
    if (aft) {
      point.x *= -1;
      point.y *= -1;
    }
    const edge = aft || Math.abs(point.x) > 0.85 || Math.abs(point.y) > 0.65;
    let x = point.x,
      y = point.y;
    if (edge) {
      const scale = Math.max(Math.abs(x) / 0.85, Math.abs(y) / 0.6, 1);
      x /= scale;
      y /= scale;
    }
    useCombatStore.setState({
      marker: {
        x: (x * 0.5 + 0.5) * size.width,
        y: (-y * 0.5 + 0.5) * size.height,
        aft,
        edge,
        leadX:
          (weapon === 3 || time > 0) && !aft && Math.abs(lead.x) < 0.9 && Math.abs(lead.y) < 0.7
            ? (lead.x * 0.5 + 0.5) * size.width
            : null,
        leadY:
          (weapon === 3 || time > 0) && !aft && Math.abs(lead.x) < 0.9 && Math.abs(lead.y) < 0.7
            ? (-lead.y * 0.5 + 0.5) * size.height
            : null,
      },
    });
  }, -1);
  return null;
}
