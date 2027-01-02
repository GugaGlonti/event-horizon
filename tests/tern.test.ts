import { describe, expect, it } from 'vitest';
import { floorY, hingeZ, stations, TernDeck } from '@/engine/characters/ternDeck';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { AI_CONFIG } from '@/engine/combat/config';
import { deriveShip, factoryFit } from '@/engine/fleet/shipFit';
import { vehicles } from '@/engine/fleet/story/chapterOne/bindings';
import { Chapter } from '@/engine/fleet/story/chapterOne/mission';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { ShuttleControls } from '@/features/flight/shuttleControls';

const dt = 1 / 120;
const command = { flight: createFlightInput(), fire: false };
function flight() {
  const sim = new CombatSimulation(deriveShip(factoryFit('tern')), AI_CONFIG);
  sim.player.controller.relocate(new Vector3(), new Quaternion(), 42, 'travel');
  sim.player.sync();
  return sim;
}
describe('Tern crew', () => {
  it('uses the same physical station and hatch sockets in Mission 01 and flight', () => {
    const ship = productionAsset(vehicles.shuttle);
    expect(ship.id).toBe('foundry-tern');
    expect(ship.animations.map((a) => a.name)).toContain('BoardingRamp');
    expect(ship.attachments.filter((a) => a.kind === 'cockpit').map((a) => a.translation)).toEqual(
      expect.arrayContaining(Object.values(stations).map(({ x, y, z }) => [x, y, z])),
    );
    expect(ship.attachments.find((a) => a.kind === 'dock')?.translation).toEqual([
      0,
      floorY,
      hingeZ,
    ]);
    expect(ship.attachments.find((a) => a.kind === 'turret')?.translation).toEqual([0, 2.17, 1.49]);
  });
  it('assigns unique stations to three characters and keeps the closed door solid', () => {
    const deck = new TernDeck();
    expect(deck.board('kl-9', 'pilot')).toBe(true);
    expect(deck.board('player', 'pilot')).toBe(false);
    expect(deck.board('player', 'copilot')).toBe(true);
    expect(deck.board('player', 'gunner')).toBe(false);
    expect(deck.board('third', 'gunner')).toBe(true);
    expect(deck.stand('player')).toBe(true);
    expect(deck.board('fourth', 'copilot')).toBe(false);
    for (let i = 0; i < 660; i++) deck.step('player', dt, 1, 0, 0);
    const p = deck.walker('player')?.pose.position;
    expect(p?.z).toBeGreaterThan(1.35);
    expect(p?.z).toBeLessThan(hingeZ);
    expect(p?.y).toBeCloseTo(floorY);
    expect(deck.sit('player')).toBe(false);
  });
  it('walks on the moving deck and transfers control at the same tick in solo and Chapter I', () => {
    const chapter = new Chapter('aft');
    chapter.paused = false;
    chapter.down('KeyW');
    const controls = new ShuttleControls('copilot');
    const sim = flight();
    controls.press('KeyB', false);
    controls.press('KeyW', false);
    for (let i = 0; i < 500 && chapter.phase === 'aft'; i++) {
      chapter.step();
      controls.step(sim, dt);
      sim.step(command, dt);
      if (controls.crew.nearest('player') === 'gunner') controls.press('KeyE', false);
      expect(controls.station).toBe(chapter.crew.station('player'));
    }
    expect(chapter.phase).toBe('turret');
    expect(chapter.chase.sim.player.position.z).toBeLessThan(-5);
    expect(chapter.crew.station('kl-9')).toBe('pilot');
    chapter.down('ArrowLeft');
    chapter.down('Space');
    controls.press('ArrowLeft', false);
    controls.press('Space', false);
    for (let i = 0; i < 48; i++) {
      controls.step(sim, dt);
      sim.step(command, dt);
      chapter.step();
    }
    expect(controls.gun.x).toBe(chapter.chase.x);
    expect(sim.projectiles.length).toBe(chapter.chase.fired);
    expect(sim.player.orientation).toEqual(new Quaternion());
    controls.press('KeyB', false);
    controls.press('KeyW', false);
    for (let i = 0; i < 160; i++) controls.step(sim, dt);
    expect(controls.press('KeyE', false)).toBe(true);
    expect(controls.station).toBe('copilot');
  });
  it('uses real hull-relative projectiles, independent cooldown and the normal damage path', () => {
    const sim = flight();
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    sim.player.controller.relocate(new Vector3(), q, 0, 'travel');
    sim.player.sync();
    const target = sim.spawn(
      deriveShip(factoryFit('finch')),
      new Vector3(70, 2.17, 0),
      new Quaternion(),
      true,
    );
    if (!target) throw Error('Missing target');
    const before = target.health.shields;
    sim.player.cooldown = 1;
    expect(sim.fireTail(0.8, 0)).toBe(false);
    expect(sim.fireTail(0, 0)).toBe(true);
    expect(sim.fireTail(0, 0)).toBe(false);
    expect(sim.projectiles[0]?.owner).toBe(sim.player.id);
    for (let i = 0; i < 18; i++) sim.step(command, dt);
    expect(target.health.shields).toBeLessThan(before);
    sim.player.transferring = true;
    expect(sim.fireTail(0, 0)).toBe(false);
    expect(new CombatSimulation(deriveShip(factoryFit('mule')), AI_CONFIG).fireTail(0, 0)).toBe(
      false,
    );
  });
});
