export const NETWORK_TICK_RATE = Object.freeze({ min: 10, default: 30, max: 60 });
export const DEFAULT_SNAPSHOT_RATE = 20;

export const INPUT_QUEUE_CONFIG = Object.freeze({
  burst: 30,
  commandsPerSecond: 90,
  maxSequenceGap: 300,
  maxPending: 8,
  releaseTimeout: 0.25,
  autopilotExpiry: 1,
});
