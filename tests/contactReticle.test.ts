import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { ContactReticle } from '@/features/flight/camera/ContactReticle';

function setup() {
  const definition = SYSTEMS.find((system) => system.id === 'solara');
  if (!definition) throw new Error('Solara fixture missing.');
  const world = new SystemRuntime(definition);
  const camera = new PerspectiveCamera(60, 4 / 3, 0.1, 20000000);
  camera.updateMatrixWorld();
  const origin = new Vector3(0, 3_000_000, 0);
  const viewport = { width: 800, height: 600 };
  const reticle = new ContactReticle();
  return {
    add(id: string, x: number, z = -1000) {
      reticle.add(
        { id, name: id },
        origin.clone().add(new Vector3(x, 0, z)),
        world,
        camera,
        origin,
        viewport,
        0,
        Math.hypot(x, z),
      );
    },
    begin: () => reticle.begin(camera, origin),
    finish: (locked: string | null = null) => reticle.finish(viewport, locked),
  };
}

describe('contact reticle', () => {
  it('marks visible contacts and chooses screen proximity over physical distance', () => {
    const view = setup();
    view.begin();
    view.add('near', 25, -350);
    view.add('center', 10, -4000);
    view.add('outside', 250);
    view.add('behind', 0, 10);
    const frame = view.finish();
    expect(frame.dots.match(/M/g)).toHaveLength(3);
    expect(frame.candidate?.id).toBe('center');
    expect(view.finish('center').candidate).toBeNull();
  });

  it('stabilizes close candidates and clears the offer outside the reticle', () => {
    const view = setup();
    view.begin();
    view.add('first', 10);
    expect(view.finish().candidate?.id).toBe('first');
    view.begin();
    view.add('first', 10);
    view.add('almost tied', 8);
    expect(view.finish().candidate?.id).toBe('first');
    view.begin();
    view.add('first', 22);
    view.add('centered', 0);
    expect(view.finish().candidate?.id).toBe('centered');
    view.begin();
    view.add('centered', 230);
    expect(view.finish().candidate).toBeNull();
  });
});
