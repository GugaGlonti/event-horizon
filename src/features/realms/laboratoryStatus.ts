import { STARTER_MODEL } from '@/engine/fleet/definitions';
import { encodePistol } from '@/engine/network/walking';
import { CHARACTER_LAB_ID, FLEET_LAB_ID } from '@/engine/realms/realmDirectory';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { SurfaceInspection } from '@/features/planets/rendering/surfaceInspection';
import { visualMetrics } from '@/features/planets/rendering/visualBudget';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';

function status(session: FlightSession, inspection?: SurfaceInspection | null) {
  const { world, jump } = session.exploration;
  const { controller, combat } = session;
  const { x, y, z } = session.position;
  const surface = usePlanetaryStore.getState().readout;
  const stats = useRenderStatsStore.getState();
  const network = useMultiplayerStore.getState();
  const altitude = surface?.altitude;
  const ships = [...combat.simulation.ships.values()];
  return {
    realmId: session.realm.metadata.id,
    scenarioId: session.scenario?.id ?? null,
    ...(session.storyMission
      ? {
          direction: session.direction?.status,
          story: {
            beat: session.storyMission.beat,
            signal: session.activities.snapshot()?.mission.beat ?? null,
            incoming: session.activities.snapshot()?.open ?? false,
            receipts: session.fleet.story?.receipts.map((r) => r.beat) ?? [],
            pinned: session.storyPin?.name ?? null,
            autopilot: session.autopilotActive,
            attempt: session.fleet.story?.attempts,
            checkpoint: session.fleet.story?.active?.step ?? null,
            cargo: combat.simulation.player.config.fit?.cargo ?? 0,
            outcome: session.fleet.story?.receipts.at(-1)?.outcome ?? null,
          },
        }
      : {}),
    trajectory: session.scenario?.trajectory ?? null,
    systemId: world.definition.id,
    worldSeconds: world.time,
    graphics: useSceneStore.getState().celestialQuality,
    flightPhase: useFlightStore.getState().phase,
    notice: useFlightStore.getState().notice,
    jumpPhase: jump.phase,
    position: [x, y, z] as const,
    speed: controller.speed,
    maximumSpeed: controller.travelMaxSpeed,
    cruiseLimit: session.autopilotCruiseSpeed,
    autopilotStage: session.autopilotRoute?.stage ?? null,
    model: combat.simulation.player.config.fit?.model ?? STARTER_MODEL,
    camera: useFlightStore.getState().cameraMode,
    fieldOfView: session.labFlightFov,
    hull: combat.simulation.player.health.hull,
    surface: {
      phase: controller.surface.phase,
      bodyId: surface?.bodyId ?? null,
      altitude: altitude !== undefined && Number.isFinite(altitude) ? altitude : null,
      freshSnowCm: surface?.freshSnowCm ?? null,
      weather: surface?.weather ? { ...surface.weather } : null,
      zoneId: surface?.zoneId ?? null,
      guidance: surface?.guidance ?? null,
    },
    padStatus: session.stationReadout?.phase ?? 'none',
    ...(session.storyMission ||
    session.realm.metadata.id === CHARACTER_LAB_ID ||
    session.realm.metadata.id === 'ground-combat' ||
    session.realm.metadata.id === 'structure-lab'
      ? {
          pilot: session.visit?.access.mode,
          pve: session.rangeResults?.map((b) => ({
            id: b.section.id,
            phase: b.phase,
            countdown: b.countdown,
            outcome: b.outcome,
            stats: { ...b.stats },
          })),
          opponents: session.visit?.access.encounter?.actors.map((a) => ({
            family: a.orders.family,
            state: a.state,
            hp: a.hp,
            x: a.x,
            z: a.z,
            y: a.pose.position.y,
            crouch: a.pose.crouch,
            incline: a.pose.incline,
            weapon: a.gun.model,
            height: a.pose.airborneHeight,
            flight: a.flight?.phase,
            airShots: a.flight?.airShots,
            shots: a.gun.shots,
          })),
          pilotHealth: session.visit?.access.arsenal.health,
          collection: session.visit?.access.inventoryAccess,
          pistol: session.visit?.access.walker ? encodePistol(session.visit.access.arsenal) : null,
          trajectory: session.visit?.access.arsenal.throws.ready
            ? {
                distance: session.visit.access.arsenal.throws.distance,
                mouth: session.visit.access.arsenal.throws.path[0]?.toArray(),
                point: session.visit.access.arsenal.throws.preview.point.toArray(),
                bounces: session.visit.access.arsenal.throws.preview.bounces,
                dots: session.visit.access.arsenal.throws.count,
              }
            : null,
          plates: session.visit?.deck.range?.plates.map(
            ({ id, hp, hits, shots, bulls, score, travel, damage, attempts }) => ({
              damage,
              attempts,
              id,
              hp,
              hits,
              shots,
              bulls,
              score,
              travel,
            }),
          ),
          aim: session.visit?.access.walker?.pose.aiming
            ? {
                shoulder: session.visit.shoulder,
                point: session.visit.sight.point.toArray(),
                eye: session.visit.sight.eye.toArray(),
                blocked: session.visit.sight.blocked,
                distance: session.visit.sight.distance,
                fov: session.visit.walkingFov,
              }
            : null,
          room: session.visit?.room,
          wing: session.visit?.station?.wing
            ? {
                requested: session.visit.station.wing.requested(),
                ready: session.visit.station.wing.ready,
                door: session.visit.station.wing.fraction,
                emergency: session.visit.station.wing.emergency(),
                yielding: session.visit.station.wing.attendant.yielding,
              }
            : null,
          door: session.visit?.station?.door.fraction,
          destination: session.visit?.destination ?? null,
          footY: session.visit?.access.walker?.pose.position.y,
          footSpeed: session.visit?.access.walker?.pose.speed,
          boundary: session.visit?.access.walker?.blocked,
          residents: session.visit?.station?.residents.map((r) => ({
            id: r.id,
            z: r.center.z,
            yielding: r.yielding,
          })),
          rounds: session.visit?.residents.deck.map(({ contact, position }) => ({
            id: contact.id,
            name: contact.name,
            activity: contact.activity,
            x: position.x,
            z: position.z,
          })),
          socketZ: session.visit?.station?.socket?.center.z,
          target: session.visit?.offer?.target.id ?? null,
          interaction: session.visit?.focus?.target.id ?? null,
          lastInteraction: session.interactions.latest ? { ...session.interactions.latest } : null,
          cast: session.visit?.station?.cast
            ? {
                scale: session.visit.access.pilot.scale,
                held: session.visit.station.cast.reserved ?? null,
                actors: session.visit.station.cast.speakers.map((actor) => ({
                  id: actor.id,
                  x: actor.body.center.x,
                  z: actor.body.center.z,
                  mark: session.visit?.station?.cast?.approach(actor.id),
                })),
              }
            : null,
          crew: session.visit ? { ...session.visit.crew } : null,
          credits: session.fleet.getSnapshot().profile?.credits,
          ledgerSequence: session.fleet.getSnapshot().profile?.career.ledger[0]?.sequence ?? 0,
          grounded: session.visit?.access.walker?.grounded,
          contacts: session.visit?.access.walker?.contacts,
          control: session.visit?.focus ? 'interaction' : session.visit?.access.mode,
          support: session.visit?.access.walker?.deck.id,
          pilotAsset: session.visit?.rig,
          accessTime: session.visit?.access.progress,
          foot: session.visit?.access.stableAnchor(),
          blocked: session.visit?.access.blocked || session.boardingBlocker,
          gate: session.visit?.obstructed,
          fuel: controller.fuelFraction,
          ships: ships.length,
          berth: combat.simulation.stations?.state(combat.simulation.player.id).portId ?? null,
          leases: combat.simulation.stations?.leases.size ?? 0,
          shipId: session.fleet.getSnapshot().profile?.activeId ?? null,
        }
      : {}),
    hostiles: ships.filter((ship) => ship.team === 'hostile').length,
    traffic: ships.filter((ship) => ship.id.startsWith('traffic-')).length,
    ...(session.realm.metadata.id === FLEET_LAB_ID
      ? {
          fleet: {
            capitals: ships
              .filter((s) => s.sections)
              .map((s) => ({
                id: s.id,
                hull: s.health.hull,
                sections: { ...s.sections },
                anchored: s.stationary,
              })),
            contract: session.fleet.getSnapshot().profile?.career.contract?.job ?? null,
            credits: session.fleet.getSnapshot().profile?.credits ?? null,
            model: combat.simulation.player.config.fit?.model ?? null,
            equipped: combat.simulation.player.config.fit?.equipment ?? [],
            hull: combat.simulation.player.health.hull,
            heat: combat.simulation.player.heat,
            missiles: combat.simulation.player.missiles,
            remotes: [...combat.simulation.ships.values()]
              .filter((ship) => ship.team === 'player' && ship.id !== 'player')
              .map(({ id, config }) => ({
                id,
                model: config.fit?.model ?? null,
                appearance: config.fit?.appearance ?? null,
                registration: config.fit?.registration ?? null,
              })),
          },
        }
      : {}),
    asteroidCount: world.definition.fixedAsteroids?.length ?? 0,
    network: {
      status: network.status,
      room: session.multiplayer.network.latest?.instanceId,
      contacts: session.multiplayer.enabled
        ? ships
            .filter((ship) => ship.team === 'player' && ship !== combat.simulation.player)
            .map(({ position, config }) => ({
              model: config.fit?.model ?? STARTER_MODEL,
              position: [position.x, position.y, position.z],
            }))
        : [],
    },
    rendering: {
      frame: { ...renderDiagnostics.frame },
      frameContext: { ...renderDiagnostics.context },
      fps: stats.fps,
      frameMs: stats.frameMs,
      draws: stats.drawCalls,
      triangles: stats.triangles,
      geometries: stats.geometries,
      textures: stats.textures,
      terrainPatches: stats.patches,
      terrainDepth: renderDiagnostics.terrainDepth,
      ...(inspection && {
        cameraAltitude: inspection.altitude,
        detailBlocks: [...inspection.blocks],
      }),
      terrainCache: stats.cache,
      visualMiB: stats.visualMiB,
      cloudPixels: visualMetrics.cloudPixels,
      cloudSteps: visualMetrics.cloudSteps,
      coastalMaps: visualMetrics.coastalMaps,
      terrainBrushBytes: visualMetrics.terrainBrushBytes,
      terrainBrushFormat: visualMetrics.terrainBrushFormat,
      scenery: stats.scenery,
      sceneryInstances: stats.sceneryInstances,
      cityBlocks: stats.cityBlocks,
      workersQueued: renderDiagnostics.workersQueued,
      oldestJobMs: renderDiagnostics.oldestJobMs,
      workersRunning: renderDiagnostics.workersRunning,
      workerFailures: stats.workerFailures,
      terrainHandoff: renderDiagnostics.events.findLast(({ kind }) => kind === 'terrain-handoff')
        ?.resource,
      stationDetails: renderDiagnostics.stationDetails,
      fixtures: { ...renderDiagnostics.fixtures },
      starShadow: { ...renderDiagnostics.starShadow },
      starVisibility: renderDiagnostics.starVisibility,
      starIntensity: renderDiagnostics.starIntensity,
      reflector: renderDiagnostics.reflector,
      skyFill: renderDiagnostics.skyFill,
      exposure: renderDiagnostics.exposure,
      exposureTarget: renderDiagnostics.exposureTarget,
      fogDensity: renderDiagnostics.fogDensity,
      shelter: renderDiagnostics.shelter,
      lampLevel: renderDiagnostics.lampLevel,
      cloudShade: renderDiagnostics.cloudShade,
      groundFill: renderDiagnostics.groundFill,
      origin: [...renderDiagnostics.origin],
      benchmarkComplete: stats.captureComplete,
    },
  };
}

export type LaboratoryStatus = ReturnType<typeof status>;

/** Observations only. Playtests use the same keyboard and menu actions as a pilot. */
export function exposeLaboratoryStatus(
  session: FlightSession,
  inspection?: SurfaceInspection | null,
) {
  if (!session.developerTools) return;
  const bridge = Object.freeze({
    status: () => status(session, inspection),
    profile: (start: number, end: number) => renderDiagnostics.profile?.report(start, end),
  });
  window.eventHorizonLab = bridge;
  return () => {
    if (window.eventHorizonLab === bridge) delete window.eventHorizonLab;
  };
}

declare global {
  interface Window {
    eventHorizonLab?: { status(): LaboratoryStatus; profile(start: number, end: number): unknown };
  }
}
