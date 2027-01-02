import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';

export function RenderingDiagnostics() {
  const debug = useMultiplayerStore((s) => s.debug);
  const enabled = useSceneStore((state) => state.labDiagnostics);
  if (!import.meta.env.DEV) return null;
  if (debug)
    return (
      <aside
        aria-label="Flight diagnostics"
        className="absolute right-7 bottom-36 z-20 max-w-lg bg-space/90 p-3 font-mono"
      >
        <FlightStatistics />
      </aside>
    );
  return enabled || new URLSearchParams(location.search).has('renderDebug') ? (
    <RenderingStats />
  ) : null;
}

function RenderingStats() {
  const stats = useRenderStatsStore();
  const quality = useSceneStore((state) => state.celestialQuality);
  const {
    terrainDepth,
    terrainTransitions,
    workersQueued,
    workersRunning,
    stationDetails,
    origin,
    events,
  } = renderDiagnostics;
  return (
    <aside
      aria-label="Rendering diagnostics"
      className="pointer-events-none absolute bottom-36 left-7 z-20 max-w-108 border border-line bg-space/90 p-3 font-mono text-[11px] leading-relaxed text-phosphor"
    >
      <div>
        {quality} / {stats.fps.toFixed(1)} fps / {stats.frameMs.toFixed(2)} ms
      </div>
      <div>
        {stats.drawCalls} draws / {stats.triangles.toLocaleString()} triangles / {stats.geometries}{' '}
        geometries / {stats.textures} textures
      </div>
      <div>
        Terrain {stats.patches} leaves / depth {terrainDepth} / {terrainTransitions} morphs /{' '}
        {stats.cache} cached
      </div>
      <div>
        City {stats.cityBlocks} blocks / stations {stationDetails} detailed
      </div>
      <div>
        Jobs {workersQueued} queued / {workersRunning} running / {stats.visualMiB.toFixed(2)} MiB
        tracked
      </div>
      <div>
        Scenery {stats.scenery.crowns} crowns / {stats.scenery.local} near /{' '}
        {stats.scenery.regional} proxy / {stats.scenery.missing} missing
      </div>
      <div>System coordinates / origin {origin.join(', ')} m</div>
      <ol className="mt-1 text-phosphor-dim">
        {events.slice(-4).map(({ kind, resource, ms }) => (
          <li key={`${ms}/${kind}/${resource}`}>
            {(ms / 1000).toFixed(2)} s {kind} {resource}
          </li>
        ))}
      </ol>
    </aside>
  );
}

function FlightStatistics() {
  const rtt = useMultiplayerStore((s) => s.rtt),
    tickRate = useMultiplayerStore((s) => s.tickRate),
    corrections = useMultiplayerStore((s) => s.corrections);
  const stats = useRenderStatsStore();
  return (
    <div className="mt-2 text-[10px] text-phosphor-dim">
      RTT {Math.round(rtt)} ms / {tickRate} Hz / corrections {corrections} / {stats.fps.toFixed(0)}{' '}
      FPS / {stats.frameMs.toFixed(1)} ms / {stats.drawCalls} calls / {stats.triangles} tris /{' '}
      {stats.geometries} geo / {stats.textures} tex / terrain {stats.patches} live {stats.cache}{' '}
      cache / build {stats.generationMs.toFixed(1)} ms / detail {stats.visualMiB.toFixed(1)} MiB /
      scenery {stats.sceneryCells}:{stats.sceneryInstances} / blocks {stats.cityBlocks} / worker
      errors {stats.workerFailures}
      <div>
        local {stats.scenery.local} / regional {stats.scenery.regional} / batches{' '}
        {stats.scenery.visibleBatches} / wanted {stats.scenery.wanted} / missing{' '}
        {stats.scenery.missing} / pending {stats.scenery.pending} / cache {stats.scenery.cache} /
        capped {stats.scenery.dropped} / generation {stats.scenery.generationMs.toFixed(1)} ms /
        latency {stats.scenery.latencyMs.toFixed(1)} ms / batching{' '}
        {stats.scenery.batchMs.toFixed(1)} ms
      </div>
      <InstrumentButton
        variant="hud"
        className="ml-2"
        onClick={() => useRenderStatsStore.setState({ captureRequest: stats.captureRequest + 1 })}
      >
        Capture 60s
      </InstrumentButton>
      <output aria-label="Visual benchmark result" className="block max-w-lg select-text break-all">
        {stats.captureResult}
      </output>
    </div>
  );
}
