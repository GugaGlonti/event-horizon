import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
  type ComponentRef,
  cloneElement,
  type ReactElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { CompressedTexture, PerspectiveCamera, type Texture, WebGLRenderer } from 'three';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { FpsReadout } from '@/components/ui/FpsReadout';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { FrameCapture } from '@/engine/rendering/FrameCapture';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { isActor, studyMotions } from '@/features/characters/motionStudy';
import { LabSelector, panelInput, TestRealmPanel } from '@/features/realms/TestRealmPanel';
import { LitShipAsset } from '@/features/spacecraft/components/ShipEffects';
import { CatalogueList, CatalogueToggle } from '@/features/structures/LabCatalogue';
import { ProductionPreview } from './AssetPreview';
import { productionAsset } from './assetCatalogue';
import { option, useAssetLink, useAssetParams } from './assetLinks';
import { categoryButton } from './assetStyles';
import { InspectionKey, rememberCamera, resetCamera } from './inspectionCamera';
import { type InspectionMaterial, ProductionAsset } from './ProductionAsset';
import { TestInGame, UsageButton, useUsage } from './UsagePanel';
import { clipKey, modelKey, type ProductionTarget } from './usage';
import { useProductionAsset } from './useProductionAsset';

const fovKey = 'event-horizon:assets:fov:v1:';
function modelFov(id: string) {
  try {
    const angle = Number(sessionStorage.getItem(fovKey + id));
    if (angle >= 25 && angle <= 90) return angle;
  } catch {
    // Keep the default lens.
  }
  return 49;
}

const initial = 'meridian-peregrine';
const modes = ['Showroom', 'LOD', 'Materials', 'Stress'] as const;
const finishes = ['pbr', 'wireframe', 'roughness', 'metallic', 'emissive', 'normal'] as const;

const settings = {
  Studio: { sky: '#172633', ground: '#a4a8b7', key: '#fff2db', rim: '#93c8ff' },
  Solara: { sky: '#070c16', ground: '#524c52', key: '#ffd7a0', rim: '#779fff' },
  Rime: { sky: '#263846', ground: '#8097b3', key: '#d3eaff', rim: '#aeccff' },
  Ember: { sky: '#251713', ground: '#573024', key: '#ff9b56', rim: '#b57dfa' },
};
const inputClass = 'mt-1 w-full border border-line bg-space px-2 py-1 text-phosphor';

function Field({ name, children }: { name: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div className="text-xs text-phosphor-dim">
      <label htmlFor={id} className="block">
        {name}
      </label>
      {cloneElement(children, { id })}
    </div>
  );
}

interface Readout {
  status: string;
  fps?: number;
  calls?: number;
  triangles?: number;
  textures?: number;
  frame?: number;
  buffer?: string;
  networkMs?: number;
  decodeMs?: number;
  bytes?: number;
  textureMiB?: number;
  jsHeapMiB?: number;
}

function uncompressedBytes(texture: Texture) {
  const size = texture.image as { width?: number; height?: number } | undefined;
  return ((size?.width ?? 0) * (size?.height ?? 0) * 16) / 3;
}

