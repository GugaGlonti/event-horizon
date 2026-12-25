import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';

export function RenderingDiagnostics() {
  const enabled = useSceneStore((state) => state.labDiagnostics);
  if (
    !import.meta.env.DEV ||
    (!enabled && !new URLSearchParams(location.search).has('renderDebug'))
  )
    return null;
  return <RenderingStats />;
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
