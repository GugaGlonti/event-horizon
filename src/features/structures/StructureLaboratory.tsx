import { useThree } from '@react-three/fiber';
import {
  Fragment,
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { destination, instance } from '@/engine/stations/destination';
import { plan as elevatorPlan, optionsFor } from '@/engine/stations/kits/elevators';
import {
  bayCenters,
  galleryPlan,
  galleryWalls,
  maxBays,
  type Wall,
} from '@/engine/stations/passengerGallery';
import { portVariant } from '@/engine/stations/portModules';
import { place } from '@/engine/stations/structureFrame';
import { type Assembly, joinKits } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';
import { indexIn, option, useAssetLink, useAssetParams } from '@/features/assets/assetLinks';
import { InspectionKey, resetCamera } from '@/features/assets/inspectionCamera';
import { UsageButton } from '@/features/assets/UsagePanel';
import { interiorKits, propKits } from '@/features/assets/usage';
import { LabSelector, panelInput, TestRealmPanel } from '@/features/realms/TestRealmPanel';
import { assemblies } from './assemblies';
import { catalogue, type Thumbnails } from './catalogue';
import type { InspectionReturn } from './DestinationLaboratory';
import { ElevatorControls } from './ElevatorControls';
import { type Lighting, lights, type Part, paintShop, type Style, styles } from './fabrication';
import { Gallery, NoclipCamera } from './Gallery';
import { GalleryWalk } from './GalleryWalk';
import { galleryFinish, rigLights, studio } from './galleryLighting';
import { Inspection } from './Inspection';
import { buildKitModels } from './kitAssembly';
import type { KitSpec } from './kitSpec';
import { CatalogueList, CatalogueToggle, LabCatalogue } from './LabCatalogue';
import { LabReadout } from './LabReadout';
import { type Category, LabTabs, tabs } from './LabTabs';
import { Outlook } from './Outlook';
import type { Models } from './passengerParts';
import { plateFinish } from './plateFinish';
import { variantParts } from './portVariants';
import { kits, passenger } from './registry';
import { assemblyKey, kitKey, type UsageTarget } from './structureUsage';
import { type NoclipSpeeds, useNoclipSpeed } from './useNoclipSpeed';

const LandingLaboratory = lazy(() => import('./LandingLaboratory'));
const DestinationLaboratory = lazy(() => import('./DestinationLaboratory'));

// Filtered views of the same kit variants and parts. Only the selected plan builds a scene.
const interiors = kits
  .filter((k) => interiorKits.includes(k.id))
  .flatMap((k) =>
    k.variants.map((name, variant) => ({
      id: kitKey(k.id, variant),
      usage: kitKey(k.id, variant),
      name,
      detail: k.name,
      previewId: k.id,
      variant,
      kit: k.id,
    })),
  );
const furniture = kits
  .filter((k) => propKits.includes(k.id))
  .flatMap((k) =>
    k.variants.flatMap((name, variant) =>
      variantParts(k, k.plan(variant)).map((part) => ({
        id: kitKey(k.id, variant, part),
        usage: kitKey(k.id, variant, part),
        name: part,
        detail: `${k.id} · ${name}`,
        previewId: k.id,
        variant,
        kit: k.id,
        part,
      })),
    ),
  );
function subset(tab: Category) {
  return tab === 'Interiors' ? interiors : tab === 'Furniture & Props' ? furniture : undefined;
}

function revealSection(node: HTMLButtonElement | null) {
  node?.scrollIntoView({ block: 'nearest' });
}
const cameraSettings = {
  position: [0, 5, 20] as [number, number, number],
  fov: 27,
  near: 0.025,
  far: 3600,
};
const modes = ['Exploded', 'Assembled', 'Layout', 'Walkthrough', 'Noclip'] as const;
type Mode = (typeof modes)[number];
interface Options {
  speeds: NoclipSpeeds;
  mode: Mode;
  part: string | null;
  spec: KitSpec;
  linked: boolean;
  assembly: Assembly;
  start: number;
  stats: boolean;
  style: Style;
  light: Lighting;

  diagnostics: boolean;
  onError: (reason: string) => void;
  onImages: (images: Thumbnails) => void;
}
function Stage({
  speeds,
  mode,
  spec,
  linked,
  assembly,
  start,
  stats,
  part,
  style,
  light,

  diagnostics,
  onImages,
  onError,
}: Options) {
  const { gl, scene } = useThree();
  const walk = mode === 'Walkthrough';
  const grain = useMemo(plateFinish, []);
  useEffect(() => () => grain.dispose(), [grain]);
  const preview = mode === 'Exploded' || mode === 'Assembled';
  const run = useMemo(() => structureWalk(assembly, walk ? start : 0), [assembly, start, walk]);
  const { shop, kit, finish } = useMemo(() => {
    const shop = paintShop(style, light);
    const finish = galleryFinish(shop, walk, grain);
    return { shop, kit: buildKitModels(shop, assembly), finish };
  }, [style, light, walk, grain, assembly]);
  const selected = assembly.sections[start];
  const noclip = mode === 'Noclip';
  const illumination = useMemo(() => rigLights(light, style), [light, style]);
  useLayoutEffect(() => studio(gl, scene), [gl, scene]);
  useLayoutEffect(() => {
    scene.environmentIntensity = light === 'Daylight' ? 0.41 : light === 'Blackout' ? 0.018 : 0.21;
  }, [scene, light]);
  useLayoutEffect(() => {
    if (preview && !linked && kit.batches[0] && assembly.sections[0])
      onImages(
        catalogue(
          gl,
          scene,
          kit.batches[0],
          shop,
          variantParts(spec, assembly.sections[0].plan),
          spec.views,
        ),
      );
  }, [gl, scene, preview, onImages, kit, shop, spec, assembly, linked]);
  useEffect(
    () => () => {
      kit.dispose();
      shop.dispose();
    },
    [kit, shop],
  );
  useEffect(() => () => finish.dispose(), [finish]);
  return (
    <>
      <color attach="background" args={['#06141c']} />
      <primitive object={illumination} />
      {preview && spec === passenger && !linked ? (
        <Inspection
          dark={light === 'Blackout'}
          models={kit.batches[0] as Models}
          exploded={mode === 'Exploded'}
          part={part as Part | null}
        />
      ) : (
        <>
          <Gallery
            assembly={assembly}
            run={run}
            built={kit}
            mode={mode}
            part={part}
            shop={shop}
            finish={finish}
            diagnostics={!preview && diagnostics}
          />

          {mode === 'Layout' && linked && selected && (
            <mesh
              position={place(
                [0, selected.plan.height + 0.4, 2 - selected.plan.length / 2],
                selected,
              )}
              rotation={[-Math.PI / 2, selected.turn ?? 0, 0, 'YXZ']}
              renderOrder={4}
            >
              <planeGeometry args={[selected.plan.width, selected.plan.length]} />
              <meshBasicMaterial
                color="#ffad3d"
                transparent
                opacity={0.27}
                depthWrite={false}
                depthTest={false}
              />
            </mesh>
          )}
          {(walk || noclip) && (
            <Outlook
              shop={shop}
              environment={assembly.sections[0]?.plan.site?.environment}
              pad={spec === passenger && !linked}
            />
          )}
          {(walk || noclip) && (
            <LabReadout run={run} assembly={assembly} stats={stats} noclip={noclip} />
          )}
          {walk ? (
            <GalleryWalk shadowPass={finish.shadow} gallery={run} shop={shop} onError={onError} />
          ) : noclip ? (
            <NoclipCamera
              speeds={speeds}
              inside={!!assembly.districts || !!assembly.graph}
              turn={selected?.turn ?? 0}
              ring={assembly.graph?.ringCenter}
              span={selected?.plan.width ?? 0}
              x={selected?.x ?? 0}
              y={assembly.sections[start]?.y ?? 0}
              z={assembly.sections[start]?.z ?? 0}
            />
          ) : null}
        </>
      )}
    </>
  );
}

const button =
  'cursor-pointer uppercase tracking-[.12em] border border-transparent px-3 py-1.5 hover:text-white hover:border-[#9dd5c4] focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053] aria-pressed:bg-[#382410]/70 disabled:opacity-40';
const field =
  'cursor-pointer bg-[#06141c] px-2 py-1.5 text-inherit uppercase tracking-wider border-b border-[#598880] focus-visible:outline-2 focus-visible:outline-focus';

export function StructureLaboratory({
  onLeave,
  target,
}: {
  onLeave: () => void;
  target: UsageTarget | undefined;
}) {
  const params = useAssetParams('architecture');
  const [category, setCategory] = useState<Category>(
    () => option(tabs, params.get('category')) ?? 'Kits',
  );
  const [initial] = useState(() => {
    const id = params.get('asset');
    const choices = subset(category);
    const kit = kits.find((k) => k.id === id && (!choices || choices.some((c) => c.kit === id)));
    const variant = kit ? indexIn(kit.variants, params.get('variant')) : 0;
    const linked = category === 'Assemblies';
    return {
      kit: kit?.id ?? choices?.[0]?.kit ?? '01',
      variant,
      tour: assemblies.find((a) => a.id === id)?.id ?? 'terminal',
      mode:
        option(linked ? modes.slice(2) : modes, params.get('mode')) ??
        (linked ? 'Layout' : 'Exploded'),
      site: id || undefined,
    };
  });
  const [back, setBack] = useState<InspectionReturn | null>(null);
  const [jump, setJump] = useState(0);
  const [initialSpot, setInitialSpot] = useState(params.get('port') ?? '');
  const [kit, setKit] = useState(initial.kit);
  const [tour, setTour] = useState(initial.tour);
  const [city, setCity] = useState((category === 'Cities' && initial.site) || 'helios');
  const [host, setHost] = useState(
    (category === 'Landing Spots' && initial.site) || 'landing-studio',
  );
  const [station, setStation] = useState(
    (category === 'Space Stations' && initial.site) || 'orbital',
  );
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [revision, setRevision] = useState(0);
  function chooseMode(next: Mode) {
    setPart(null);
    setMode(next);
  }
  const [style, setStyle] = useState<Style>(
    () => option(styles, params.get('style')) ?? 'Signature',
  );
  const [light, setLight] = useState<Lighting>(
    () => option(lights, params.get('light')) ?? 'Daylight',
  );
  const [images, setImages] = useState<Thumbnails>({});
  const [requestedPart, setPart] = useState(params.get('part'));
  const filter = subset(category);
  const selected = category === 'Assemblies' ? tour : kit;
  const selectKit = category === 'Assemblies' ? setTour : setKit;
  const [variant, setVariant] = useState(initial.variant);
  const [elevator, setElevator] = useState(() =>
    optionsFor(initial.kit === '26' ? initial.variant : 0),
  );
  const [section, setStart] = useState(() => Number(params.get('section')));
  const [stats, setStats] = useState(false);
  const example = assemblies.find((a) => a.id === selected);
  const wheel = selected === 'wheel';
  const linked = !!example;
  const tourName = example?.name ?? '';
  const registered = kits.find((k) => k.id === selected);
  const spec = selected === '01' && variant === 0 ? passenger : (registered ?? passenger);

  const [gated, setGated] = useState(false);
  const [walls, setWalls] = useState(galleryWalls);
  const [diagnostics, setDiagnostics] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState('');
  const preview = mode === 'Exploded' || mode === 'Assembled';
  const immersive = mode === 'Walkthrough' || mode === 'Noclip';
  const [catalogue, setCatalogue] = useState(true);
  const [overlay, setOverlay] = useState(false);
  const browse = immersive ? overlay : catalogue;
  const landingTab = category === 'Landing Spots';
  const destinationTab = landingTab || category === 'Cities' || category === 'Space Stations';
  function inspectSubset(tab: Category, id?: string) {
    const choices = subset(tab);
    if (!choices) return;
    const choice = choices.find((row) => row.id === id) ?? choices[0];
    if (!choice) return;
    if (choice.kit !== kit || choice.variant !== variant) setImages({});
    setKit(choice.kit);
    setVariant(choice.variant);
    setPart('part' in choice && typeof choice.part === 'string' ? choice.part : null);
    setStart(0);
    setMode('Exploded');
    setCatalogue(true);
    setError('');
  }
  function change(tab: Category) {
    if (tab === category) return;
    setInitialSpot('');
    if (tab === 'Landing Spots') {
      if (category === 'Cities') setHost(city);
      if (category === 'Space Stations') setHost(station);
    }
    if (back && tab !== back.category) setBack(null);
    setPart(null);
    setStart(0);
    setImages({});
    setError('');
    setHidden(false);
    if (tab === 'Assemblies' && preview) setMode('Layout');
    inspectSubset(tab);
    setCategory(tab);
  }
  function navigate(target: UsageTarget) {
    setBack(null);
    setStart(0);
    setPart(null);
    setError('');
    setJump((n) => n + 1);
    if (target.type === 'kit') {
      change(target.catalogue ?? 'Kits');
      if (target.id !== kit || target.variant !== variant) setImages({});
      setKit(target.id);
      setVariant(target.variant);
      if (target.id === '26') setElevator(optionsFor(target.variant));
      setPart(target.part ?? null);
      setMode(target.walk ? 'Walkthrough' : 'Exploded');
    } else if (target.type === 'assembly') {
      change('Assemblies');
      setTour(target.id);
      setMode('Layout');
      setStart(target.section);
    } else if (target.type === 'pad') {
      change('Landing Spots');
      setHost(target.site.id);
      setInitialSpot(target.port);
    } else {
      const { site, ids, label } = target;
      change(site.category);
      if (site.category === 'Cities') setCity(site.id);
      else setStation(site.id);
      setBack({
        category: site.category,
        scope: 'all',
        index: 0,
        mode: 'Overview',
        light: 'Day',
        visibility: 'In Context',
        metric: 'instances',
        camera: null,
        choice: { key: 'usage', label, ids },
        filter: { name: label, action: 'Highlight', ids: new Set(ids) },
      });
    }
  }
  const assembly = useMemo<Assembly | null>(() => {
    if (destinationTab) return null;
    if (example) return example.build();
    const single =
      spec === passenger
        ? galleryPlan(walls, gated)
        : spec.id === '26'
          ? elevatorPlan(variant, elevator)
          : spec.plan(variant);
    return single.site ? destination('sample', [instance('sample', single)]) : joinKits([single]);
  }, [destinationTab, example, spec, walls, gated, variant, elevator]);
  const plan = assembly?.sections[0]?.plan;
  const start = assembly?.sections[section] ? section : 0;
  const { speeds, selector } = useNoclipSpeed(
    destinationTab,
    assembly?.sections[start]?.plan.width ?? 0,
  );
  const parts = linked || !plan ? [] : variantParts(spec, plan);
  const part = preview && requestedPart && parts.includes(requestedPart) ? requestedPart : null;
  const cameraKey = linked
    ? `assembly/${tour}/${mode}/${mode === 'Noclip' ? start : 0}`
    : `kit/${kit}/${variant}/${mode}/${part ?? ''}`;
  useAssetLink(
    'architecture',
    destinationTab
      ? null
      : {
          category,
          asset: selected,
          mode,
          part,
          section: linked ? start : undefined,
          variant: linked ? undefined : variant,
          style: style === 'Signature' ? undefined : style,
          light: light === 'Daylight' ? undefined : light,
        },
  );
  const available = linked ? modes.slice(2) : modes;
  const follow = useEffectEvent(navigate);
  useLayoutEffect(() => {
    if (target) follow(target);
  }, [target]);
  const show = !hidden;
  useEffect(() => {
    if (destinationTab) return;
    function handle(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape') {
        if (part) setPart(null);
        else if (immersive) {
          setMode('Layout');
          setHidden(false);
        } else if (mode !== 'Exploded' && !linked) setMode('Exploded');
        else onLeave();
      }
      if (immersive && e.code === 'KeyH' && !(e.target instanceof HTMLSelectElement))
        setHidden((h) => !h);
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [destinationTab, part, mode, immersive, onLeave, linked]);
  if (!destinationTab && (!plan || !assembly)) throw Error('Missing lab plan');
  const content = (
    <main
      data-hide-assets={hidden || undefined}
      className="relative flex h-full flex-col overflow-hidden bg-[#06141c] px-[1.65vw] font-mono text-[clamp(11px,1vw,16px)] text-[#acf1dd]"
    >
      {show && <LabTabs category={category} change={change} />}
      <div
        id="structure-content"
        role="tabpanel"
        aria-label={category}
        className="relative flex min-h-0 flex-1 flex-col"
      >
        {landingTab ? (
          <Suspense fallback={<p className="m-auto">Preparing landing spots…</p>}>
            <LandingLaboratory
              key={jump}
              initialSpot={initialSpot}
              host={host}
              setHost={setHost}
              hidden={hidden}
              setHidden={setHidden}
              speeds={speeds}
              onLeave={onLeave}
              openSite={(site) => {
                if (site.category === 'Cities') setCity(site.id);
                else setStation(site.id);
                change(site.category);
              }}
            />
          </Suspense>
        ) : destinationTab ? (
          <Suspense fallback={<p className="m-auto">Preparing destination…</p>}>
            <DestinationLaboratory
              key={category + jump}
              speeds={speeds}
              speedSelector={selector}
              previous={back?.category === category ? back : null}
              clearPrevious={() => setBack(null)}
              inspectLanding={(site) => {
                setHost(site.id);
                change('Landing Spots');
              }}
              inspectKit={(id, v, prev) => {
                change('Kits');
                setKit(id);
                setVariant(v);
                if (id === '26') setElevator(optionsFor(v));
                setMode('Exploded');
                setBack(prev);
              }}
              category={category}
              selected={category === 'Cities' ? city : station}
              select={category === 'Cities' ? setCity : setStation}
              hidden={hidden}
              setHidden={setHidden}
              onLeave={onLeave}
            />
          </Suspense>
        ) : (
          assembly &&
          plan && (
            <>
              {show && (
                <TestRealmPanel
                  title={part ?? mode}
                  info={
                    mode === 'Noclip'
                      ? 'Move the camera freely through the assembly.'
                      : immersive
                        ? 'Explore the assembly. Press E near a control.'
                        : 'Inspect the assembly and its modular parts.'
                  }
                  bindings={
                    immersive
                      ? [
                          ['WASD', mode === 'Noclip' ? 'Move camera' : 'Walk'],
                          ['Shift', mode === 'Noclip' ? `Move faster · ${speeds.fast} m/s` : 'Run'],
                          ['Arrows', 'Look around'],
                          mode === 'Noclip'
                            ? ['R / V', 'Rise or descend']
                            : ['Space / C', 'Jump or recenter the camera'],
                          ...(mode === 'Walkthrough'
                            ? [
                                ['E', 'Use or leave a fixture, call or ride a tram'] as [
                                  string,
                                  string,
                                ],
                              ]
                            : []),
                          ['H', 'Hide or show the interface'],
                          ['Esc', 'Return to layout'],
                        ]
                      : [
                          ['Drag', 'Orbit the model'],
                          ['Scroll', 'Zoom'],
                          [
                            'Esc',
                            part
                              ? 'Close part view'
                              : mode === 'Exploded'
                                ? 'Exit the lab'
                                : linked
                                  ? 'Exit the lab'
                                  : 'Return to exploded view',
                          ],
                        ]
                  }
                >
                  <LabSelector
                    value={mode}
                    onChange={(next) => chooseMode(next as Mode)}
                    onReset={() => {
                      setError('');
                      resetCamera(cameraKey);
                      setRevision((value) => value + 1);
                    }}
                  >
                    {available.map((name) => (
                      <option key={name} value={name}>
                        {name === 'Walkthrough' ? 'Explore on foot' : name}
                      </option>
                    ))}
                  </LabSelector>
                  <div className="grid grid-cols-2 gap-2 text-phosphor-dim">
                    <label>
                      Finish
                      <select
                        className={panelInput}
                        value={style}
                        onChange={(event) => setStyle(event.currentTarget.value as Style)}
                      >
                        {styles.map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Lighting
                      <select
                        className={panelInput}
                        value={light}
                        onChange={(event) => setLight(event.currentTarget.value as Lighting)}
                      >
                        {lights.map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {preview ? (
                    <label className="block text-phosphor-dim">
                      Part
                      <select
                        className={panelInput}
                        value={part ?? ''}
                        onChange={(event) => setPart((event.currentTarget.value as Part) || null)}
                      >
                        <option value="">Entire assembly</option>
                        {parts.map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <InstrumentButton
                      aria-pressed={diagnostics}
                      onClick={() => setDiagnostics(!diagnostics)}
                    >
                      Collision bounds
                    </InstrumentButton>
                  )}
                </TestRealmPanel>
              )}
              {show && (
                <header
                  className={`z-10 flex min-h-14 items-center gap-[1.5vw] border-[#84c8b7] ${immersive ? 'absolute inset-x-0 top-0 bg-gradient-to-b from-black/95 to-transparent px-[1.65vw] pt-4 pb-6' : 'border-b'}`}
                >
                  <div className="flex min-w-0 max-w-[calc(50%-100px)] items-center gap-2">
                    <CatalogueToggle
                      open={browse}
                      toggle={() => (immersive ? setOverlay(!overlay) : setCatalogue(!catalogue))}
                    >
                      {linked
                        ? tourName
                        : `${spec.id} · ${spec.name} / ${part ?? spec.variants[variant]}`}
                    </CatalogueToggle>
                    <UsageButton
                      item={
                        linked ? assemblyKey(selected) : kitKey(spec.id, variant, part ?? undefined)
                      }
                    />
                    {back && (
                      <button
                        type="button"
                        className={`${button} shrink-0 text-[#ffc980]`}
                        onClick={() => change(back.category)}
                      >
                        ← Return to {back.category}
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="Finish"
                    className={`ml-auto ${field}`}
                    value={style}
                    onChange={(e) => {
                      setStyle(e.target.value as Style);
                      if (!e.target.matches(':focus-visible')) e.target.blur();
                    }}
                  >
                    {styles.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Lighting"
                    className={field}
                    value={light}
                    onChange={(e) => {
                      setLight(e.target.value as Lighting);
                      if (!e.target.matches(':focus-visible')) e.target.blur();
                    }}
                  >
                    {lights.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </header>
              )}
              <div
                className={immersive ? 'absolute inset-0 flex' : 'flex min-h-0 flex-1 py-[1.6vh]'}
              >
                {show && browse && (
                  <LabCatalogue overlay={immersive}>
                    {filter ? (
                      <CatalogueList
                        key={category}
                        label={category}
                        search={
                          category === 'Interiors' ? 'Search interiors' : 'Search furniture & props'
                        }
                        pictures
                        entries={filter}
                        value={kitKey(
                          kit,
                          variant,
                          category === 'Furniture & Props' ? (part ?? undefined) : undefined,
                        )}
                        select={(id) => inspectSubset(category, id)}
                      />
                    ) : (
                      <CatalogueList
                        key={category}
                        label={linked ? 'Assembly' : 'Construction kit'}
                        search={linked ? 'Search assemblies' : 'Search kits'}
                        pictures
                        entries={
                          linked
                            ? assemblies.map((a) => ({ ...a, usage: assemblyKey(a.id) }))
                            : kits.map((k) => ({
                                id: k.id,
                                usage: k.id,
                                name: k.name,
                                detail: `Kit ${k.id} · ${k.variants.length} variants`,
                              }))
                        }
                        value={selected}
                        select={(id) => {
                          selectKit(id);
                          setPart(null);
                          if (!linked) setVariant(0);
                          if (id === '26') setElevator(optionsFor(0));
                          setStart(0);
                          setImages({});
                          setError('');
                        }}
                      />
                    )}
                  </LabCatalogue>
                )}
                <div className="relative min-w-0 flex-1">
                  <SceneErrorBoundary key={revision}>
                    <SceneCanvas
                      showFps={show}
                      frameloop={immersive ? 'always' : 'demand'}
                      label={linked ? tourName : `${spec.name} construction kit`}
                      cameraSettings={cameraSettings}
                      onContextLost={() =>
                        setError('Graphics context lost. Reopen the laboratory.')
                      }
                    >
                      <InspectionKey.Provider value={cameraKey}>
                        <Stage
                          speeds={speeds}
                          mode={mode}
                          spec={spec}
                          linked={linked}
                          start={start}
                          stats={stats}
                          assembly={assembly}
                          part={part}
                          style={style}
                          light={light}
                          diagnostics={diagnostics}
                          onImages={setImages}
                          onError={setError}
                        />
                      </InspectionKey.Provider>
                    </SceneCanvas>
                  </SceneErrorBoundary>
                  <p id="scene-instructions" className="sr-only">
                    {show
                      ? 'Expand Test controls for camera and movement shortcuts.'
                      : 'Press H to show controls.'}
                  </p>
                  {part && (
                    <button
                      type="button"
                      className={`absolute top-2 left-0 ${button}`}
                      onClick={() => setPart(null)}
                    >
                      ← Assembly
                    </button>
                  )}
                </div>
                {preview && (
                  <aside
                    aria-label="Parts catalogue"
                    className={`grid ${browse ? 'w-[28%]' : 'w-[36%]'} grid-cols-2 grid-rows-3 gap-[1vw] border-l border-[#84c8b7] pl-[1vw]`}
                  >
                    {parts.map((p) => (
                      <div key={p} className="relative flex min-h-0 flex-col">
                        <button
                          type="button"
                          aria-pressed={part === p}
                          onClick={() => setPart(p === part ? null : p)}
                          className="flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 border border-transparent pb-2 tracking-[.16em] uppercase hover:border-[#84c8b7]/50 hover:bg-[#14303a]/50 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053]"
                        >
                          {images[p] && (
                            <img
                              alt=""
                              draggable={false}
                              src={images[p].image}
                              className="min-h-0 w-full flex-1 object-contain"
                            />
                          )}
                          {p}
                        </button>
                        <span className="absolute top-0 right-0">
                          <UsageButton item={kitKey(spec.id, variant, p)} compact />
                        </span>
                      </div>
                    ))}
                  </aside>
                )}
                {mode === 'Layout' && (
                  <aside
                    aria-label={linked ? 'Tour starts' : 'Kit layout'}
                    className="flex w-[25%] flex-col gap-3 overflow-y-auto border-l border-[#84c8b7] pl-[1.8vw] text-[.94em] uppercase"
                  >
                    {linked ? (
                      <>
                        <h2 className="tracking-widest text-[#ffedcc]">{tourName}</h2>
                        <p>{example.description}</p>
                        {assembly.graph && (
                          <p className="text-[#ffce85]">
                            {assembly.sections.length} rooms · {assembly.graph.links.length} links ·{' '}
                            {assembly.graph.ports.length} berths
                          </p>
                        )}
                        {assembly.sections.map(({ plan: k, key }, i) => (
                          <Fragment key={key ?? k.id}>
                            {assembly.districts
                              ?.filter((lane) => lane.start === i)
                              .map((lane) => (
                                <h3
                                  key={lane.label}
                                  className="pt-2 pb-1 text-[#ffce85] tracking-wider border-b border-[#84c8b7]/40"
                                >
                                  {lane.label}
                                </h3>
                              ))}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className={`${button} flex-1 text-left`}
                                aria-pressed={i === start}
                                ref={i === start ? revealSection : undefined}
                                onClick={() => setStart(i)}
                              >
                                {k.id === 'cross' ? '◆' : wheel ? key : k.id} ·{' '}
                                {wheel
                                  ? 'Habitat sector'
                                  : k.name === portVariant
                                    ? k.pieces
                                        .filter((p) => !p.layer)
                                        .map((p) => p.model)
                                        .join(' / ')
                                    : k.name}
                              </button>
                              {kits.some((s) => s.id === k.id) && (
                                <UsageButton item={k.id} compact />
                              )}
                            </div>
                          </Fragment>
                        ))}
                      </>
                    ) : spec !== passenger ? (
                      <>
                        <h2 className="tracking-widest text-[#ffedcc]">{spec.name}</h2>
                        <p>
                          {plan.width} × {plan.height} × {plan.length} m
                        </p>
                        {spec.variants.map((v, i) => (
                          <div key={v} className="flex items-center gap-1">
                            <button
                              type="button"
                              className={`${button} flex-1 text-left`}
                              aria-pressed={i === variant}
                              onClick={() => {
                                setVariant(i);
                                if (spec.id === '26') setElevator(optionsFor(i));
                              }}
                            >
                              {v}
                            </button>
                            <UsageButton item={kitKey(spec.id, i)} compact />
                          </div>
                        ))}
                        {spec.id === '26' && (
                          <ElevatorControls
                            name={plan.name}
                            options={elevator}
                            change={setElevator}
                          />
                        )}
                        <p>
                          {plan.pieces.length} components · {plan.floor.length}{' '}
                          {plan.floor.length === 1 ? 'support' : 'supports'}
                        </p>
                        {plan.anchors
                          .filter((a) => a.kind !== 'staff')
                          .map((a) => (
                            <p key={a.id}>E · {a.label}</p>
                          ))}
                        {spec.id !== '26' &&
                          plan.drives.map((d) => (
                            <p key={d.id}>
                              {d.kind === 'auto' ? 'Auto' : 'E'} · {d.label}
                            </p>
                          ))}
                      </>
                    ) : (
                      <>
                        <h2 className="tracking-widest text-[#ffedcc]">Passenger gallery</h2>
                        {registered?.variants.map((name, i) => (
                          <div key={name} className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-pressed={i === variant}
                              className={`${button} flex-1 text-left`}
                              onClick={() => setVariant(i)}
                            >
                              {name}
                            </button>
                            <UsageButton item={kitKey(spec.id, i)} compact />
                          </div>
                        ))}
                        <p>
                          {walls.length} bays + observation
                          <br />6 × 4 × {(walls.length + 1) * 4} m
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className={button}
                            disabled={walls.length <= 1}
                            onClick={() => setWalls(walls.slice(0, -1))}
                          >
                            − Bay
                          </button>
                          <button
                            type="button"
                            className={button}
                            disabled={walls.length >= maxBays}
                            onClick={() => setWalls([...walls, 'Seating'])}
                          >
                            + Bay
                          </button>
                        </div>
                        <h3 className="border-t border-[#598880] pt-3 tracking-wider">
                          Right wall
                        </h3>
                        {walls.map((wall, i) => (
                          <label key={bayCenters[i]} className="flex items-center justify-between">
                            Bay 0{i + 1}
                            <select
                              className={field}
                              aria-label={`Bay 0${i + 1}`}
                              value={wall}
                              onChange={(e) =>
                                setWalls(
                                  walls.map((w, j) => (j === i ? (e.target.value as Wall) : w)),
                                )
                              }
                            >
                              {['Glazing', 'Airlock', 'Seating'].map((v) => (
                                <option key={v}>{v}</option>
                              ))}
                            </select>
                          </label>
                        ))}
                        <label className="flex items-center justify-between border-t border-[#598880] pt-3">
                          End gate
                          <input
                            type="checkbox"
                            className="size-4 cursor-pointer accent-[#ffc053]"
                            checked={gated}
                            onChange={(e) => setGated(e.target.checked)}
                          />
                        </label>
                        <button
                          type="button"
                          className={button}
                          onClick={() => {
                            setWalls(galleryWalls);
                            setGated(false);
                          }}
                        >
                          Reset layout
                        </button>
                      </>
                    )}
                  </aside>
                )}
              </div>
              {immersive && show && (
                <output
                  key={selected + mode}
                  id="lab-readout"
                  className="absolute left-1/2 bottom-17 -translate-x-1/2 max-w-[95vw] w-max text-center bg-black/75 px-3 py-1 uppercase empty:hidden"
                />
              )}
              {error && (
                <p
                  role="alert"
                  className="absolute top-20 left-4 z-20 bg-black p-3 text-instrument"
                >
                  {error}
                </p>
              )}
              {show && (
                <footer
                  className={`z-10 flex min-h-14 flex-wrap items-center gap-[.9vw] border-[#84c8b7] ${immersive ? 'absolute inset-x-0 bottom-0 bg-[#06141c]/90 px-[1.65vw]' : 'border-t'}`}
                >
                  {available.map((m) => (
                    <button
                      type="button"
                      className={button}
                      key={m}
                      aria-pressed={mode === m && !part}
                      onClick={(e) => {
                        chooseMode(m);
                        e.currentTarget.blur();
                      }}
                    >
                      {m === 'Walkthrough' ? 'Explore on foot' : m}
                    </button>
                  ))}
                  {mode === 'Noclip' && selector}
                  {immersive && (
                    <button
                      type="button"
                      className={button}
                      aria-pressed={stats}
                      onClick={() => setStats(!stats)}
                    >
                      Stats
                    </button>
                  )}
                  {preview ? (
                    <span className="ml-auto tracking-[.16em] text-[#81aea7] uppercase">
                      {part
                        ? images[part]?.dimensions
                        : spec === passenger
                          ? '6 × 4 × 4 m'
                          : `${plan.width} × ${plan.height} × ${plan.length} m`}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-pressed={diagnostics}
                      className={`ml-auto ${button}`}
                      onClick={() => setDiagnostics(!diagnostics)}
                    >
                      {assembly.graph && mode === 'Noclip' ? 'Flight bounds' : 'Collision'}
                    </button>
                  )}
                </footer>
              )}
            </>
          )
        )}
      </div>
    </main>
  );
  return content;
}
