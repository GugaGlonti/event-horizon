import { describe, expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { PeregrineBoarding, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { crewContact, TargetSelection } from '@/engine/characters/walkingTargets';
import { serviceDeck } from './boardingFixture';

const pip = crewContact('pip', box(6.36, surveyDeckY + 0.3, 0.44, 0.68, 0.6, 0.51));
const socket = crewContact('socket', box(6.36, surveyDeckY + 0.355, 3.05, 0.91, 0.71, 0.66));
const actors = [pip, socket];

describe('Walking interactions', () => {
  it('uses the view to choose between two nearby dogs and tolerates small changes of bearing', () => {
    const selection = new TargetSelection();
    const pose = new WalkingPose();
    pose.position.set(5.15, surveyDeckY, 1.745);
    const obstacles = serviceDeck.obstacles;
    expect(selection.visible(pose, pip, obstacles)).toBe(true);
    expect(selection.visible(pose, socket, obstacles)).toBe(true);
    expect(selection.select(pose, obstacles, null, actors)).toBe(pip);
    pose.orbit = -Math.PI / 2 - 0.03;
    expect(selection.select(pose, obstacles, null, actors)).toBe(socket);
    expect(selection.select(pose, obstacles, pip, actors)).toBe(pip);
    pose.orbit = Math.PI;
    expect(selection.select(pose, obstacles, pip, actors)).toBe(socket);
    pose.orbit = Math.PI / 2;
    expect(selection.select(pose, obstacles, socket, actors)).toBeNull();
  });
  it('rejects a blocked sightline even within range', () => {
    const selection = new TargetSelection();
    const pose = new WalkingPose();
    pose.position.set(6.38, surveyDeckY, -1.34);
    pose.orbit = Math.PI;
    expect(selection.visible(pose, pip, [])).toBe(true);
    expect(selection.visible(pose, pip, [box(6.36, surveyDeckY + 0.4, -0.46, 1, 0.8, 1)])).toBe(
      false,
    );
  });
  it('keeps restored pilots out of the lounge staff and crate', () => {
    const site = new Concourse('orbital');
    for (const target of [...site.staff, site.crate]) {
      if (!target) throw Error('Missing target');
      const { x, y, z } = target.body.center;
      const path = new PeregrineBoarding('p8', [], site);
      expect(path.restore({ x, z, orbit: 0, pitch: 0, yaw: 0 }, y - target.body.half.y)).toBe(
        false,
      );
    }
  });
});
