import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import {
  bayCenters,
  galleryWalls,
  maxBays,
  passengerGallery,
  type Wall,
} from '@/engine/stations/passengerGallery';
import { LabSelector, panelInput, TestRealmPanel } from '@/features/realms/TestRealmPanel';
import { catalogue, type Thumbnails } from './catalogue';
import {
  type Lighting,
  lights,
  type Part,
  paintShop,
  parts,
  type Style,
  styles,
} from './fabrication';
import { FlyCamera, Gallery, LayoutCamera } from './Gallery';
import { GalleryWalk } from './GalleryWalk';
import { galleryFinish, rigLights, studio } from './galleryLighting';
import { Inspection } from './Inspection';
import { Outlook } from './Outlook';
import { passengerParts } from './passengerParts';
import { plateFinish } from './plateFinish';

const cameraSettings = {
  position: [0, 5, 20] as [number, number, number],
  fov: 27,
  near: 0.025,
  far: 420,
};
const modes = ['Exploded', 'Assembled', 'Layout', 'Walkthrough', 'Fly'] as const;
type Mode = (typeof modes)[number];
interface Options {
  mode: Mode;
  part: Part | null;
  style: Style;
  light: Lighting;
  walls: readonly Wall[];
  gated: boolean;
  diagnostics: boolean;
  onError: (reason: string) => void;
  onImages: (images: Thumbnails) => void;
}
function Stage({
  mode,
  part,
  style,
  light,
  walls,
  gated,
  diagnostics,
  onImages,
  onError,
}: Options) {
  const { gl, scene } = useThree();
  const walk = mode === 'Walkthrough';
  const grain = useMemo(plateFinish, []);
  useEffect(() => () => grain.dispose(), [grain]);
  const { shop, kit, finish } = useMemo(() => {
    const shop = paintShop(style, light);
    const finish = galleryFinish(shop, walk, grain);
    return { shop, kit: passengerParts(shop), finish };
  }, [style, light, walk, grain]);
  const flight = mode === 'Fly';
  const preview = mode === 'Exploded' || mode === 'Assembled';
  const gallery = useMemo(() => passengerGallery(walls, gated), [walls, gated]);

  const illumination = useMemo(() => rigLights(light, style), [light, style]);
  useLayoutEffect(() => studio(gl, scene), [gl, scene]);
  useLayoutEffect(() => {
    scene.environmentIntensity = light === 'Daylight' ? 0.41 : light === 'Blackout' ? 0.018 : 0.21;
  }, [scene, light]);
  useLayoutEffect(() => {
    if (preview) onImages(catalogue(gl, scene, kit.models, shop));
  }, [gl, scene, preview, onImages, kit, shop]);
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
      {preview ? (
        <Inspection
          dark={light === 'Blackout'}
          models={kit.models}
          exploded={mode === 'Exploded'}
          part={part}
        />
      ) : (
        <>
          <Gallery
            gallery={gallery}
            models={kit.models}
            shop={shop}
            finish={finish}
            diagnostics={diagnostics}
            cutaway={mode === 'Layout'}
          />
          {(walk || flight) && <Outlook shop={shop} />}
          {walk ? (
            <GalleryWalk
              shadowPass={finish.shadow}
              gallery={gallery}
              shop={shop}
              onError={onError}
            />
          ) : flight ? (
            <FlyCamera />
          ) : (
            <LayoutCamera gallery={gallery} />
          )}
        </>
      )}
    </>
  );
}

const button =
  'cursor-pointer uppercase tracking-[.12em] border border-transparent px-3 py-1.5 hover:text-white hover:border-[#9dd5c4] focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053] aria-pressed:bg-[#382410]/70 disabled:opacity-40';
const field =
  'cursor-pointer bg-[#06141c] px-2 py-1.5 text-inherit uppercase tracking-wider border-b border-[#598880] focus-visible:outline-2 focus-visible:outline-focus';

