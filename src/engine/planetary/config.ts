export interface PlanetaryFlightConfig {
  readonly gravityCompensation: number;
  readonly drag: number;
  readonly handlingSpeed: number;
  readonly descentMaxSpeed: number;
  readonly descentAcceleration: number;
  readonly descentBraking: number;
  readonly descentFinalAltitude: number;
  readonly descentFinalSpeed: number;
  readonly touchdownDescentSpeed: number;
  readonly landingVerticalSpeed: number;
  readonly landingGroundSpeed: number;
}
/** Shared authority and prediction tuning for manual surface flight and touchdown. */
export const PLANETARY_FLIGHT_CONFIG: Readonly<PlanetaryFlightConfig> = Object.freeze({
  gravityCompensation: 0.9,
  drag: 0.12,
  handlingSpeed: 240,
  descentMaxSpeed: 800,
  descentAcceleration: 100,
  descentBraking: 90,
  descentFinalAltitude: 100,
  descentFinalSpeed: 60,
  touchdownDescentSpeed: 2.2,
  landingVerticalSpeed: 3,
  landingGroundSpeed: 5,
});

/** Wind speeds in m/s. Compare horizontal flow across the approach layer in metres. */
export const WIND_CONFIG = Object.freeze({
  horizontalLimit: 40,
  verticalLimit: 9,
  shearDepth: 300,
  shearWarning: 5,
  warningCeiling: 3000,
});

export const SURFACE_FLIGHT_CONFIG = Object.freeze({
  liftMaxAltitude: 60_000,
  landingAssistClearance: 40,
  landingAssistSpeed: 15,
  cruiseSteeringScale: 0.62,
  touchdownSpeedAltitude: 4,
  contactSpeed: 0.32,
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
