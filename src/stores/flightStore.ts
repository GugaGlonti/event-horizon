import { create } from 'zustand';
import type { CollisionWarning } from '@/engine/simulation/collisionForecast';
import { DEFAULT_PLAYER_FLIGHT_MODE } from '@/engine/simulation/config';
import type { FlightMode, FlightTelemetry } from '@/engine/simulation/flightTypes';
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
  readonly brake: boolean;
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

interface FlightState {
  phase: FlightPhase;
  pauseMenuOpen: boolean;
  pauseWhenUnfocused: boolean;
  cameraMode: CameraMode;
  flightMode: FlightMode;
  engineSound: boolean;
  collisionSound: boolean;
  speechEnabled: boolean;
  speechVolume: number;
  rendererReady: boolean;
  notice: string | null;
  destinationFuel: { range: number; warning: boolean } | null;
  collisionWarning: CollisionWarning | null;
  collisionAdvisory: CollisionAdvisory | null;
  contextAction: ContextAction | null;
  contextFeedback: ContextFeedback | null;
  telemetry: FlightTelemetry;
  combatEntryStartSpeed: number | null;
  speedTrend: SpeedTrend;
  setFlightActive: (active: boolean) => void;
  toggleCamera: () => void;
  setFlightMode: (mode: FlightMode) => void;
  setRendererReady: (ready: boolean) => void;
  setNotice: (notice: string) => void;
  publishTelemetry: (telemetry: FlightTelemetry, seconds?: number) => void;
}

export const useFlightStore = create<FlightState>()((set) => ({
  phase: 'ready',
  pauseMenuOpen: false,
  pauseWhenUnfocused: false,
  cameraMode: 'chase',
  flightMode: DEFAULT_PLAYER_FLIGHT_MODE,
  engineSound: true,
  collisionSound: true,
  speechEnabled: true,
  speechVolume: 0.9,
  rendererReady: false,
  notice: null,
  destinationFuel: null,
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
  combatEntryStartSpeed: null,
  setFlightActive: (active) =>
    set((state) => ({
      speedTrend: 'steady',
      contextFeedback: null,
      destinationFuel: null,
      collisionWarning: null,
      collisionAdvisory: null,
      phase: active ? 'flying' : state.phase === 'ready' ? 'ready' : 'paused',
      ...(active ? { notice: null, pauseMenuOpen: false } : {}),
    })),
  toggleCamera: () => set((state) => ({ cameraMode: nextCameraMode[state.cameraMode] })),
  setFlightMode: (flightMode) =>
    set((state) =>
      flightMode === state.flightMode ? state : { flightMode, combatEntryStartSpeed: null },
    ),
  setRendererReady: (rendererReady) => set({ rendererReady }),
  setNotice: (notice) => set({ notice }),
  publishTelemetry: (telemetry, seconds = 0) =>
    set((state) => ({
      telemetry,
      combatEntryStartSpeed:
        state.flightMode === 'combat' && telemetry.brakingForCombat
          ? (state.combatEntryStartSpeed ?? telemetry.speed)
          : null,
      speedTrend:
        state.phase === 'flying'
          ? getSpeedTrend(state.telemetry.speed, telemetry.speed, seconds)
          : 'steady',
    })),
}));
