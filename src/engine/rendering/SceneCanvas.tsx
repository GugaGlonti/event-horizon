import { Canvas, type CanvasProps } from '@react-three/fiber';
import { type ReactNode, useEffect, useRef } from 'react';
import { WebGLRenderer } from 'three';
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
  frameloop = 'always',
}: SceneCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal, passive: false };
    const prevent = (event: Event) => event.preventDefault();
    node.addEventListener('contextmenu', prevent, options);
    node.addEventListener(
      'mousedown',
      (event) => {
        if (event.button === 1) event.preventDefault();
      },
      options,
    );
    // Trackpad pinch arrives as Ctrl+wheel or a WebKit gesture. Leave camera controls
    // and ordinary scrolling alone, including in panels containing a preview.
    node.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey) event.preventDefault();
      },
      options,
    );
    node.addEventListener('gesturestart', prevent, options);
    node.addEventListener('gesturechange', prevent, options);
    return () => listeners.abort();
  }, []);

  useEffect(() => {
    const node = canvas.current;
    if (!node || !onContextLost) return;
    node.addEventListener('webglcontextlost', onContextLost);
    return () => node.removeEventListener('webglcontextlost', onContextLost);
  }, [onContextLost]);

  return (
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
      {children}
    </Canvas>
  );
}
