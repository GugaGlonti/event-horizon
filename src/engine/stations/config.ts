export const MAX_SYSTEM_PORTS = 32;

/** Distances in metres, speeds in m/s, angles in radians, and durations in seconds. */
export const DOCKING_CONFIG = Object.freeze({
  requestRange: 2_500,
  requestMaxSpeed: 150,
  approachTimeout: 90,
  approachAbortRange: 4_000,
  approachMaxSpeed: 65,
  alignmentRange: 8,
  alignmentEntrySpeed: 3,
  alignmentMaxSpeed: 20,
  speedPerMetre: 0.6,
  approachAcceleration: 30,
  orientationResponseRate: 2,
  autoCaptureRange: 4,
  captureRange: 45,
  captureMaxSpeed: 3,
  captureMaxAngle: 0.12,
  captureSeconds: 2,
  undockSeconds: 4,
  departureSpeed: 12,
  berthClearance: 25,
  hullClearance: 0.25,
  otherShipClearance: 10,
  terrainSweepSegmentLength: 100,
  maxTerrainSweepSegments: 8,
});
