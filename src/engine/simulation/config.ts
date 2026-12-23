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
  combatBraking: 600,
  combatEntrySpeedTolerance: 1,
  // Fractions of one rechargeable reserve, shared by weapons and shields.
  shieldUpkeep: 0.02,
  shieldRegenerationCost: 0.004,
  weaponCost: { 1: 0.04, 2: 0.18, 3: 0.3, 4: 0.12 },
});

export const FUEL_CONFIG = Object.freeze({
  combatBurn: 0.0015,
  sublightBurn: 0.0025,
  maxBoostBurn: 0.1,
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

export const SUBLIGHT_CONFIG = Object.freeze({
  maxSpeed: 2_000,
  boostMaxSpeed: 3_000,
  acceleration: 280,
  braking: 280,
  boostBraking: 160,
  turnAcceleration: 360,
  steeringScale: 0.78,
  atmosphericHandlingScale: 1.25,
});

export const MAX_SUBLIGHT_THROTTLE = SUBLIGHT_CONFIG.boostMaxSpeed / SUBLIGHT_CONFIG.maxSpeed;

export function sublightBoostFraction(throttle: number) {
  return Math.max(0, Math.min(1, (throttle - 1) / (MAX_SUBLIGHT_THROTTLE - 1)));
}

/** Tank fraction per second. Only forward propulsion pays the boost surcharge. */
export function fuelBurnRate(
  mode: FlightMode,
  forwardPower: number,
  jetPower: number,
  boostLevel = 0,
  forwardSpeed = MIN_FLIGHT_SPEED,
) {
  const normalBurn = mode === 'travel' ? FUEL_CONFIG.sublightBurn : FUEL_CONFIG.combatBurn;
  const speedFraction = Math.max(0, Math.min(1, forwardSpeed / SUBLIGHT_CONFIG.boostMaxSpeed));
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
  energyRecharge: 0.14,
  energyRechargeDelay: 1.2,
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
