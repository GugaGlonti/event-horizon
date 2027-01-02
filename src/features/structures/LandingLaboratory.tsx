import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import {
  fleetGroups,
  portFits,
  SHIP_MODELS,
  type ShipModelId,
  STARTER_MODEL,
} from '@/engine/fleet/definitions';
import { blankStation, type LandingMode, landingRun, placeSpot } from '@/engine/realms/landingLab';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import {
  type Site,
  type SiteLight,
  siteLights,
  sites,
  type Viewpoint,
  view,
} from '@/engine/realms/structureSites';
import { portVariant } from '@/engine/stations/portModules';
import type { LandingGuide, LandingSpot } from '@/engine/stations/stationTypes';
import type { Position3 } from '@/engine/world/worldTypes';
import {
  indexIn,
  LibraryContext,
  option,
  useAssetLink,
  useAssetParams,
} from '@/features/assets/assetLinks';
import { resetCamera } from '@/features/assets/inspectionCamera';
import { UsageButton, useUsage } from '@/features/assets/UsagePanel';
import type { FlightSession } from '@/features/flight/FlightSession';
import { guidanceParts } from '@/features/stations/landingPaint';
import { SiteScene } from './DestinationLaboratory';
import { CatalogueList, CatalogueToggle, LabCatalogue } from './LabCatalogue';
import { inbound } from './LandingOverlay';
import { kits } from './registry';
import { kitKey } from './structureUsage';
import { useLabSelect } from './useLabSelect';
import type { NoclipSpeeds } from './useNoclipSpeed';

const guideVariant = kits.find((k) => k.id === '08')?.variants.indexOf(portVariant);
const control =
  'cursor-pointer px-3 py-1.5 border border-[#426565] text-[#c8eee5] uppercase tracking-wide hover:bg-[#19353b] focus-visible:outline-2 focus-visible:outline-focus aria-pressed:bg-[#382410] aria-pressed:text-[#ffc053] aria-pressed:border-[#ffc053]';
const field =
  'w-full block bg-[#0b212a] border-b border-[#598880] text-[#ffedcc] px-2 py-1.5 focus-visible:outline-2 focus-visible:outline-focus';
const title = 'uppercase text-[#9dc9c1] tracking-[.14em] text-[.89em]';
const section = 'space-y-2 border-t border-[#29484b] py-3';
const landingModes = ['Inspect', 'Boarding', 'Approach'] as const;
const models = Object.keys(SHIP_MODELS) as ShipModelId[];
const number = (n: number) => String(Number(n.toFixed(2)));
const triple = (v: Position3) => v.map(number).join('  ·  ');
const heading = (p: LandingSpot) =>
  (Math.atan2(p.orientation[1], p.orientation[3]) * 360) / Math.PI;
const defaultLayers = { clearance: false, path: false, support: false };
const layers = [
  ['clearance', 'Clearance', '#ffbb52'],
  ['path', 'Approach path', '#79d6ff'],
  ['support', 'Walkable surfaces', '#55ffba'],
] as const;
const parts = [
  ['marks', 'Marks'],
  ['signal', 'Signal'],
  ['approach', 'Lights'],
  ['number', 'Number'],
] as const;

