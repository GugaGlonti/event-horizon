import { OrthographicCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { Group, SkinnedMesh, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import {
  runSpeed,
  runStride,
  walkSpeed,
  walkStride,
} from '@/engine/characters/CharacterController';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { createShadowDepthMaterial } from '@/engine/rendering/shadowDepth';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { option } from '@/features/assets/assetLinks';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import { useUsage } from '@/features/assets/UsagePanel';
import {
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { illustratedCoat } from './illustratedCoat';
import {
  familyOf,
  isActor,
  isBear,
  motionActors,
  originalMotion,
  type StudyActor,
  type StudyMotion,
  studyActors,
  studyMotions,
  studyTiming,
  transition,
} from './motionStudy';
import { dressPilot, standard } from './pilotAppearance';
import { StudyJoints, StudyTrack } from './StudyGuides';
import { characterMotion } from './studyClip';
import { bone } from './studyLeg';

export function reviewSelection(id?: string | null, clip?: string | null) {
  const actor = option(motionActors, id ?? null) ?? studyActors[0];
  return {
    actor,
    motion:
      option<StudyMotion>(studyMotions(actor), clip ?? null) ?? studyMotions(actor)[0] ?? 'Idle',
  };
}

type Selection = ReturnType<typeof reviewSelection>;
interface Playback extends Selection {
  time: RefObject<number>;
  slider: RefObject<HTMLInputElement | null>;
  playing: boolean;
  speed: number;
  match: boolean;
  bones: boolean;
  track: boolean;
  angle: number;
}

function timing({ actor, motion }: Selection) {
  const name = originalMotion(motion);
  const clip = productionAsset(actor).animations.find((a) => a.name === name);
  if (!clip) throw new Error(`Missing ${actor} / ${name}`);
  const before =
    familyOf(actor) !== 'dogs' && !isBear(actor)
      ? clip.seconds
      : name === 'Run'
        ? isBear(actor)
          ? clip.seconds / 4
          : runStride / runSpeed
        : name === 'Walk' && !isBear(actor)
          ? walkStride / walkSpeed
          : clip.seconds;
  const { seconds: after, stride } = studyTiming(actor, motion, clip.seconds);
  return { before, after, stride };
}

function view({ motion }: Selection) {
  if (['Walk', 'Run', 'Pounce', 'Jump', 'Crouch'].includes(motion)) return -1.45;
  if (motion === 'Sit' || motion === 'Stand' || motion === 'Climb') return -2.13;
  if (motion === 'Slither') return -1.92;
  return motion === 'Grasp' ? -2.41 : -2.8;
}

function cyclePhase(seconds: number, duration: number, once: boolean, period: number) {
  return once ? Math.min(1, (seconds % period) / duration) : (seconds / duration) % 1;
}

function Pair({ asset, playback }: { asset: LoadedProductionAsset; playback: Playback }) {
  const { actor, motion, playing, speed, match, slider, time, angle, bones } = playback;
  const { before, after, stride } = timing(playback);
  const once = transition(motion);
  const period = Math.max(after, match ? after : before) + 0.46;
  const [shadow] = useState(createShadowDepthMaterial);
  useEffect(() => () => shadow.dispose(), [shadow]);
  const left = useRef<Group>(null),
    right = useRef<Group>(null);
  const { width, height } = useThree((s) => s.size);
  const { original, source, clip, pad, leg, release } = useMemo(() => {
    const gltf = asset.gltf;
    const source = gltf.animations.find((a) => a.name === originalMotion(motion));
    if (!source) throw Error('Missing source motion');
    const scene = clone(gltf.scene);
    if (!(scene instanceof Group)) throw Error('Missing study group');
    const undress = actor === 'crew-pilot' ? dressPilot(scene, standard) : undefined;
    const clip = characterMotion(actor, gltf.scene, source, motion);
    return {
      original: { ...asset, gltf: { ...gltf, scene } },
      source,
      clip,
      leg: bone(scene, 'Seat').position.y,
      pad:
        (scene.getObjectByName('HindPawL') ?? scene.getObjectByName('FootL'))?.getWorldPosition(
          new Vector3(),
        ).y ?? 0,
      release: () => {
        undress?.();
        scene.traverse((o) => {
          if (o instanceof SkinnedMesh) o.skeleton.dispose();
        });
      },
    };
  }, [asset, actor, motion]);
  useEffect(() => release, [release]);
  const [, tall, long] = asset.entry.dimensions;
  const size = isBear(actor) ? tall : Math.max(long, tall * 1.6);
  // Source GLBs bake breed proportions into the limbs and their stride distances.
  const sourceRun = originalMotion(motion) === 'Run';
  const originalStride =
    familyOf(actor) === 'felines'
      ? ((sourceRun ? 1.51 : 0.49) * leg) / 0.409
      : isBear(actor)
        ? ((sourceRun ? 2.34 : 0.72) * leg) / 0.72
        : ((sourceRun ? runStride : walkStride) * (leg - pad)) / 0.369;

  const jump = motion === 'Jump';
  const low = isBear(actor) && motion === 'Run';
  // Frame the full reach of both takes, including the owl's outer primaries.
  const wings = familyOf(actor) === 'birds' && ['Fly', 'Takeoff', 'Land', 'Jump'].includes(motion);
  const slither = motion === 'Slither';
  const elevation = slither ? 0.56 : 0.08;
  const span = slither
    ? 3.14
    : wings
      ? tall * 2.88
      : familyOf(actor) === 'primates'
        ? tall * 1.72
        : !isBear(actor) && familyOf(actor) !== 'dogs'
          ? Math.max(long * 1.52, size * 1.18)
          : size * (low ? 1.32 : 1.26);
  const upper = slither
    ? 1.57
    : wings
      ? tall * 1.61
      : motion === 'Climb'
        ? tall * 1.62
        : motion === 'Pounce'
          ? tall * 1.66
          : jump
            ? tall * 1.8
            : low
              ? tall * 0.65
              : tall * 1.12;
  const zoom = Math.min(width / (span * 2), height / (upper * 1.45));
  const offset = width / (4 * zoom);
  useFrame((_, dt) => {
    if (playing) time.current += Math.min(dt, 0.1) * speed;
    if (slider.current)
      slider.current.value = String(
        Math.min(119, Math.round(cyclePhase(time.current, after, once, period) * 120)),
      );
  }, -1);
  return (
    <>
      <OrthographicCamera
        makeDefault
        position={[0, (slither ? 0.26 : upper * 0.45) + 10 * Math.tan(elevation), 10]}
        rotation={[-elevation, 0, 0]}
        zoom={zoom}
        near={0.01}
        far={50}
      />
      <color attach="background" args={['#365369']} />
      <hemisphereLight args={['#fff6eb', '#a88e80', 1.44]} />
      <directionalLight
        position={[3, 6, 3]}
        intensity={3.05}
        color="#fff0d3"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-span * 1.55}
        shadow-camera-right={span * 1.55}
        shadow-camera-top={span * 1.55}
        shadow-camera-bottom={-span * 1.55}
        shadow-normalBias={0.004}
        shadow-bias={-0.0003}
      />
      <directionalLight position={[-2, 3, -2]} color="#bddfff" intensity={3.87} />
      <directionalLight position={[-4, 1, 3]} color="#fff6eb" intensity={0.85} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[50, 8 * size]} />
        <meshStandardMaterial color="#526f79" />
      </mesh>

      {[left, right].map((ref, i) => (
        <group
          ref={ref}
          key={ref === left ? 'before' : 'after'}
          rotation-y={angle}
          position-x={i ? offset : -offset}
        >
          {playback.track && stride > 0 && (
            <StudyTrack
              size={size}
              time={time}
              speed={i ? stride / after : originalStride / (match ? after : before)}
            />
          )}
          <ProductionAsset
            asset={original}
            comparisonClip={i ? clip : source}
            lod={0}
            shadow={shadow}
            surfaceEffect={actor === 'crew-pilot' ? undefined : illustratedCoat}
            clip={i ? motion : originalMotion(motion)}
            playing={false}
            samplePhase={() => cyclePhase(time.current, i || match ? after : before, once, period)}
          />
        </group>
      ))}
      {bones && (
        <>
          <StudyJoints root={left} pad={pad} />
          <StudyJoints root={right} pad={pad} />
        </>
      )}
    </>
  );
}

function Stage({ playback, status }: { playback: Playback; status: (s: string) => void }) {
  const loaded = useProductionAsset(productionAsset(playback.actor));
  const message =
    loaded.status === 'loading' ? 'Loading…' : loaded.status === 'error' ? loaded.error : '';
  useEffect(() => status(message), [message, status]);
  return loaded.status === 'ready' ? (
    <Pair key={playback.actor + playback.motion} asset={loaded.asset} playback={playback} />
  ) : null;
}

export function MotionReview({
  selection,
  select,
  close,
}: {
  selection: Selection;
  select: (next: Selection) => void;
  close: () => void;
}) {
  const { results } = useUsage();
  const { actor, motion } = selection;
  const reduced = useReducedMotion();
  const [play, setPlay] = useState<boolean>();
  const playing = play ?? !reduced;
  const [speed, rate] = useState(1);
  const [match, lock] = useState(false);
  const [track, setTrack] = useState(false);
  const [bones, overlay] = useState(false);
  const [angle, turn] = useState(() => view(selection));
  const [status, report] = useState('Loading…');
  const slider = useRef<HTMLInputElement>(null);
  const time = useRef(0);
  const { before, after, stride } = timing({ actor, motion });
  const once = transition(motion);
  const period = Math.max(after, match ? after : before) + 0.46;
  function change(id: StudyActor, clip: StudyMotion) {
    time.current = 0;
    const selection = reviewSelection(id, clip);
    turn(view(selection));
    select(selection);
  }
  function step(value: number) {
    setPlay(false);
    if (once) {
      time.current = ((value < 0 ? 119 : value % 120) * after) / 120;
      return;
    }
    const cycle = Math.floor(time.current / after);
    time.current = ((cycle === 0 && value < 0 ? 1 : cycle) + value / 120) * after;
  }
  return (
    <main
      className="flex h-full flex-col gap-2 bg-space px-[1.65vw] py-3 text-phosphor"
      aria-label="Motion review"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold uppercase tracking-widest text-instrument">Motion review</h2>
        <select
          aria-label="All characters"
          className="max-w-40 border border-line bg-console px-2 py-2 text-sm"
          value={actor}
          onChange={(e) => {
            if (isActor(e.target.value)) change(e.target.value, motion);
          }}
        >
          {results.review.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1">
          {studyActors.map((id) => (
            <InstrumentButton
              key={id}
              variant="hud"
              aria-pressed={actor === id}
              onClick={() => change(id, motion)}
            >
              {productionAsset(id).name}
            </InstrumentButton>
          ))}
        </div>
        <InstrumentButton onClick={close}>Return to stage</InstrumentButton>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {studyMotions(actor).map((name) => (
          <InstrumentButton
            key={name}
            variant="hud"
            aria-pressed={motion === name}
            onClick={() => change(actor, name)}
          >
            {name}
          </InstrumentButton>
        ))}
      </div>
      <section
        className="relative min-h-0 flex-1 overflow-hidden border border-line"
        aria-label="Side by side"
      >
        <SceneErrorBoundary onError={() => report('Renderer unavailable')}>
          <SceneCanvas
            label="Original and revised motion"
            shadows="percentage"
            onContextLost={() => report('Renderer lost')}
          >
            <Stage
              playback={{ actor, motion, slider, time, playing, speed, match, bones, angle, track }}
              status={report}
            />
          </SceneCanvas>
        </SceneErrorBoundary>
        <div className="pointer-events-none absolute inset-0 grid grid-cols-2 text-sm uppercase tracking-widest">
          {['Before', 'After'].map((label, i) => (
            <div className="border-line p-3 last:border-l" key={label}>
              <div className="inline-block bg-space/90 px-3 py-2">
                <b className={i ? 'text-phosphor' : 'text-instrument'}>{label}</b> ·{' '}
                {i ? motion : originalMotion(motion)} · {(i || match ? after : before).toFixed(2)} s
              </div>
            </div>
          ))}
        </div>
        {status && (
          <p role="status" className="absolute inset-x-0 top-1/2 text-center">
            {status}
          </p>
        )}
        {bones && actor !== 'crew-cowl' && actor !== 'crew-torque' && actor !== 'crew-keels' && (
          <p className="pointer-events-none absolute bottom-2 left-3 bg-space/80 px-2 py-1 text-xs text-instrument">
            Amber marks{' '}
            {familyOf(actor) === 'birds' || familyOf(actor) === 'primates' ? 'feet' : 'paws'} at
            floor height
          </p>
        )}
      </section>
      <div className="flex items-center gap-2">
        <InstrumentButton onClick={() => setPlay(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </InstrumentButton>
        <InstrumentButton
          aria-label="Previous frame"
          onClick={() =>
            step(Math.min(119, Math.round(cyclePhase(time.current, after, once, period) * 120)) - 1)
          }
        >
          −1
        </InstrumentButton>
        <input
          aria-label="Revised cycle"
          type="range"
          min={0}
          max={119}
          ref={slider}
          defaultValue={0}
          className="min-w-0 flex-1 accent-phosphor"
          onChange={(event) => step(event.currentTarget.valueAsNumber)}
        />
        <InstrumentButton
          aria-label="Next frame"
          onClick={() =>
            step(Math.min(119, Math.round(cyclePhase(time.current, after, once, period) * 120)) + 1)
          }
        >
          +1
        </InstrumentButton>
        {[0.25, 0.5, 1].map((n) => (
          <InstrumentButton key={n} aria-pressed={speed === n} onClick={() => rate(n)}>
            {n}×
          </InstrumentButton>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <InstrumentButton
          aria-pressed={match}
          onClick={() => {
            time.current = cyclePhase(time.current, after, once, period) * after;
            lock(!match);
          }}
        >
          Match cycles
        </InstrumentButton>
        <InstrumentButton
          aria-pressed={track && stride > 0}
          disabled={!stride}
          onClick={() => setTrack(!track)}
        >
          Moving floor
        </InstrumentButton>
        <InstrumentButton aria-pressed={bones} onClick={() => overlay(!bones)}>
          {!isBear(actor) && familyOf(actor) !== 'dogs' ? 'Skeleton' : 'Skeleton & paws'}
        </InstrumentButton>
        <label className="flex items-center gap-2">
          View angle
          <input
            aria-label="View angle"
            type="range"
            min={-3.14}
            max={3.14}
            step={0.01}
            value={angle}
            className="accent-phosphor"
            onChange={(e) => turn(e.currentTarget.valueAsNumber)}
          />
        </label>
        <InstrumentButton onClick={() => turn(-1.45)}>Profile</InstrumentButton>
      </div>
    </main>
  );
}
