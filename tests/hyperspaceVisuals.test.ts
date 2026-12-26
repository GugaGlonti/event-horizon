import { describe, expect, it } from 'vitest';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  HyperspaceController,
  type JumpPhase,
} from '@/engine/navigation/HyperspaceController';
import {
  arrivalInstrumentBlend,
  createJumpTurbulenceSample,
  jumpBeamBloom,
  jumpExposure,
  jumpFlash,
  jumpKick,
  jumpRattle,
  jumpRecoil,
  jumpStarVisibility,
  jumpStretch,
  sampleJumpTurbulence,
} from '@/features/exploration/hyperspaceVisuals';

function gust(jump: HyperspaceController, reduced = false) {
  const sample = createJumpTurbulenceSample();
  sampleJumpTurbulence(jump, sample, reduced);
  return sample;
}

describe('hyperspace visual timing', () => {
  it('eases beam brightness slowly at both ends while exit reverses the same curve', () => {
    const entry = new HyperspaceController();
    const exit = new HyperspaceController();
    entry.phase = 'ACCELERATING';
    exit.phase = 'EXITING';
    const duration = HYPERSPACE_TIMING.ACCELERATING;
    const brightness = (progress: number) => {
      entry.elapsed = duration * progress;
      exit.elapsed = HYPERSPACE_TIMING.EXITING - entry.elapsed;
      const value = jumpExposure(entry);
      expect(jumpExposure(exit)).toBeCloseTo(value, 12);
      return value;
    };
    expect(brightness(0)).toBe(0);
    expect(brightness(1)).toBe(1);
    const startChange = brightness(0.01) - brightness(0);
    const surgeChange = brightness(0.755) - brightness(0.745);
    const endChange = brightness(1) - brightness(0.99);
    expect(startChange).toBeGreaterThan(0);
    expect(endChange).toBeGreaterThan(0);
    expect(startChange).toBeLessThan(surgeChange * 0.03);
    expect(endChange).toBeLessThan(surgeChange * 0.1);
  });

  it('reserves the strongest star extension for the launch before whiteout', () => {
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    const stretch = (time: number) => {
      jump.elapsed = time;
      return jumpStretch(jump);
    };
    expect(stretch(0)).toBe(0);
    expect(stretch(0.8)).toBeGreaterThan(0);
    expect(stretch(0.8)).toBeLessThan(0.1);
    expect(stretch(1.4)).toBeLessThan(0.3);
    const launch = stretch(1.8);
    expect(launch).toBeLessThan(0.5);
    expect(jumpFlash(jump)).toBe(0);
    const after = stretch(2.1);
    expect(after - launch).toBeGreaterThan(0.35);
    expect(jumpKick(jump)).toBeGreaterThan(0.9);
    expect(jump.ignition).toBeCloseTo(1);
    expect(jumpBeamBloom(jump)).toBeLessThan(0.01);
    expect(jump.coverage).toBe(0);
    expect(stretch(2.7)).toBeGreaterThan(after);
    expect(jumpBeamBloom(jump)).toBeGreaterThan(0.4);
    expect(jumpKick(jump)).toBeCloseTo(0);
    expect(jumpFlash(jump)).toBe(0);
    expect(stretch(3)).toBe(1);
    expect(jumpBeamBloom(jump)).toBe(1);
    expect(jumpBeamBloom(jump, true)).toBe(0);
  });

  it('builds camera tension at ignition and releases it on the launch cue', () => {
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    jump.elapsed = 1.4;
    expect(jump.charge).toBeCloseTo(1);
    expect(jumpRecoil(jump)).toBeCloseTo(0);
    jump.elapsed = 1.79;
    const tension = jumpRecoil(jump);
    expect(tension).toBeGreaterThan(0.2);
    expect(jumpKick(jump)).toBe(0);
    jump.elapsed = 1.85;
    expect(jumpRecoil(jump)).toBeGreaterThan(tension + 0.5);
    expect(jumpKick(jump)).toBeGreaterThan(0);
    jump.elapsed = 2.7;
    expect(jumpRecoil(jump)).toBeCloseTo(0);
  });

  it.each(['ACCELERATING', 'EXITING'] as const)(
    'reaches white at one instant and immediately fades without a hold during %s',
    (phase) => {
      const jump = new HyperspaceController();
      jump.phase = phase;
      const entryPeak = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.flashPeak;
      const peak = phase === 'ACCELERATING' ? entryPeak : HYPERSPACE_TIMING.EXITING - entryPeak;
      jump.elapsed = peak;
      expect(jumpExposure(jump)).toBeCloseTo(1, 12);
      for (const side of [-1, 1]) {
        let previous = 1;
        for (const offset of [1 / 240, 1 / 120, 1 / 60, 1 / 30]) {
          jump.elapsed = peak + side * offset;
          const exposure = jumpExposure(jump);
          expect(exposure).toBeLessThan(previous);
          expect(exposure).toBeGreaterThan(0.95);
          previous = exposure;
        }
      }
    },
  );

  it('mirrors the mask and flash throughout exit and the trail length until braking', () => {
    const entry = new HyperspaceController();
    const exit = new HyperspaceController();
    exit.phase = 'EXITING';
    const duration = HYPERSPACE_TIMING.EXITING;
    expect(duration).toBeCloseTo(HYPERSPACE_TIMING.ACCELERATING + 0.42);
    for (let frame = 0; frame <= Math.ceil(duration * 120); frame++) {
      const time = Math.min(frame / 120, duration);
      entry.phase = time <= HYPERSPACE_TIMING.ACCELERATING ? 'ACCELERATING' : 'HYPERSPACE';
      entry.elapsed =
        time <= HYPERSPACE_TIMING.ACCELERATING ? time : time - HYPERSPACE_TIMING.ACCELERATING;
      exit.elapsed = duration - time;
      if (exit.progress <= HYPERSPACE_EXIT.brakingStart)
        expect(jumpStretch(exit)).toBeCloseTo(jumpStretch(entry), 10);
      else expect(jumpStretch(exit)).toBeLessThanOrEqual(jumpStretch(entry) + 1e-10);
      expect(jumpBeamBloom(exit)).toBeCloseTo(jumpBeamBloom(entry), 10);
      expect(jumpExposure(exit)).toBeCloseTo(jumpExposure(entry), 10);
      expect(jumpFlash(exit)).toBeCloseTo(jumpFlash(entry), 10);
      expect(jumpStarVisibility(exit)).toBeCloseTo(jumpStarVisibility(entry), 10);
      expect(exit.coverage).toBeCloseTo(entry.coverage, 10);
    }
  });

  it('keeps three seconds of optical motion with shorter trails during braking', () => {
    const entry = new HyperspaceController();
    const exit = new HyperspaceController();
    entry.phase = 'ACCELERATING';
    exit.phase = 'EXITING';
    expect(HYPERSPACE_TIMING.ACCELERATING).toBe(3);
    const exitStart = HYPERSPACE_TIMING.EXITING - 3;
    let previous = -1;
    let previousBrightness = -1;
    for (let frame = 0; frame <= 360; frame++) {
      const time = frame / 120;
      entry.elapsed = time;
      exit.elapsed = exitStart + 3 - time;
      const growth = jumpStretch(entry);
      const brightness = jumpExposure(entry);
      expect(growth).toBeGreaterThan(previous);
      expect(brightness).toBeGreaterThan(previousBrightness);
      expect(jumpStretch(exit)).toBeLessThanOrEqual(growth + 1e-12);
      expect(jumpExposure(exit)).toBeCloseTo(brightness, 12);
      if (frame > 0 && frame < 360) {
        expect(growth).toBeGreaterThan(0);
        expect(growth).toBeLessThan(1);
        expect(brightness).toBeGreaterThan(0);
        expect(brightness).toBeLessThan(growth);
      }
      previous = growth;
      previousBrightness = brightness;
    }
    entry.elapsed = 1.5;
    exit.elapsed = exitStart + 1.5;
    expect(jumpStretch(entry)).toBeLessThan(0.35);
    expect(jumpExposure(entry)).toBeCloseTo(0.0625);
    expect(jumpStretch(exit)).toBeCloseTo(0.2);
    expect(jumpExposure(exit)).toBeCloseTo(0.0625);
  });

  it('keeps stretching past the old full-length hold without a second growth onset', () => {
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    for (const progress of [0.64, 0.72, 0.88]) {
      const samples = [-0.001, 0, 0.001].map((offset) => {
        jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * (progress + offset);
        return jumpStretch(jump);
      });
      const incoming = (samples[1] ?? 0) - (samples[0] ?? 0);
      const outgoing = (samples[2] ?? 0) - (samples[1] ?? 0);
      expect(incoming).toBeGreaterThan(0);
      expect(outgoing).toBeGreaterThan(0);
      expect(outgoing / incoming).toBeGreaterThan(0.9);
      expect(outgoing / incoming).toBeLessThan(1.1);
    }
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING / 2;
    expect(jumpStretch(jump)).toBeLessThan(0.35);
    expect(jumpStretch(jump)).toBeLessThan(1);
    expect(jump.coverage).toBe(0);
    expect(jumpKick(jump)).toBe(0);
    expect(jump.intensity).toBeGreaterThan(0.08);
  });

  it('holds the mirrored exit at the dark tunnel endpoint until the destination frame is ready', () => {
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['solara', 'vesper']);
    jump.phase = 'EXITING';
    for (let frame = 0; frame < 120; frame++) {
      jump.advance(1 / 120);
      expect(jump.elapsed).toBe(0);
      expect(jump.coverage).toBe(1);
      expect(jumpExposure(jump)).toBe(0);
      expect(jumpStarVisibility(jump)).toBe(0);
    }
    jump.arrivalReady = true;
    jump.advance(0.1);
    expect(jumpExposure(jump)).toBeGreaterThan(0);
    expect(jumpStarVisibility(jump)).toBe(0);
    expect(jump.coverage).toBe(1);
  });

  it.each<[JumpPhase, JumpPhase]>([
    ['ALIGNMENT', 'ACCELERATING'],
    ['ACCELERATING', 'HYPERSPACE'],
    ['HYPERSPACE', 'EXITING'],
    ['EXITING', 'COOLDOWN'],
  ])('keeps the visual envelopes continuous across %s → %s', (before, after) => {
    const jump = new HyperspaceController();
    jump.phase = before;
    jump.elapsed = before === 'IDLE' ? 0 : HYPERSPACE_TIMING[before];
    const previous = [
      jumpStretch(jump),
      jumpKick(jump),
      jumpRecoil(jump),
      jumpRattle(jump),
      jumpStarVisibility(jump),
      jumpExposure(jump),
      jumpFlash(jump),
      jump.coverage,
      jump.intensity,
      gust(jump).sway,
    ];
    jump.phase = after;
    jump.elapsed = 0;
    const next = [
      jumpStretch(jump),
      jumpKick(jump),
      jumpRecoil(jump),
      jumpRattle(jump),
      jumpStarVisibility(jump),
      jumpExposure(jump),
      jumpFlash(jump),
      jump.coverage,
      jump.intensity,
      gust(jump).sway,
    ];
    next.forEach((value, index) => {
      expect(value).toBeCloseTo(previous[index] ?? Number.NaN, 10);
    });
  });

  it('keeps mid-growth beams clear of screen wash and covers their exchange only near the peak', () => {
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING / 2;
    expect(jumpStretch(jump)).toBeLessThan(0.35);
    expect(jumpExposure(jump)).toBeCloseTo(0.0625);
    expect(jumpFlash(jump)).toBe(0);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING;
    expect(jumpFlash(jump)).toBe(1);
    expect(jumpFlash(jump, true)).toBe(0);
    jump.phase = 'EXITING';
    jump.elapsed = 0.42 + HYPERSPACE_TIMING.ACCELERATING / 2;
    expect(jumpStretch(jump)).toBeLessThan(0.35);
    expect(jumpFlash(jump)).toBe(0);
  });

  it('grows and brightens through white before recovering into the tunnel', () => {
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart;
    expect(jumpStretch(jump)).toBeLessThan(1);
    expect(jumpExposure(jump)).toBeLessThan(0.2);
    expect(jumpExposure(jump)).toBeLessThan(jumpStretch(jump));
    for (let frame = 0; frame <= 120; frame++) {
      jump.elapsed = (HYPERSPACE_TIMING.ACCELERATING * frame) / 120;
      if (jump.coverage === 0) {
        expect(jumpStarVisibility(jump)).toBe(1);
      }
      expect(jumpExposure(jump)).toBeGreaterThanOrEqual(0);
      expect(jumpExposure(jump)).toBeLessThanOrEqual(1);
      // The cloud mask and optical trails never both disappear during their handoff.
      expect(jump.coverage + jumpStarVisibility(jump)).toBeGreaterThanOrEqual(1);
    }
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * ((HYPERSPACE_ENTRY.tunnelStart + 1) / 2);
    expect(jumpExposure(jump)).toBeGreaterThan(0.8);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING;
    expect(jumpExposure(jump)).toBe(1);
    jump.phase = 'HYPERSPACE';
    jump.elapsed = 0.21;
    expect(jumpExposure(jump)).toBeCloseTo(0.5);
    expect(jump.coverage).toBe(1);
    jump.elapsed = 0.45;
    expect(jumpExposure(jump)).toBe(0);
    expect(jump.coverage).toBe(1);
  });

  it('flashes out of the tunnel then contracts and recovers from white together', () => {
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    expect(jumpExposure(jump)).toBe(0);
    jump.elapsed = 0.21;
    expect(jumpExposure(jump)).toBeCloseTo(0.5);
    expect(jumpStarVisibility(jump)).toBe(0);
    jump.elapsed = 0.42;
    expect(jumpExposure(jump)).toBe(1);
    expect(jump.coverage).toBe(1);
    expect(jumpStretch(jump)).toBe(1);
    jump.elapsed = 1.92;
    expect(jumpExposure(jump)).toBeCloseTo(0.0625);
    expect(jumpStretch(jump)).toBeLessThan(0.35);
    expect(jumpStarVisibility(jump)).toBe(1);
    expect(jump.coverage).toBe(0);
    jump.elapsed = 3.42;
    expect(jumpExposure(jump)).toBe(0);
    expect(jumpStretch(jump)).toBe(0);
  });

  it('has one bounded flash per crossing, freezes on holds and suppresses reduced-motion flashes', () => {
    const jump = new HyperspaceController();
    let pulses = 0;
    let bright = false;
    for (const phase of [
      'ALIGNMENT',
      'ACCELERATING',
      'HYPERSPACE',
      'EXITING',
      'COOLDOWN',
    ] as const) {
      jump.phase = phase;
      for (let frame = 0; frame <= Math.ceil(jump.duration(phase) * 120); frame++) {
        jump.elapsed = Math.min(frame / 120, jump.duration(phase));
        const exposure = jumpExposure(jump);
        expect(exposure).toBeGreaterThanOrEqual(0);
        expect(exposure).toBeLessThanOrEqual(1);
        expect(jumpExposure(jump, true)).toBe(0);
        expect(jumpFlash(jump, true)).toBe(0);
        expect(jumpExposure(jump)).toBe(exposure);
        if (exposure > 0.9 && !bright) pulses++;
        bright = exposure > 0.9;
      }
    }
    expect(pulses).toBe(2);
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * 0.97;
    expect(jumpExposure(jump)).toBeGreaterThan(0);
    jump.cancel();
    expect(jumpExposure(jump)).toBe(0);
  });

  it('reveals near-peak beams under white without an exit extension hold', () => {
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    jump.elapsed = 0.465;
    expect(jump.coverage).toBeGreaterThan(0.8);
    expect(jumpStarVisibility(jump)).toBeGreaterThan(0.7);
    expect(jumpStretch(jump)).toBeGreaterThan(0.99);
    expect(jumpStretch(jump)).toBeLessThan(1);
    expect(jumpExposure(jump)).toBeGreaterThan(0.99);
    expect(jumpExposure(jump)).toBeLessThan(jumpStretch(jump));
    let previous = 1;
    for (let frame = 1; frame <= 360; frame++) {
      jump.elapsed = 0.42 + frame / 120;
      const stretch = jumpStretch(jump);
      expect(stretch).toBeLessThan(previous);
      expect(jumpBeamBloom(jump)).toBeLessThanOrEqual(stretch);
      expect(jump.coverage + jumpStarVisibility(jump)).toBeGreaterThanOrEqual(1);
      previous = stretch;
    }
    expect(previous).toBe(0);
  });

  it('fits the simultaneous beam effect into three seconds while preserving the masked exchange', () => {
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    expect(HYPERSPACE_TIMING.EXITING).toBeCloseTo(3.42);
    const peak = HYPERSPACE_EXIT.streaksStart * HYPERSPACE_TIMING.EXITING;
    const clear = HYPERSPACE_EXIT.flashEnd * HYPERSPACE_TIMING.EXITING;
    expect(peak).toBeCloseTo(0.42);
    expect(clear - peak).toBeCloseTo(3);
    jump.elapsed = peak;
    expect(jumpExposure(jump)).toBe(1);
    expect(jumpStretch(jump)).toBe(1);
    jump.elapsed = clear;
    expect(jumpExposure(jump)).toBe(0);
    expect(jumpStretch(jump)).toBe(0);
    expect(HYPERSPACE_EXIT.revealEnd * HYPERSPACE_TIMING.EXITING).toBeCloseTo(0.6);
    expect(
      HYPERSPACE_TIMING.EXITING * (HYPERSPACE_EXIT.revealEnd - HYPERSPACE_EXIT.revealStart),
    ).toBeCloseTo(HYPERSPACE_TIMING.ACCELERATING * (1 - HYPERSPACE_ENTRY.tunnelStart));
  });

  it('exchanges beams and clouds only under white and keeps all beams out of the tunnel', () => {
    const jump = new HyperspaceController();
    jump.phase = 'ACCELERATING';
    for (let frame = 0; frame <= 120; frame++) {
      jump.elapsed = (HYPERSPACE_TIMING.ACCELERATING * frame) / 120;
      if (jumpStarVisibility(jump) < 1) expect(jumpFlash(jump)).toBeGreaterThanOrEqual(0.99);
    }
    jump.phase = 'HYPERSPACE';
    for (let frame = 0; frame <= 120; frame++) {
      jump.elapsed = (jump.duration('HYPERSPACE') * frame) / 120;
      expect(jumpStarVisibility(jump)).toBe(0);
    }
    jump.phase = 'EXITING';
    jump.elapsed = 0;
    expect(jumpStarVisibility(jump)).toBe(0);
    for (let frame = 0; frame <= 120; frame++) {
      jump.elapsed = (HYPERSPACE_TIMING.EXITING * frame) / 120;
      const visibility = jumpStarVisibility(jump);
      if (visibility > 0 && visibility < 1) expect(jumpFlash(jump)).toBeGreaterThanOrEqual(0.99);
    }
  });

  it('brakes after world reveal while beam contraction and whitening recover together', () => {
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    jump.elapsed = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;
    expect(jump.elapsed).toBeCloseTo(0.72);
    expect(jump.coverage).toBe(0);
    expect(jumpStretch(jump)).toBeLessThan(1);
    expect(jumpExposure(jump)).toBeGreaterThan(0.88);
    expect(jumpExposure(jump)).toBeLessThan(jumpStretch(jump));
    expect(jump.intensity).toBe(1);
    expect(jumpKick(jump)).toBe(0);
    jump.elapsed += 0.1;
    const earlyKick = jumpKick(jump);
    expect(earlyKick).toBeGreaterThan(0);
    expect(jumpStretch(jump)).toBeLessThan(0.93);
    expect(jump.intensity).toBeLessThan(0.95);
    jump.elapsed = 0.93;
    expect(jumpKick(jump)).toBeGreaterThan(earlyKick);
    expect(jumpRecoil(jump)).toBeLessThan(-0.3);
    expect(jumpStretch(jump)).toBeLessThan(0.7);
    jump.elapsed = 1.14;
    expect(jumpKick(jump)).toBeLessThan(0.4);
    expect(jumpStretch(jump)).toBeLessThan(0.4);
    expect(jump.intensity).toBeLessThan(0.45);
    jump.elapsed =
      HYPERSPACE_TIMING.EXITING *
      (HYPERSPACE_EXIT.brakingStart +
        (HYPERSPACE_EXIT.settle - HYPERSPACE_EXIT.brakingStart) * 0.5);
    expect(jumpStretch(jump)).toBeLessThan(0.3);
    jump.elapsed = HYPERSPACE_TIMING.EXITING;
    expect(jumpKick(jump)).toBe(0);
    expect(jumpRecoil(jump)).toBeCloseTo(0);
  });

  it('restores instruments before turbine audio and keeps both fades on the exit clock', () => {
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    for (let frame = 0; frame < 60; frame++) jump.advance(0.1);
    expect(arrivalInstrumentBlend(jump.progress)).toBe(0);
    expect(jump.engineReturn).toBe(0);
    jump.arrivalReady = true;
    jump.elapsed = 2.52;
    expect(arrivalInstrumentBlend(jump.progress)).toBeGreaterThan(0);
    expect(jump.engineReturn).toBe(0);
    jump.elapsed = 2.92;
    expect(arrivalInstrumentBlend(jump.progress)).toBeCloseTo(0.5);
    jump.elapsed = 3.02;
    expect(jump.engineReturn).toBeCloseTo(0.5);
    expect(jump.intensity).toBeGreaterThan(0.1);
    jump.elapsed = HYPERSPACE_TIMING.EXITING;
    expect(arrivalInstrumentBlend(jump.progress)).toBe(1);
    expect(jump.engineReturn).toBe(1);
    expect(jump.intensity).toBe(0);
  });

  it('groups small jolts with a damped reversal and calm stretches between bursts', () => {
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['solara', 'vesper'], 300);
    jump.phase = 'HYPERSPACE';
    let burst: ReturnType<typeof gust>[] = [];
    let settledAt = 0;
    let events = 0;
    for (let frame = 0; frame < 3350; frame++) {
      jump.elapsed = frame / 120;
      const sample = gust(jump);
      if (sample.impact > 0) {
        if (!burst.length && events) expect(jump.elapsed - settledAt).toBeGreaterThan(1.6);
        burst.push(sample);
        continue;
      }
      const [first] = burst;
      if (!first) continue;
      expect(sample).toEqual(createJumpTurbulenceSample());
      expect(burst.length / 120).toBeLessThan(1.05);
      const sway = burst.map(({ sway }) => sway * Math.sign(first.sway));
      const impacts = burst.map(({ impact }) => impact);
      const visibleJolts = sway.filter(
        (value, frame) =>
          value > 0.13 && value > (sway[frame - 1] ?? 0) && value > (sway[frame + 1] ?? 0),
      );
      const audibleJolts = impacts.filter(
        (value, frame) =>
          value > 0.3 && value > (impacts[frame - 1] ?? 0) && value > (impacts[frame + 1] ?? 0),
      );
      expect(visibleJolts).toHaveLength(3);
      expect(audibleJolts).toHaveLength(3);
      expect(Math.max(...sway)).toBeLessThan(0.71);
      expect(Math.min(...sway)).toBeLessThan(-0.09);
      expect(Math.abs(sway.at(-1) ?? 1)).toBeLessThan(0.002);
      expect(Math.max(...burst.map(({ rattle }) => Math.abs(rattle)))).toBeLessThan(0.55);
      expect(Math.max(...impacts)).toBeLessThan(0.75);
      settledAt = jump.elapsed;
      events++;
      burst = [];
    }
    expect(events).toBeGreaterThanOrEqual(7);
  });

  it('varies hiccup timing between journeys and keeps the shared clock deterministic', () => {
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['solara', 'vesper'], 100);
    jump.phase = 'HYPERSPACE';
    const first: number[] = [];
    for (let frame = 0; frame < 1200; frame++) {
      jump.elapsed = frame / 120;
      const value = gust(jump);
      first.push(value.sway);
      expect(gust(jump)).toEqual(value);
      if (Math.abs(value.sway) > 0.01)
        expect(gust(jump, true)).toEqual(createJumpTurbulenceSample());
    }
    const activeFrame = first.findIndex((value) => Math.abs(value) > 0.3);
    expect(activeFrame).toBeGreaterThan(0);
    jump.elapsed = activeFrame / 120;
    expect(gust(jump).sway).toBe(first[activeFrame]);
    jump.cancel();
    expect(gust(jump)).toEqual(createJumpTurbulenceSample());
    jump.request('solara', 'vesper', ['solara', 'vesper'], 100);
    expect(gust(jump)).toEqual(createJumpTurbulenceSample());
    jump.phase = 'HYPERSPACE';
    const second: number[] = [];
    for (let frame = 0; frame < 1200; frame++) {
      jump.elapsed = frame / 120;
      second.push(gust(jump).sway);
    }
    expect(second).not.toEqual(first);
    expect(second.map((value) => value === 0)).not.toEqual(first.map((value) => value === 0));
  });

  it('settles all hiccups before the arrival reveal', () => {
    const jump = new HyperspaceController();
    jump.request('solara', 'vesper', ['solara', 'vesper']);
    jump.phase = 'EXITING';
    jump.elapsed = HYPERSPACE_TIMING.EXITING * 0.4;
    expect(gust(jump)).toEqual(createJumpTurbulenceSample());
  });
});
