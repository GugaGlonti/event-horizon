import { FLEET_LAB_ID } from '@/engine/realms/realmDirectory';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import type { FlightSession } from '@/features/flight/FlightSession';
import { visualMetrics } from '@/features/planets/rendering/visualBudget';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';

function status(session: FlightSession) {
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
    trajectory: session.scenario?.trajectory ?? null,
    systemId: world.definition.id,
    worldSeconds: world.time,
    graphics: useSceneStore.getState().celestialQuality,
    flightPhase: useFlightStore.getState().phase,
    notice: useFlightStore.getState().notice,
    jumpPhase: jump.phase,
    position: [x, y, z] as const,
    speed: controller.speed,
    model: combat.simulation.player.config.fit?.model ?? 'kestrel',
    camera: useFlightStore.getState().cameraMode,
    fieldOfView: session.labFlightFov,
    hull: combat.simulation.player.health.hull,
    surface: {
      phase: controller.surface.phase,
      bodyId: surface?.bodyId ?? null,
      altitude: altitude !== undefined && Number.isFinite(altitude) ? altitude : null,
      weather: surface?.weather ? { ...surface.weather } : null,
      zoneId: surface?.zoneId ?? null,
      guidance: surface?.guidance ?? null,
    },
    dockingPhase: session.stationReadout?.phase ?? 'undocked',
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
    network: { status: network.status, room: session.multiplayer.network.latest?.instanceId },
    rendering: {
      fps: stats.fps,
      frameMs: stats.frameMs,
      draws: stats.drawCalls,
      triangles: stats.triangles,
      geometries: stats.geometries,
      textures: stats.textures,
      terrainPatches: stats.patches,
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
      workersRunning: renderDiagnostics.workersRunning,
      workerFailures: stats.workerFailures,
      terrainHandoff: renderDiagnostics.events.findLast(({ kind }) => kind === 'terrain-handoff')
        ?.resource,
      origin: [...renderDiagnostics.origin],
      benchmarkComplete: stats.captureComplete,
    },
  };
}

export type LaboratoryStatus = ReturnType<typeof status>;

/** Observations only. Playtests use the same keyboard and menu actions as a pilot. */
export function exposeLaboratoryStatus(session: FlightSession) {
  if (!session.developerTools) return;
  const bridge = Object.freeze({ status: () => status(session) });
  window.eventHorizonLab = bridge;
  return () => {
    if (window.eventHorizonLab === bridge) delete window.eventHorizonLab;
  };
}

declare global {
  interface Window {
    eventHorizonLab?: { status(): LaboratoryStatus };
  }
}
