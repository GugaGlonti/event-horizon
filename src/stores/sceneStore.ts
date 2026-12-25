import { create } from 'zustand';
import type { CelestialQuality } from '@/features/planets/rendering/celestialQuality';

interface SceneState {
  /** null follows the operating system's reduced-motion preference. */
  rotationEnabled: boolean | null;
  starsVisible: boolean;
  celestialQuality: CelestialQuality;
  setCelestialQuality: (quality: CelestialQuality) => void;
  setRotationEnabled: (enabled: boolean) => void;
  toggleStars: () => void;
}

// Store discrete UI choices here. Transient transforms belong in Three.js refs.
export const useSceneStore = create<SceneState>()((set) => ({
  rotationEnabled: null,
  starsVisible: true,
  celestialQuality: 'balanced',
  setCelestialQuality: (celestialQuality) => set({ celestialQuality }),
  setRotationEnabled: (rotationEnabled) => set({ rotationEnabled }),
  toggleStars: () => set((state) => ({ starsVisible: !state.starsVisible })),
}));
