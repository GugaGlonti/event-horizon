import { beforeEach, describe, expect, it } from 'vitest';
import { adaptiveGraphicsStep } from '@/features/planets/rendering/celestialQuality';
import { useSceneStore } from '@/stores/sceneStore';

describe('scene settings', () => {
  beforeEach(() => {
    useSceneStore.setState(useSceneStore.getInitialState(), true);
  });

  it('follows system motion preferences until the user chooses explicitly', () => {
    expect(useSceneStore.getState().rotationEnabled).toBeNull();
    useSceneStore.getState().setRotationEnabled(false);
    expect(useSceneStore.getState().rotationEnabled).toBe(false);
    useSceneStore.getState().setRotationEnabled(true);
    expect(useSceneStore.getState().rotationEnabled).toBe(true);
  });

  it('toggles stars without changing the rotation preference', () => {
    useSceneStore.getState().toggleStars();
    expect(useSceneStore.getState().starsVisible).toBe(false);
    expect(useSceneStore.getState().rotationEnabled).toBeNull();
    useSceneStore.getState().toggleStars();
    expect(useSceneStore.getState().starsVisible).toBe(true);
  });

  it('preserves independent custom resolution and distance across preset changes', () => {
    const store = useSceneStore.getState();
    store.setGraphicsOption('resolution', 0);
    store.setGraphicsOption('distance', 3);
    expect(useSceneStore.getState().graphics).toMatchObject({ dpr: 0.72, sceneryDetailRange: 720 });
    store.setCelestialQuality('high');
    expect(useSceneStore.getState().graphics).toMatchObject({ dpr: 1, sceneryDetailRange: 600 });
    store.setCelestialQuality('custom');
    expect(useSceneStore.getState().graphics).toMatchObject({ dpr: 0.72, sceneryDetailRange: 720 });
  });

  it('reduces adaptive detail on a sustained slowdown and recovers after a longer stable interval', () => {
    let sample = { level: 2 as const, streak: 0 } as ReturnType<typeof adaptiveGraphicsStep>;
    for (let i = 0; i < 4; i++) sample = adaptiveGraphicsStep(sample.level, sample.streak, 23);
    expect(sample.level).toBe(2);
    sample = adaptiveGraphicsStep(sample.level, sample.streak, 23);
    expect(sample.level).toBe(1);
    for (let i = 0; i < 23; i++) sample = adaptiveGraphicsStep(sample.level, sample.streak, 16.7);
    expect(sample.level).toBe(1);
    expect(adaptiveGraphicsStep(sample.level, sample.streak, 16.7).level).toBe(2);
  });
});
