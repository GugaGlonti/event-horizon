import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { plan, retailLayouts } from '@/engine/stations/kits/retail';
import { joinKits, type Point, validateKit } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
function arcade(variant = 0, spawn?: Point) {
  const p = plan(variant);
  if (spawn) p.spawn = spawn;
  const run = structureWalk(joinKits([p]));
  const use = () => run.step(neutralWalk, dt, true);
  const walk = (ticks: number, forward = 0, right = 0) => {
    for (let i = 0; i < ticks; i++) run.step({ ...neutralWalk, forward, right, run: true }, dt);
  };
  return { run, use, walk };
}

describe('Retail & Hospitality', () => {
  it.each(retailLayouts)('keeps %s traversable in both directions', (name) => {
    const index = retailLayouts.indexOf(name),
      p = plan(index);
    expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(plan(index));
    const { run, walk } = arcade(index);
    walk(700, 1);
    expect(run.pilot.pose.position.z).toBeLessThan(-15);
    walk(800, -1);
    expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    for (const a of p.anchors) {
      const guest = arcade(index, a.kind === 'staff' ? a.at : [0, 0, a.at[2]]);
      expect(guest.run.pilot.canStand()).toBe(true);
      if (a.kind === 'staff') continue;
      guest.walk(53, 0, Math.sign(a.at[0]));
      guest.use();
      expect(guest.run.services.active?.id).toBe(a.id);
      if (a.kind === 'sit' && a.pose) {
        expect(guest.run.services.active?.target).toEqual(a.pose);
        const [x, y, z] = a.pose;
        const camera = new DeckCamera(guest.run.cameraDeck);
        const chest = new Vector3(x, y + 0.43, z);
        const eye = camera.follow(chest, new Vector3(0, 1.63, 3.06), 1 / 60);
        expect(eye.sub(chest).length()).toBeGreaterThan(2);
      }
      guest.use();
      expect(guest.run.services.active).toBeUndefined();
      expect(guest.run.pilot.canStand()).toBe(true);
    }
  });

  it('reserves the window booth exclusively, then restores walking at the approach', () => {
    const { run, walk, use } = arcade();
    const booth = run.fixture();
    if (!booth) throw Error('Missing approach at spawn');
    expect(booth.kind).toBe('sit');
    expect(run.services.reserve(booth.key, 'guest')).toBe(true);
    use();
    expect(run.services.message).toBe('Occupied');
    expect(run.services.active).toBeUndefined();
    expect(run.services.release(booth.key, 'guest')).toBe(true);
    use();
    expect(run.services.active?.target[1]).toBe(0.48);
    expect(run.services.reserve(booth.key, 'guest')).toBe(false);
    walk(75, 1);
    expect(run.pilot.pose.position.z).toBeCloseTo(-1);
    use();
    expect(booth.occupant).toBe('');
    walk(100, 1);
    expect(run.pilot.pose.position.z).toBeLessThan(-3);
  });

  it('requires water and power to brew at the café', () => {
    const { run, use, walk } = arcade(0, [1.55, 0, -1.47]);
    const { services } = run;
    services.online.water = false;
    use();
    expect(services.message).toBe('water offline');
    expect(services.active).toBeUndefined();
    services.online.water = true;
    use();
    expect(services.active?.result).toBe('Coffee ready');
    services.online.power = false;
    walk(1);
    expect(services.active).toBeUndefined();
    expect(services.powered('water')).toBe(false);
    walk(150, 0, 1);
    expect(run.pilot.pose.position.x).toBeLessThan(2.4);
  });

  it('keeps the drink tray solid, aligned and unavailable during a power outage', () => {
    const { run, walk, use } = arcade(0, [-1.55, 0, -5.22]);
    const tray = run.nearby();
    expect(tray?.source.id).toBe('drinks');
    run.services.online.power = false;
    use();
    walk(100);
    expect(tray?.progress).toBe(0);
    expect(run.services.message).toBe('power offline');
    run.services.online.power = true;
    use();
    walk(90);
    expect(tray?.progress).toBe(1);
    expect(tray?.moving[0]?.box.center.x).toBeCloseTo(-2.46);
    expect(run.cameraDeck.obstacles).toContain(tray?.moving[0]?.box);
    use();
    walk(90);
    expect(tray?.moving[0]?.box.center.x).toBeCloseTo(-2.86);
  });
});
