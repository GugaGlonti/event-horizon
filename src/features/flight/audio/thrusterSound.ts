import { SHIP_MODELS, type ShipModelId, STARTER_MODEL } from '@/engine/fleet/definitions';

// Envelope times in seconds, filter frequencies in Hz. The gas, mist and hull
// recordings are each mastered at 0.125 RMS. Gains below refer to unit RMS.
function nozzle(
  attack: number,
  decay: number,
  cutoff: number,
  air: number,
  mist: number,
  resonance: number,
  body: number,
  vent = 0,
) {
  return { attack, decay, cutoff, air, mist, resonance, body, vent };
}

export const thrusterSounds = {
  // Meridian patrol craft breathe longer than the sharp interceptor jets.
  peregrine: nozzle(0.019, 0.071, 3450, 0.027, 0.0073, 265, 0.009),
  osprey: nozzle(0.032, 0.096, 2920, 0.023, 0.011, 219, 0.011),
  swift: nozzle(0.012, 0.049, 4380, 0.029, 0.006, 310, 0.008),
  // Aster favors fine mist. Parallax has a slower, soft survey correction.
  finch: nozzle(0.026, 0.057, 4750, 0.01, 0.036, 358, 0.006),
  wayfarer: nozzle(0.023, 0.084, 3680, 0.017, 0.024, 295, 0.008),
  parallax: nozzle(0.046, 0.118, 2620, 0.013, 0.019, 204, 0.01),
  // Cinder carries a short pressure surge through the armor.
  harrow: nozzle(0.012, 0.064, 3190, 0.025, 0.007, 232, 0.01, 0.017),
  bastion: nozzle(0.015, 0.09, 2450, 0.022, 0.006, 185, 0.012, 0.023),
  rampart: nozzle(0.025, 0.121, 1930, 0.02, 0.004, 147, 0.015, 0.026),
  // Foundry loading jets have a wider, slower release.
  gantry: nozzle(0.034, 0.115, 2260, 0.028, 0.009, 164, 0.012, 0.011),
  tern: nozzle(0.038, 0.125, 1950, 0.024, 0.008, 152, 0.013, 0.012),
  mule: nozzle(0.046, 0.132, 1790, 0.023, 0.006, 135, 0.014, 0.014),
  nomad: nozzle(0.062, 0.166, 1390, 0.025, 0.004, 103, 0.018, 0.018),
} satisfies Record<ShipModelId, ReturnType<typeof nozzle>>;

/** One envelope for the entire hull. Individual valve pulses never retrigger a cue. */
export class ThrusterSound {
  private model: ShipModelId = STARTER_MODEL;
  private pressure = 0;
  private commanded = false;
  private fired = false;
  private age = 0;
  private level = 0;
  private pitch = 1;

  flow = 0;
  mist = 0;
  body = 0;
  vent = 0;
  onset = false;
  rate = 1;
  cutoff = 0;

  get nozzle() {
    return thrusterSounds[this.model];
  }
  get maker() {
    return SHIP_MODELS[this.model].manufacturer;
  }

  sample(pressure: number, model: ShipModelId, pitch: number, commanded: boolean) {
    if (model !== this.model) this.reset();
    this.model = model;
    this.pressure = pressure;
    this.pitch = pitch;
    this.commanded = commanded;
  }

  release() {
    this.pressure = 0;
    this.commanded = false;
  }

  step(delta: number, cabin: number, drive: number) {
    const s = this.nozzle;
    const dt = Math.max(0, Math.min(0.1, delta));
    const heavy = s.vent > 0;
    const aster = this.maker === 'aster';
    this.vent = 0;
    if (!this.commanded) this.fired = false;
    this.onset = this.commanded && !this.fired && this.pressure > 0.12;
    if (this.onset) {
      this.age = 0;
      this.fired = true;
      this.vent = s.vent * Math.min(1, this.pressure * 1.6) * (1 - 0.23 * cabin) * 8;
    }
    // Keep only a trace of automatic counter-thrust. The drive contribution
    // maintains a soft bed during sustained strafing, reverse and braking.
    const target = this.pressure * (this.commanded ? 1 : 0.015);
    this.level +=
      (target - this.level) * (1 - Math.exp(-dt / (target > this.level ? s.attack : s.decay)));
    const boost = 1 + 0.64 * Math.exp(-this.age / 0.082);
    // Let the first breath follow the valve directly while the hull resonates
    // at its own speed. Retain the slower envelope for release and trim.
    const air = this.commanded ? Math.max(this.level, target * 0.65) : this.level;
    const hiss = (air + drive * 0.24) * boost * 8;
    this.flow = s.air * hiss * (1 - 0.51 * cabin);
    this.mist = s.mist * hiss * (1 - 0.82 * cabin) * Math.exp(-this.age / 0.23);
    const amplitude = (this.level + drive * 0.24) * boost * 8;
    this.body =
      s.body * amplitude * (0.57 + 0.61 * cabin) * (0.18 + 0.82 * Math.exp(-this.age / 0.54));
    this.cutoff = s.cutoff + ((heavy ? 780 : 1230) - s.cutoff) * cabin;
    this.rate =
      this.pitch *
      (aster ? 1 : this.maker === 'meridian' ? 1.04 : this.maker === 'foundry' ? 0.91 : 1);
    this.age += dt;
  }

  reset() {
    this.pressure = this.level = this.age = 0;
    this.flow = this.mist = this.body = this.vent = 0;
    this.commanded = this.fired = this.onset = false;
  }
}
