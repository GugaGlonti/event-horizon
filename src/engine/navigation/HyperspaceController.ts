import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';

export type JumpPhase =
  | 'IDLE'
  | 'ALIGNMENT'
  | 'ACCELERATING'
  | 'HYPERSPACE'
  | 'EXITING'
  | 'COOLDOWN';

const BEAM_ANIMATION_SECONDS = 3;
// Reference timing for callers without a departure pose. Flight supplies its own turn.
const TURN_SECONDS = 3.2;
const MAX_TURN_SECONDS = 12;
// Start the beam buildup during the turn without retiming the ignition cue.
const OVERLAP_SECONDS = 1;
const ENTRY_FLASH_RECOVERY_SECONDS = 0.42;

export const HYPERSPACE_TIMING = Object.freeze({
  // Only the lead-in is exclusive. Guidance continues into the entry buildup.
  ALIGNMENT: TURN_SECONDS - OVERLAP_SECONDS,
  turnSeconds: TURN_SECONDS,
  minTurnSeconds: 1.5,
  maxTurnSeconds: MAX_TURN_SECONDS,
  // Authority can check clearance before the client commits its final attitude.
  maxDepartureSeconds: MAX_TURN_SECONDS - OVERLAP_SECONDS + BEAM_ANIMATION_SECONDS,
  overlapSeconds: OVERLAP_SECONDS,
  straightSeconds: BEAM_ANIMATION_SECONDS - OVERLAP_SECONDS,
  ACCELERATING: BEAM_ANIMATION_SECONDS,
  HYPERSPACE: 3.4,
  EXITING: BEAM_ANIMATION_SECONDS + ENTRY_FLASH_RECOVERY_SECONDS,
  COOLDOWN: 4,
  preparationTimeout: 12,
  maxFrameTime: 0.1,
});

export interface HyperspaceMotion {
  readonly entryDistanceM: number;
  readonly exitDistanceM: number;
  readonly easeExponent: number;
  readonly resumeSpeedMps: number;
}

/** Real-space cinematic travel; initial reentry speed is derived from distance and timing. */
export const HYPERSPACE_MOTION = Object.freeze({
  entryDistanceM: 5_000_000_000_000,
  exitDistanceM: 5_000_000_000_000,
  easeExponent: 30,
  resumeSpeedMps: SUBLIGHT_CONFIG.boostMaxSpeed,
});

/** Galactic catalogue coordinates are light years; one more light year adds 0.12 seconds. */
export function hyperspaceDuration(distance: number) {
  if (!Number.isFinite(distance) || distance < 0)
    throw new RangeError('Route distance must be finite and nonnegative.');
  return HYPERSPACE_TIMING.HYPERSPACE + distance * 0.12;
}

export const HYPERSPACE_ENTRY = Object.freeze({
  stretchStart: 0,
  ignitionStart: 1.4 / BEAM_ANIMATION_SECONDS,
  impactStart: 1.8 / BEAM_ANIMATION_SECONDS,
  surgeEnd: 2.1 / BEAM_ANIMATION_SECONDS,
  tunnelStart: 0.94,
  beamsFade: 0.98,
  flashPeak: 1,
});

function reverseEntryProgress(progress: number) {
  return (
    (HYPERSPACE_TIMING.EXITING - HYPERSPACE_TIMING.ACCELERATING * progress) /
    HYPERSPACE_TIMING.EXITING
  );
}

