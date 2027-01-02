import { describe, expect, it } from 'vitest';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { ThrusterSound } from '@/features/flight/audio/thrusterSound';
import { fittedThrusters } from '@/features/spacecraft/thrusterProfiles';

const models = Object.keys(SHIP_MODELS) as ShipModelId[];

function burn(id: ShipModelId, cabin: number, upgraded = false) {
  const sound = new ThrusterSound();
  const { model, pitch } = fittedThrusters(id, upgraded);
  sound.sample(1, model, pitch, true);
  for (let i = 0; i < 12; i++) sound.step(1 / 60, cabin, 0);
  return sound;
}

describe('fleet thruster audio', () => {
  it.each(models)('gives %s one immediate hiss per command, even at 120 Hz', (id) => {
    const sound = new ThrusterSound();
    sound.sample(1, id, 1, true);
    sound.step(1 / 120, 0, 0);
    expect(sound.onset).toBe(true);
    expect(sound.flow).toBeGreaterThan(sound.nozzle.air * 8);
    expect(sound.mist).toBeGreaterThan(sound.nozzle.mist * 8);
    for (const pressure of [0, 1, 0, 1]) {
      sound.sample(pressure, id, 1, true);
      sound.step(1 / 120, 0, 0);
      expect(sound.onset).toBe(false);
    }
    sound.sample(1, id, 1, false);
    sound.step(1 / 120, 0, 0);
    expect(sound.onset).toBe(false);
    sound.sample(1, id, 1, true);
    sound.step(1 / 120, 0, 0);
    expect(sound.onset).toBe(true);
  });

  it('gives every model a different tone, resonance and release', () => {
    const sounds = models.map((id) => burn(id, 0));
    expect(new Set(sounds.map((s) => s.cutoff)).size).toBe(models.length);
    expect(new Set(sounds.map((s) => s.nozzle.resonance)).size).toBe(models.length);
    expect(new Set(sounds.map((s) => s.nozzle.decay)).size).toBe(models.length);
    expect(burn('finch', 0).mist).toBeGreaterThan(burn('peregrine', 0).mist);
    expect(burn('mule', 0).nozzle.decay).toBeGreaterThan(burn('bastion', 0).nozzle.decay);
  });
  it.each(models)(
    'muffles %s in the cockpit and lets corrections settle without extra strikes',
    (id) => {
      const exterior = burn(id, 0),
        inside = burn(id, 1);
      expect(inside.flow).toBeLessThan(exterior.flow);
      expect(inside.body).toBeGreaterThan(exterior.body);
      expect(inside.cutoff).toBeLessThan(exterior.cutoff);
      expect(inside.rate).toBe(exterior.rate);
      expect(burn(id, 0, true).rate).toBeGreaterThan(exterior.rate);
      const full = exterior.flow;
      exterior.sample(1, id, 1, false);
      for (let i = 0; i < 60; i++) {
        exterior.step(1 / 60, 0, 0);
        expect(exterior.vent).toBe(0);
      }
      expect(exterior.flow).toBeLessThan(full * 0.025);
      exterior.reset();
      exterior.step(1 / 60, 0, 0);
      expect(exterior.flow + exterior.mist + exterior.body + exterior.vent).toBe(0);
    },
  );
});
