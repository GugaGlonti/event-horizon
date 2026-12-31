import type { FlightConfig, FlightMode } from '@/engine/simulation/flightTypes';

export const DEFAULT_PLAYER_FLIGHT_MODE: FlightMode = 'travel';
export const MIN_FLIGHT_SPEED = 0;

const PHYSICS_TICK_RATE = 120;
const MAX_CATCH_UP_STEPS = 12;
export const FLIGHT_STEP_CONFIG = Object.freeze({
  fixedStep: 1 / PHYSICS_TICK_RATE,
  maxFrameTime: MAX_CATCH_UP_STEPS / PHYSICS_TICK_RATE,
  maxSteps: MAX_CATCH_UP_STEPS,
});

export function flightSubsteps(tickRate: number) {
  return Math.max(1, Math.round(PHYSICS_TICK_RATE / tickRate));
}

export const FLIGHT_MODE_CONFIG = Object.freeze({
  combatEntrySpeedTolerance: 1,
});

export const FUEL_CONFIG = Object.freeze({
  combatBurn: 0.000015,
  combatBoostReferenceSpeed: 3_000,
  sublightBurn: 0.000025,
  maxBoostBurn: 0.001,
});

export const FLIGHT_RESPONSE = Object.freeze({
  combatSpool: 0.16,
  combatVelocity: 0.65,
  sublightSpool: 0.24,
  sublightVelocity: 0.8,
  steering: 0.1,
  steeringDeadzone: 0.001,
  translation: 0.3,
  throttleSettleTolerance: 0.002,
  velocitySettleToleranceSquared: 0.0025,
  combatCoastBraking: 12,
  sublightCoastBraking: 75,
});

// Fractions of the fitted hull's available control authority during normal guidance.
export const AUTOPILOT_HANDLING = Object.freeze({
  steering: 0.42,
  roll: 0.36,
  bankLimit: Math.PI / 6,
  responseSeconds: 0.24,
  anticipationSeconds: 1.5,
});

export const SUBLIGHT_CONFIG = Object.freeze({
  maxSpeed: 5_000,
  boostMaxSpeed: 100_000,
  boostSelectionLead: 400,
  boostFineMultiplier: 0.4,
  boostSelectionMultiplier: 43.6,
  boostReductionMultiplier: 10,
  acceleration: 280,
  boostAcceleration: 2_800,
  braking: 1_400,
  boostBraking: 14_000,
  turnAcceleration: 3_000,
  boostTurnAcceleration: 60_000,
  steeringScale: 0.78,
  atmosphericHandlingScale: 1.25,
});

export const MAX_SUBLIGHT_THROTTLE = SUBLIGHT_CONFIG.boostMaxSpeed / SUBLIGHT_CONFIG.maxSpeed;

export function sublightBoostFraction(throttle: number) {
  return Math.max(0, Math.min(1, (throttle - 1) / (MAX_SUBLIGHT_THROTTLE - 1)));
}

/** Steering follows actual speed, including while braking out of boost. */
export function sublightTurnAcceleration(speed: number) {
  const { maxSpeed, turnAcceleration, boostTurnAcceleration } = SUBLIGHT_CONFIG;
  const fraction = sublightBoostFraction(speed / maxSpeed);
  return turnAcceleration + (boostTurnAcceleration - turnAcceleration) * fraction;
}

/**
 * Tank fraction per second. Only forward propulsion pays the boost surcharge.
 * This formula is shared for now. As we add more spacecraft, engines, and parts,
 * expect fuel burn to vary by ship and depend on its engine and installed components.
 */
export function fuelBurnRate(
  mode: FlightMode,
  forwardPower: number,
  jetPower: number,
  boostLevel = 0,
  forwardSpeed = MIN_FLIGHT_SPEED,
) {
  const normalBurn = mode === 'travel' ? FUEL_CONFIG.sublightBurn : FUEL_CONFIG.combatBurn;
  const referenceSpeed =
    mode === 'travel' ? SUBLIGHT_CONFIG.boostMaxSpeed : FUEL_CONFIG.combatBoostReferenceSpeed;
  const speedFraction = Math.max(0, Math.min(1, forwardSpeed / referenceSpeed));
  const boostSurcharge = FUEL_CONFIG.maxBoostBurn - FUEL_CONFIG.sublightBurn;
  return (
    normalBurn * Math.max(forwardPower, jetPower) +
    boostSurcharge * forwardPower * boostLevel * speedFraction
  );
}

export const FLIGHT_CONFIG: FlightConfig = Object.freeze({
  maxSpeed: 180,
  acceleration: 45,
  deceleration: 28,
  brakeDeceleration: 95,
  throttleRate: 0.35,
  boostMaxSpeed: 260,
  boostAcceleration: 100,
  boostDeceleration: 32,
  angularAcceleration: [5, 5, 5.5] as const,
  maxAngularSpeed: [1.5, 1.42, 1.9] as const,
  assistedAngularDamping: 7,
  unassistedAngularDamping: 0.12,
  lateralDamping: 5.2,
  strafeAcceleration: 105,
  strafeMaxSpeed: 85,
  reverseMaxSpeed: 60,
});

export const KESTREL_FLIGHT_CONFIG: FlightConfig = Object.freeze({
  ...FLIGHT_CONFIG,
  combatManeuvering: Object.freeze({
    angularAcceleration: [10, 10, 12] as const,
    maxAngularSpeed: [2.12, 2.04, 2.65] as const,
    assistedAngularDamping: 11,
    lateralDamping: 9.5,
    strafeAcceleration: 240,
    strafeMaxSpeed: 120,
  }),
});

/** A fit can change the pilot's speed ceiling independently of AI maneuvering. */
export function travelLimit(flight: FlightConfig) {
  return flight.travelMaxSpeed ?? SUBLIGHT_CONFIG.boostMaxSpeed;
}

// Experimental manual drive. Rates are interpolated against actual speed, in SI units.
export const CONTINUOUS_DRIVE = {
  spool: 0.1,
  response: 0.2,
  airResistance: 0.00015,
  steeringFalloff: 1_500,
  strafeFalloff: 750,
  // Speed, forward acceleration, braking acceleration.
  curve: [
    [0, 35, 60],
    [100, 50, 90],
    [300, 90, 160],
    [1_000, 200, 400],
    [3_000, 500, 1_000],
    [5_000, 800, 1_600],
    [10_000, 1_500, 3_000],
    [30_000, 3_000, 6_000],
    [60_000, 4_500, 9_000],
    [SUBLIGHT_CONFIG.boostMaxSpeed, 5_000, 12_000],
  ],
} as const;
