import { create } from 'zustand';
import {
  type CelestialQuality,
  type GraphicsOptions,
  graphicsOptions,
  graphicsPresets,
  type QualityLevel,
  resolveGraphics,
} from '@/features/planets/rendering/celestialQuality';

interface SceneState {
  /** null follows the operating system's reduced-motion preference. */
  rotationEnabled: boolean | null;
  starsVisible: boolean;
  celestialQuality: CelestialQuality;
  customGraphics: GraphicsOptions;
  adaptiveLevel: QualityLevel;
  graphics: ReturnType<typeof resolveGraphics>;
  scanlines: boolean;
  jumpDisplay: 'compact' | 'cinematic' | 'expanded';
  cycleJumpDisplay: () => void;
  labDiagnostics: boolean;
  labDebugMode: string | null;
  labInspection: boolean;
  setCelestialQuality: (quality: CelestialQuality) => void;
  setGraphicsOption: (option: keyof GraphicsOptions, level: QualityLevel) => void;
  setAdaptiveLevel: (level: QualityLevel) => void;
  toggleScanlines: () => void;
  setRotationEnabled: (enabled: boolean | null) => void;
  toggleStars: () => void;
}

// Store discrete UI choices here. Transient transforms belong in Three.js refs.
export const useSceneStore = create<SceneState>()((set) => ({
  rotationEnabled: null,
  starsVisible: true,
  celestialQuality: 'high',
  customGraphics: graphicsOptions(2),
  adaptiveLevel: 2,
  graphics: resolveGraphics(graphicsOptions(2)),
  scanlines: true,
  jumpDisplay: 'compact',
  cycleJumpDisplay: () =>
    set(({ jumpDisplay }) => ({
      jumpDisplay:
        jumpDisplay === 'compact'
          ? 'cinematic'
          : jumpDisplay === 'cinematic'
            ? 'expanded'
            : 'compact',
    })),
  labDiagnostics: false,
  labDebugMode: null,
  labInspection: false,
  setCelestialQuality: (celestialQuality) =>
    set((state) => ({
      celestialQuality,
      adaptiveLevel: 2,
      graphics: resolveGraphics(
        celestialQuality === 'custom'
          ? state.customGraphics
          : graphicsOptions(
              celestialQuality === 'adaptive' ? 2 : graphicsPresets[celestialQuality],
            ),
      ),
    })),
  setGraphicsOption: (option, level) =>
    set((state) => {
      const customGraphics = { ...state.customGraphics, [option]: level };
      return {
        customGraphics,
        graphics: resolveGraphics(customGraphics),
        celestialQuality: 'custom',
      };
    }),
  setAdaptiveLevel: (adaptiveLevel) =>
    set((state) =>
      state.celestialQuality === 'adaptive'
        ? { adaptiveLevel, graphics: resolveGraphics(graphicsOptions(adaptiveLevel)) }
        : state,
    ),
  toggleScanlines: () => set((state) => ({ scanlines: !state.scanlines })),
  setRotationEnabled: (rotationEnabled) => set({ rotationEnabled }),
  toggleStars: () => set((state) => ({ starsVisible: !state.starsVisible })),
}));
