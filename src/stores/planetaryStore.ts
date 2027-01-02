import { create } from 'zustand';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { type InstrumentDisplay, spaceDisplay } from '@/features/flight/instrumentModes';
export const usePlanetaryStore = create<{
  readout: PlanetaryReadout | null;
  display: InstrumentDisplay;
}>(() => ({
  display: spaceDisplay,
  readout: null,
}));