export const HYPERSPACE_EXIT = Object.freeze({
  // Reverse the entry plus its flash recovery. Keep the braking beat after world-mask clearance.
  streaksStart: reverseEntryProgress(1),
  streaksVisible: reverseEntryProgress(HYPERSPACE_ENTRY.beamsFade),
  flashEnd: reverseEntryProgress(HYPERSPACE_ENTRY.stretchStart),
  revealStart: reverseEntryProgress(1),
  revealEnd: reverseEntryProgress(HYPERSPACE_ENTRY.tunnelStart),
  // Braking follows the reveal by 120 ms, independently of the departure lunge.
  brakingStart:
    reverseEntryProgress(HYPERSPACE_ENTRY.tunnelStart) + 0.12 / HYPERSPACE_TIMING.EXITING,
  settle: 1,
});
const EXIT_COAST_SECONDS = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;
const EXIT_BRAKING_SECONDS = HYPERSPACE_TIMING.EXITING - EXIT_COAST_SECONDS;
const JOURNEY_PHASES = ['ALIGNMENT', 'ACCELERATING', 'HYPERSPACE', 'EXITING'] as const;

/** Carry alignment speed into the surge while keeping the configured crossing distance. */
export function hyperspaceDepartureDistance(
  progress: number,
  motion: HyperspaceMotion = HYPERSPACE_MOTION,
  entrySpeed = 0,
) {
  const p = Math.max(0, Math.min(1, progress));
  const coast = entrySpeed * HYPERSPACE_TIMING.straightSeconds;
  // Scale the burst exponent with the straight run to retain its terminal speed.
  const exponent =
    (motion.easeExponent * HYPERSPACE_TIMING.straightSeconds) / BEAM_ANIMATION_SECONDS;
  // The cubic builds thrust before the much steeper late burst becomes perceptible.
  return coast * p * (1 + p * p) + (motion.entryDistanceM - 2 * coast) * p ** exponent;
}

/** Solve the integrated coast/braking curve so changing easing preserves the chosen distance. */
export function hyperspaceReentrySpeed(motion: HyperspaceMotion = HYPERSPACE_MOTION) {
  return (
    (motion.exitDistanceM -
      motion.resumeSpeedMps * EXIT_BRAKING_SECONDS * (1 - 1 / motion.easeExponent)) /
    (EXIT_COAST_SECONDS + EXIT_BRAKING_SECONDS / motion.easeExponent)
  );
}

/** Sample backward from the final pose to retain precision when a very long exit slows down. */
export function hyperspaceArrivalRemainingDistance(
  progress: number,
  motion: HyperspaceMotion = HYPERSPACE_MOTION,
) {
  const p = Math.max(0, Math.min(1, progress));
  if (p === 0) return motion.exitDistanceM;
  const elapsed = p * HYPERSPACE_TIMING.EXITING;
  const reentrySpeed = hyperspaceReentrySpeed(motion);
  if (elapsed < EXIT_COAST_SECONDS) return motion.exitDistanceM - reentrySpeed * elapsed;
  const remainingSeconds = (1 - p) * HYPERSPACE_TIMING.EXITING;
  const remainingBraking = remainingSeconds / EXIT_BRAKING_SECONDS;
  return (
    motion.resumeSpeedMps * remainingSeconds +
    ((reentrySpeed - motion.resumeSpeedMps) *
      EXIT_BRAKING_SECONDS *
      remainingBraking ** motion.easeExponent) /
      motion.easeExponent
  );
}

