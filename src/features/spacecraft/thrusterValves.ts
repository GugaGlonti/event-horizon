import { Quaternion } from 'three';
import { type ManeuverDemand, portPower, type RcsPort } from './rcs';
import type { ThrusterProfile } from './thrusterProfiles';

export interface ValveSound {
  updateJetPressure(
    pressure: number,
    model: ThrusterProfile['model'],
    pitch: number,
    commanded: boolean,
  ): void;
}

class Valve {
  private cycle = 0;
  private trimming = false;
  private since = 0;
  private closed = 0;
  open = false;
  pressure = 0;
  heat = 0;
  age = 0;
  off = 1;
  gas = 0;
  strength = 0;
  readonly release = new Quaternion();

  step(
    port: RcsPort,
    power: number,
    profile: ThrusterProfile,
    time: number,
    dt: number,
    reset: boolean,
    reduced: boolean,
  ) {
    const demand = power / port.share;
    // A small correction still opens the valve but emits a fainter puff.
    this.strength = 0.25 + 0.75 * Math.min(1, demand * 1.6);
    const wasOpen = !reset && this.open;
    // At low demand vary duty cycle, keeping both ends of a torque pair in phase.
    // A continuous burn hands off to the closed part of the trim cycle.
    const trim = !reduced && demand >= 0.047 && demand < 0.59;
    if (trim) {
      if (reset || !this.trimming) this.cycle = wasOpen ? 0.75 : 0;
      else this.cycle = (this.cycle + dt / profile.period) % 1;
    }
    this.trimming = trim;
    this.open = reduced ? power > 0 : trim ? this.cycle < 0.31 + demand * 0.74 : demand >= 0.59;
    if (reset) {
      this.since = time;
      this.closed = time - 1;
      this.pressure = this.heat = 0;
    }
    if (this.open && !wasOpen) this.since = time;
    if (!this.open && wasOpen) this.closed = time;
    this.off = this.open ? 0 : time - this.closed;
    this.age = time - this.since + 1 / 120;
    if (reduced) {
      this.pressure = this.gas = power;
      this.age = 1;
      this.heat = 0;
      return;
    }
    const target = this.open ? (trim ? 0.69 : 0.65 + 0.35 * demand) * port.share : 0;
    this.pressure += (target - this.pressure) * (1 - Math.exp(-dt / (this.open ? 0.008 : 0.016)));
    this.heat += (target - this.heat) * (1 - Math.exp(-dt / (this.open ? 0.16 : 0.43)));
    this.gas =
      this.off < 0.46
        ? Math.sqrt(port.share) * Math.min(1, this.age * 40) * Math.exp(-this.off / profile.decay)
        : 0;
  }
}

/** Per-instance valve history. The controller owns all motion and fuel. */
export class ThrusterValves {
  readonly valves: Valve[];
  emitting = false;
  lengthScale = 0.38;
  intensity = 0.26;
  private commanded = false;
  private peak = 0;
  private releasedAt = -Infinity;
  private previous: number | undefined;
  private revision: number | undefined;
  private reduced = false;

  readonly ports: readonly RcsPort[];
  readonly profile: ThrusterProfile;

  constructor(ports: readonly RcsPort[], profile: ThrusterProfile) {
    this.ports = ports;
    this.profile = profile;
    this.valves = ports.map(() => new Valve());
  }

  update(
    demand: ManeuverDemand,
    time: number,
    reduced: boolean,
    lights: Float32Array,
    orientation?: Quaternion,
    audio?: ValveSound,
  ) {
    const elapsed = time - (this.previous ?? time);
    const reset =
      this.previous === undefined ||
      elapsed < 0 ||
      elapsed > 0.2 ||
      this.revision !== demand.revision ||
      this.reduced !== reduced ||
      demand.inactive;
    if (!reset && elapsed === 0 && !reduced) {
      // Multiple render frames can share one simulation tick. Keep the same
      // pressure so the audio doesn't release and retrigger between ticks.
      audio?.updateJetPressure(this.peak, this.profile.model, this.profile.pitch, this.commanded);
      return;
    }
    this.revision = demand.revision;
    this.previous = time;
    this.reduced = reduced;
    this.emitting = false;
    // Keep the first counter-burst, then settle even if the controller continues
    // correcting drift. Use the effect clock so pauses never advance the fade.
    if (reset) this.releasedAt = -Infinity;
    else if (this.commanded && !demand.commanded) this.releasedAt = time;
    this.commanded = Boolean(demand.commanded);
    const response = this.commanded ? 1 : reduced ? 0 : Math.exp(-(time - this.releasedAt) / 0.105);
    this.lengthScale = 0.38 + 0.34 * response;
    let active = 0;
    let peak = 0;
    const { profile, ports, valves } = this;
    for (let i = 0; i < ports.length; i++) {
      const port = ports[i],
        valve = valves[i];
      if (!port || !valve) continue;
      const before = valve.open;
      const power = demand.inactive ? 0 : portPower(port, demand);
      valve.step(port, power, profile, time, reset ? 1 / 120 : elapsed, Boolean(reset), reduced);
      if (valve.open) active++;
      if (valve.gas > 0) this.emitting = true;
      if (before && !valve.open && orientation) valve.release.copy(orientation);
      peak = Math.max(peak, valve.pressure * valve.strength);
      const flash = reduced ? 0 : profile.flash * Math.exp(-23 * valve.age);
      lights[i * 4 + 3] = valve.pressure * valve.strength * (1 + flash);
    }
    // Spread the brightness of a pair across simultaneous pitch, yaw and lift jets.
    this.intensity = (0.26 + 0.45 * response) * Math.sqrt(2 / Math.max(2, active));
    for (let i = 0; i < ports.length; i++) {
      const index = i * 4 + 3;
      lights[index] = (lights[index] ?? 0) * this.intensity;
    }
    this.peak = peak;
    audio?.updateJetPressure(peak, profile.model, profile.pitch, this.commanded);
  }
}
