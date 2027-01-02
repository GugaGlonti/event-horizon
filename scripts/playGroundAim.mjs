import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Native pointer lock, keyboard and mouse events only. The lab bridge is read-only.
export async function playGroundAim(page, { enter, from, hold, menu, leave, report, output }) {
  const shot = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  const state = () => from(page);
  const live = process.env.PISTOL === '1';
  const fire = async () => {
    await page.waitForFunction(() => window.eventHorizonLab.status().pistol.state === 'ready');
    const before = (await state()).pistol.shots;
    await page.mouse.down({ button: 'left' });
    await delay(410);
    await page.mouse.up({ button: 'left' });
    assert.equal((await state()).pistol.shots, before + 1);
    // Compensate for recoil with the same mouse input as a player.
    const delta = Math.round((-0.104 - (await state()).foot.pitch) / 0.0018);
    mouseY += delta;
    await page.mouse.move(683, mouseY);
    await delay(140);
  };
  let mouseY = 279;
  const press = (k) => page.keyboard.press(k);
  const lock = async () => {
    await page.mouse.click(683, 384);
    await page.waitForFunction(() => document.pointerLockElement?.tagName === 'CANVAS');
  };
  const free = () => page.waitForFunction(() => !document.pointerLockElement);
  const sight = page.locator('[data-flight-reticle]:visible');
  const aim = async () => {
    await page.mouse.down({ button: 'right' });
    await sight.waitFor();
    await delay(450);
  };
  const lower = async () => {
    await page.mouse.up({ button: 'right' });
    await sight.waitFor({ state: 'hidden' });
  };
  async function move(axis, goal, run = true) {
    const { foot } = await state();
    const sign = Math.sign(goal - foot[axis]);
    const tolerance = run ? 0.39 : 0.07;
    if (Math.abs(goal - foot[axis]) < tolerance) return;
    if (run) await page.keyboard.down('Shift');
    try {
      await hold(
        page,
        axis === 'x' ? (sign > 0 ? 'd' : 'a') : sign > 0 ? 's' : 'w',
        ([axis, goal, sign, tolerance]) => {
          const foot = window.eventHorizonLab.status().foot;
          return foot && (foot[axis] - goal) * sign >= -tolerance;
        },
        [axis, goal, sign, tolerance],
        13000,
      );
    } finally {
      if (run) await page.keyboard.up('Shift');
    }
    await delay(290);
    const at = (await state()).foot;
    // A slow frame can carry the runner past the turn before key-up arrives.
    // Finish the correction at walking speed with the same keyboard controls.
    if (run && Math.abs(at[axis] - goal) > 0.32) return move(axis, goal, false);
    assert(Math.abs(at[axis] - goal) < 0.48, JSON.stringify({ axis, goal, at }));
  }

  await enter(page, 'ground-combat');
  await menu(page);
  await page.getByRole('combobox', { name: 'Visual overlay' }).selectOption('aim');
  await press('Escape');
  await lock();
  if (live) {
    assert.equal((await state()).pistol.shots, 0);
    await press('1');
    await delay(560);
    assert.equal((await state()).pistol.state, 'ready');
    await press('1');
    await delay(560);
    assert.equal((await state()).pistol.state, 'holstered');
  }
  assert.equal((await state()).aim, null);
  await aim();
  await page.mouse.move(683, 279, { steps: 10 });
  await delay(450);
  const start = await state();
  assert(Math.abs(start.aim.point[2] + 73) < 0.01);
  assert(Math.abs(start.aim.fov - 42) < 0.1);
  const ground = await sight.innerHTML();
  assert.equal((await sight.boundingBox()).width, 76);
  await shot('right');
  await press('q');
  await delay(450);
  const swap = await state();
  assert(swap.aim.eye[0] < swap.foot.x && start.aim.eye[0] > start.foot.x);
  assert(Math.hypot(...start.aim.point.map((v, i) => v - swap.aim.point[i])) < 0.01);
  await shot('left');
  await move('x', -4, false);
  await move('z', -33, false);
  assert(Math.abs((await state()).foot.yaw) < 0.01);
  await press('Space');
  await page.waitForFunction(() => !window.eventHorizonLab.status().aim);
  await page.waitForFunction(() => !!window.eventHorizonLab.status().aim);
  // Shift may already be held when aiming starts, or be pressed during aim.
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await delay(350);
  assert((await state()).aim);
  await lower();
  await page.waitForFunction(() => window.eventHorizonLab.status().footSpeed > 4);
  await aim();
  assert((await state()).aim);
  assert((await state()).footSpeed < 1);
  await lower();
  await page.waitForFunction(() => window.eventHorizonLab.status().footSpeed > 4);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await delay(320);
  await move('z', -35);
  await move('x', -9);
  await move('z', -37.1);
  await aim();
  assert((await state()).aim.blocked);
  await page.getByText('BLOCKED', { exact: true }).waitFor();
  await shot('cover');
  if (live) {
    await fire();
    const blocked = (await state()).pistol;
    assert.equal(blocked.lastHit, undefined);
    assert(Math.abs(blocked.impact[2] + 38.4) < 0.02);
  }
  await move('x', -6, false);
  assert.equal((await state()).aim.blocked, false);
  await lower();
  report.checks.push({
    aimOverridesRun: true,
    stableTarget: true,
    strafe: true,
    backpedal: true,
    jump: true,
    cover: true,
  });

  await move('z', -47.6);
  for (const [i, x] of [-15, -9, -3, 3, 9, 15].entries()) {
    await move('x', x);
    await aim();
    const { aim: sample } = await state();
    assert(!sample.blocked);
    assert(
      Math.abs(sample.point[2] + 48 + [5, 10, 25, 50, 100, 200][i]) < 0.01,
      JSON.stringify(sample),
    );
    report.checks.push({ lane: i + 1, point: sample.point });
    if (live) {
      await fire();
      if (i < 5)
        assert.equal((await state()).pistol.lastHit.target, String(i + 1).padStart(2, '0'));
      if (i === 0) {
        await shot('pistol-score');
        await press('r');
        await delay(660);
        assert.equal((await state()).pistol.state, 'reloading');
        await shot('pistol-reload');
        await page.waitForFunction(() => window.eventHorizonLab.status().pistol.state === 'ready');
        assert.equal((await state()).pistol.reserve, 46);
      }
    }
    if (i === 5) await shot('longarm');
    await lower();
  }
  await move('z', -29);
  await move('x', 28);
  await move('z', -37);
  await aim();
  await shot('elevated');
  await move('z', -46.25, false);
  await lower();
  await move('x', 0);
  await move('z', -24);
  if (live) {
    await move('z', -25.6);
    await move('x', 2.45);
    await press('e');
    await page.waitForFunction(() => window.eventHorizonLab.status().pistol.reserve === 48);
    await move('x', 0);
    report.checks.push({
      pistol: true,
      coverImpact: true,
      semiAutomatic: true,
      reload: true,
      resupply: true,
      plates: (await state()).plates,
    });
  }
  await aim();
  await shot('armory');
  await press('m');
  await free();
  await page.mouse.up({ button: 'right' });
  await page.getByText('Navigation map', { exact: true }).first().waitFor();
  await press('Escape');
  await delay(400);
  assert(!(await state()).aim);
  await lock();
  await aim();
  await press('Escape');
  await free();
  await page.mouse.up({ button: 'right' });
  await menu(page, 'Controls');
  await page.getByLabel('Toggle aim instead of holding').check();
  await shot('settings');
  await press('Escape');
  await delay(1300);
  await lock();
  await page.mouse.click(683, 384, { button: 'right' });
  await sight.waitFor();
  await press('Alt');
  await free();
  await sight.waitFor({ state: 'hidden' });
  await move('z', -5);
  await move('x', 3.4);
  await move('z', 1.7);
  await lock();
  await page.mouse.click(683, 384, { button: 'right' });
  await sight.waitFor();
  await delay(500);
  await shot('wing');
  if (live) {
    await press('1');
    await delay(620);
    assert.equal((await state()).pistol.state, 'holstered');
  }
  await press('f');
  await free();
  await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'seated');
  await press('Tab');
  await page.waitForFunction(() => window.eventHorizonLab.status().padStatus === 'none');
  await sight.waitFor();
  assert.equal(await sight.innerHTML(), ground);
  assert.equal((await sight.boundingBox()).width, 76);
  await lock();
  await page.mouse.move(918, 425, { steps: 10 });
  await delay(350);
  await shot('chase');
  await press('Home');
  await delay(450);
  await shot('recenter');
  await press('c');
  await free();
  assert.equal((await state()).camera, 'cockpit');
  report.checks.push({
    map: true,
    pause: true,
    toggle: true,
    board: true,
    takeoff: true,
    sharedReticle: true,
    chase: true,
  });
  await leave(page);
}
