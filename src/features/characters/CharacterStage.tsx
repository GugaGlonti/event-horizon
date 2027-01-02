import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
  type ComponentRef,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Group, type Mesh, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { SuitId } from '@/engine/characters/surfacePilot';
import { createShadowDepthMaterial } from '@/engine/rendering/shadowDepth';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { InspectionKey, rememberCamera } from '@/features/assets/inspectionCamera';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import {
  acquireProductionAsset,
  type LoadedProductionAsset,
  useProductionAsset,
} from '@/features/assets/useProductionAsset';
import { CombatPreview } from './CombatPreview';
import { crew, type Family, wholeLineupLayout } from './characterLineups';
import { combatAction, combatProfile } from './combatPlayback';
import { inspectFit } from './fitReview';
import { createInkOutline, illustratedCoat } from './illustratedCoat';
import { type Appearance, dressPilot } from './pilotAppearance';
import { portraitFrame } from './portraitFrame';
import { surfaceSuit } from './surfaceSuit';

export const views = ['Lineup', 'Profile', 'Portrait', 'Twins', 'Cockpit', 'Berth'] as const;
export type View = (typeof views)[number];
export const lights = {
  Hangar: ['#11232c', '#e5f7ff', '#ffdbb0', '#78dfff', 1],
  Daylight: ['#52707e', '#fff6eb', '#fff0d3', '#bddfff', 1.25],
  Night: ['#070e1c', '#8090db', '#8acaff', '#ff9861', 0.58],
} as const;
type Fit = ReturnType<typeof inspectFit>;
interface Options {
  roster?: typeof crew;
  family?: Family;
  look: Appearance;
  suit?: SuitId;
  view: View;
  selected: number;
  clips: string[];
  lighting: keyof typeof lights;
  playing: boolean;
  samplePhase?: (phase: number) => number;
  seek?: RefObject<number | null>;
  proposal: boolean;
  onStatus: (value: string) => void;
  onFit: (value: Fit | undefined) => void;
}
const down = () => 1;

const portraitDistance: Readonly<Record<string, number>> = {
  'crew-needle': 0.7,
  'crew-shortstack': 0.69,
  'crew-latch': 0.85,
  'crew-voss': 0.82,
  'crew-kite': 0.64,
  'crew-morrow': 0.65,
  'crew-ballast': 0.94,
  'crew-corkscrew': 0.8,
  'crew-kulula': 0.99,
  'crew-whiteout': 0.78,
};