function Metrics({
  capture,
  onCapture,
  assets,
  onReadout,
}: {
  capture: number;
  onCapture: (result: string) => void;
  assets: ReturnType<typeof useProductionAsset>;
  onReadout: (value: Readout) => void;
}) {
  const recorder = useRef(new FrameCapture());
  const request = useRef(0);
  const sampling = useRef({ sum: 0, count: 0 });
  useEffect(() => {
    if (assets.status !== 'ready')
      onReadout({
        status: assets.status === 'error' ? assets.error : 'Loading asset',
      });
  }, [assets, onReadout]);
  useFrame(({ gl }, delta) => {
    if (assets.status !== 'ready' || !(gl instanceof WebGLRenderer)) return;
    if (capture !== request.current) {
      request.current = capture;
      recorder.current.start();
    }
    const before = recorder.current.complete;
    recorder.current.push(delta * 1000, document.visibilityState === 'visible');
    if (!before && recorder.current.complete) onCapture(JSON.stringify(recorder.current.report()));
    const sample = sampling.current;
    sample.sum += delta;
    sample.count++;
    if (sample.sum < 0.5) return;
    const { entry, gltf, networkMs, decodeMs, transferBytes } = assets.asset;
    const textures = new Set<Texture>();
    gltf.scene.traverse((node) => {
      if ('material' in node && node.material && typeof node.material === 'object')
        for (const value of Object.values(node.material) as unknown[])
          if (value && typeof value === 'object' && 'isTexture' in value)
            textures.add(value as Texture);
    });
    let textureBytes = 0;
    for (const texture of textures) {
      // The transcoder provides compressed GPU mip payloads. Normal images use RGBA8 + mip overhead.
      textureBytes +=
        texture instanceof CompressedTexture
          ? texture.mipmaps.reduce((total, mip) => total + (mip.data?.byteLength ?? 0), 0)
          : uncompressedBytes(texture);
    }
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    onReadout({
      status: entry.name,
      fps: sample.count / sample.sum,
      frame: gl.info.render.frame,
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      textures: gl.info.memory.textures,
      bytes: transferBytes,
      buffer: `${gl.domElement.width}×${gl.domElement.height}`,
      networkMs,
      decodeMs,
      textureMiB: textureBytes / 2 ** 20,
      ...(memory ? { jsHeapMiB: memory.usedJSHeapSize / 2 ** 20 } : {}),
    });
    sample.sum = sample.count = 0;
  });
  return null;
}

const orbitX = 1.6;
const orbitZ = -2.7;

function CameraControl({ radius, fov, sweep }: { radius: number; fov: number; sweep: boolean }) {
  const elapsed = useRef(0);
  const camera = useThree((s) => s.camera);
  const key = useContext(InspectionKey);
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null);
  useLayoutEffect(() => {
    if (sweep || !orbit.current) return;
    camera.position.set(radius * orbitX, radius * 0.85, radius * orbitZ);
    orbit.current.target.set(0, 0, 0);
    const release = rememberCamera(key, camera, orbit.current.target);
    orbit.current.update();
    return release;
  }, [camera, key, radius, sweep]);
  useFrame(({ camera }, dt) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (!sweep) {
      elapsed.current = 0;
    } else {
      elapsed.current += dt;
      const angle = elapsed.current * 0.26;
      const distance = radius * 2.8 * 2 ** (3.3 * (1 - Math.cos(elapsed.current * 0.88)));
      camera.position.set(Math.sin(angle) * distance, distance * 0.25, -Math.cos(angle) * distance);
      camera.lookAt(0, 0, 0);
    }
  }, -0.5);
  return sweep ? null : (
    <OrbitControls
      ref={orbit}
      makeDefault
      enableDamping
      minDistance={radius * 0.12}
      maxDistance={radius * 370}
    />
  );
}

function Markers({ id, sockets, collision }: { id: string; sockets: boolean; collision: boolean }) {
  const entry = productionAsset(id);
  const length = Math.max(...entry.dimensions) * 0.075;
  return (
    <>
      {sockets &&
        entry.attachments.map(({ name, translation, rotation }) => (
          <group key={name} position={translation} quaternion={rotation}>
            <axesHelper args={[length]} />
            <mesh>
              <octahedronGeometry args={[length * 0.25]} />
              <meshBasicMaterial color="#ffe69a" wireframe />
            </mesh>
          </group>
        ))}
      {collision &&
        entry.collision.map((shape) => (
          <mesh key={JSON.stringify(shape)} position={shape.center}>
            {shape.shape === 'sphere' ? (
              <sphereGeometry args={[shape.radius, 20, 12]} />
            ) : (
              <boxGeometry
                args={shape.halfExtents.map((part) => part * 2) as [number, number, number]}
              />
            )}
            <meshBasicMaterial color="#87ffd2" wireframe transparent opacity={0.75} />
          </mesh>
        ))}
    </>
  );
}