export function smoothRamp(start: number, end: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

/** The short thrust increase shared by the engine wake, star trails and drive mix. */
export function entrySurge(progress: number) {
  return smoothRamp(HYPERSPACE_ENTRY.impactStart, HYPERSPACE_ENTRY.surgeEnd, progress);
}

/** Gameplay timing only. No clocks, promises, UI, audio, renderer, or simulation mutation. */
export class HyperspaceController {
  phase: JumpPhase = 'IDLE';
  destinationId: string | null = null;
  elapsed = 0;
  flightElapsed = 0;
  prepared = false;
  arrivalReady = false;
  private arrivalWait = 0;
  distance = 0;
  private turnDuration: number = TURN_SECONDS;
  get turnSeconds() {
    return this.turnDuration;
  }
  private sequence = 0;
  variation = 0;
  error: string | null = null;

  get busy() {
    return this.phase !== 'IDLE' && this.phase !== 'COOLDOWN';
  }
  get progress() {
    return this.phase === 'IDLE' ? 0 : Math.min(1, this.elapsed / this.duration(this.phase));
  }
  get alignmentProgress() {
    if (this.phase === 'ALIGNMENT') return this.elapsed / this.turnDuration;
    if (this.phase === 'ACCELERATING')
      return Math.min(1, (this.duration('ALIGNMENT') + this.elapsed) / this.turnDuration);
    return 1;
  }
  get straightProgress() {
    if (this.phase !== 'ACCELERATING') return 0;
    return Math.max(0, (this.elapsed - OVERLAP_SECONDS) / HYPERSPACE_TIMING.straightSeconds);
  }
  /** Canonical optical time: forward on entry, held in cruise, backward on exit. */
  get crossingTime() {
    if (this.phase === 'ACCELERATING') return this.elapsed;
    if (this.phase === 'HYPERSPACE')
      return Math.min(HYPERSPACE_TIMING.EXITING, HYPERSPACE_TIMING.ACCELERATING + this.elapsed);
    if (this.phase === 'EXITING') return Math.max(0, HYPERSPACE_TIMING.EXITING - this.elapsed);
    return 0;
  }
  duration(phase: Exclude<JumpPhase, 'IDLE'>) {
    if (phase === 'ALIGNMENT') return this.turnDuration - OVERLAP_SECONDS;
    return phase === 'HYPERSPACE' ? hyperspaceDuration(this.distance) : HYPERSPACE_TIMING[phase];
  }
  get journeyDuration() {
    return (
      this.duration('ALIGNMENT') +
      HYPERSPACE_TIMING.ACCELERATING +
      this.duration('HYPERSPACE') +
      HYPERSPACE_TIMING.EXITING
    );
  }
  get journeyElapsed() {
    if (this.phase === 'IDLE') return 0;
    let elapsed = 0;
    for (const phase of JOURNEY_PHASES) {
      if (this.phase === phase) return elapsed + Math.min(this.elapsed, this.duration(phase));
      elapsed += this.duration(phase);
    }
    return elapsed;
  }
  get distanceTraveled() {
    return (
      this.distance *
      (this.phase === 'HYPERSPACE'
        ? this.progress
        : this.phase === 'EXITING' || this.phase === 'COOLDOWN'
          ? 1
          : 0)
    );
  }
  get waiting() {
    return (
      (this.phase === 'HYPERSPACE' && this.progress === 1 && !this.prepared) ||
      (this.phase === 'EXITING' && !this.arrivalReady)
    );
  }
  get alignmentLoad() {
    return this.phase === 'ALIGNMENT' ? smoothRamp(0, 1, this.progress) : 1;
  }
  get charge() {
    if (this.phase === 'ALIGNMENT' || !this.busy) return 0;
    return this.phase === 'ACCELERATING'
      ? Math.min(1, this.progress / HYPERSPACE_ENTRY.ignitionStart)
      : 1;
  }
  get ignition() {
    if (this.phase === 'ALIGNMENT' || !this.busy) return 0;
    if (this.phase !== 'ACCELERATING') return 1;
    const p = this.progress;
    const buildup = smoothRamp(HYPERSPACE_ENTRY.ignitionStart, HYPERSPACE_ENTRY.surgeEnd, p);
    return 0.6 * buildup + 0.4 * entrySurge(p);
  }
  get intensity() {
    if (this.phase === 'ALIGNMENT') return this.progress * 0.08;
    if (this.phase === 'ACCELERATING') return 0.08 + this.ignition * 0.92;
    if (this.phase === 'HYPERSPACE') return 1;
    if (this.phase === 'EXITING')
      return 1 - smoothRamp(HYPERSPACE_EXIT.brakingStart, HYPERSPACE_EXIT.settle, this.progress);
    return 0;
  }
  get coverage() {
    return smoothRamp(
      HYPERSPACE_ENTRY.tunnelStart,
      1,
      this.crossingTime / HYPERSPACE_TIMING.ACCELERATING,
    );
  }

  request(
    current: string,
    destination: string | null,
    validIds: readonly string[],
    distance = 0,
    turnSeconds: number = TURN_SECONDS,
  ) {
    if (this.phase !== 'IDLE') return false;
    hyperspaceDuration(distance);
    if (
      !Number.isFinite(turnSeconds) ||
      turnSeconds < HYPERSPACE_TIMING.minTurnSeconds ||
      turnSeconds > HYPERSPACE_TIMING.maxTurnSeconds
    )
      throw new RangeError('Turn duration outside the departure window.');
    if (!destination || destination === current || !validIds.includes(destination)) {
      this.error = !destination
        ? 'Select a destination first.'
        : destination === current
          ? 'You are already in this system.'
          : 'Unknown destination.';
      return false;
    }
    this.turnDuration = turnSeconds;
    this.phase = 'ALIGNMENT';
    this.destinationId = destination;
    this.elapsed = 0;
    this.flightElapsed = 0;
    this.prepared = false;
    this.arrivalReady = false;
    this.arrivalWait = 0;
    this.error = null;
    this.distance = distance;
    this.sequence += 1;
    this.variation = this.sequence * 7919;
    for (const char of `${current}/${destination}`)
      this.variation = (Math.imul(this.variation, 31) + char.charCodeAt(0)) >>> 0;
    return true;
  }

  fail(message: string) {
    this.cancel();
    this.error = message;
  }
  cancel() {
    this.phase = 'IDLE';
    this.elapsed = 0;
    this.flightElapsed = 0;
    this.destinationId = null;
    this.prepared = false;
    this.arrivalReady = false;
    this.arrivalWait = 0;
    this.error = null;
    this.distance = 0;
    this.turnDuration = TURN_SECONDS;
  }

  advance(delta: number) {
    if (!Number.isFinite(delta) || delta < 0)
      throw new RangeError('Jump delta must be finite and nonnegative.');
    if (this.phase === 'IDLE') return;
    if (this.busy) this.flightElapsed += Math.min(delta, HYPERSPACE_TIMING.maxFrameTime);
    if (this.phase === 'EXITING' && !this.arrivalReady) {
      this.arrivalWait += Math.min(delta, HYPERSPACE_TIMING.maxFrameTime);
      if (this.arrivalWait >= HYPERSPACE_TIMING.preparationTimeout)
        this.fail('Arrival rendering timed out. Holding safely in the destination system.');
      return;
    }
    // Tab suspension never skips a cinematic or arrival transaction.
    this.elapsed += Math.min(delta, HYPERSPACE_TIMING.maxFrameTime);
    if (
      this.phase === 'HYPERSPACE' &&
      !this.prepared &&
      this.elapsed >= HYPERSPACE_TIMING.preparationTimeout
    ) {
      this.fail('Destination preparation timed out. Your previous system is intact.');
      return;
    }
    if (
      this.elapsed + 1e-9 < this.duration(this.phase) ||
      (this.phase === 'HYPERSPACE' && !this.prepared)
    )
      return;
    const next: Record<Exclude<JumpPhase, 'IDLE'>, JumpPhase> = {
      ALIGNMENT: 'ACCELERATING',
      ACCELERATING: 'HYPERSPACE',
      HYPERSPACE: 'EXITING',
      EXITING: 'COOLDOWN',
      COOLDOWN: 'IDLE',
    };
    // Carry fractional frames through the moving turn. Holds never contribute to the next phase.
    const carry =
      this.phase === 'ALIGNMENT' ? Math.max(0, this.elapsed - this.duration(this.phase)) : 0;
    this.phase = next[this.phase];
    this.elapsed = carry;
    if (this.phase === 'IDLE') this.destinationId = null;
  }
}
