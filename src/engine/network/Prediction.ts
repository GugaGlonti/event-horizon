import { Quaternion, Vector3 } from '@/engine/math/linear';
import { flightSubsteps } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import type { OrbitalTrafficControl } from '@/engine/stations/OrbitalTrafficControl';
import { resolveStationContact } from '@/engine/stations/stationGeometry';
import { NETWORK_TICK_RATE } from './config';
import { RELEASED_FLIGHT_CONTROLS } from './InputQueue';
import type { FlightState, NetworkInput } from './protocol';

const MAX_PREDICTION_INPUTS = 120;
const CORRECTION_THRESHOLD_SQUARED = 0.01;
const MAX_VISUAL_CORRECTION = 50;
const SNAP_DISTANCE = 250;

class TrafficReplay {
  traffic: OrbitalTrafficControl | undefined;
  time: number | undefined;
  radius = 0;
  readonly start = new Vector3();
  readonly end = new Vector3();
  readonly rotation = new Quaternion();
  readonly velocity = new Vector3();
}

export function predict(
  controller: FlightController,
  input: NetworkInput,
  tickRate: number,
  guidance?: Readonly<FlightInput>,
  replay?: TrafficReplay,
) {
  controller.setFlightMode('travel');
  const flight = input.paused ? RELEASED_FLIGHT_CONTROLS : (guidance ?? input.flight);
  const substeps = flightSubsteps(tickRate);
  const dt = 1 / tickRate / substeps;
  for (let i = 0; i < substeps; i++) {
    if (replay?.traffic) controller.copyTransform(replay.start, replay.rotation);
    // Sample the same substep as authority, including during reconciliation.
    // Never rewind the live world while replaying unacknowledged inputs.
    if (replay?.time !== undefined) replay.time += dt;
    controller.step(flight, dt, replay?.time);
    if (!replay?.traffic || replay.time === undefined) continue;
    if (controller.flightLocked) continue;
    controller.copyTransform(replay.end, replay.rotation);
    const hit = replay.traffic.trace(replay.start, replay.end, replay.radius, dt, replay.time);
    if (!hit) continue;
    controller.copyVelocity(replay.velocity);
    resolveStationContact(replay.start, replay.end, replay.velocity, hit);
    controller.resolveMotion(replay.end, replay.velocity);
  }
}
export class Prediction {
  private readonly replay = new TrafficReplay();
  setTraffic(traffic: OrbitalTrafficControl | undefined, time: number, radius: number) {
    this.replay.traffic = traffic;
    this.replay.time = time;
    this.replay.radius = radius;
  }
  private history: { input: NetworkInput; guidance?: Readonly<FlightInput> | undefined }[] = [];
  corrections = 0;
  readonly visualOffset = new Vector3();
  readonly controller: FlightController;
  tickRate: number;
  constructor(controller: FlightController, tickRate: number = NETWORK_TICK_RATE.default) {
    this.controller = controller;
    this.tickRate = tickRate;
  }
  apply(input: NetworkInput, guidance?: Readonly<FlightInput>) {
    this.history.push({
      input,
      guidance: guidance && {
        ...guidance,
        guidedVelocity: guidance.guidedVelocity && { ...guidance.guidedVelocity },
      },
    });
    if (this.history.length > MAX_PREDICTION_INPUTS) this.history.shift();
    // Keep inputs in sequence even on a pad. Steering can cancel an approach
    // and the server may already have released the ship when the input arrives.
    if (!this.controller.flightLocked)
      predict(this.controller, input, this.tickRate, guidance, this.replay);
  }
  reconcile(state: FlightState, ack: number) {
    // The station owns both capture and launch. Its snapshots advance along
    // the corridor while the client has no predicted pose to compare against.
    const before =
      state.flightLocked || this.controller.flightLocked ? null : this.controller.snapshot();
    this.history = this.history.filter(({ input }) => input.seq > ack);
    this.controller.restore(state);
    if (!before) this.visualOffset.set(0, 0, 0);
    if (state.flightLocked) return;
    for (const { input, guidance } of this.history)
      predict(this.controller, input, this.tickRate, guidance, this.replay);
    // First free snapshot establishes the baseline after takeoff or cancellation.
    if (!before) return;
    const after = this.controller.snapshot();
    const error = new Vector3()
      .fromArray(before.position)
      .sub(new Vector3().fromArray(after.position));
    const errorSquared = error.lengthSq();
    if (errorSquared > CORRECTION_THRESHOLD_SQUARED) this.corrections++;
    if (errorSquared < SNAP_DISTANCE ** 2)
      this.visualOffset.add(error).clampLength(0, MAX_VISUAL_CORRECTION);
    else this.visualOffset.set(0, 0, 0);
  }
  reset() {
    this.replay.traffic = undefined;
    this.replay.time = undefined;
    this.history.length = 0;
    this.visualOffset.set(0, 0, 0);
  }
  get pending() {
    return this.history.length;
  }
}