function Camera({
  view,
  actor,
  jumping,
  armed,
  slithering,
  family,
  spacing,
  layout,
  model,
  playing,
  portrait,
  roster,
}: {
  view: View;
  actor: number;
  jumping: boolean;
  armed: boolean;
  slithering: boolean;
  family: Family;
  spacing: number;
  layout: ReturnType<typeof wholeLineupLayout> | undefined;
  model: Group | undefined;
  portrait: RefObject<Group | null>;
  roster: typeof crew;
  playing: boolean;
}) {
  const ursine = family === 'bears';
  const head = useMemo(
    () =>
      model && view === 'Portrait' && !ursine && family !== 'dogs'
        ? portraitFrame(model)
        : undefined,
    [model, view, family, ursine],
  );
  const cameraKey = useContext(InspectionKey);
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera);
  const { width, height } = useThree((state) => state.size);
  const framing = useMemo(() => {
    const aspect = width / height;
    const target: [number, number, number] = [0, 0.39, 0];
    let radius = Math.max(1.95, 3.76 / aspect);
    let angle = 0;
    if (armed && view === 'Profile') {
      const [, height, length] = roster[actor]?.dimensions ?? [1, 1, 1];
      target[0] = -0.36;
      target[1] = height * 0.5;
      radius = Math.max(height * 2.1, ((length + 1.4) * 1.7) / aspect, 2.2);
      return { target, angle, radius, lift: 0.24, wide: radius, rise: 0 };
    }
    if (layout) {
      // Look down across both rows, leaving room for the nearer row in perspective.
      target[1] = layout.height * 0.5;
      const span = Math.max(layout.width / aspect, layout.height + layout.depth * 0.55);
      radius = span * 1.4 + layout.depth * 0.5;
      const lift = radius * 0.6;
      return { target, angle, radius, lift, wide: radius + 1, rise: 0.35 };
    }
    if (ursine) {
      const guga = roster[actor]?.id === 'crew-guga';
      const height = roster[actor]?.dimensions[1] ?? 2;
      const scale = height / 2.04;
      const single = view === 'Portrait' || view === 'Profile';
      target[1] = single ? height * 0.48 : 1.04;
      radius = single
        ? Math.max(3.84, 3.84 / aspect) * scale
        : Math.max(4.5, (view === 'Twins' ? 5.9 : 10.6) / aspect);
      if (view === 'Portrait') {
        target[1] = height * 0.69;
        target[2] = -0.21 * scale;
        radius = Math.max(guga ? 1.42 : 1.18, 1.47 / aspect) * scale;
        angle = guga ? 0.14 : 0.79;
      }
      const lift = view === 'Portrait' ? (guga ? 0.116 : -0.04) : 0.37;
      return { target, angle, radius, lift, wide: radius + 0.56 * scale, rise: 0.21 * scale };
    }
    if (family !== 'dogs') {
      const current = roster[actor];
      const [, size, length] = current?.dimensions ?? [1, 1, 1];
      const tallest = Math.max(...roster.map((entry) => entry.dimensions[1]));
      const span = (view === 'Twins' ? 2 : roster.length) * spacing;
      const profile = view === 'Profile';
      target[1] = (profile ? size : tallest) * 0.5;
      radius = profile
        ? Math.max(size * 1.94, (length * 1.85) / aspect, 0.52)
        : Math.max(1.95 * tallest, (span * 1.68) / aspect, 0.65);
      if (slithering && profile) {
        radius = Math.max(2.62, 5.4 / aspect);
        target[1] = 0.24;
        target[2] = 0;
        return { target, angle, radius, lift: radius * 0.43, wide: radius, rise: 0 };
      }
      if (profile && current) {
        const box = current.lods[0];
        if (box) target[2] = (box.minimum[2] + box.maximum[2]) * 0.5;
      }
      if (view === 'Portrait') {
        angle = 0.72;
        const face = head?.size;
        radius = face
          ? Math.max(0.14, face.y * 2.12, (Math.hypot(face.x, face.z) * 1.76) / aspect)
          : size;
      }
      const lift = view === 'Portrait' ? 0 : radius * 0.1;
      const rise = size * (family === 'birds' && profile ? 0.52 : 0.3);
      return { target, angle, radius, lift, wide: radius + rise * 2.9, rise };
    }
    if (roster !== crew) {
      const [, size, length] = roster[actor]?.dimensions ?? [0, 1, 1.5];
      const count = view === 'Twins' ? 2 : roster.length;
      target[1] = Math.max(...roster.map((dog) => dog.dimensions[1])) * 0.47;
      radius = Math.max(2.15, (count * 1.8 + 0.18) / aspect);
      if (view === 'Portrait') {
        const id = roster[actor]?.id;
        // A portrait is framed by ear span and muzzle, independent of leg length.
        const framing = id ? (portraitDistance[id] ?? 0.72) : 0.72;
        radius = Math.max(framing, (id === 'crew-kulula' ? 1.15 : 1) / aspect);
        angle = id === 'crew-needle' ? 0.98 : id === 'crew-kulula' ? 0.41 : 0.81;
      } else if (view === 'Profile') {
        target[1] = size * 0.48;
        radius = Math.max(size * 2.01, (length * 1.87) / aspect);
      }
      const lift =
        view === 'Portrait' ? (roster[actor]?.id === 'crew-kulula' ? 0.115 : -0.02) : 0.21;
      return { target, angle, radius, lift, wide: radius + 0.8, rise: 0.22 };
    }
    if (view === 'Portrait') {
      const scale = actor === 0 ? 0.62 : actor === 1 ? 1 : 0.82;
      target[1] = 0.602 * scale;
      target[2] = -0.318 * scale;
      radius = Math.max(actor === 0 ? 0.55 : actor === 2 ? 0.58 : 0.91, 0.95 / aspect);
      angle = actor === 1 ? 0.7 : 0.79;
    } else if (view === 'Profile') {
      target[1] = (crew[actor]?.dimensions[1] ?? 0.84) * 0.5;
      const length = crew[actor]?.dimensions[2] ?? 1.4;
      target[0] = actor === 1 ? 0.12 : 0;
      radius = Math.max(target[1] * 3.95, (length * 1.82) / aspect);
    } else if (view === 'Twins') radius = Math.max(1.96, 3 / aspect);
    else if (view === 'Cockpit') {
      target[1] = 0.66;
      target[2] = -1.42;
      radius = Math.max(2.02, 2.9 / aspect);
      angle = 0.82;
    } else if (view === 'Berth') {
      target[1] = 3.55;
      radius = Math.max(13, 17 / aspect);
      angle = 0.52;
    }
    const lift =
      view === 'Portrait' ? 0.05 : view === 'Berth' ? 1.5 : view === 'Cockpit' ? 0.88 : 0.21;
    const single = view === 'Profile' || view === 'Portrait';
    const scale = single ? (actor === 0 ? 0.62 : actor === 1 ? 1 : 0.82) : 1;
    const wide = Math.max(radius, (view === 'Portrait' ? 1.96 : 2.92) * scale);
    return { target, angle, radius, lift, wide, rise: 0.26 * scale };
  }, [
    width,
    height,
    actor,
    view,
    ursine,
    roster,
    family,
    head,
    spacing,
    layout,
    slithering,
    armed,
  ]);
  const zoom = useRef(0);
  const [focus] = useState(() => new Vector3());
  const illustratedPortrait = view === 'Portrait' && roster[actor]?.id !== 'crew-pilot';
  const ready = !!model;
  useEffect(() => {
    const { target, angle, radius, lift } = framing;
    // Back up while narrowing the field of view to keep the near ear and
    // snout in proportion with the far side of the face.
    const lens = illustratedPortrait ? 1.8 : 1;
    if (camera instanceof PerspectiveCamera) {
      camera.zoom = lens;
      camera.updateProjectionMatrix();
    }
    zoom.current = 0;
    camera.position.set(
      Math.sin(angle) * radius * lens,
      target[1] + lift * lens,
      target[2] - Math.cos(angle) * radius * lens,
    );
    orbit.current?.target.set(...target);
    camera.lookAt(...target);
    if (cameraKey && ready && orbit.current) {
      const release = rememberCamera(cameraKey, camera, orbit.current.target, zoom);
      orbit.current.update();
      return release;
    }
  }, [camera, framing, illustratedPortrait, cameraKey, ready]);
  useFrame((_, dt) => {
    const controls = orbit.current;
    if (controls && illustratedPortrait) {
      // The face moves over half a metre between sitting and running.
      const gaze = portrait.current?.getObjectByName('Gaze');
      if (!gaze) return;
      gaze.getWorldPosition(focus);
      const id = roster[actor]?.id;
      const tallEars = id === 'crew-shortstack' || id === 'crew-latch' || id === 'crew-voss';
      if (head) {
        focus.add(head.offset);
        focus.y -= head.size.y * 0.1;
      } else {
        focus.y +=
          id === 'crew-guga'
            ? -0.152
            : ursine
              ? -0.082
              : tallEars || id === 'crew-pip'
                ? 0.018
                : -0.034;
        focus.z += ursine ? 0.1 : id === 'crew-needle' ? 0.02 : 0.052;
      }
      focus.sub(controls.target).multiplyScalar(playing ? 1 - Math.exp(-18 * dt) : 1);
      controls.target.add(focus);
      camera.position.add(focus);
      controls.update();
      return;
    }
    const goal = jumping && view !== 'Cockpit' && view !== 'Berth' ? 1 : 0;
    const before = zoom.current;
    if (!controls || before === goal) return;
    // Widen around the viewer's orbit so a clip change never resets the viewing angle.
    const step = playing ? dt / 0.18 : 1;
    const after = before + Math.max(-step, Math.min(step, goal - before));
    zoom.current = after;
    const a = before * before * (3 - 2 * before);
    const b = after * after * (3 - 2 * after);
    const { radius, wide, rise } = framing;
    camera.position
      .sub(controls.target)
      .multiplyScalar((radius + b * (wide - radius)) / (radius + a * (wide - radius)));
    controls.target.y += (b - a) * rise;
    camera.position.add(controls.target);
    controls.update();
  });
  return (
    <OrbitControls
      ref={orbit}
      enableDamping={false}
      maxPolarAngle={Math.PI / 2 + Math.atan2(framing.target[1] - 0.06, framing.radius)}
      minDistance={Math.min(0.45, framing.radius * 0.55)}
      maxDistance={layout ? Math.max(25, framing.radius * 1.5) : 25}
    />
  );
}

