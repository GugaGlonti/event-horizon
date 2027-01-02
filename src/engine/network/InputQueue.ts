import { DEFAULT_PLAYER_FLIGHT_MODE } from '@/engine/simulation/config';
import { createFlightInput, type FlightMode } from '@/engine/simulation/flightTypes';
import { INPUT_QUEUE_CONFIG } from './config';
import { inputSchema, type NetworkInput } from './protocol';

export const RELEASED_FLIGHT_CONTROLS = Object.freeze({
  ...createFlightInput(),
  throttleAdjust: 0,
});

export function neutralInput(seq = 0): NetworkInput {
  return {
    seq,
    flight: createFlightInput(),
    fire: false,
    weapon: 1,
    targetId: null,
    paused: true,
    flightMode: DEFAULT_PLAYER_FLIGHT_MODE,
  };
}

function handsOff(input: NetworkInput) {
  const f = input.flight;
  return (
    input.flightMode === 'travel' &&
    !input.paused &&
    !input.fire &&
    !f.pitch &&
    !f.yaw &&
    !f.roll &&
    !f.strafe &&
    !f.lift &&
    !f.boost &&
    !f.brake &&
    !f.reverse &&
    !f.throttleAdjust &&
    !f.throttlePreset
  );
}

// Preserve changes of direction and one-shot actions, even inside a burst.
function sameWalk(a: NetworkInput['walk'], b: NetworkInput['walk']) {
  if (!a || !b) return a === b;
  return (
    !a.weapon &&
    !b.weapon &&
    a.triggerHeld === b.triggerHeld &&
    a.autoReload === b.autoReload &&
    a.steady === b.steady &&
    a.leftShoulder === b.leftShoulder &&
    !a.lookYaw &&
    !b.lookYaw &&
    !a.lookPitch &&
    !b.lookPitch &&
    a.aim === b.aim &&
    !a.jump &&
    !b.jump &&
    !a.recenter &&
    !b.recenter &&
    a.run === b.run &&
    a.forward === b.forward &&
    a.right === b.right &&
    a.orbit === b.orbit &&
    a.pitch === b.pitch
  );
}

// Repeated cruise or walking intentions can arrive together after a retransmission.
// Held controls already persist between ticks.
function repeatedInput(a: NetworkInput, b: NetworkInput) {
  return (
    handsOff(a) &&
    handsOff(b) &&
    sameWalk(a.walk, b.walk) &&
    a.weapon === b.weapon &&
    a.targetId === b.targetId &&
    a.flight.throttle === b.flight.throttle &&
    a.flight.throttleAdjust === b.flight.throttleAdjust &&
    a.autopilot?.revision === b.autopilot?.revision &&
    a.autopilot?.kind === b.autopilot?.kind &&
    a.autopilot?.id === b.autopilot?.id &&
    a.autopilot?.hold === b.autopilot?.hold
  );
}

/** One command per fixed tick; packet arrival never advances physics. */
export class InputQueue {
  ack = 0;
  rejected = 0;
  private newest = 0;
  private queue: NetworkInput[] = [];
  private current = neutralInput();
  private idle = 0;
  private tokens: number = INPUT_QUEUE_CONFIG.burst;
  accept(value: unknown) {
    if (this.tokens < 1) {
      this.rejected++;
      return false;
    }
    this.tokens--;
    const parsed = inputSchema.safeParse(value);
    if (
      !parsed.success ||
      parsed.data.seq <= this.newest ||
      parsed.data.seq > this.newest + INPUT_QUEUE_CONFIG.maxSequenceGap
    ) {
      this.rejected++;
      return false;
    }
    const tail = this.queue.at(-1);
    // Leave two ticks of cushion for the next uneven delivery.
    const replace = this.queue.length > 2 && tail && repeatedInput(tail, parsed.data);
    if (!replace && !parsed.data.paused && this.queue.length >= INPUT_QUEUE_CONFIG.maxPending) {
      this.rejected++;
      return false;
    }
    this.newest = parsed.data.seq;
    if (parsed.data.paused) {
      // Input release supersedes older commands that have yet to reach a tick.
      this.queue.length = 0;
      this.queue.push({
        ...parsed.data,
        flight: RELEASED_FLIGHT_CONTROLS,
        fire: false,
        targetId: null,
      });
    } else if (replace) this.queue[this.queue.length - 1] = parsed.data;
    else this.queue.push(parsed.data);
    return true;
  }
  // The timeout emits neutral controls just like a pause, but only a real pause
  // supersedes the queued route immediately.
  get awaitingGuidanceInput() {
    return !!this.current.autopilot && this.awaitingFlightInput;
  }
  get awaitingFlightInput() {
    return (
      !this.current.paused &&
      this.idle > INPUT_QUEUE_CONFIG.releaseTimeout &&
      this.idle <= INPUT_QUEUE_CONFIG.autopilotExpiry
    );
  }
  step(dt: number) {
    this.tokens = Math.min(
      INPUT_QUEUE_CONFIG.burst,
      this.tokens + dt * INPUT_QUEUE_CONFIG.commandsPerSecond,
    );
    const next = this.queue.shift();
    if (next) {
      // Reuse held axes between packets without reapplying a throttle selection.
      this.current =
        next.flight.throttlePreset === null
          ? next
          : {
              ...next,
              flight: {
                ...next.flight,
                throttleAdjust: next.flight.throttleAdjust ?? 0,
                throttlePreset: null,
              },
            };
      if (next.walk && (next.walk.lookYaw || next.walk.lookPitch || next.walk.weapon)) {
        this.current = {
          ...this.current,
          walk: { ...next.walk, weapon: undefined, lookYaw: 0, lookPitch: 0 },
        };
      }
      this.ack = next.seq;
      this.idle = 0;
      return next;
    }
    this.idle += dt;
    if (!this.current.paused && this.idle > INPUT_QUEUE_CONFIG.releaseTimeout)
      return {
        ...neutralInput(this.ack),
        flightMode: this.current.flightMode,
        weapon: this.current.weapon,
      };
    return this.current;
  }
  // Acknowledge and discard the former owner's buffered commands. Never
  // rewind the sequence watermark or accept a handover in lieu of a pause.
  releaseApproachControls() {
    const latest = this.queue.at(-1) ?? this.current;
    this.ack = this.newest;
    this.clear(latest.flightMode, latest.paused);
  }
  clear(flightMode: FlightMode = this.current.flightMode, paused = true) {
    this.queue.length = 0;
    this.current = { ...neutralInput(this.ack), flightMode, paused };
    if (!paused) this.current.flight.throttleAdjust = 0;
    this.newest = this.ack;
    this.idle = 0;
  }
}
