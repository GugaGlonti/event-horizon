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
      parsed.data.seq > this.newest + INPUT_QUEUE_CONFIG.maxSequenceGap ||
      (!parsed.data.paused && this.queue.length >= INPUT_QUEUE_CONFIG.maxPending)
    ) {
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
    } else this.queue.push(parsed.data);
    return true;
  }
  // The timeout emits neutral controls just like a pause, but only a real pause
  // supersedes the queued route immediately.
  get awaitingGuidanceInput() {
    return (
      !this.current.paused &&
      !!this.current.autopilot &&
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
  clear(flightMode: FlightMode = this.current.flightMode, paused = true) {
    this.queue.length = 0;
    this.current = { ...neutralInput(this.ack), flightMode, paused };
    if (!paused) this.current.flight.throttleAdjust = 0;
    this.newest = this.ack;
    this.idle = 0;
  }
}
