import { Vector3 } from '@/engine/math/linear';
import { flightSubsteps } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import { NETWORK_TICK_RATE } from './config';
import { RELEASED_FLIGHT_CONTROLS } from './InputQueue';
import type { FlightState, NetworkInput } from './protocol';

const MAX_PREDICTION_INPUTS = 120;
const CORRECTION_THRESHOLD_SQUARED = 0.01;
const MAX_VISUAL_CORRECTION = 50;
const SNAP_DISTANCE = 250;

export function predict(
  controller: FlightController,
  input: NetworkInput,
  tickRate: number,
  guidance?: Readonly<FlightInput>,
) {
  controller.setFlightMode(input.flightMode);
  const flight = input.paused ? RELEASED_FLIGHT_CONTROLS : (guidance ?? input.flight);
  const substeps = flightSubsteps(tickRate);
  for (let i = 0; i < substeps; i++) controller.step(flight, 1 / tickRate / substeps);
}
export class Prediction {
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
    predict(this.controller, input, this.tickRate, guidance);
  }
  reconcile(state: FlightState, ack: number) {
    const before = this.controller.snapshot();
    this.history = this.history.filter(({ input }) => input.seq > ack);
    this.controller.restore(state);
    for (const { input, guidance } of this.history)
      predict(this.controller, input, this.tickRate, guidance);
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
    this.history.length = 0;
    this.visualOffset.set(0, 0, 0);
  }
  get pending() {
    return this.history.length;
  }
}
