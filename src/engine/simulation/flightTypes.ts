import type { VectorLike } from '@/engine/math/linear';

/** Metres, seconds, radians. Local forward is -Z, up is +Y, right is +X. */
/** Protocol labels. Pilots always use travel. AI can use direct combat thrust. */
export type FlightMode = 'travel' | 'combat';
/** Automatic handling state, never an additional player-selected flight mode. */
export type TravelMode = 'normal' | 'transit' | 'surface';
export type SublightThrottlePreset = 'min' | 'max';

export interface FlightInput {
  /** Internal resolved guidance only. Never accepted by the wire input schema. */
  guidedVelocity?: VectorLike | undefined;
  pitch: number;
  yaw: number;
  roll: number;
  /** Requested throttle, 0..1; stored engine power approaches it gradually. */
  throttle: number;
  /** Signed W/S input. Null is reserved for direct AI commands or neutral timeout. */
  throttleAdjust: number | null;
  /** One-shot stop. The legacy 'max' wire value is ignored. */
  throttlePreset: SublightThrottlePreset | null;
  /** Shift rate modifier for manual or automatic W/S. Direct AI thrust retains its boost command. */
  boost: boolean;
  /** Slows velocity and lowers stored throttle; yields to reverse at zero stored throttle. */
  brake: boolean;
  strafe: number;
  lift: number;
  /** Bounded reverse thrust once requested and stored throttle are both zero. */
  reverse: boolean;
}

export interface FlightManeuvering {
  readonly angularAcceleration: readonly [number, number, number];
  readonly maxAngularSpeed: readonly [number, number, number];
  readonly assistedAngularDamping: number;
  readonly lateralDamping: number;
  readonly strafeAcceleration: number;
  readonly strafeMaxSpeed: number;
}

export interface FlightConfig extends FlightManeuvering {
  /** Fitted single-throttle ceiling in m/s. */
  readonly travelMaxSpeed?: number;
  readonly maxSpeed: number;
  readonly acceleration: number;
  readonly deceleration: number;
  readonly brakeDeceleration: number;
  readonly boostMaxSpeed: number;
  readonly boostAcceleration: number;
  readonly boostDeceleration: number;
  readonly unassistedAngularDamping: number;
  readonly reverseMaxSpeed: number;
  readonly combatManeuvering?: FlightManeuvering;
  readonly travelAccelerationScale?: number;
  readonly travelBrakingScale?: number;
  /** Ground support uses fitted dimensions while space and structure sweeps retain their sphere. */
  readonly groundFootprint?: readonly [width: number, clearance: number, length: number];
}

/** Scalar snapshots cannot mutate the simulation's vectors or quaternion. */
export interface FlightTelemetry {
  readonly speed: number;
  readonly throttle: number;
  /** Signed selected speed divided by the fitted throttle unit. */
  readonly selectedThrottle: number;
  readonly fuel: number;
  /** Tank fraction used per simulation second. Null means no measurement is available. */
  readonly fuelBurnRate: number | null;
  readonly boostReady: boolean;
  readonly boosting: boolean;
  readonly heading: number;
  readonly pitch: number;
  readonly sublightLimit: number;
  readonly brakingDistance: number;
  readonly continuousDrive?: {
    readonly stopSeconds: number;
    readonly acceleration: number;
    readonly reversing: boolean;
  };
  readonly brakingForCombat: boolean;
  readonly combatActive: boolean;
  readonly assistance: boolean;
  readonly distance: number;
}

export function createFlightInput(): FlightInput {
  return {
    pitch: 0,
    yaw: 0,
    roll: 0,
    throttle: 0,
    throttleAdjust: null,
    throttlePreset: null,
    boost: false,
    brake: false,
    strafe: 0,
    lift: 0,
    reverse: false,
  };
}
