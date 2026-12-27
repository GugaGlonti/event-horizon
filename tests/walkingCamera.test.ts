import { describe, expect, it } from 'vitest';
import { dogs, runSpeed, WalkingPose, walkSpeed } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { movingCourse, sealedChamber, walkingCourse } from '@/engine/realms/walkingCourse';
import { galleryWalls, passengerGallery } from '@/engine/stations/passengerGallery';
import { WalkingCamera } from '@/features/characters/walkingCamera';

function setup() {
  const pose = new WalkingPose();
  const wall = { center: new Vector3(0, 2, 10), half: new Vector3(5, 2, 0.1) };
  const camera = new WalkingCamera({ id: 'deck', floor: [], obstacles: [wall] });
  const advance = (frames: number, reduced = false) => {
    for (let i = 0; i < frames; i++) camera.track(pose, reduced, 1 / 60);
    return camera.eye.distanceTo(camera.target);
  };
  return { camera, pose, wall, advance };
}

describe('on-foot framing', () => {
  it('raises the view and eases both ways as the pilot changes gait', () => {
    const { camera, pose, advance } = setup();
    pose.speed = walkSpeed;
    expect(advance(120)).toBeCloseTo(3.4, 4);
    expect(camera.target.y).toBeCloseTo(0.72);
    expect(camera.eye.y).toBeCloseTo(1.85);
    pose.speed = runSpeed;
    expect(advance(6)).toBeGreaterThan(3.4);
    expect(advance(6)).toBeLessThan(3.8);
    expect(advance(120)).toBeCloseTo(3.8, 4);
    pose.speed = 0;
    expect(advance(6)).toBeLessThan(3.8);
    expect(advance(6)).toBeGreaterThan(3.4);
    expect(advance(120)).toBeCloseTo(3.4, 4);
  });

  it('eases out from the ship exit shot without changing the selected orbit', () => {
    const { camera, pose, advance } = setup();
    pose.orbit = Math.PI / 2;
    camera.startFromShip();
    expect(advance(1)).toBeLessThan(3.4);
    expect(advance(120)).toBeCloseTo(3.4);
    expect(camera.target.y).toBeCloseTo(0.72);
    expect(camera.eye.z).toBeCloseTo(0);
    expect(camera.eye.x).toBeGreaterThan(3);
  });

  it.each([walkingCourse, movingCourse, sealedChamber, passengerGallery(galleryWalls).deck])(
    'follows at both distances in clear space on $id',
    (deck) => {
      const camera = new WalkingCamera(deck);
      const pose = new WalkingPose();
      pose.position.z = deck.id === 'passenger-gallery' ? -6 : 4.7;
      camera.track(pose, false, 1 / 60);
      expect(camera.eye.distanceTo(camera.target)).toBeCloseTo(3.4);
      pose.speed = runSpeed;
      for (let i = 0; i < 120; i++) camera.track(pose, false, 1 / 60);
      expect(camera.eye.distanceTo(camera.target)).toBeCloseTo(3.8);
    },
  );

  it('recognizes the smaller lab dog’s gallop without shortening the camera arm', () => {
    const { pose, camera } = setup();
    const { scale } = dogs['crew-pip'];
    pose.speed = runSpeed * scale;
    for (let i = 0; i < 120; i++) camera.track(pose, false, 1 / 60, 0.3, scale);
    expect(camera.eye.distanceTo(camera.target)).toBeCloseTo(3.8);
    expect(camera.target.y).toBeCloseTo(0.3 + 0.72 * scale);
  });

  it('holds the walking distance for reduced motion', () => {
    const { pose, advance } = setup();
    expect(advance(1, true)).toBeCloseTo(3.4);
    pose.speed = runSpeed;
    expect(advance(120, true)).toBeCloseTo(3.4);
  });

  it('keeps the pilot’s chest visible when orbiting over the end crate', () => {
    const camera = new WalkingCamera(walkingCourse);
    const pose = new WalkingPose();
    pose.position.set(0, 0.45, -5.63545);
    pose.orbit = Math.PI;
    camera.track(pose, false, 1 / 60);
    const { eye } = camera;
    const crateFace = -6.25;
    const fraction = (crateFace - pose.position.z) / (eye.z - pose.position.z);
    const chest = pose.position.y + 0.43;
    expect(fraction).toBeGreaterThan(0);
    expect(fraction).toBeLessThan(1);
    expect(chest + (eye.y - chest) * fraction).toBeGreaterThan(1.61);
  });

  it('shortens immediately for obstacles and recovers smoothly at running speed', () => {
    const { camera, pose, wall, advance } = setup();
    pose.speed = runSpeed;
    advance(120);
    wall.center.z = 3;
    const compressed = advance(1);
    expect(camera.eye.z).toBeCloseTo(2.815);
    wall.center.z = 10;
    expect(advance(1)).toBeGreaterThan(compressed);
    expect(advance(1)).toBeLessThan(3.8);
    expect(advance(120)).toBeCloseTo(3.8);
  });
});
