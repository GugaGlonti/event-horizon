import { lazy, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { prepareFlightSession } from '@/app/App';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { transitPose } from '@/engine/planetary/urbanTransit';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import {
  areasFor,
  type Construction,
  type Scope,
  type Visibility,
  visibilityModes,
} from '@/engine/realms/structureAreas';
import {
  type Site,
  type SiteLight,
  siteLights,
  siteScenario,
  type Viewpoint,
} from '@/engine/realms/structureSites';
import { createFlightLighting, type FlightLighting } from '@/engine/rendering/flightLighting';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { lightViews } from '@/engine/rendering/surfaceLighting';
import { option, useAssetLink, useAssetParams } from '@/features/assets/assetLinks';
import { resetCamera } from '@/features/assets/inspectionCamera';
import { useUsage } from '@/features/assets/UsagePanel';
import { BoardingHud } from '@/features/characters/BoardingHud';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import type { FlightSession } from '@/features/flight/FlightSession';
import {
  SurfaceInspection,
  SurfaceInspectionContext,
  SurfaceReadyContext,
} from '@/features/planets/rendering/surfaceInspection';
import { exposeLaboratoryStatus } from '@/features/realms/laboratoryStatus';
import SpaceScene from '@/features/space/components/SpaceScene';
import { InspectionDetail } from '@/features/stations/inspectionDetail';
import { useFlightStore } from '@/stores/flightStore';
import { useRenderStatsStore } from '@/stores/renderStatsStore';
import { useSceneStore } from '@/stores/sceneStore';
import { ArchitectureBreakdown, type Choice, useInventory } from './ArchitectureBreakdown';
import type { Filter } from './architectureMask';
import { locate, type Metric, type Placement } from './architectureMetrics';
import { CatalogueList, CatalogueToggle, LabCatalogue } from './LabCatalogue';
import { type LandingDisplay, LandingOverlay } from './LandingOverlay';
import { ShipInstruments } from './ShipInstruments';
import { SiteCamera } from './SiteCamera';
import { SiteLayout, StreetLayout } from './SiteLayout';
import { SiteVisibility } from './SiteVisibility';
import { siteHighlight } from './structureResults';
import { siteKey, type UsageTarget } from './structureUsage';
import { useLabSelect } from './useLabSelect';
import type { NoclipSpeeds } from './useNoclipSpeed';

const TerrainInspection = lazy(() => import('./TerrainInspection'));
const modes = [
  'Overview',
  'Noclip',
  'Flight',
  'Walkthrough',
  'Layout',
  'Lighting',
  'Diagnostics',
] as const;
type Mode = (typeof modes)[number];
const badges: Record<Construction, string> = {
  Authored: 'text-[#78efad]',
  Hybrid: 'text-[#ffc053]',
  Procedural: 'text-[#bbc5ca]',
};
const field =
  'block w-full min-w-0 bg-[#091f28] text-[#ffedcc] px-2 py-1.5 border-b border-[#598880] cursor-pointer focus-visible:outline-2 focus-visible:outline-focus';
const button =
  'px-[.8vw] py-1.5 cursor-pointer uppercase tracking-wider border border-transparent disabled:cursor-default disabled:opacity-40 hover:text-white hover:border-[#9dd5c4] focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053] aria-pressed:bg-[#382410]/70';

export type InspectionReturn = {
  category: Site['category'];
  scope: string;
  index: number;
  mode: Mode;
  light: SiteLight;
  visibility: Visibility;
  metric: Metric;
  filter: Filter | null;
  choice: Choice | null;
  camera: Viewpoint | null;
  data?: Placement[];
};
interface Props {
  speeds: NoclipSpeeds;
  speedSelector: ReactNode;
  previous: InspectionReturn | null;
  clearPrevious: () => void;
  inspectLanding: (site: Site) => void;
  inspectKit: (target: Extract<UsageTarget, { type: 'kit' }>, prev: InspectionReturn) => void;
  category: Site['category'];
  selected: string;
  select: (id: string) => void;
  hidden: boolean;
  setHidden: (value: boolean) => void;
  onLeave: () => void;
}

export default function DestinationLaboratory(props: Props) {
  const params = useAssetParams('architecture', props.category);
  const { index, error, retry } = useUsage();
  if (!props.previous && params.has('highlight') && !index)
    return (
      <div className="m-auto" role="status">
        {error ? (
          <>
            Placement survey unavailable.{' '}
            <button type="button" className={button} onClick={retry}>
              Retry survey
            </button>
          </>
        ) : (
          'Finding installed sources…'
        )}
      </div>
    );
  return <Destination {...props} />;
}

function Destination({
  speeds,
  speedSelector,
  category,
  previous,
  clearPrevious,
  inspectKit,
  inspectLanding,
  selected,
  select,
  hidden,
  setHidden,
  onLeave,
}: Props) {
  const {
    results: {
      structures: { sites },
    },
    catalogue: assets,
    searches,
  } = useUsage();
  const options = sites.filter((s) => s.site.category === category);
  const site = (options.find((s) => s.id === selected) ?? options[0])?.site;
  if (!site) throw Error('Missing lab site');
  const areas = useMemo(() => areasFor(site), [site]);
  const params = useAssetParams('architecture', category);
  const [scope, setScope] = useState(
    () => previous?.scope ?? areas.find((a) => a.id === params.get('scope'))?.id ?? 'all',
  );
  const [choice, choose] = useState<Choice | null>(() => {
    if (previous) return previous.choice;
    const key = params.get('highlight');
    if (!key || params.get('asset') !== site.id || scope !== 'all') return null;
    const match = siteHighlight(assets, site.id, key);
    return match ? { ...match, key: 'usage', highlight: key } : null;
  });
  const [catalogue, setCatalogue] = useState(!choice?.highlight);
  const [panel, setPanel] = useState(!!previous || !!choice);
  const [terrain, setTerrain] = useState(() => category === 'Cities' && params.has('layer'));
  const [metric, setMetric] = useState<Metric>(
    previous?.metric ?? (choice ? 'instances' : 'coverage'),
  );
  const [filter, apply] = useState<Filter | null>(() =>
    previous
      ? previous.filter
      : choice
        ? { name: choice.label, action: 'Highlight', ids: new Set(choice.ids) }
        : null,
  );
  const [camera, setCamera] = useState<Viewpoint | null>(previous?.camera ?? null);
  const snapshot = useRef<(() => Viewpoint) | null>(null);
  const inventory = useInventory(site, panel && !terrain, previous?.data);
  useEffect(() => {
    if (previous) clearPrevious();
  }, [previous, clearPrevious]);
  const pending = useRef(!previous && choice?.highlight ? choice : null);
  const area = areas.find((a) => a.id === scope) ?? areas[0];
  const [visibility, setVisibility] = useState<Visibility>(
    () => previous?.visibility ?? option(visibilityModes, params.get('visibility')) ?? 'In Context',
  );
  const [index, setIndex] = useState(
    () =>
      previous?.index ??
      Math.max(0, area?.views.findIndex((v) => v.name === params.get('bookmark')) ?? 0),
  );
  const [mode, setMode] = useState<Mode>(() => {
    if (previous) return previous.mode;
    const linked = option(modes, params.get('mode'));
    const bookmark = area?.views[index];
    if ((linked === 'Walkthrough' || linked === 'Layout') && (!bookmark || !('anchor' in bookmark)))
      return 'Overview';
    return linked ?? 'Overview';
  });
  const [light, setLight] = useState<SiteLight>(
    () => previous?.light ?? option(siteLights, params.get('light')) ?? 'Day',
  );
  const [revision, setRevision] = useState(0);
  const [bounds, setBounds] = useState(true);
  const inputModality = useLabSelect();
  const active = useRef<FlightSession | null>(null);
  const [held] = useState(() => new Set<string>());
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || active.current?.visit?.focus)
        return;
      if (e.target instanceof HTMLElement && e.target.matches('select,input,textarea')) {
        e.stopPropagation();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyI') {
        e.preventDefault();
        if (e.repeat) return;
        if (hidden || e.code === 'KeyI') setHidden(!hidden);
        else if (terrain) setTerrain(false);
        else if (mode === 'Overview') onLeave();
        else {
          setCamera(null);
          setMode('Overview');
          setIndex(0);
        }
        return;
      }
      if (!active.current) return;
      // Maps, radio and boarding have no overlay in the ship view.
      if (e.code === 'KeyM' || e.code === 'KeyY' || e.code === 'KeyO') {
        e.stopPropagation();
        return;
      }
      if (mode === 'Flight') {
        if (e.code === 'KeyF') e.stopPropagation();
        return;
      }
      if (e.code === 'Tab') {
        e.stopPropagation();
        return;
      }
      if (
        !active.current.visit?.access.away &&
        !(e.code === 'KeyF' && active.current.scenario?.walkingStart)
      ) {
        e.stopPropagation();
        if (mode === 'Noclip') {
          held.add(e.code);
          if (e.code.startsWith('Arrow')) e.preventDefault();
        }
      }
    }
    function release(e: KeyboardEvent) {
      held.delete(e.code);
    }
    function clear() {
      held.clear();
    }
    document.addEventListener('keydown', down);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      clear();
      document.removeEventListener('keydown', down);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [held, hidden, mode, onLeave, setHidden, terrain]);

  const view = area?.views[index];
  useAssetLink(
    'architecture',
    terrain
      ? null
      : {
          category,
          asset: site.id,
          mode,
          scope: area?.id,
          highlight: panel && filter ? choice?.highlight : undefined,
          bookmark: view?.name,
          light: light === 'Day' ? undefined : light,
          visibility: visibility === 'In Context' ? undefined : visibility,
        },
  );
  const bookmarkKey = `site/${site.id}/${area?.id}/${view?.name}`;
  const cameraKey =
    camera && choice?.highlight ? `${bookmarkKey}/${choice.highlight}` : bookmarkKey;
  useEffect(() => {
    if (!pending.current) return;
    if (choice !== pending.current || !filter) pending.current = null;
    else if (inventory.data) {
      const first = inventory.data.find((p) => p.id === choice.ids[0]);
      if (first && index === 0 && mode === 'Overview') setCamera(locate(first));
      pending.current = null;
    }
  }, [choice, filter, inventory.data, index, mode]);
  if (!area) throw Error('Missing inspection area');
  if (!view) throw Error('Missing viewpoint');
  const piloting = mode === 'Flight';
  const walking = !piloting && 'anchor' in view;
  const walkArea =
    area.id === 'dock'
      ? areas.find((a) => a.id === 'hangar')
      : area.id === 'all' && site.category === 'Cities'
        ? (areas.find((a) => a.id === 'high-street') ?? areas.find((a) => a.id === 'port'))
        : area;
  const walkIndex = walkArea?.views.findIndex((v) => 'anchor' in v) ?? -1;
  function changeArea(id: string) {
    setCamera(null);
    apply(null);
    choose(null);
    setScope(id);
    setIndex(0);
    setMode('Overview');
    setVisibility('In Context');
    held.clear();
  }
  function jump(i: number) {
    setCamera(null);
    setIndex(i);
    if (mode !== 'Lighting' && mode !== 'Diagnostics')
      setMode(
        area?.views[i] && 'anchor' in area.views[i] ? 'Walkthrough' : i ? 'Noclip' : 'Overview',
      );
  }
  function inspect(next: Mode) {
    if (next === 'Overview' || next === 'Walkthrough' || next === 'Layout') setCamera(null);
    if (next === 'Overview') setIndex(0);
    if (next === 'Noclip' && walking) setIndex(0);
    if (next === 'Flight') {
      setCamera(null);
      setIndex(0);
      setPanel(false);
      apply(null);
    }
    if ((next === 'Layout' || next === 'Walkthrough') && walkArea && walkIndex >= 0) {
      if (walkArea.id !== area?.id) {
        apply(null);
        choose(null);
      }
      setScope(walkArea.id);
      if (!walking || walkArea.id !== area?.id) setIndex(walkIndex);
    }
    setMode(next);
  }
  const layout = mode === 'Layout';
  if (terrain && category === 'Cities')
    return (
      <TerrainInspection
        cities={options}
        site={site}
        hidden={hidden}
        hide={() => setHidden(true)}
        select={(id) => {
          if (site.id === id) return;
          select(id);
          changeArea('all');
        }}
        close={(architecture) => {
          if (architecture) setPanel(true);
          setTerrain(false);
        }}
      />
    );
  const liveFilter = panel && !piloting && !walking && !layout ? filter : null;
  const diagnostic = mode === 'Diagnostics';
  return (
    <>
      {!hidden && (
        <header className="py-2">
          <div className="grid items-end gap-[.9vw] text-[.9em] text-[#95c0b9] grid-cols-[1.7fr_1.35fr_.94fr_.82fr_auto]">
            <CatalogueToggle open={catalogue} toggle={() => setCatalogue(!catalogue)}>
              {site.name}
            </CatalogueToggle>
            <label>
              {piloting ? 'Departure' : 'Bookmark'}
              <select
                {...inputModality}
                className={field}
                aria-label={piloting ? 'Departure' : 'Bookmark'}
                disabled={piloting}
                value={index}
                onChange={(e) => jump(Number(e.target.value))}
              >
                {piloting ? (
                  <option value={0}>
                    {site.category === 'Space Stations'
                      ? (areas.find((a) => a.id === 'hangar')?.name ?? site.station.ports[0]?.name)
                      : 'Pad 01'}
                  </option>
                ) : (
                  area.views.map((v, i) => (
                    <option value={i} key={v.name}>
                      {v.name}
                    </option>
                  ))
                )}
              </select>
            </label>
            <label>
              Visibility
              <select
                {...inputModality}
                className={field}
                aria-label="Visibility"
                value={piloting || walking || layout ? 'In Context' : visibility}
                disabled={piloting || walking || layout || !!liveFilter}
                onChange={(e) => setVisibility(e.target.value as Visibility)}
              >
                {visibilityModes.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Lighting
              <select
                {...inputModality}
                className={field}
                disabled={layout}
                aria-label="Lighting"
                value={light}
                onChange={(e) => setLight(e.target.value as SiteLight)}
              >
                {siteLights.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={button}
              onClick={() => {
                resetCamera(cameraKey);
                setCamera(null);
                setRevision((r) => r + 1);
              }}
            >
              {piloting ? 'Reset ship' : 'Reset view'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-[1.05vw] pt-1.5 text-[.82em] tracking-wide">
            <span className={badges[area.status]} data-status={area.status}>
              ● {area.status}
            </span>
            <span>
              {areas.find((a) => a.id === area.parent && a.id !== 'all')?.name}
              {area.parent && area.parent !== 'all' ? ' / ' : ''}
              {area.name}
            </span>
            {walking && !layout && <span className="text-[#93b5b2]">Full context for walking</span>}
            <button
              type="button"
              className={`${button} !py-0.5`}
              aria-label="Architecture Breakdown"
              disabled={piloting}
              aria-expanded={panel}
              aria-pressed={panel}
              onClick={() => {
                if (panel) apply(null);
                setPanel(!panel);
              }}
            >
              Architecture Breakdown {panel ? '▴' : '▾'}
            </button>
            <button
              type="button"
              className={`${button} !py-0.5`}
              onClick={() => inspectLanding(site)}
            >
              Inspect landing spots ▸
            </button>
            {category === 'Cities' && (
              <button
                type="button"
                className={`${button} !py-0.5`}
                aria-label="Terrain & Foundations"
                disabled={piloting}
                onClick={() => {
                  if (!walking && !layout) setCamera(snapshot.current?.() ?? camera);
                  setTerrain(true);
                }}
              >
                Terrain &amp; Foundations ▸
              </button>
            )}
            {liveFilter && (
              <button
                type="button"
                className="max-w-[13vw] truncate text-[#ffc879] cursor-pointer"
                title={liveFilter.name}
                onClick={() => apply(null)}
              >
                {liveFilter.action} · Restore
              </button>
            )}
            <span className="ml-auto text-[#78efad]">● Authored · designed</span>
            <span className="text-[#ffc053]">● Hybrid · mixed</span>
            <span className="text-[#bbc5ca]">● Procedural · generated</span>
          </div>
        </header>
      )}
      <div className="flex min-h-0 flex-1">
        {!hidden && catalogue && (
          <LabCatalogue>
            <CatalogueList
              label={category === 'Cities' ? 'City' : 'Station'}
              pictures
              entries={options}
              memory={searches}
              search={category === 'Cities' ? 'Search cities' : 'Search stations'}
              value={site.id}
              select={(id) => {
                select(id);
                changeArea('all');
              }}
            />
            <CatalogueList
              key={site.id}
              label="District / Facility"
              entries={areas.map((a) => ({
                id: a.id,
                usage: siteKey(site.id, a.id),
                name: a.name,
                indent:
                  a.parent === 'hangar' || a.parent === 'hall'
                    ? 2
                    : a.parent && a.parent !== 'all'
                      ? 1
                      : 0,
                marker: (
                  <span className={badges[a.status]} title={a.status}>
                    ●<span className="sr-only">{a.status}</span>
                  </span>
                ),
              }))}
              value={area.id}
              select={changeArea}
            />
          </LabCatalogue>
        )}
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {layout && area.street ? (
            <StreetLayout
              label={area.name}
              street={area.street}
              views={area.views}
              view={view}
              jump={jump}
            />
          ) : layout ? (
            <SiteLayout
              key={site.id + area.id + revision}
              site={{ ...site, views: area.views }}
              view={view}
              jump={jump}
            />
          ) : (
            <SceneErrorBoundary
              key={[
                site.id,
                piloting ? 'ship' : walking ? view.name : (view.eventTime ?? 'orbit'),
                light,
                revision,
              ].join('/')}
            >
              <SiteScene
                cameraKey={cameraKey}
                speeds={speeds}
                site={site}
                areas={areas}
                area={area}
                filter={liveFilter}
                snapshot={snapshot}
                visibility={piloting || walking ? 'In Context' : visibility}
                view={camera ?? view}
                light={light}
                mode={mode}
                hidden={hidden}
                active={active}
                held={held}
                bounds={bounds}
              />
            </SceneErrorBoundary>
          )}
        </div>
        {panel && !hidden && (
          <ArchitectureBreakdown
            key={site.id + area.id}
            site={site}
            area={area}
            areas={areas}
            inventory={inventory}
            metric={metric}
            setMetric={setMetric}
            choice={choice}
            choose={choose}
            filter={filter}
            apply={apply}
            safe={!walking && !layout}
            locate={(item) => {
              setIndex(0);
              setMode('Overview');
              resetCamera(`site/${site.id}/${area.id}/${area.views[0]?.name}`);
              setCamera(locate(item));
              apply({ action: 'Isolate', ids: new Set([item.id]), name: item.family });
            }}
            inspectKit={(target) => {
              if (inventory.data)
                inspectKit(target, {
                  category,
                  scope,
                  index,
                  mode,
                  light,
                  visibility,
                  metric,
                  choice,
                  filter,
                  camera: snapshot.current?.() ?? camera,
                  data: inventory.data,
                });
            }}
          />
        )}
      </div>
      {!hidden && (
        <footer className="flex flex-wrap items-center gap-[.3vw] py-2">
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              className={button}
              disabled={(m === 'Walkthrough' || m === 'Layout') && walkIndex < 0}
              aria-pressed={mode === m}
              onClick={() => inspect(m)}
            >
              {m === 'Walkthrough' ? 'Explore on foot' : m}
            </button>
          ))}
          {mode === 'Noclip' && speedSelector}
          {diagnostic && (
            <button
              type="button"
              className={`ml-auto ${button}`}
              aria-pressed={bounds}
              onClick={() => setBounds(!bounds)}
            >
              Collision
            </button>
          )}
          {!layout && (
            <button
              type="button"
              className={(diagnostic ? '' : 'ml-auto ') + button}
              onClick={() => setHidden(true)}
            >
              I · Hide
            </button>
          )}
        </footer>
      )}
    </>
  );
}

