import { Canvas, type CanvasProps, useFrame } from '@react-three/fiber';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { WebGLRenderer } from 'three';
import { FpsReadout } from '@/components/ui/FpsReadout';
import { SceneMessage } from '@/components/ui/SceneMessage';
import { trackPhysicalLightingLookup } from './physicalLightingLookup';

interface SceneCanvasProps {
  children: ReactNode;
  onReady?: () => void;
  onContextLost?: () => void;
  cameraSettings?: CanvasProps['camera'];
  label?: string;
  stencil?: boolean;
  shadows?: CanvasProps['shadows'];
  pixelRatio?: number;
  showFps?: boolean;
  frameloop?: CanvasProps['frameloop'];
}

export const INITIAL_CAMERA_POSITION: [number, number, number] = [6, 3.2, 10];

export function SceneCanvas({
  children,
  onReady,
  onContextLost,
  cameraSettings,
  label,
  shadows = false,
  stencil = false,
  pixelRatio,
  showFps = false,
  frameloop = 'always',
}: SceneCanvasProps) {
  const frames = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node || !onContextLost) return;
    node.addEventListener('webglcontextlost', onContextLost);
    return () => node.removeEventListener('webglcontextlost', onContextLost);
  }, [onContextLost]);

  const scene = (
    <Canvas
      ref={canvas}
      shadows={shadows}
      frameloop={frameloop}
      camera={cameraSettings ?? { position: INITIAL_CAMERA_POSITION, fov: 52, near: 0.1, far: 200 }}
      onCreated={({ gl }) => {
        if (gl instanceof WebGLRenderer) trackPhysicalLightingLookup(gl);
        onReady?.();
      }}
      dpr={
        import.meta.env.DEV &&
        new URLSearchParams(window.location.search).get('verifyDpr') === '1.5'
          ? 1.5
          : (pixelRatio ?? [1, 1.5])
      }
      gl={{
        logarithmicDepthBuffer: true,
        stencil,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      }}
      fallback={
        <SceneMessage title="A window into space needs WebGL 2.">
          Open this page in a compatible browser with hardware acceleration enabled to explore the
          scene.
        </SceneMessage>
      }
      aria-label={label ?? 'Interactive 3D view of Aster, a ringed celestial object'}
      aria-describedby="scene-instructions"
    >
      <color attach="background" args={['#080b10']} />
      {showFps && <CountFrames frames={frames} />}
      {children}
    </Canvas>
  );
  return showFps ? (
    <>
      {scene}
      <SceneFps frames={frames} />
    </>
  ) : (
    scene
  );
}

function CountFrames({ frames }: { frames: RefObject<number> }) {
  useFrame(() => {
    frames.current++;
  });
  return null;
}

function SceneFps({ frames }: { frames: RefObject<number> }) {
  const [fps, setFps] = useState<number>();
  useEffect(() => {
    // Count primary frames only. An idle demand canvas must settle at zero
    // without invalidating the scene to refresh the readout.
    let start = performance.now();
    frames.current = 0;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setFps(Math.round((1000 * frames.current) / (now - start)));
      frames.current = 0;
      start = now;
    }, 500);
    return () => window.clearInterval(timer);
  }, [frames]);
  return <FpsReadout fps={fps} />;
}