function ComparisonAsset({
  id,
  lod,
  raw,
  interior,
}: {
  id: string;
  lod: number | 'auto';
  raw: boolean;
  interior: boolean;
}) {
  const match = useProductionAsset(productionAsset(id), raw);
  return match.status === 'ready' ? (
    <ProductionAsset asset={match.asset} lod={lod} interior={interior} />
  ) : null;
}

interface StageOptions {
  id: string;
  mode: (typeof modes)[number];
  lighting: keyof typeof settings;
  backdrop: string;
  lod: number | 'auto';
  inspection: InspectionMaterial;
  paint: string;
  paintRegion: string;
  sockets: boolean;
  collision: boolean;
  raw: boolean;
  sweep: boolean;
  fov: number;
  detail: number;
  count: number;
  instanced: boolean;
  alternate: string;
  animatedCount: number;
  mixedLod: boolean;
  animation: string;
  intensity: number;
  compare: boolean;
  interior: boolean;
  capture: number;
  onCapture: (result: string) => void;
  onReadout: (result: Readout) => void;
}

function Stage(options: StageOptions) {
  const entry = productionAsset(options.id);
  const asset = useProductionAsset(entry, options.raw);
  const radius =
    Math.max(...entry.dimensions) *
    0.5 *
    (options.mode === 'Stress' ? Math.sqrt(options.count) * 1.15 : 1);
  const light = settings[options.lighting];
  const stress = options.mode === 'Stress';
  const count = stress ? options.count : 1;
  const animated = stress && options.animation ? Math.min(options.animatedCount, count - 1) : 0;
  const coreCount = count - animated;
  const alternate = stress && options.alternate !== options.id ? options.alternate : '';
  const secondary = Boolean(alternate) || (stress && options.mixedLod);
  // Put the factory sample and edited model at equal depth in the default orbit.
  const separation = options.compare ? (radius * 1.1) / Math.hypot(orbitX, orbitZ) : 0;
  const offsetX = -orbitZ * separation;
  const offsetZ = orbitX * separation;
  const StageAsset =
    (entry.category === 'spacecraft' || entry.category === 'capital') &&
    !options.interior &&
    !options.raw &&
    !options.compare &&
    !secondary &&
    options.inspection === 'pbr' &&
    !stress
      ? LitShipAsset
      : ProductionAsset;
  const close = entry.lods[0];
  const centre: [number, number, number] = close
    ? [
        -(close.minimum[0] + close.maximum[0]) / 2,
        -(close.minimum[1] + close.maximum[1]) / 2,
        -(close.minimum[2] + close.maximum[2]) / 2,
      ]
    : [0, 0, 0];
  return (
    <>
      <color attach="background" args={[options.backdrop || light.sky]} />
      <hemisphereLight args={[light.rim, light.ground, 1.5 * options.intensity]} />
      <directionalLight
        position={[4, 7, -4]}
        color={light.key}
        intensity={4.5 * options.intensity}
      />
      <directionalLight
        position={[-3, 5, 6]}
        color={light.rim}
        intensity={2.2 * options.intensity}
      />
      <directionalLight position={[1, -3, 4]} color="#bdc8dc" intensity={0.6 * options.intensity} />
      <CameraControl
        radius={options.compare ? radius * 1.55 : radius}
        fov={options.fov}
        sweep={options.sweep}
      />
      {asset.status === 'ready' && (
        <group position={centre}>
          <group position-x={secondary ? -radius * 0.58 : -offsetX} position-z={-offsetZ}>
            <StageAsset
              asset={asset.asset}
              lod={options.lod}
              detail={options.detail}
              inspection={options.inspection}
              paint={options.paint || undefined}
              paintRegion={options.paintRegion || undefined}
              count={coreCount}
              instanced={options.instanced}
              clip={options.animation || undefined}
              playing={Boolean(options.animation)}
              interior={options.interior}
            />
            <Markers id={options.id} sockets={options.sockets} collision={options.collision} />
          </group>
          {options.compare && (
            <group position-x={offsetX} position-z={offsetZ}>
              <ComparisonAsset
                id={entry.id}
                lod={options.lod}
                raw={false}
                interior={options.interior}
              />
            </group>
          )}
          {secondary && (
            <group position-x={radius * 0.7}>
              <ComparisonAsset
                id={alternate || entry.id}
                lod={options.mixedLod ? 2 : options.lod}
                raw={false}
                interior={false}
              />
            </group>
          )}
          {Array.from({ length: animated }, (_, index) => {
            const x = (index - (animated - 1) / 2) * Math.max(...entry.dimensions) * 1.15;
            return (
              <group key={x} position={[x, 0, -radius]}>
                <ProductionAsset asset={asset.asset} lod={0} clip={options.animation} playing />
              </group>
            );
          })}
        </group>
      )}
      <Metrics
        capture={options.capture}
        onCapture={options.onCapture}
        assets={asset}
        onReadout={options.onReadout}
      />
    </>
  );
}

