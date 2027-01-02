export const MAX_SYSTEM_PORTS = 32;

/** Distances in metres, speeds in m/s, angles in radians, and durations in seconds. */
export const DOCKING_CONFIG = Object.freeze({
  requestRange: 2_500,
  requestMaxSpeed: 150,
  approachTimeout: 90,
  approachAbortRange: 4_000,
  approachAcceleration: 60,
  finalAcceleration: 4,
  speedPerMetre: 1.65,
  maxTurnRate: 0.6,
  orientationResponseRate: 2,
  // Enough room to round the descent inside the lowest hangar roof.
  overheadHeight: 40,
  autoCaptureRange: 4,
  captureRange: 45,
  captureMaxSpeed: 3,
  captureMaxAngle: 0.12,
  departureSeconds: 4,
  departureSpeed: 24,
  departureClearance: 60,
  padLift: 90,
  berthClearance: 25,
  hullClearance: 0.25,
  otherShipClearance: 10,
  terrainSweepSegmentLength: 100,
  maxTerrainSweepSegments: 8,
});