function Placement({ port, apply }: { port: LandingSpot; apply: (port: LandingSpot) => void }) {
  const [error, setError] = useState('');
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const read = (key: string) => Number(data.get(key));
        const xyz = (prefix: string): Position3 => [
          read(`${prefix}X`),
          read(`${prefix}Y`),
          read(`${prefix}Z`),
        ];
        try {
          apply(placeSpot(port, xyz('Position'), read('Yaw'), xyz('Approach')));
          setError('');
        } catch (e) {
          setError(String(e));
        }
      }}
    >
      {(['Position', 'Approach'] as const).map((label) => (
        <fieldset key={label}>
          <legend>{label} · X Y Z (m)</legend>
          <div className="grid grid-cols-3 gap-1">
            {['X', 'Y', 'Z'].map((axis, i) => (
              <input
                key={axis}
                aria-label={`${label} ${axis}`}
                name={label + axis}
                type="number"
                step="any"
                required
                className={`${field} min-w-0 px-1!`}
                defaultValue={(label === 'Position' ? port.position : port.approach)[i]}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <label className="block">
        Yaw (°)
        <input
          className={field}
          type="number"
          step="any"
          min="-360"
          max="360"
          name="Yaw"
          required
          defaultValue={heading(port)}
        />
      </label>
      <p className="text-[#9db3b5]">
        Only the spot moves. Walking stays within the footprint away from an entrance.
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={control}>
        Apply placement
      </button>
    </form>
  );
}

type Props = {
  host: string;
  setHost: (id: string) => void;
  openSite: (site: Site) => void;
  hidden: boolean;
  setHidden: (value: boolean) => void;
  onLeave: () => void;
  speeds: NoclipSpeeds;
};
export default function LandingLaboratory(props: Props) {
  const params = useAssetParams('architecture', 'Landing Spots');
  const {
    results: {
      structures: { hosts },
    },
  } = useUsage();
  const host = hosts.find((s) => s.id === props.host) ?? hosts[0];
  if (!host) throw Error('Missing landing site');
  const { site } = host;
  const [model, setModel] = useState<ShipModelId>(
    () => option(models, params.get('hull')) ?? STARTER_MODEL,
  );
  const [spot, setSpot] = useState(() =>
    params.get('asset') === site.id ? params.get('port') : null,
  );
  const port = (host.spots.find((p) => p.id === spot) ?? host.spots[0])?.port;
  if (!port) throw Error('Missing landing spot');
  return (
    <Workbench
      {...props}
      key={`${site.id}/${port.id}`}
      site={site}
      spots={host.spots}
      original={port}
      model={model}
      setModel={setModel}
      setSpot={setSpot}
    />
  );
}

function Workbench({
  site,
  spots,
  original,
  model,
  setModel,
  setSpot,
  setHost,
  openSite,
  onLeave,
  speeds,
  hidden,
  setHidden,
}: Props & {
  site: Site;
  spots: readonly { id: string; name: string; usage?: string; aliases?: string[] }[];
  original: LandingSpot;
  model: ShipModelId;
  setModel: (id: ShipModelId) => void;
  setSpot: (id: string) => void;
}) {
  const params = useAssetParams('architecture', 'Landing Spots');
  const [linked] = useState(
    () => params.get('asset') === site.id && params.get('port') === original.id,
  );
  const {
    results: {
      structures: { hosts },
    },
    searches,
  } = useUsage();
  const [port, setPort] = useState(original);
  const [catalogue, setCatalogue] = useState(true);
  const [mode, setMode] = useState<LandingMode>(
    () => (linked && option(landingModes, params.get('mode'))) || 'Inspect',
  );
  const [editing, setEditing] = useState(false);
  const [light, setLight] = useState<SiteLight>(
    () => (linked && option(siteLights, params.get('light'))) || 'Day',
  );
  const [layersOn, setLayers] = useState(defaultLayers);
  const [revision, restart] = useState(0);
  const active = useRef<FlightSession | null>(null);
  const inputModality = useLabSelect();
  const snapshot = useRef<(() => Viewpoint) | null>(null);
  const [held] = useState(() => new Set<string>());
  const selected = site.station.ports.indexOf(original);
  const [defaults] = useState<LandingGuide>(
    () => site.station.guidance?.find((g) => g.portId === original.id) ?? { portId: original.id },
  );
  // A station may number its bays independently of the stable lease IDs.
  const padNumber = defaults.number ?? Number(original.name.match(/\d+$/)?.[0] ?? selected + 1);
  const [guide, setGuide] = useState(defaults);
  const library = useContext(LibraryContext);
  const dirty = editing || port !== original || guide !== defaults;
  useLayoutEffect(() => {
    if (!library) return;
    library.spotDirty.current = dirty;
    return () => {
      library.spotDirty.current = false;
    };
  }, [library, dirty]);
  const switchSpot = () =>
    !dirty || window.confirm('Discard local spot edits and change location?');
  const studio = site.station === blankStation;
  const inspect = mode === 'Inspect';
  const ship = SHIP_MODELS[model];
  const bounds = port.clearance;
  const fits = portFits(model, port.clearance);
  const prepared = useMemo(() => {
    const lab = resolveRealm('structure-lab', true);
    if (!lab) throw Error('Lab unavailable');
    try {
      const run = landingRun(lab, site, port, model, mode, light);
      const system = run.realm.systems.find((s) => s.id === site.system.id);
      return { run, connected: !!walkingBerth(run.station.id, port.id, system)?.site.entrance };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [site, port, model, mode, light]);
  const views = useMemo(() => {
    const a = inbound(port);
    return [
      view('Orbit', [9, 6.6, 11], [0, -0.35, 0], 39),
      view('Top', [0, Math.max(bounds[0], bounds[2]) * 1.5, 0.001], [0, 0, 0], 44),
      view('Side', [19, 1.3, 0], [0, 0, 0], 36),
      view(
        'Lane',
        [a.x + 0.33 * a.length(), a.y + Math.max(14, 0.35 * a.length()), a.z + 0.4 * a.length()],
        [a.x * 0.5, a.y * 0.5, a.z * 0.5],
        49,
      ),
    ] as const;
  }, [port, bounds]);
  const [camera, setCamera] = useState(() => (linked ? indexIn(views, params.get('bookmark')) : 0));
  const cameraKey = `pad/${site.id}/${original.id}/${camera}`;
  useAssetLink('architecture', {
    category: 'Landing Spots',
    asset: site.id,
    port: original.id,
    mode,
    hull: model,
    light: light === 'Day' ? undefined : light,
    bookmark: camera,
  });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || active.current?.visit?.focus)
        return;
      if (e.target instanceof HTMLElement && e.target.matches('input,select,textarea')) {
        e.stopPropagation();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyI') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (hidden || e.code === 'KeyI') setHidden(!hidden);
        else if (editing) setEditing(false);
        else if (!inspect) setMode('Inspect');
        else onLeave();
        return;
      }
      if (inspect || ['KeyM', 'KeyY', 'KeyO'].includes(e.code)) e.stopPropagation();
    }
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [inspect, hidden, setHidden, onLeave, editing]);
  function reset() {
    resetCamera(cameraKey);
    resetCamera(`pad/${site.id}/${original.id}/0`);
    setPort(original);
    setEditing(false);
    setGuide(defaults);
    setLayers(defaultLayers);
    setCamera(0);
    setMode('Inspect');
    restart((n) => n + 1);
  }
  const run = prepared.run;
  return (
    <>
      {!hidden && (
        <header className="grid grid-cols-[2.4fr_1.3fr_.75fr_auto] items-end gap-3 py-2 text-[.93em]">
          <CatalogueToggle open={catalogue} toggle={() => setCatalogue(!catalogue)}>
            {`${site.name} · ${port.name}`}
          </CatalogueToggle>
          <label>
            Hull
            <select
              {...inputModality}
              aria-label="Hull"
              className={field}
              value={model}
              onChange={(e) => {
                setModel(e.target.value as ShipModelId);
                setMode('Inspect');
              }}
            >
              {fleetGroups.map(({ label, models }) => (
                <optgroup key={label} label={label}>
                  {models.map((id) => (
                    <option key={id} value={id}>
                      {SHIP_MODELS[id].name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            Lighting
            <select
              {...inputModality}
              aria-label="Lighting"
              className={field}
              value={light}
              onChange={(e) => setLight(e.target.value as SiteLight)}
            >
              {siteLights.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <button className={control} type="button" onClick={reset}>
            Reset spot
          </button>
        </header>
      )}
      <div className="flex flex-1 min-h-0 gap-4">
        {!hidden && catalogue && (
          <LabCatalogue>
            <CatalogueList
              label="Environment"
              search="Search environments"
              pictures
              entries={hosts}
              memory={searches}
              value={site.id}
              select={(id) => {
                if (!switchSpot()) return;
                setSpot('');
                setHost(id);
              }}
            />
            <CatalogueList
              label="Landing spot"
              entries={spots}
              value={port.id}
              select={(id) => {
                if (switchSpot()) setSpot(id);
              }}
            />
          </LabCatalogue>
        )}
        <div className="relative flex-1 min-w-0 overflow-hidden bg-[#081a20]">
          {run ? (
            <SceneErrorBoundary key={[model, mode, revision, light].join('/')}>
              <SiteScene
                cameraKey={cameraKey}
                landing={{ run, guide, ...layersOn }}
                site={site}
                speeds={speeds}
                areas={[]}
                visibility="In Context"
                filter={null}
                snapshot={snapshot}
                view={views[camera] ?? views[0]}
                mode={inspect ? 'Overview' : 'Flight'}
                hidden={hidden}
                active={active}
                held={held}
                light={light}
                bounds={false}
              />
            </SceneErrorBoundary>
          ) : (
            <p className="p-6 text-instrument" role="alert">
              {prepared.error}
            </p>
          )}
          {!hidden && inspect && (
            <div className="absolute left-3 top-3 flex bg-[#06141c]/90 text-[.9em]">
              {views.map((v, i) => (
                <button
                  type="button"
                  key={v.name}
                  className={control}
                  aria-pressed={i === camera}
                  onClick={() => setCamera(i)}
                >
                  {v.name}
                </button>
              ))}
            </div>
          )}
        </div>
        {!hidden && inspect && (
          <aside
            aria-label="Spot inspection"
            className="w-[clamp(225px,23vw,370px)] overflow-y-auto pr-2 text-[.94em]"
          >
            <div className="flex items-center justify-between pt-2">
              <h2 className={title}>Hull clearance</h2>
              <span className={fits ? 'text-[#79efab]' : 'text-instrument'}>
                {fits ? '● FITS' : '× TOO LARGE'}
              </span>
            </div>
            <table className="w-full my-2 text-right tabular-nums">
              <thead className="text-[#90aea9]">
                <tr>
                  <th className="text-left font-normal">Metres</th>
                  {['W', 'H', 'L'].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Hull', ship.dimensions],
                    ['Spot', bounds],
                  ] as const
                ).map(([label, dims]) => (
                  <tr key={label}>
                    <th className="text-left font-normal">{label}</th>
                    {dims.map((n, i) => (
                      <td key={['W', 'H', 'L'][i]}>{number(n)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className={section}>
              <h3 className={title}>Overlays</h3>
              {layers.map(([k, label, color]) => (
                <label key={k} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[#ffc053]"
                    checked={layersOn[k]}
                    onChange={() => setLayers({ ...layersOn, [k]: !layersOn[k] })}
                  />
                  {label}
                  <span className="ml-auto w-5 border-t-2" style={{ borderColor: color }} />
                </label>
              ))}
            </div>
            <div className={section}>
              <h3 className={title}>Kit 08 · Optional guidance</h3>
              <div className="grid grid-cols-2 gap-2">
                {parts.map(([k, label]) => (
                  <div key={k} className="flex items-center justify-between gap-1">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        className="accent-[#ffc053]"
                        type="checkbox"
                        checked={!!guide[k]}
                        onChange={() =>
                          setGuide({
                            ...guide,
                            [k]: k === 'number' ? (guide.number ? 0 : padNumber) : !guide[k],
                          })
                        }
                      />
                      {label}
                    </label>
                    <UsageButton item={kitKey('08', guideVariant, guidanceParts[k])} compact />
                  </div>
                ))}
              </div>
            </div>
            <div className={section}>
              <div className="flex items-center justify-between">
                <h3 className={title}>Station frame</h3>
                <button
                  type="button"
                  className={`${control} py-0!`}
                  onClick={() => setEditing(!editing)}
                >
                  {editing ? 'Cancel' : 'Edit'}
                </button>
              </div>
              {editing ? (
                <Placement
                  port={port}
                  apply={(next) => {
                    setPort(next);
                    setEditing(false);
                    restart((n) => n + 1);
                  }}
                />
              ) : (
                <div className="space-y-1 tabular-nums">
                  <p>XYZ · {triple(port.position)} m</p>
                  <p>Yaw · {number(heading(port))}°</p>
                  <p>Approach · {triple(port.approach)} m</p>
                  <p className="text-[#94bbb7]">
                    {prepared.connected ? 'Station walkways connected' : 'Footprint only'}
                    {port !== original ? ' · Draft' : ''}
                  </p>
                </div>
              )}
            </div>
            {sites.includes(site) && (
              <button type="button" className={control} onClick={() => openSite(site)}>
                Open {site.category === 'Cities' ? 'city' : 'station'} ↗
              </button>
            )}
          </aside>
        )}
      </div>
      {!hidden && (
        <footer className="flex items-center gap-2 py-2 text-[.94em]">
          {landingModes.map((m) => (
            <button
              type="button"
              key={m}
              disabled={!run && m !== 'Inspect'}
              className={control}
              aria-pressed={mode === m}
              onClick={(event) => {
                if (m !== 'Inspect') event.currentTarget.blur();
                setEditing(false);
                setMode(m);
                restart((n) => n + 1);
              }}
            >
              {m === 'Inspect' ? m : m === 'Boarding' ? 'Test boarding' : 'Test landing'}
            </button>
          ))}
          <span className="ml-auto text-[#97bab7]">
            {inspect
              ? studio
                ? '1 m grid · Lab only'
                : 'Lab only · Changes reset on spot switch'
              : 'F Exit / Board · WASD Walk · Tab Take off · Esc Inspect'}
          </span>
          <button type="button" className={control} onClick={() => setHidden(true)}>
            I · Hide
          </button>
        </footer>
      )}
    </>
  );
}
