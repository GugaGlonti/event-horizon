export interface EngineSoundInput {
  throttle: number;
  requestedThrottle: number;
  speed: number;
  maxSpeed: number;
  driveEffort: number;
  braking: number;
  translation: number;
  cockpit: boolean;
  density: number;
  atmosphericSpeed: number;
}

export function createEngineSoundInput(): EngineSoundInput {
  return {
    throttle: 0,
    requestedThrottle: 0,
    speed: 0,
    maxSpeed: 0,
    driveEffort: 0,
    braking: 0,
    translation: 0,
    cockpit: false,
    density: 0,
    atmosphericSpeed: 0,
  };
}

function bounded(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}
function follow(current: number, target: number, dt: number, response: number) {
  return current + (target - current) * (1 - Math.exp(-dt / response));
}

/** Feature adapter accepts ships with or without optional translation axes. */
export function engineTranslationEffort(input: {
  throttle: number;
  strafe?: number;
  lift?: number;
  reverse?: boolean;
}) {
  return Math.max(
    bounded(Math.hypot(input.strafe ?? 0, input.lift ?? 0)),
    input.reverse && input.throttle <= 0 ? 1 : 0,
  );
}

/** Audio-only inertia. All outputs are reused and independent of flight physics. */
export class EngineSoundModel {
  power = 0;
  rpm = 0;
  jets = 0;
  cabin = 0;
  air = 0;
  private primed = false;

  step(input: Readonly<EngineSoundInput>, delta: number) {
    const dt = Number.isFinite(delta) ? Math.max(0, Math.min(0.1, delta)) : 0;
    if (dt === 0) return;
    const brake = bounded(input.braking);
    const forward = input.requestedThrottle > 0;
    const load = forward ? bounded(input.driveEffort) : 0;
    const spinning = (forward && input.throttle > 0) || load > 0 || brake > 0;

    // Resolve the first few hundred m/s while leaving pitch travel above orbital speed.
    const speed = spinning && input.maxSpeed > 0 ? bounded(input.speed / input.maxSpeed) : 0;
    const revs = 0.5 * (Math.log1p(1000 * speed) / Math.log(1001) + Math.sqrt(speed));
    // Resume at the current speed and perspective, even when audio unlocks mid-flight.
    this.rpm = this.primed ? follow(this.rpm, revs, dt, 0.32) : revs;
    const cabin = input.cockpit ? 1 : 0;
    this.cabin = this.primed ? follow(this.cabin, cabin, dt, 0.38) : cabin;
    this.primed = true;

    // Keep a descending turbine note audible under the retrojets through the whole stop.
    const demand = revs * (0.52 - 0.14 * brake) + load * (0.3 + 0.18 * revs);
    this.power = follow(this.power, demand, dt, demand > this.power ? 0.22 : 0.52);
    const retro = brake * bounded(input.speed / 100) * (0.02 + 0.12 * revs);
    this.jets = follow(this.jets, Math.max(retro, bounded(input.translation) * 0.55), dt, 0.1);
    this.air = follow(
      this.air,
      Math.sqrt(bounded(input.density)) * bounded((input.atmosphericSpeed - 16) / 684) ** 1.25,
      dt,
      0.3,
    );
  }

  reset() {
    this.primed = false;
    this.power = this.rpm = this.jets = this.cabin = this.air = 0;
  }
}
