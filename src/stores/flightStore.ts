import { create } from 'zustand';
import type {
  CollisionHazard,
  CollisionWarning,
  TerrainProfile,
} from '@/engine/simulation/collisionForecast';
import type { FlightTelemetry } from '@/engine/simulation/flightTypes';
import type { ManeuverPreview } from '@/engine/simulation/ManeuverForecast';
import type { PlanetBraking } from '@/engine/simulation/planetBraking';
import { type ComputerVoice, defaultComputerVoice } from '@/features/characters/computerVoice';
import type { Deck } from '@/features/flight/cockpit/deck';
import type { ContextAction } from '@/features/flight/contextAction';
import { getSpeedTrend, type SpeedTrend } from '@/features/flight/flightInstruments';

export type CameraMode = 'chase' | 'cockpit' | 'rear' | 'cinematic';
export type FlightPhase = 'ready' | 'flying' | 'paused';
export type ContextFeedback = {
  message: string;
  status: 'confirmed' | 'pending' | 'blocked';
  navigation?: true;
};

interface CollisionManeuverReadout {
  readonly turnRate: number;
  readonly availableTurnRate: number;
  readonly clearance: number | null;
  readonly bestClearance: number | null;
  readonly crossing: string | null;
  readonly action: ManeuverPreview['action'];
}

interface CollisionAdvisory {
  readonly closePass: string | null;
  readonly maneuver: CollisionManeuverReadout | null;
}

const nextCameraMode: Record<CameraMode, CameraMode> = {
  chase: 'cockpit',
  cockpit: 'rear',
  rear: 'cinematic',
  cinematic: 'chase',
};

export const instrumentPages = ['Drive', 'Route', 'Weapons', 'Ops', 'Planet'] as const;
export type InstrumentPage = (typeof instrumentPages)[number];

interface FlightState {
  instrumentPage: InstrumentPage | null;
  instrumentSheet: number;
  phase: FlightPhase;
  pauseMenuOpen: boolean;
  pauseWhenUnfocused: boolean;
  cameraMode: CameraMode;
  panelProfile: boolean;
  fittedDeck: Deck | null;
  engineSound: boolean;
  collisionSound: boolean;
  speechEnabled: boolean;
  speechVolume: number;
  computerVoice: ComputerVoice;
  rendererReady: boolean;
  notice: string | null;
  destinationFuel: { range: number; warning: boolean } | null;
  planetBraking: (PlanetBraking & { readonly braking: boolean }) | null;
  terrainProfile: TerrainProfile | null;
  collisionHazard: CollisionHazard | null;
  collisionWarning: CollisionWarning | null;
  collisionAdvisory: CollisionAdvisory | null;
  contextAction: ContextAction | null;
  contextFeedback: ContextFeedback | null;
  telemetry: FlightTelemetry;
  speedTrend: SpeedTrend;
  setFlightActive: (active: boolean) => void;
  toggleCamera: () => void;
  setRendererReady: (ready: boolean) => void;
  setNotice: (notice: string) => void;
  publishTelemetry: (telemetry: FlightTelemetry, seconds?: number) => void;
}

export const useFlightStore = create<FlightState>()((set) => ({
  phase: 'ready',
  pauseMenuOpen: false,
  pauseWhenUnfocused: false,
  cameraMode: 'chase',
  panelProfile: false,
  fittedDeck: null,
  instrumentPage: null,
  instrumentSheet: 0,
  engineSound: true,
  collisionSound: true,
  speechEnabled: true,
  speechVolume: 0.9,
  computerVoice: defaultComputerVoice,
  rendererReady: false,
  notice: null,
  destinationFuel: null,
  planetBraking: null,
  terrainProfile: null,
  collisionHazard: null,
  collisionWarning: null,
  collisionAdvisory: null,
  contextAction: null,
  contextFeedback: null,
  speedTrend: 'steady',
  telemetry: {
    speed: 0,
    throttle: 0,
    fuel: 1,
    fuelBurnRate: 0,
    boostReady: false,
    boosting: false,
    heading: 0,
    pitch: 0,
    selectedThrottle: 0,
    sublightLimit: 0,
    brakingDistance: 0,
    brakingForCombat: false,
    combatActive: false,
    assistance: true,
    distance: 0,
  },
  setFlightActive: (active) =>
    set((state) => ({
      speedTrend: 'steady',
      contextFeedback: null,
      destinationFuel: null,
      planetBraking: null,
      terrainProfile: null,
      collisionHazard: null,
      collisionWarning: null,
      collisionAdvisory: null,
      phase: active ? 'flying' : state.phase === 'ready' ? 'ready' : 'paused',
      ...(active ? { notice: null, pauseMenuOpen: false } : {}),
    })),
  toggleCamera: () =>
    set((state) => ({ instrumentPage: null, cameraMode: nextCameraMode[state.cameraMode] })),
  setRendererReady: (rendererReady) => set({ rendererReady }),
  setNotice: (notice) => set({ notice }),
  publishTelemetry: (telemetry, seconds = 0) =>
    set((state) => ({
      telemetry,
      speedTrend:
        state.phase === 'flying'
          ? getSpeedTrend(state.telemetry.speed, telemetry.speed, seconds)
          : 'steady',
    })),
}));