function Deck({ berth }: { berth: boolean }) {
  return (
    <>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position-y={-0.005}>
        <planeGeometry args={[45, 45]} />
        <meshStandardMaterial color="#203442" roughness={0.89} />
      </mesh>
      <gridHelper args={[24, 48, '#406370', '#314853']} position-y={-0.002} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.001, s * (berth ? 5 : 0.57)]}>
          <boxGeometry args={[berth ? 14 : 4, 0.002, 0.025]} />
          <meshBasicMaterial color="#df9e4e" />
        </mesh>
      ))}
    </>
  );
}

function Outline({ part }: { part: Mesh }) {
  return (
    <mesh matrix={part.matrixWorld} matrixAutoUpdate={false}>
      <primitive attach="geometry" object={part.geometry} />
      <meshBasicMaterial wireframe transparent opacity={0.21} color="#6eeaff" depthWrite={false} />
    </mesh>
  );
}

function ScaleCheck({
  fit,
  ship,
  berth,
  proposal,
}: {
  fit: Fit;
  ship: LoadedProductionAsset;
  berth: boolean;
  proposal: boolean;
}) {
  if (!berth)
    return (
      <>
        <ProductionAsset asset={ship} interior />
        <Outline part={fit.canopy} />
        {proposal &&
          fit.paws.map((p) => (
            <group key={p.x} position={[p.x, p.y - 0.01, p.z]}>
              <mesh>
                <boxGeometry args={[0.099, 0.02, 0.157]} />
                <meshStandardMaterial color="#efa835" />
              </mesh>
              <mesh position={[0, -0.078, 0.066]}>
                <boxGeometry args={[0.027, 0.145, 0.024]} />
                <meshStandardMaterial color="#657884" />
              </mesh>
            </group>
          ))}
      </>
    );
  return (
    <>
      <group position-y={fit.originHeight}>
        <ProductionAsset asset={ship} lod={0} clip="LandingGear" progress={down} />
      </group>
      <mesh position={[0, fit.gap / 2, -2.3]}>
        <boxGeometry args={[0.024, fit.gap, 0.024]} />
        <meshBasicMaterial color="#ffad40" />
      </mesh>
      {proposal && (
        <group>
          <mesh position={[0, fit.gap - 0.12, 0]}>
            <boxGeometry args={[6, 0.24, 6]} />
            <meshStandardMaterial color="#687e88" />
          </mesh>
          {[-2.65, 2.65].flatMap((x) =>
            [-2.65, 2.65].map((z) => (
              <mesh key={`${x}/${z}`} position={[x, fit.gap / 2 - 0.12, z]}>
                <boxGeometry args={[0.21, fit.gap - 0.24, 0.21]} />
                <meshStandardMaterial color="#af7734" />
              </mesh>
            )),
          )}
        </group>
      )}
      {/* Metre references for the later workshop and doorway blockout. */}
      <mesh position={[-2.2, 0.18, 0]}>
        <boxGeometry args={[1.45, 0.36, 0.6]} />
        <meshStandardMaterial color="#596974" />
      </mesh>
      <mesh position={[-2.2, 0.365, 0]}>
        <boxGeometry args={[1.51, 0.03, 0.64]} />
        <meshStandardMaterial color="#ffac46" />
      </mesh>
      <mesh position={[2.3, 1.05, 0]}>
        <boxGeometry args={[1.1, 2.1, 0.12]} />
        <meshStandardMaterial color="#365062" />
      </mesh>
      <mesh position={[1.97, 0.33, -0.095]}>
        <boxGeometry args={[0.19, 0.16, 0.08]} />
        <meshStandardMaterial color="#ffac46" />
      </mesh>
      <mesh position={[0, 1.04, 0.56]}>
        <boxGeometry args={[3.5, 0.04, 0.04]} />
        <meshStandardMaterial color="#ffac46" />
      </mesh>
      {[-1.65, 1.65].map((x) => (
        <mesh key={x} position={[x, 0.52, 0.56]}>
          <boxGeometry args={[0.04, 1.04, 0.04]} />
          <meshStandardMaterial color="#94a7b0" />
        </mesh>
      ))}
    </>
  );
}

