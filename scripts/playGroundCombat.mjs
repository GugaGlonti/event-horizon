import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Only keyboard input and the read-only lab bridge. No mutation of world state.
export async function playGroundCombat(
  page,
  { enter, from, hold, menu, restart, leave, report, output },
) {
  const realm = 'ground-combat';
  const state = () => from(page);
  const shot = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  const combo = (name) => page.getByRole('combobox', { name, exact: true });
  const main = () =>
    page.evaluate(() =>
      Object.fromEntries(
        Object.entries(localStorage).filter(
          ([k]) => k.includes(':main:') || k.includes(':event-horizon:profile:'),
        ),
      ),
    );
  // Populate the Main profile through normal play in this fresh browser context.
  await enter(page, 'event-horizon');
  await page.getByText('Flight active', { exact: true }).waitFor();
  await leave(page);
  const baseline = await main();
  assert(Object.keys(baseline).length > 0);
  const cdp = await page.context().newCDPSession(page);
  async function sample(area) {
    // Short, uncaptured foreground samples. Capture heap separately, after each reset.
    await delay(1200);
    const metrics = await page.evaluate(async () => {
      const frames = [];
      const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
      let t = await next(),
        start = t,
        draws = 0,
        triangles = 0;
      while (t - start < 3000) {
        const at = await next();
        frames.push(at - t);
        t = at;
        const r = window.eventHorizonLab.status().rendering;
        draws = Math.max(draws, r.draws);
        triangles = Math.max(triangles, r.triangles);
      }
      frames.sort((a, b) => a - b);
      return {
        frames: frames.length,
        draws,
        triangles,
        ms: [0.5, 0.95, 0.99].map((p) => frames[Math.floor(frames.length * p)]),
      };
    });
    report.checks.push({ area, graphics: (await state()).graphics, ...metrics });
    await shot(area);
  }
  async function setup(id, time = '0') {
    await menu(page);
    await combo('Scenario').selectOption(id);
    await combo('Environment').selectOption(time);
    await restart(page, 'Start scenario', realm, id);
    assert.equal((await state()).model, 'peregrine');
  }
  async function reset(id) {
    const old = await state();
    await menu(page);
    await restart(page, 'Reset scenario', realm, id);
    await delay(1600);
    const s = await state();
    assert.notEqual(s.shipId, old.shipId);
    assert.equal(s.leases, id === 'approach' ? 0 : 1);
    assert.equal(s.pilot, old.pilot);
    assert.deepEqual(s.foot, old.foot);
    assert.equal(s.surface.weather.kind, old.surface.weather.kind);
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    report.checks.push({ reset: id, heapMiB: usedSize / 1048576 });
  }
  async function move(axis, goal) {
    const { foot } = await state();
    const sign = Math.sign(goal - foot[axis]);
    if (Math.abs(goal - foot[axis]) < 0.44) return;
    const positive = sign * Math.cos(foot.orbit) > 0;
    const key = axis === 'x' ? (positive ? 'd' : 'a') : positive ? 's' : 'w';
    await page.keyboard.down('Shift');
    try {
      await hold(
        page,
        key,
        ({ axis, goal, sign }) => {
          const current = window.eventHorizonLab.status().foot;
          return current && (current[axis] - goal) * sign >= -0.36;
        },
        { axis, goal, sign },
        12000,
      );
    } finally {
      await page.keyboard.up('Shift');
    }
    await delay(270);
    const s = await state();
    assert(Math.abs(s.foot[axis] - goal) < 0.6, JSON.stringify({ axis, goal, foot: s.foot }));
  }
  const x = (v) => move('x', v),
    z = (v) => move('z', v);
  const pilot = (mode) =>
    page.waitForFunction((mode) => window.eventHorizonLab.status().pilot === mode, mode);
  const press = (k) => page.keyboard.press(k);
  async function visit(name) {
    const ship = (await state()).shipId;
    await z(-47.8);
    for (const lane of [-15, -9, -3, 3, 9, 15]) {
      await x(lane);
      assert.equal((await state()).room, 'Firing range');
    }
    // Pass east of the three practice dummies on both trips through the yard.
    await x(17);
    await z(-29);
    await x(28);
    await z(-37);
    assert((await state()).footY > -0.5);
    await z(-46.25);
    assert((await state()).footY < -1.3);
    await x(17);
    await z(-35);
    await x(0);
    if (name === 'on-foot') {
      // Walk down the aisle between the bench and the wall racks.
      await z(-29);
      await x(5.5);
      await z(-24);
      await shot('racks');
      await z(-29);
      await x(0);
    }
    await z(-24);
    assert.equal((await state()).room, 'Armory');
    await shot(`${name}-armory`);
    await z(-5);
    await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    await press('f');
    await pilot('seated');
    assert.equal((await state()).shipId, ship);
    await press('Tab');
    await page.waitForFunction(() => window.eventHorizonLab.status().padStatus === 'none');
    assert.equal((await state()).leases, 0);
    report.checks.push({ visit: name, lanes: 6, takeoff: true });
  }
  await enter(page, realm);
  await pilot('walking');
  await reset('free');
  await sample('yard');
  const floor = (await state()).footY;
  await hold(page, 'Space', (y) => window.eventHorizonLab.status().footY > y + 0.3, floor, 3000);
  await page.waitForFunction((y) => window.eventHorizonLab.status().footY === y, floor);
  await visit('on-foot');
  await setup('approach');
  await reset('approach');
  await sample('approach');
  await press('Tab');
  await page.waitForFunction(() => window.eventHorizonLab.status().padStatus === 'landed', null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
  await press('f');
  await pilot('walking');
  await z(1.7);
  await shot('wing');
  await z(-10);
  await x(0);
  await z(-34);
  await visit('continuous');
  await setup('ship');
  await reset('ship');
  await setup('course', '6300');
  await reset('course');
  assert.equal((await state()).surface.weather.kind, 'rain');
  await sample('course-rain');
  await setup('range', '36900');
  await reset('range');
  assert((await state()).worldSeconds >= 36900);
  await sample('range-night');
  const before = (await state()).foot;
  await menu(page);
  await combo('Visual overlay').selectOption('walking');
  await press('Escape');
  await delay(500);
  assert.deepEqual((await state()).foot, before);
  await shot('collision');
  await page.setViewportSize({ width: 1024, height: 640 });
  await hold(page, 'ArrowRight', () => Math.abs(window.eventHorizonLab.status().foot.orbit) > 0.65);
  await press('c');
  await delay(450);
  await shot('small');
  await leave(page);
  await enter(page, realm);
  assert.equal((await state()).room, 'Central yard');
  await leave(page);
  assert.deepEqual(await main(), baseline);
}
