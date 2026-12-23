export interface PlanetaryFlightConfig {
  readonly gravityCompensation: number;
  readonly drag: number;
  readonly densitySpeedReduction: number;
  readonly handlingSpeed: number;
  readonly transitMultiplier: number;
  readonly transitRamp: number;
  readonly approachMaxSpeed: number;
  readonly approachBraking: number;
  readonly approachClearance: number;
  readonly descentMaxSpeed: number;
  readonly descentAcceleration: number;
  readonly descentBraking: number;
  readonly descentFinalAltitude: number;
  readonly descentFinalSpeed: number;
  readonly landingAssistAltitude: number;
  readonly landingAssistRange: number;
  readonly landingAssistSpeed: number;
  readonly gearPrecisionAltitude: number;
  readonly gearSlowAltitude: number;
  readonly gearJetSpeed: number;
  readonly landingVerticalSpeed: number;
  readonly landingGroundSpeed: number;
}
/** Shared authority/prediction tuning. Both flight modes retain gravity compensation and gear leveling. */
export const PLANETARY_FLIGHT_CONFIG: Readonly<PlanetaryFlightConfig> = Object.freeze({
  gravityCompensation: 0.9,
  drag: 0.12,
  densitySpeedReduction: 0.22,
  handlingSpeed: 240,
  transitMultiplier: 33,
  transitRamp: 18000,
  approachMaxSpeed: 1400,
  approachBraking: 100,
  approachClearance: 300,
  descentMaxSpeed: 800,
  descentAcceleration: 100,
  descentBraking: 90,
  descentFinalAltitude: 100,
  descentFinalSpeed: 60,
  landingAssistAltitude: 2500,
  landingAssistRange: 1000,
  landingAssistSpeed: 150,
  gearPrecisionAltitude: 13,
  gearSlowAltitude: 55,
  gearJetSpeed: 2.2,
  landingVerticalSpeed: 3,
  landingGroundSpeed: 5,
});

export const SURFACE_FLIGHT_CONFIG = Object.freeze({
  liftMaxAltitude: 60_000,
  cruiseSteeringScale: 0.62,
  touchdownSpeedAltitude: 4,
  contactClearance: 5,
  contactSeparation: 0.05,
  minLandingAlignment: 0.96,
  minLandingSlopeAlignment: 0.985,
  landingSettleSeconds: 0.8,
  takeoffSpoolSeconds: 0.7,
  takeoffAcceleration: 16,
  takeoffReleaseAltitude: 30,
  impactSpeedThreshold: 3,
  minimumReportedImpactSpeed: 13,
  surfaceRestitution: 0.08,
});