export function StructureLaboratory({ onLeave }: { onLeave: () => void }) {
  const [mode, setMode] = useState<Mode>('Exploded');
  const [revision, setRevision] = useState(0);
  function chooseMode(next: Mode) {
    setPart(null);
    setMode(next);
  }
  const [style, setStyle] = useState<Style>('Signature');
  const [light, setLight] = useState<Lighting>('Daylight');
  const [images, setImages] = useState<Thumbnails>({});
  const [part, setPart] = useState<Part | null>(null);
  const [gated, setGated] = useState(false);
  const [walls, setWalls] = useState(galleryWalls);
  const [diagnostics, setDiagnostics] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState('');
  const preview = mode === 'Exploded' || mode === 'Assembled';
  const immersive = mode === 'Walkthrough' || mode === 'Fly';
  const show = !(immersive && hidden);
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape') {
        if (part) setPart(null);
        else if (immersive) {
          setMode('Layout');
          setHidden(false);
        } else if (mode !== 'Exploded') setMode('Exploded');
        else onLeave();
      }
      if (immersive && e.code === 'KeyH' && !(e.target instanceof HTMLSelectElement))
        setHidden((h) => !h);
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [part, mode, immersive, onLeave]);
  return (
    <main className="relative flex h-svh flex-col overflow-hidden bg-[#06141c] px-[1.65vw] font-mono text-[clamp(11px,1vw,16px)] text-[#acf1dd]">
      {show && (
        <TestRealmPanel
          title={part ?? mode}
          info={
            immersive
              ? 'Explore the assembled passenger gallery.'
              : 'Inspect the gallery and its modular parts.'
          }
          bindings={
            immersive
              ? [
                  ['WASD', mode === 'Fly' ? 'Fly' : 'Walk'],
                  ['Shift', mode === 'Fly' ? 'Fly faster' : 'Run'],
                  ['Arrows', 'Look around'],
                  mode === 'Fly'
                    ? ['R / V', 'Rise or descend']
                    : ['Space / C', 'Jump or recenter the camera'],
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
              setPart(null);
              setRevision((value) => value + 1);
            }}
          >
            {modes.map((name) => (
              <option key={name}>{name}</option>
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
                <option value="">Entire bay</option>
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
          className={`z-10 flex min-h-14 items-center gap-[1.5vw] border-[#84c8b7] ${immersive ? 'absolute inset-x-0 top-0 bg-gradient-to-b from-black/95 to-transparent px-[1.65vw] pb-6' : 'border-b'}`}
        >
          <h1 className="text-[1.38em] font-bold tracking-[.23em] text-[#ffedcc] uppercase">
            Structure Laboratory
          </h1>
          <span className="border-l pl-[1.5vw] uppercase tracking-[.16em] max-[1300px]:mt-5">
            {part ?? (preview ? 'Passenger Gallery / Bay 01' : mode)}
          </span>
          <select
            aria-label="Finish"
            className={`ml-auto ${field}`}
            value={style}
            onChange={(e) => {
              setStyle(e.target.value as Style);
              e.target.blur();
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
              e.target.blur();
            }}
          >
            {lights.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <InstrumentButton variant="hud" onClick={onLeave}>
            Exit lab
          </InstrumentButton>
        </header>
      )}
      <div className={immersive ? 'absolute inset-0 flex' : 'flex min-h-0 flex-1 py-[1.6vh]'}>
        <div className="relative min-w-0 flex-1">
          <SceneErrorBoundary key={revision}>
            <SceneCanvas
              frameloop={immersive ? 'always' : 'demand'}
              label="Passenger gallery construction kit"
              cameraSettings={cameraSettings}
              onContextLost={() => setError('Graphics context lost. Reopen the laboratory.')}
            >
              <Stage
                mode={mode}
                part={part}
                style={style}
                light={light}
                walls={walls}
                gated={gated}
                diagnostics={diagnostics}
                onImages={setImages}
                onError={setError}
              />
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
              ← Bay 01
            </button>
          )}
        </div>
        {preview && (
          <aside
            aria-label="Parts catalogue"
            className="grid w-[36%] grid-cols-2 grid-rows-3 gap-[1vw] border-l border-[#84c8b7] pl-[1vw]"
          >
            {parts.map((p) => (
              <button
                type="button"
                key={p}
                aria-pressed={part === p}
                onClick={() => setPart(p === part ? null : p)}
                className="flex min-h-0 cursor-pointer flex-col items-center justify-center gap-1 border border-transparent pb-2 tracking-[.16em] uppercase hover:border-[#84c8b7]/50 hover:bg-[#14303a]/50 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-[#ffc053] aria-pressed:text-[#ffc053]"
              >
                {images[p] && (
                  <img
                    alt=""
                    draggable={false}
                    src={images[p].image}
                    className="min-h-0 w-full flex-1 scale-110 object-contain"
                  />
                )}
                {p}
              </button>
            ))}
          </aside>
        )}
        {mode === 'Layout' && (
          <aside
            aria-label="Gallery layout"
            className="flex w-[25%] flex-col gap-3 overflow-y-auto border-l border-[#84c8b7] pl-[1.8vw] text-[.94em] uppercase"
          >
            <h2 className="tracking-widest text-[#ffedcc]">Passenger gallery</h2>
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
            <h3 className="border-t border-[#598880] pt-3 tracking-wider">Right wall</h3>
            {walls.map((wall, i) => (
              <label key={bayCenters[i]} className="flex items-center justify-between">
                Bay 0{i + 1}
                <select
                  className={field}
                  aria-label={`Bay 0${i + 1}`}
                  value={wall}
                  onChange={(e) =>
                    setWalls(walls.map((w, j) => (j === i ? (e.target.value as Wall) : w)))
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
          </aside>
        )}
      </div>
      {error && (
        <p role="alert" className="absolute top-20 left-4 z-20 bg-black p-3 text-instrument">
          {error}
        </p>
      )}
      {show && (
        <footer
          className={`z-10 flex min-h-14 items-center gap-[.9vw] border-[#84c8b7] ${immersive ? 'absolute inset-x-0 bottom-0 bg-[#06141c]/90 px-[1.65vw]' : 'border-t'}`}
        >
          {modes.map((m) => (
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
              {m}
            </button>
          ))}
          {preview ? (
            <span className="ml-auto tracking-[.16em] text-[#81aea7] uppercase">
              {part ? images[part]?.dimensions : '6 × 4 × 4 m'}
            </span>
          ) : (
            <button
              type="button"
              aria-pressed={diagnostics}
              className={`ml-auto ${button}`}
              onClick={() => setDiagnostics(!diagnostics)}
            >
              Collision
            </button>
          )}
        </footer>
      )}
    </main>
  );
}