export function SiteScene({
  cameraKey,
  landing,
  speeds,
  filter,
  snapshot,
  site,
  areas,
  area,
  visibility,
  view,
  light,
  mode,
  hidden,
  active,
  held,
  bounds,
}: {
  cameraKey: string;
  landing?: LandingDisplay;
  speeds: NoclipSpeeds;
  filter: Filter | null;
  snapshot: React.RefObject<(() => Viewpoint) | null>;
  site: Site;
  areas: Scope[];
  area?: Scope;
  visibility: Visibility;
  view: Viewpoint;
  light: SiteLight;
  mode: Mode;
  hidden: boolean;
  active: React.RefObject<FlightSession | null>;
  held: Set<string>;
  bounds: boolean;
}) {
  const detail = useMemo(() => {
    if (site.id !== 'rime' || !filter || filter.action === 'Hide') return null;
    const ids = [...filter.ids];
    if (ids.length > 1 && !ids.every((i) => i.split('/')[0] === ids[0]?.split('/')[0])) return null;
    const file = ids[0]?.split('/')[0];
    if (file === 'rimeRelay') return 'relay';
    if (file === 'rimeRooms' || file === 'rimeVertical' || file === 'rimeHall') return 'interior';
    return 'exterior';
  }, [filter, site]);
  const viewport = useRef<HTMLDivElement>(null);

  const markers = useRef<NavigationMarkerView>(null);
  const guidance = useRef<CollisionGuidanceView>(null);
  const [study] = useState(createFlightLighting);
  useEffect(() => {
    if (mode !== 'Lighting') {
      study.uLightView.value = 0;
      study.fixedExposure.value = false;
      study.bypassShadows.value = false;
      study.bypassFixtures.value = false;
    }
  }, [study, mode]);
  const [session, setSession] = useState<FlightSession>();
  const [error, setError] = useState('');
  const piloting = mode === 'Flight';
  const walking = !piloting && 'anchor' in view;
  const [scenario] = useState(
    () => landing?.run.scenario ?? siteScenario(site, piloting ? 'Flight' : view, light),
  );
  const run = landing?.run;
  const [coveredBody, revealSurface] = useState<string>();
  const body = site.station.parentId;
  const [inspection] = useState(() =>
    site.category === 'Cities' && body && !piloting && !walking
      ? new SurfaceInspection(body)
      : null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV || !viewport.current) return;
    const realm = run?.realm ?? resolveRealm('structure-lab', true);
    if (!realm || realm.metadata.multiplayer) throw Error('Unavailable inspection realm');
    // Let Strict Mode / Suspense discard trial mounts before allocating a live
    // session. Swapping sessions underneath an existing canvas strands terrain jobs.
    let release: (() => void) | undefined;
    const start = requestAnimationFrame(() => {
      if (!viewport.current) return;
      try {
        const current = prepareFlightSession(realm, scenario, scenario.systemId);
        // A retained cockpit preference hides the parked hull under the inspection camera.
        if (!scenario.structureFlight) useFlightStore.setState({ cameraMode: 'chase' });
        const detach = current.attach(viewport.current);
        release = detach;
        if (run) {
          const { player, stations } = current.combat.simulation;
          const { station, port } = run;
          const failure =
            run.mode === 'Approach' ? stations?.request(player.id, station.id, port.id) : null;
          const lease = stations?.leases.get(player.id);
          if (failure || lease?.stationId !== station.id || lease.portId !== port.id) {
            throw Error(failure || 'The selected spot could not be reserved.');
          }
        }
        // Nearest-body selection runs before the first camera frame.
        inspection?.position.copy(current.viewerPosition);
        inspection?.focus.copy(current.viewerPosition);
        const remove = exposeLaboratoryStatus(current, inspection);
        active.current = current;
        setSession(current);
        release = () => {
          if (active.current === current) active.current = null;
          remove?.();
          detach();
        };
      } catch (reason) {
        release?.();
        release = undefined;
        setError(reason instanceof Error ? reason.message : 'Could not start inspection.');
      }
    });
    return () => {
      cancelAnimationFrame(start);
      held.clear();
      release?.();
    };
  }, [scenario, active, held, inspection, run]);
  const diagnostics = mode === 'Diagnostics';
  return (
    <div
      ref={viewport}
      tabIndex={-1}
      data-site={site.id}
      data-view={piloting ? scenario.name : view.name}
      className="absolute inset-0 isolate bg-black outline-none"
      onPointerDown={(e) => {
        if (e.target instanceof HTMLCanvasElement) e.currentTarget.focus();
      }}
    >
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        session && (
          <SurfaceInspectionContext.Provider value={inspection}>
            <SurfaceReadyContext.Provider
              value={site.category === 'Cities' && !coveredBody ? revealSurface : null}
            >
              <InspectionDetail.Provider value={detail}>
                <SpaceScene
                  study={study}
                  session={session}
                  markersRef={markers}
                  guidanceRef={guidance}
                  onReady={session.markReady}
                  onContextLost={() => {
                    session.rendererFailed();
                    setError('Graphics context lost. Reset to reload.');
                  }}
                >
                  {area && (!!filter || visibility !== 'In Context') && (
                    <SiteVisibility
                      filter={filter}
                      areas={areas}
                      area={area}
                      station={site.station.id}
                      visibility={visibility}
                    />
                  )}
                  {!piloting && (
                    <SiteCamera
                      cameraKey={cameraKey}
                      speeds={speeds}
                      snapshot={snapshot}
                      portFrame={!!landing}
                      boxes={area?.boxes ?? []}
                      session={session}
                      view={view}
                      held={held}
                      noclip={mode === 'Noclip'}
                      lighting={mode === 'Lighting'}
                      diagnostics={diagnostics && bounds}
                    />
                  )}
                  {landing && <LandingOverlay display={landing} session={session} />}
                </SpaceScene>
              </InspectionDetail.Provider>
            </SurfaceReadyContext.Provider>
            {site.category === 'Cities' && coveredBody !== body && (
              <div
                role="status"
                className="absolute inset-0 z-10 grid place-items-center bg-[#06141a] text-[#9dd5c4]"
              >
                Loading planetary terrain…
              </div>
            )}
            {landing && piloting && <LandingPilot session={session} hidden={hidden} />}
            {walking && <Pilot session={session} hidden={hidden} />}
            {!landing && !hidden && piloting && <ShipInstruments session={session} />}
            {!hidden && !piloting && (
              <>
                {area && (diagnostics || mode === 'Lighting') ? (
                  <Readout
                    study={study}
                    view={view.name}
                    area={area}
                    session={session}
                    diagnostics={diagnostics}
                    light={light}
                  />
                ) : null}
                <p className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/75 px-3 py-1 text-[.85em] tracking-wide">
                  {walking
                    ? 'WASD Walk · Shift Run · Arrows Look · E Interact · C Recenter'
                    : mode === 'Noclip'
                      ? `WASD Move · R / V Height · Shift ${speeds.fast} m/s · Arrows Look · Drag Orbit`
                      : 'Drag Orbit · Right drag Pan · Scroll Zoom'}{' '}
                  · I Hide
                </p>
              </>
            )}
          </SurfaceInspectionContext.Provider>
        )
      )}
    </div>
  );
}
function LandingPilot({ session, hidden }: { session: FlightSession; hidden: boolean }) {
  useFlightStore((s) => s.telemetry);
  if (session.visit?.access.away || session.controller.surface.phase === 'landed')
    return <Pilot session={session} hidden={hidden} />;
  return hidden ? null : <ShipInstruments session={session} />;
}
function Pilot({ session, hidden }: { session: FlightSession; hidden: boolean }) {
  // Match FlightHud's telemetry subscription for the production prompts.
  useFlightStore((s) => s.telemetry);
  const ready = useFlightStore((s) => s.rendererReady);
  return ready && (!hidden || session.visit?.focus) ? <BoardingHud session={session} /> : null;
}
function Readout({
  study,
  view,
  area,
  session,
  diagnostics,
  light,
}: {
  session: FlightSession;
  diagnostics: boolean;
  study: FlightLighting;
  view: string;
  area: Scope;
  light: SiteLight;
}) {
  const stats = useRenderStatsStore();
  const preset = useSceneStore((s) => s.celestialQuality);
  const visit = session.visit;
  const deck = visit?.station;
  const station = session.renderWorld.definition.stations?.find((s) => s.id === deck?.port.station);
  const inspection = useContext(SurfaceInspectionContext);
  const sky = inspection?.sky ?? session.viewerSky;
  const walker = visit?.access.walker;
  const transit = area.line && transitPose(area.line, session.renderWorld.time);
  return (
    <aside
      aria-label="Inspection readout"
      className={`pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 border-l-2 border-[#ffc053] bg-[#04121a]/90 p-3 text-[.86em] ${diagnostics ? 'leading-6' : 'leading-5'}`}
    >
      <h2 className="tracking-widest text-[#ffc053] uppercase">
        {diagnostics ? 'Diagnostics' : `${light} lighting`}
      </h2>
      {diagnostics ? (
        <>
          <p>
            {stats.fps.toFixed(1)} fps · {stats.frameMs.toFixed(1)} ms · {stats.drawCalls} draws
          </p>
          <p>{stats.triangles.toLocaleString()} triangles</p>
          <p>
            {stats.geometries} geometries · {stats.textures} textures
          </p>
          {station?.surfaceAnchor ? (
            <p>
              {stats.cityBlocks} city blocks · {stats.patches} patches
            </p>
          ) : (
            <p>
              {area.name} · {Math.floor(session.renderWorld.time)} s
            </p>
          )}
          {area.id === 'traffic' && <p>Moving craft excluded from architecture totals</p>}
          {inspection && <p>Camera {inspection.altitude.toFixed(0)} m above surface</p>}
          <p>{stats.workerFailures} worker errors</p>
          <p>
            {area.boxes.length} flight bounds · {station?.ports.length} berths
          </p>
          {transit ? (
            <p>
              {transit.stop === null
                ? 'In transit'
                : transit.stop
                  ? 'North platform'
                  : 'South platform'}{' '}
              · {Math.ceil(transit.seconds)} s · doors {Math.round(transit.open * 100)}%
            </p>
          ) : area.id === 'gardens' ? (
            <p>
              North Gardens ·{' '}
              {area.street?.plan.solids.filter((b) => b.id.startsWith('gardens/')).length} obstacles
            </p>
          ) : area.street ? (
            <p>
              {area.street.plan.venues.length} venues · {area.street.plan.decks.length} street
              supports
            </p>
          ) : area.district ? (
            <p>
              {new Set(area.boxes.map((b) => b.buildingId)).size} buildings · {area.name}
            </p>
          ) : (
            <p>
              {deck?.obstacles.length} obstacles · {deck?.floor.length} supports
            </p>
          )}
          <p>
            {visit?.entries.length} walking routes · {deck?.pad}
          </p>
          {walker && (
            <p>
              {walker.grounded ? 'Supported' : 'Airborne'} · {walker.pose.position.y.toFixed(2)} m
            </p>
          )}
        </>
      ) : (
        <>
          <p>World time {Math.floor(session.renderWorld.time)} s</p>
          {station?.surfaceAnchor && sky ? (
            <p>
              Sun {sky.solarElevation?.toFixed(1)}° · {sky.weather?.kind}
            </p>
          ) : (
            <p>Orbital light study</p>
          )}
          <p>
            {(deck?.wing?.emergency() ?? session.scenario?.reserveLights)
              ? 'Reserve lighting'
              : 'Normal supply'}
          </p>
          <p>
            {view} · {preset}
          </p>
          <p>
            Incident {study.uStarIntensity.value.toFixed(3)} ·{' '}
            {Math.round(100 * study.uStarVisibility.value)}% visible
          </p>
          <label className="pointer-events-auto block">
            Light contribution
            <select
              className={field}
              aria-label="Light contribution"
              defaultValue={study.uLightView.value}
              onChange={(event) => {
                study.uLightView.value = Number(event.currentTarget.value);
              }}
            >
              {lightViews.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="pointer-events-auto flex items-center gap-2">
            <input
              type="checkbox"
              defaultChecked={study.fixedExposure.value}
              onChange={(event) => {
                study.fixedExposure.value = event.currentTarget.checked;
              }}
            />
            Lock exposure at 1×
          </label>
          <label className="pointer-events-auto flex items-center gap-2">
            <input
              type="checkbox"
              defaultChecked={!study.bypassShadows.value}
              onChange={(event) => {
                study.bypassShadows.value = !event.currentTarget.checked;
              }}
            />
            Local shadows
          </label>
          <label className="pointer-events-auto flex items-center gap-2">
            <input
              type="checkbox"
              defaultChecked={!study.bypassFixtures.value}
              onChange={(event) => {
                study.bypassFixtures.value = !event.currentTarget.checked;
              }}
            />
            Fixture spill
          </label>
          <p>
            Exposure {renderDiagnostics.exposure.toFixed(2)}× ·{' '}
            {Math.round(renderDiagnostics.shelter * 100)}% shelter ·{' '}
            {Math.round(renderDiagnostics.cloudShade * 100)}% cloud shade
          </p>
          <p>
            Fixtures {renderDiagnostics.fixtures.active}/{renderDiagnostics.fixtures.limit} ·{' '}
            {renderDiagnostics.fixtures.safety} safety
          </p>
          <p>
            Star map {renderDiagnostics.starShadow.size} px · {renderDiagnostics.starShadow.reason}{' '}
            · {renderDiagnostics.starShadow.draws} draws
          </p>
          <p>
            Channels apply to shaded surfaces. Scroll out to 110 km to inspect distance changes.
          </p>
        </>
      )}
    </aside>
  );
}
