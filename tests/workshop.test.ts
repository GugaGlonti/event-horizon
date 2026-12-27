import { describe, expect, it } from 'vitest';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { PeregrineBoarding, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import {
  contacts,
  furniture,
  WorkshopSelection,
  workshopObstacles,
} from '@/engine/characters/surveyWorkshop';
import { serviceDeck } from './boardingFixture';

const [pip, socket, terminal] = contacts;

describe('Workshop aisle', () => {
  it('uses the view to choose between two nearby dogs and tolerates small changes of bearing', () => {
    const selection = new WorkshopSelection();
    const pose = new WalkingPose();
    pose.position.set(5.15, surveyDeckY, 1.745);
    const obstacles = serviceDeck.obstacles;
    expect(selection.visible(pose, pip, obstacles)).toBe(true);
    expect(selection.visible(pose, socket, obstacles)).toBe(true);
    expect(selection.select(pose, obstacles, null)).toBe(pip);
    pose.orbit = -Math.PI / 2 - 0.03;
    expect(selection.select(pose, obstacles, null)).toBe(socket);
    expect(selection.select(pose, obstacles, pip)).toBe(pip);
    pose.orbit = Math.PI;
    expect(selection.select(pose, obstacles, pip)).toBe(socket);
    pose.orbit = Math.PI / 2;
    expect(selection.select(pose, obstacles, socket)).toBeNull();
  });
  it('rejects a blocked sightline even within range and never reaches the terminal from the lift', () => {
    const selection = new WorkshopSelection();
    const pose = new WalkingPose();
    pose.position.set(6.38, surveyDeckY, -1.34);
    pose.orbit = Math.PI;
    expect(selection.visible(pose, pip, [])).toBe(true);
    expect(selection.visible(pose, pip, [furniture.crate])).toBe(false);
    expect(selection.select(pose, serviceDeck.obstacles, null)).toBeNull();
    pose.position.set(3.35, surveyDeckY, -1.434);
    expect(selection.visible(pose, terminal, [])).toBe(false);
  });
  it('keeps restored pilots out of all fixtures and the two reserved work positions', () => {
    for (const box of workshopObstacles) {
      const { x, z } = box.center;
      expect(x - box.half.x).toBeGreaterThan(5);
      const path = new PeregrineBoarding('p8', [], serviceDeck);
      expect(path.restore({ x, z, orbit: 0, pitch: 0, yaw: 0 })).toBe(false);
    }
  });
});