function useStageModels(roster: typeof crew) {
  const gl = useThree((state) => state.gl);
  const [loaded, setLoaded] = useState<{
    roster: typeof crew;
    models: ReturnType<typeof useProductionAsset>[];
  }>();
  useEffect(() => {
    const leases = roster.map((entry) => acquireProductionAsset(gl, entry));
    let active = true;
    Promise.all(
      leases.map(({ result }) =>
        result.then(
          (asset) => ({ status: 'ready' as const, asset }),
          (error: unknown) => ({
            status: 'error' as const,
            error: error instanceof Error ? error.message : String(error),
          }),
        ),
      ),
    ).then((models) => {
      if (active) setLoaded({ roster, models });
    });
    return () => {
      active = false;
      for (const lease of leases) lease.release();
    };
  }, [gl, roster]);
  return loaded?.roster === roster ? loaded.models : undefined;
}

export function CharacterStage({
  roster = crew,
  family = 'dogs',
  look,
  suit,
  view,
  selected,
  clips,
  lighting,
  playing,
  samplePhase,
  seek,
  proposal,
  onStatus,
  onFit,
}: Options) {
  const [shadow] = useState(createShadowDepthMaterial);
  const [ink] = useState(() => ({ ...illustratedCoat, outline: createInkOutline() }));
  useEffect(() => () => ink.outline.dispose(), [ink]);
  useEffect(() => () => shadow.dispose(), [shadow]);
  const ursine = family === 'bears';
  const reference = roster !== crew;
  const spacing = useMemo(() => {
    if (ursine) return 1.55;
    if (family === 'dogs') return reference ? 1.1 : view === 'Berth' ? 0.88 : 0.764;
    if (family === 'reptiles' && clips.includes('Slither')) return 2.24;
    if (family === 'birds') {
      // At the lineup angle, a full downstroke spans up to 3.3 folded widths.
      // A tall flightless bird on the same page needs only its standing footprint.
      return Math.max(
        ...roster.map(({ dimensions: [width, , length] }, i) => {
          const spread = ['Jump', 'Takeoff', 'Fly', 'Land', 'Dive', 'Swim'].includes(
            clips[i] ?? '',
          );
          return (spread ? width * 3.4 : width + length * 0.4) + 0.14;
        }),
      );
    }
    return Math.max(
      ...roster.map(({ dimensions: [width, , length] }) => Math.max(width, length * 0.56) + 0.14),
    );
  }, [family, roster, reference, ursine, view, clips]);
  const layout = useMemo(
    () => (view === 'Lineup' && roster.length > 4 ? wholeLineupLayout(roster, spacing) : undefined),
    [roster, spacing, view],
  );
  const shadowExtent = layout
    ? Math.hypot(layout.width, layout.depth) * 0.55
    : ursine
      ? 3.6
      : reference
        ? Math.max(2.7, spacing * 2.2)
        : 1.6;
  const portrait = useRef<Group>(null);
  // Capture a scrub before the selected actor consumes it. During playback
  // every animal keeps its own cadence, even in a mixed-size lineup.
  const shared = useRef<number | null>(null);
  useFrame(() => {
    shared.current = seek?.current ?? null;
  }, -1);
  const lineupPhase = (phase: number) => shared.current ?? phase;
  const models = useStageModels(roster);
  const original = models?.[1];
  const middle = useMemo(() => {
    if (original?.status !== 'ready' || original.asset.entry.id !== 'crew-pilot') return original;
    const { asset } = original;
    const scene = clone(asset.gltf.scene);
    if (!(scene instanceof Group))
      return { status: 'error' as const, error: 'Pilot group unavailable' };
    const release = dressPilot(scene, look);
    const gear = suit && suit !== 'flight' ? surfaceSuit(scene) : undefined;
    gear?.update(suit);
    return {
      status: 'ready' as const,
      asset: { ...asset, gltf: { ...asset.gltf, scene } },
      dispose() {
        gear?.dispose();
        release();
        scene.traverse((part) => {
          if (part instanceof SkinnedMesh) part.skeleton.dispose();
        });
      },
    };
  }, [original, look, suit]);
  useEffect(
    () => () => {
      if (middle && 'dispose' in middle) middle.dispose();
    },
    [middle],
  );
  const modelAt = (index: number) => (index === 1 ? middle : models?.[index]);
  const review = view === 'Cockpit' || view === 'Berth';
  const ship = useProductionAsset(review ? productionAsset('meridian-peregrine') : undefined);
  const active = modelAt(selected);
  const fit = useMemo(
    () =>
      review && ship.status === 'ready' && active?.status === 'ready'
        ? inspectFit(ship.asset, active.asset)
        : undefined,
    [review, ship, active],
  );
  useEffect(() => onFit(fit), [fit, onFit]);
  useEffect(() => {
    if (!models) return onStatus('Decoding models…');
    const leases = review ? [...models, ship] : models;
    const error = leases.find((item) => item.status === 'error');
    onStatus(
      error?.error ??
        (leases.every((item) => item.status === 'ready') ? 'Ready' : 'Decoding models…'),
    );
  }, [onStatus, models, review, ship]);
  const [background, sky, key, rim, intensity] = lights[lighting];
  const actors =
    view === 'Twins'
      ? [selected, selected]
      : view === 'Portrait' || view === 'Cockpit' || view === 'Profile'
        ? [selected]
        : roster.map((_, i) => i);
  return (
    <>
      <color attach="background" args={[view === 'Portrait' ? '#211a1b' : background]} />
      <fog
        attach="fog"
        args={[
          background,
          layout ? 36 : view === 'Berth' ? 18 : family === 'birds' ? 22 : reference ? 12 : 4,
          layout ? 60 : view === 'Berth' ? 30 : family === 'birds' ? 38 : reference ? 24 : 12,
        ]}
      />
      <hemisphereLight args={[sky, '#a88e80', 1.15 * intensity]} />
      <directionalLight
        position={layout ? [6, 10, -8] : [3, 5, -4]}
        color={key}
        intensity={2.45 * intensity}
        castShadow={!review}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={reference ? 1 : 4}
        shadow-camera-far={layout ? 26 : 10}
        shadow-normalBias={0.005}
        shadow-bias={-0.00035}
        shadow-radius={3}
      />
      <directionalLight position={[-2, 3, 2]} color={rim} intensity={3.1 * intensity} />
      <directionalLight position={[-4, 1, -3]} color={sky} intensity={0.68 * intensity} />
      {view !== 'Cockpit' && view !== 'Portrait' && <Deck berth={view === 'Berth'} />}
      {fit && ship.status === 'ready' && (
        <ScaleCheck proposal={proposal} fit={fit} ship={ship.asset} berth={view === 'Berth'} />
      )}
      {actors.map((id, index) => {
        const actor = modelAt(id);
        if (actor?.status !== 'ready' || (view === 'Cockpit' && !fit)) return null;
        const x = ((actors.length - 1) / 2 - index) * spacing;
        const gait = actor.asset.entry.animations.some(({ name }) => name === 'Walk')
          ? 'Walk'
          : 'Slither';
        const clip =
          view === 'Cockpit' ? 'Controls' : view === 'Twins' && index === 1 ? gait : clips[id];
        const profile = combatProfile(actor.asset.entry.id);
        const action = combatAction(actor.asset.entry.id, clip);
        return (
          <group
            key={view === 'Twins' && index === 1 ? 'twin' : actor.asset.entry.id}
            ref={view === 'Portrait' ? portrait : null}
            position={
              view === 'Cockpit' && fit ? fit.offset : (layout?.positions[index] ?? [x, 0, 0])
            }
            rotation-y={
              view === 'Profile'
                ? Math.PI / 2
                : view === 'Lineup' || view === 'Twins'
                  ? ursine
                    ? 0.32
                    : reference
                      ? 0.56
                      : 0.62
                  : 0
            }
          >
            {profile && action ? (
              <CombatPreview
                key={action}
                asset={actor.asset}
                profile={profile}
                action={action}
                playing={playing}
                samplePhase={id === selected ? samplePhase : undefined}
                shadow={shadow}
              />
            ) : (
              <ProductionAsset
                asset={actor.asset}
                surfaceEffect={
                  review || actor.asset.entry.id === 'crew-pilot'
                    ? undefined
                    : view === 'Portrait'
                      ? ink
                      : illustratedCoat
                }
                shadow={review ? undefined : shadow}
                lod={0}
                clip={clip}
                playing={playing}
                samplePhase={
                  reference && view === 'Lineup' && id !== selected && clip === clips[selected]
                    ? lineupPhase
                    : id === selected && view !== 'Cockpit' && !(view === 'Twins' && index === 1)
                      ? samplePhase
                      : undefined
                }
              />
            )}
            {view !== 'Cockpit' && view !== 'Portrait' && (
              <mesh
                rotation-x={-Math.PI / 2}
                position-y={0.003}
                scale={ursine ? [1.53, 1.64, 1] : [0.69, 1.15, 1]}
              >
                <ringGeometry args={[0.399, 0.406, 64]} />
                <meshBasicMaterial color={id === selected ? '#72f5bd' : '#698393'} />
              </mesh>
            )}
          </group>
        );
      })}
      <Camera
        playing={playing}
        portrait={portrait}
        family={family}
        spacing={spacing}
        layout={layout}
        model={active?.status === 'ready' ? active.asset.gltf.scene : undefined}
        roster={roster}
        view={view}
        actor={selected}
        armed={!!combatAction(roster[selected]?.id ?? '', clips[selected])}
        slithering={clips[selected] === 'Slither'}
        jumping={(view === 'Lineup' || view === 'Berth' ? clips : [clips[selected]]).some(
          (name) => name && ['Jump', 'Pounce', 'Takeoff', 'Fly', 'Land', 'Dive'].includes(name),
        )}
      />
    </>
  );
}
