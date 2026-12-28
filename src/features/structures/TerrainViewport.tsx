import { useThree } from '@react-three/fiber';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { PerspectiveCamera } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { rememberCamera } from '@/features/assets/inspectionCamera';
import { type buildTerrainSurvey, type TerrainMode, terrainLegend } from './terrainSurvey';

type Survey = ReturnType<typeof buildTerrainSurvey>;
export const layers: Record<TerrainMode, string> = {
  natural: 'Natural terrain',
  engineered: 'Engineered terrain',
  changes: 'Changes',
  foundations: 'Foundations',
  infrastructure: 'Streets & infrastructure',
  water: 'Water & shorelines',
  vegetation: 'Vegetation',
  complete: 'Complete',
};

// Horizontal scale at the orbit target. Always use metres and keep labels on
// round 1–2–5 intervals as the view moves or the viewport changes.
export function scaleBar(metresPerPixel: number) {
  const limit = metresPerPixel * 120;
  const base = 10 ** Math.floor(Math.log10(limit));
  const metres = base * (limit >= 5 * base ? 5 : limit >= 2 * base ? 2 : 1);
  return { metres, width: metres / metresPerPixel };
}
export type ViewAction = 'oblique' | 'plan' | 'in' | 'out';
type Readouts = {
  action: RefObject<((a: ViewAction) => void) | null>;
  scale: RefObject<HTMLDivElement | null>;
  north: RefObject<SVGSVGElement | null>;
};
const cameraSettings = { fov: 36, near: 0.8, far: 130000 };

function SurveyCamera({
  siteId,
  radius,
  elevation,
  action,
  scale,
  north,
}: { siteId: string; radius: number; elevation: number } & Readouts) {
  const { camera, gl, invalidate, size } = useThree();
  const aspect = useRef(1);
  useLayoutEffect(() => {
    aspect.current = size.width / size.height;
  }, [size]);
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.minDistance = 10;
    orbit.maxDistance = radius * 12;
    orbit.maxPolarAngle = Math.PI * 0.495;
    orbit.screenSpacePanning = false;
    function refresh() {
      if (!(camera instanceof PerspectiveCamera)) return;
      const footprint = 2 * orbit.getDistance() * Math.tan((camera.fov * Math.PI) / 360);
      if (scale.current && gl.domElement.clientHeight > 0) {
        const bar = scaleBar(footprint / gl.domElement.clientHeight);
        scale.current.style.width = `${bar.width}px`;
        scale.current.textContent = `${bar.metres.toLocaleString('en-US')} m`;
      }
      if (north.current) north.current.style.transform = `rotate(${orbit.getAzimuthalAngle()}rad)`;
      invalidate();
    }
    action.current = (mode) => {
      if (mode === 'in' || mode === 'out') {
        camera.position
          .sub(orbit.target)
          .multiplyScalar(mode === 'in' ? 0.75 : 4 / 3)
          .add(orbit.target);
      } else {
        const top = mode === 'plan';
        // The near corner projects farther from centre than the far corner.
        const shift = top ? 0 : radius * 0.14;
        orbit.target.set(0.54 * shift, elevation, shift);
        const d = radius * (top ? 3.5 : 4.25) * Math.max(1, (top ? 1 : 1.13) / aspect.current);
        camera.position
          .set(top ? 0 : 0.54, top ? 1 : 1.22, top ? 0.0001 : 1)
          .setLength(d)
          .add(orbit.target);
      }
      orbit.update();
      refresh();
    };
    action.current('oblique');
    const release = rememberCamera(`terrain/${siteId}`, camera, orbit.target);
    orbit.update();
    refresh();
    orbit.addEventListener('change', refresh);
    const observer = new ResizeObserver(refresh);
    observer.observe(gl.domElement);
    return () => {
      release();
      action.current = null;
      observer.disconnect();
      orbit.removeEventListener('change', refresh);
      orbit.dispose();
    };
  }, [camera, gl, radius, elevation, action, scale, north, invalidate, siteId]);
  return null;
}

export function SurveyStage({
  siteId,
  survey,
  mode,
  hidden,
  action,
}: {
  siteId: string;
  survey: Survey;
  mode: TerrainMode;
  hidden: boolean;
  action: Readouts['action'];
}) {
  const north = useRef<SVGSVGElement>(null);
  const scale = useRef<HTMLDivElement>(null);
  const [lost, setLost] = useState(false);
  // A fixed reference height keeps the same camera across layers and growth stages.
  const [elevation] = useState((survey.naturalY + survey.targetY) / 2);
  return (
    <section
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-[#06131d]"
      data-terrain-mode={mode}
    >
      <SceneErrorBoundary>
        {lost ? (
          <p role="alert">Graphics context lost. Reopen Terrain &amp; Foundations.</p>
        ) : (
          <SceneCanvas
            label={`${layers[mode]} survey`}
            cameraSettings={cameraSettings}
            frameloop="demand"
            onContextLost={() => setLost(true)}
          >
            <color attach="background" args={['#071720']} />
            <hemisphereLight args={['#fff0da', '#acc5da', 1.58]} />
            <directionalLight color="#ffedd6" intensity={1.85} position={[-6, 8, 4]} />
            <SurveyCamera
              siteId={siteId}
              radius={survey.radius}
              elevation={elevation}
              action={action}
              scale={scale}
              north={north}
            />
            <primitive object={survey.layers[mode]} dispose={null} />
          </SceneCanvas>
        )}
      </SceneErrorBoundary>
      <div hidden={hidden} className="pointer-events-none absolute inset-0 text-[.9em]">
        <div className="absolute left-3 top-3 border-l-2 border-[#ffc053] bg-[#06141c]/90 px-3 py-2">
          <h3 className="mb-1 uppercase tracking-widest text-[#ffcf82]">{layers[mode]}</h3>
          {terrainLegend[mode].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2 leading-5 text-[#daece7]">
              <span
                aria-hidden
                className="size-2.5 border border-white/30"
                style={{ backgroundColor: color }}
              />
              {label}
            </div>
          ))}
        </div>
        <div
          className="absolute top-3 right-3 text-center text-[#ffe3ae]"
          role="img"
          aria-label="North"
        >
          <svg width="40" height="40" ref={north} viewBox="-20 -20 40 40" aria-hidden="true">
            <circle r="18" stroke="#77a49e" fill="#06141c" opacity=".8" />
            <path d="M0 -15L7 9L0 5L-7 9Z" fill="#ffbf61" />
            <path d="M0 -15V5L-7 9Z" fill="#fff2cd" />
          </svg>
          N
        </div>
        <div className="absolute bottom-3 left-3 bg-[#06141c]/90 p-2 text-center text-[#c8eee2]">
          <div
            ref={scale}
            className="whitespace-nowrap border-b-2 border-x-[1px] border-[#9bc9bd] pb-1"
          />
        </div>
      </div>
    </section>
  );
}