export function AssetLaboratory({
  target,
  onStage,
}: {
  target: ProductionTarget | undefined;
  onStage: () => void;
}) {
  const {
    catalogue: { records },
    results,
    searches,
    navigate,
  } = useUsage();
  const { models: entries, groups: modelGroups } = results;
  const [catalogue, toggle] = useState(true);
  const params = useAssetParams('models');
  const [id, setId] = useState(
    () => target?.id ?? entries.find((item) => item.id === params.get('asset'))?.id ?? initial,
  );
  const entry = productionAsset(id);
  const group = modelGroups.find(({ items }) => items.some((item) => item.id === id));
  if (!group) throw Error(`Missing model category for ${id}`);
  const [mode, setMode] = useState<(typeof modes)[number]>(() => {
    const linked = option(modes, params.get('mode'));
    return !linked || (linked === 'Stress' && entry.category === 'character') ? 'Showroom' : linked;
  });
  const [revision, setRevision] = useState(0);
  function chooseMode(next: (typeof modes)[number]) {
    setMode(next);
    setSweep(false);
    setCompare(false);
    if (next !== 'Materials' && next !== 'Stress') setRaw(false);
    setReport('');
    setCapture(0);
  }
  const [lighting, setLighting] = useState<keyof typeof settings>(
    () =>
      option(Object.keys(settings) as (keyof typeof settings)[], params.get('light')) ?? 'Studio',
  );
  const [backdrop, setBackdrop] = useState('');
  const [lod, setLod] = useState<number | 'auto'>(() => {
    const i = Number(params.get('lod'));
    return params.get('lod')?.trim() && entry.lods[i] ? i : 'auto';
  });
  const [inspection, setInspection] = useState<InspectionMaterial>(
    () => option(finishes, params.get('material')) ?? 'pbr',
  );
  const [paint, setPaint] = useState('');
  const [paintRegion, setPaintRegion] = useState('');
  const [sockets, setSockets] = useState(false);
  const [collision, setCollision] = useState(false);
  const [sweep, setSweep] = useState(false);
  const [raw, setRaw] = useState(false);
  const [interior, setInterior] = useState(false);
  const [compare, setCompare] = useState(false);
  const [fov, setFov] = useState(() => modelFov(id));
  const [detail, setDetail] = useState(1);
  const [count, setCount] = useState(() => {
    const value = Number(params.get('count'));
    return Number.isInteger(value) && value >= 1 && value <= 128 ? value : 24;
  });
  const [instanced, setInstanced] = useState(true);
  const [alternate, setAlternate] = useState('');
  const [animatedCount, setAnimatedCount] = useState(0);
  const [mixedLod, setMixedLod] = useState(false);
  const clips = results.clips.get(id) ?? [];
  const [animation, setAnimation] = useState(
    () => clips.find((a) => a.name === (target?.clip ?? params.get('clip')))?.name ?? '',
  );
  const stage = records.get(animation ? clipKey(id, animation) : modelKey(entry))?.stage;
  const comparable =
    stage && isActor(id) && (!animation || studyMotions(id).some((name) => name === animation));
  const [intensity, setIntensity] = useState(1);
  const [capture, setCapture] = useState(0);
  const [report, setReport] = useState('');
  const [readout, setReadout] = useState<Readout>({ status: 'Loading asset' });
  useAssetLink('models', {
    asset: id,
    mode,
    clip: animation,
    light: lighting === 'Studio' ? undefined : lighting,
    material: inspection === 'pbr' ? undefined : inspection,
    lod: lod === 'auto' ? undefined : lod,
    count: mode === 'Stress' ? count : undefined,
  });
  const cameraKey = compare
    ? `factory/${id}`
    : mode === 'Stress'
      ? `stress/${id}/${count}`
      : `model/${id}`;
  function changeFov(value: number) {
    setFov(value);
    try {
      sessionStorage.setItem(fovKey + id, String(value));
    } catch {
      // Session storage is optional.
    }
  }
  const choose = (next: string) => {
    if (productionAsset(next).category === 'character' && mode === 'Stress') chooseMode('Showroom');
    if (next === id) return;
    setId(next);
    setRaw(false);
    setFov(modelFov(next));
    if (next === alternate) setAlternate('');
    setCapture(0);
    setReadout({ status: 'Loading asset' });
    setPaintRegion('');
    setAnimation('');
    setInterior(false);
    setLod('auto');
    setReport('');
  };
  const extent =
    Math.max(...entry.dimensions) * 0.5 * (mode === 'Stress' ? Math.sqrt(count) * 1.15 : 1);
  return (
    <main
      aria-label="3D Models"
      className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] bg-space px-[1.65vw] font-mono text-phosphor"
    >
      <FpsReadout fps={readout.fps} />
      <nav
        aria-label="Model categories"
        className="flex justify-center gap-[.6vw] border-b border-[#598880] py-1"
      >
        {modelGroups.map(({ category, label, items }) => (
          <button
            type="button"
            className={categoryButton}
            key={category}
            aria-pressed={group.category === category}
            disabled={!items.length}
            title={items.length ? undefined : 'No models available'}
            onClick={() => {
              const first = items[0];
              if (first && group.category !== category) choose(first.id);
              toggle(true);
            }}
          >
            {items.length ? label : `${label} (0)`}
          </button>
        ))}
      </nav>
      <div className="relative flex min-h-0 gap-2">
        <TestRealmPanel
          title="3D Models"
          info="Select a model to inspect its materials and level of detail. Use Stress to compare multiple instances."
          bindings={[
            ['Drag', 'Orbit the model'],
            ['Scroll', 'Adjust camera distance'],
          ]}
        >
          <LabSelector
            value={mode}
            onChange={(next) => chooseMode(next as (typeof modes)[number])}
            onReset={() => {
              resetCamera(cameraKey);
              changeFov(49);
              setSweep(false);
              setReport('');
              setCapture(0);
              setReadout({ status: 'Loading asset' });
              setRevision((value) => value + 1);
            }}
          >
            {modes.map((name) => (
              <option key={name} disabled={name === 'Stress' && entry.category === 'character'}>
                {name}
              </option>
            ))}
          </LabSelector>
          <label className="block text-phosphor-dim">
            Asset
            <select
              className={panelInput}
              value={id}
              onChange={(event) => choose(event.currentTarget.value)}
            >
              {modelGroups.map(({ category, label, items }) => (
                <optgroup key={category} label={label}>
                  {items.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2 text-phosphor-dim">
            <label>
              Lighting
              <select
                className={panelInput}
                value={lighting}
                onChange={(event) =>
                  setLighting(event.currentTarget.value as keyof typeof settings)
                }
              >
                {Object.keys(settings).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            {mode === 'Materials' ? (
              <label>
                Material channel
                <select
                  className={panelInput}
                  value={inspection}
                  onChange={(event) =>
                    setInspection(event.currentTarget.value as InspectionMaterial)
                  }
                >
                  {finishes.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            ) : mode === 'Stress' ? (
              <InstrumentButton
                className="self-end"
                aria-pressed={instanced}
                onClick={() => setInstanced(!instanced)}
              >
                Instancing
              </InstrumentButton>
            ) : (
              <label>
                Level of detail
                <select
                  className={panelInput}
                  value={lod}
                  onChange={(event) =>
                    setLod(
                      event.currentTarget.value === 'auto'
                        ? 'auto'
                        : Number(event.currentTarget.value),
                    )
                  }
                >
                  <option value="auto">Automatic</option>
                  {entry.lods.map((level, index) => (
                    <option key={level.node} value={index}>
                      {level.node}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {mode === 'Stress' && (
            <label className="block text-phosphor-dim">
              Asset count
              <input
                type="number"
                min={1}
                max={128}
                value={count}
                className={panelInput}
                onChange={(event) =>
                  setCount(Math.min(128, Math.max(1, Math.floor(Number(event.target.value)))))
                }
              />
            </label>
          )}
          {mode === 'LOD' && (
            <InstrumentButton aria-pressed={sweep} onClick={() => setSweep(!sweep)}>
              Repeat approach and departure
            </InstrumentButton>
          )}
          {mode === 'Materials' && (
            <InstrumentButton aria-pressed={compare} onClick={() => setCompare(!compare)}>
              Compare with factory PBR
            </InstrumentButton>
          )}
        </TestRealmPanel>
        {catalogue && (
          <aside
            aria-label="Production catalogue"
            className="flex min-h-0 w-[clamp(210px,21vw,340px)] shrink-0 flex-col gap-2 border-r border-line pt-2 pr-2.5"
          >
            <CatalogueList
              key={group.category}
              label={group.label}
              search="Search models"
              memory={searches}
              pictures
              entries={group.items.map((row) => ({
                ...row,
                marker: <ProductionPreview id={row.id} />,
              }))}
              value={id}
              select={choose}
            />
          </aside>
        )}
        <aside
          aria-label="Model controls"
          className="order-last w-[clamp(240px,21vw,330px)] shrink-0 overflow-auto border-l border-line bg-console px-4 py-3 [scrollbar-width:thin]"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm text-instrument">{entry.name}</h2>
            <UsageButton item={modelKey(entry)} compact />
          </div>
          <p className="mb-3 text-xs text-phosphor-dim">{entry.role}</p>
          <TestInGame item={records.get(modelKey(entry))} />
          <div className="grid gap-3">
            <Field name="Category">
              <select
                className={inputClass}
                value={group.category}
                onChange={(event) => {
                  const first = modelGroups.find((item) => item.category === event.target.value)
                    ?.items[0];
                  if (first) choose(first.id);
                }}
              >
                {modelGroups.map(({ category, label, items }) => (
                  <option key={category} value={category} disabled={!items.length}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field name="Asset">
              <select
                className={inputClass}
                value={id}
                onChange={(event) => choose(event.target.value)}
              >
                {group.items.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field name="Lighting">
              <select
                className={inputClass}
                value={lighting}
                onChange={(event) => setLighting(event.target.value as keyof typeof settings)}
              >
                {Object.keys(settings).map((preset) => (
                  <option key={preset}>{preset}</option>
                ))}
              </select>
            </Field>
            <Field name="Background">
              <select
                className={inputClass}
                value={backdrop}
                onChange={(event) => setBackdrop(event.target.value)}
              >
                <option value="">Lighting preset</option>
                <option value="#0b1017">Dark</option>
                <option value="#939da5">Neutral</option>
              </select>
            </Field>
            <Field name="Level of detail">
              <select
                className={inputClass}
                value={lod}
                onChange={(event) =>
                  setLod(event.target.value === 'auto' ? 'auto' : Number(event.target.value))
                }
              >
                <option value="auto">Automatic</option>
                {entry.lods.map((level, index) => (
                  <option key={level.node} value={index}>
                    {level.node}
                  </option>
                ))}
              </select>
            </Field>
            <Field name="Material channel">
              <select
                className={inputClass}
                value={inspection}
                onChange={(event) => setInspection(event.target.value as InspectionMaterial)}
              >
                {finishes.map((finish) => (
                  <option key={finish}>{finish}</option>
                ))}
              </select>
            </Field>
            <Field name="Paint color">
              <select
                className={inputClass}
                value={paint}
                onChange={(event) => setPaint(event.target.value)}
              >
                <option value="">Manufacturer</option>
                <option value="#b23e19">Oxide</option>
                <option value="#198d86">Marine</option>
                <option value="#949493">Neutral</option>
              </select>
            </Field>
            {entry.paint.length > 0 && (
              <Field name="Paint region">
                <select
                  className={inputClass}
                  value={paintRegion}
                  onChange={(event) => setPaintRegion(event.target.value)}
                >
                  <option value="">All customizable regions</option>
                  {entry.paint.map((region) => (
                    <option key={region}>{region}</option>
                  ))}
                </select>
              </Field>
            )}
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field name="Animation">
                  <select
                    className={inputClass}
                    value={animation}
                    onChange={(event) => setAnimation(event.target.value)}
                  >
                    <option value="">Stopped</option>
                    {clips.map((clip) => (
                      <option key={clip.name}>{clip.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
              {animation && <UsageButton item={clipKey(id, animation)} compact />}
            </div>
            {stage && comparable && (
              <InstrumentButton onClick={() => navigate({ ...stage, course: 'motion-review' })}>
                Compare motion ↗
              </InstrumentButton>
            )}
            <label className="text-xs">
              <input
                type="checkbox"
                checked={sockets}
                onChange={(event) => setSockets(event.target.checked)}
              />{' '}
              Attachment points
            </label>
            <label className="text-xs">
              <input
                type="checkbox"
                checked={collision}
                onChange={(event) => setCollision(event.target.checked)}
              />{' '}
              Collision proxies
            </label>
            {entry.category === 'spacecraft' && (
              <label className="text-xs">
                <input
                  type="checkbox"
                  checked={interior}
                  onChange={(event) => setInterior(event.target.checked)}
                />{' '}
                Cockpit interior
              </label>
            )}
            {(mode === 'Materials' || mode === 'Stress') && (
              <label className="text-xs">
                <input
                  type="checkbox"
                  checked={raw}
                  onChange={(event) => setRaw(event.target.checked)}
                />{' '}
                Raw export from benchmark workspace
              </label>
            )}
            {mode === 'Materials' && (
              <label className="text-xs">
                <input
                  type="checkbox"
                  checked={compare}
                  onChange={(event) => setCompare(event.target.checked)}
                />{' '}
                Compare with factory PBR
              </label>
            )}
            {mode !== 'Showroom' && (
              <Field name="Field of view">
                <input
                  className="w-full"
                  type="range"
                  min="25"
                  max="90"
                  value={fov}
                  onChange={(event) => changeFov(Number(event.target.value))}
                />
              </Field>
            )}
            {mode === 'LOD' && (
              <>
                <label className="text-xs">
                  <input
                    type="checkbox"
                    checked={sweep}
                    onChange={(event) => setSweep(event.target.checked)}
                  />{' '}
                  Repeat approach and departure
                </label>
                <Field name="Projected detail">
                  <select
                    className={inputClass}
                    value={detail}
                    onChange={(event) => setDetail(Number(event.target.value))}
                  >
                    <option value=".6">Low</option>
                    <option value="1">Standard</option>
                    <option value="1.5">High</option>
                  </select>
                </Field>
              </>
            )}
            {mode === 'Stress' && (
              <>
                <Field name="Asset count">
                  <input
                    className={inputClass}
                    type="number"
                    min="1"
                    max="128"
                    value={count}
                    onChange={(event) =>
                      setCount(Math.min(128, Math.max(1, Math.floor(Number(event.target.value)))))
                    }
                  />
                </Field>
                <label className="text-xs">
                  <input
                    type="checkbox"
                    checked={instanced}
                    onChange={(event) => setInstanced(event.target.checked)}
                  />{' '}
                  GPU instancing
                </label>
                <Field name="Comparison asset">
                  <select
                    className={inputClass}
                    value={alternate}
                    onChange={(event) => setAlternate(event.target.value)}
                  >
                    <option value="">Single asset</option>
                    {entries
                      .filter((asset) => asset.id !== id)
                      .map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          {asset.name}
                        </option>
                      ))}
                  </select>
                </Field>
                {alternate && (
                  <div className="flex justify-between text-xs">
                    Comparison usage{' '}
                    <UsageButton item={modelKey(productionAsset(alternate))} compact />
                  </div>
                )}
                <Field name="Animated copies">
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    max="8"
                    value={animatedCount}
                    onChange={(event) =>
                      setAnimatedCount(
                        Math.min(8, Math.max(0, Math.floor(Number(event.target.value)))),
                      )
                    }
                  />
                </Field>
                <label className="text-xs">
                  <input
                    type="checkbox"
                    checked={mixedLod}
                    onChange={(event) => setMixedLod(event.target.checked)}
                  />{' '}
                  Include a distant LOD sample
                </label>
                <Field name="Lighting intensity">
                  <input
                    className="w-full"
                    type="range"
                    min=".25"
                    max="2"
                    step=".25"
                    value={intensity}
                    onChange={(event) => setIntensity(Number(event.target.value))}
                  />
                </Field>
              </>
            )}
            <InstrumentButton
              onClick={() => {
                setReport('');
                setCapture((value) => value + 1);
              }}
            >
              Record 60-second frame sample
            </InstrumentButton>
            <output
              aria-label="Frame capture"
              className="select-text break-all text-xs text-phosphor-dim"
            >
              {report}
            </output>
          </div>
        </aside>
        <section className="relative min-w-0 flex-1" aria-label="Asset viewport">
          <SceneErrorBoundary key={revision}>
            <SceneCanvas
              key={`${id}:${mode}:${mode === 'Stress' ? count : 1}`}
              cameraSettings={{
                position: [extent * orbitX, extent * 0.85, extent * orbitZ],
                fov,
                near: 0.025,
                far: extent * 1400,
              }}
              label="Interactive production asset viewport"
              onContextLost={() => setReadout({ status: 'WebGL context lost' })}
            >
              <InspectionKey.Provider value={cameraKey}>
                <Stage
                  {...{
                    id,
                    mode,
                    lighting,
                    backdrop,
                    lod,
                    inspection,
                    paint,
                    paintRegion,
                    sockets,
                    collision,
                    raw,
                    sweep,
                    fov,
                    detail,
                    count,
                    instanced,
                    alternate,
                    animatedCount,
                    mixedLod,
                    animation,
                    intensity,
                    compare,
                    interior,
                    capture,
                    onCapture: setReport,
                    onReadout: setReadout,
                  }}
                />
              </InspectionKey.Provider>
            </SceneCanvas>
          </SceneErrorBoundary>
          <p id="scene-instructions" className="sr-only">
            Drag to orbit · Scroll to zoom
          </p>
          <output
            aria-label="Asset statistics"
            data-readout={JSON.stringify(readout)}
            className="pointer-events-none absolute right-4 top-4 bg-console/85 p-3 text-xs"
          >
            <strong>{readout.status}</strong>
            <br />
            {entry.dimensions.map((value) => value.toFixed(2)).join(' × ')} m
            <br />
            {readout.triangles ?? 0} triangles · {readout.calls ?? 0} draws
            <br />
            {readout.textureMiB?.toFixed(2) ?? '—'} MiB textures
          </output>
          <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="max-w-[72%] bg-space/85 p-1">
              <CatalogueToggle open={catalogue} toggle={() => toggle(!catalogue)}>
                {entry.name}
              </CatalogueToggle>
            </div>
            {stage && <InstrumentButton onClick={onStage}>Character stage ↗</InstrumentButton>}
          </div>
        </section>
      </div>
      <nav
        aria-label="Production modes"
        className="flex justify-start gap-[.6vw] border-t border-[#598880] py-1"
      >
        {modes.map((item) => (
          <button
            type="button"
            className={categoryButton}
            key={item}
            disabled={item === 'Stress' && entry.category === 'character'}
            aria-pressed={mode === item}
            onClick={() => chooseMode(item)}
          >
            {item}
          </button>
        ))}
      </nav>
    </main>
  );
}
