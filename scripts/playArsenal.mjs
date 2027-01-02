import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// A continuous visit. Read simulation results but drive only the browser's real controls.
export async function playArsenal(page, { enter, scenario, from, hold, leave, report, output }) {
  const realm = 'ground-combat';
  const state = () => from(page);
  const capture = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  const press = (k) => page.keyboard.press(k);
  const ready = () =>
    page.waitForFunction(() => window.eventHorizonLab.status().pistol.state === 'ready');
  let x = 683,
    y = 384;
  const move = async (dx, dy) => {
    x += dx;
    y += dy;
    await page.mouse.move(x, y, { steps: 4 });
  };
  const fire = () => page.mouse.click(x, y);
  const wheel = async (dx, dy, sector) => {
    await page.keyboard.down('Tab');
    await page.locator('[data-weapon-wheel="center"]').waitFor();
    await move(dx, dy);
    await page.locator(`[data-weapon-wheel="${sector}"]`).waitFor();
  };
  const confirm = async () => {
    await page.keyboard.up('Tab');
    await delay(240);
    await ready();
  };
  const walk = async (axis, goal) => {
    for (let i = 0; i < 3; i++) {
      const diff = goal - (await state()).foot[axis];
      if (Math.abs(diff) < 0.14) return;
      const sign = Math.sign(diff);
      const key = axis === 'x' ? (sign > 0 ? 'd' : 'a') : sign > 0 ? 's' : 'w';
      if (Math.abs(diff) > 3) await page.keyboard.down('Shift');
      await hold(
        page,
        key,
        ([axis, goal, sign]) =>
          (window.eventHorizonLab.status().foot[axis] - goal) * sign >= -0.045,
        [axis, goal, sign],
        18000,
      );
      await page.keyboard.up('Shift');
      await delay(300);
    }
    assert(Math.abs(goal - (await state()).foot[axis]) < 0.24);
  };
  await enter(page, realm);
  await scenario(page, realm, 'precision');
  await press('Escape');
  await page.getByRole('tab', { name: 'Controls', exact: true }).click();
  await page.getByLabel('Reduce scope sway').check();
  await press('Escape');
  await delay(800);
  await fire();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await press('Tab');
  await ready();
  const before = await state();
  await wheel(-55, 90, 'medshot');
  await page.mouse.down();
  await delay(520);
  const middle = await state();
  assert.equal(middle.foot.orbit, before.foot.orbit);
  assert.equal(middle.foot.pitch, before.foot.pitch);
  assert(middle.pistol.time - before.pistol.time < 0.6);
  await confirm();
  await page.mouse.up();
  assert.equal((await state()).pistol.shots, 0);
  assert.equal((await state()).pistol.active, 'pistol');
  for (let i = 0; i < 12; i++) {
    await fire();
    await delay(320);
    assert.equal((await state()).pistol.shots, i + 1);
  }
  assert.equal((await state()).pistol.state, 'reloading');
  await ready();
  const reload = (await state()).pistol;
  assert.equal(reload.loaded, 12);
  assert.equal(reload.reserve, 36);
  report.checks.push({
    autoReload: true,
    fullHealthRejected: true,
    cameraStill: true,
    slowMotion: true,
  });
  await wheel(90, 0, 'right');
  await capture('arsenal-wheel');
  await confirm();
  assert.equal((await state()).pistol.active, 'rifle');
  await page.mouse.down({ button: 'right' });
  await delay(500);
  for (const [index, distance] of [300, 500, 1000].entries()) {
    const zoom = 2 ** (index + 1);
    if (index) {
      await walk('x', -24 - 6 * index);
      await page.mouse.wheel(0, -100);
      await delay(360);
    }
    const pitch = -0.105 - (7.8 * distance) / (2 * 900 ** 2);
    await move(0, Math.round(((pitch - (await state()).foot.pitch) * zoom) / 0.00195));
    await delay(350);
    await capture(`scope-${distance}`);
    await fire();
    await delay(1600);
    const result = await state();
    const plate = result.plates[6 + index];
    assert.equal(
      plate.hits,
      1,
      JSON.stringify({
        distance,
        aim: result.aim,
        foot: result.foot,
        impact: result.pistol.impact,
      }),
    );
    assert.equal(plate.shots, index === 0 ? 13 : 1);
    report.checks.push({
      distance,
      zoom,
      travel: plate.travel,
      damage: result.pistol.lastHit.damage,
    });
  }
  await page.mouse.up({ button: 'right' });
  await wheel(0, -100, 'top');
  await confirm();
  await walk('x', -20);
  await walk('z', -26);
  await walk('x', -11);
  await walk('z', -28.14);
  await page.mouse.down({ button: 'right' });
  await delay(500);
  await page.mouse.down();
  await delay(750);
  await capture('melee-charge');
  await page.mouse.up();
  await delay(430);
  const hit = (await state()).pistol.lastHit;
  assert.equal(hit.target, 'dummy');
  assert.equal(hit.damage, 35);
  await page.mouse.up({ button: 'right' });
  await wheel(-100, 0, 'left');
  await confirm();
  const back = (await state()).pistol;
  assert.equal(back.active, 'pistol');
  assert.equal(back.loaded, 12);
  assert.equal(back.reserve, 36);
  assert.equal(back.rifleLoaded, 2);
  report.checks.push({
    chargedBite: hit.damage,
    pistol: [back.loaded, back.reserve],
    rifle: [back.rifleLoaded, back.rifleReserve],
  });
  await press('Alt');
  await delay(330);
  await leave(page);
}

export async function playInventory(page, { enter, scenario, from, hold, leave, report, output }) {
  await enter(page, 'ground-combat');
  await scenario(page, 'ground-combat', 'armory');
  const read = () => from(page);
  const kit = async () => (await read()).pistol.inventory;
  const shot = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  let x = 683,
    y = 320;
  await delay(800);
  await page.mouse.click(x, y);
  await page.waitForFunction(() => !!document.pointerLockElement);
  const point = async (dx, dy, sector, scroll = 0) => {
    await page.keyboard.down('Tab');
    await page.locator('[data-weapon-wheel="center"]').waitFor();
    x += dx;
    y += dy;
    await page.mouse.move(x, y, { steps: 4 });
    await page.locator(`[data-weapon-wheel="${sector}"]`).waitFor();
    if (scroll) await page.mouse.wheel(0, scroll);
    await delay(330);
  };
  const confirm = async () => {
    await page.keyboard.up('Tab');
    await delay(1450);
  };
  assert.equal((await read()).pilotHealth, 40);
  await page.keyboard.press('Tab');
  await delay(660);
  const active = page.locator('[data-weapon-wheel] [aria-current="true"]');
  const center = page.locator('[data-weapon-wheel="center"]');
  const checkInjector = async (kind) => {
    const icon = page.locator(`[data-center-icon="${kind}"]`);
    const slot = page.locator(`[data-slot="${kind}"]`);
    await icon.waitFor();
    assert.equal(await slot.locator('text').first().textContent(), kind.toUpperCase());
    assert.equal(
      await icon.locator('path').getAttribute('d'),
      await slot.locator('path[fill-rule="evenodd"]').getAttribute('d'),
    );
    assert.equal(
      await icon.locator('circle').getAttribute('stroke'),
      await slot.locator('circle').getAttribute('stroke'),
    );
  };
  await page.keyboard.down('Tab');
  await center.locator('[data-firearm="pistol"]').waitFor();
  await center.getByText('CANINE MELEE', { exact: true }).waitFor();
  assert.equal(await active.getAttribute('data-slot'), 'pistol');
  assert.match(await center.textContent(), /VIPER.*12 \/ 48DAMAGE.*EQUIPPED/);
  await shot('equipped');
  await page.mouse.move(x + 95, y, { steps: 4 });
  await page.locator('[data-weapon-wheel="right"] [data-firearm="rifle"]').waitFor();
  await page.mouse.move(x, y, { steps: 4 });
  await center.locator('[data-firearm="pistol"]').waitFor();
  await page.keyboard.up('Tab');
  await page.locator('[data-weapon-wheel]').waitFor({ state: 'hidden' });
  assert.equal((await read()).pistol.state, 'ready');
  await point(-60, 85, 'medshot');
  await checkInjector('medshot');
  await shot('medshot');
  await page.keyboard.up('Tab');
  await page.getByLabel('Injector status').waitFor();
  await page.mouse.click(x, y);
  await delay(1120);
  const healed = await read();
  assert.equal(healed.pilotHealth, 90);
  assert.equal(healed.pistol.shots, 0);
  assert.equal(healed.pistol.state, 'ready');
  await point(60, 85, 'adrenaline');
  await checkInjector('adrenaline');
  await shot('adrenaline');
  await confirm();
  const boosted = await kit();
  assert(boosted.boost > 0 && boosted.boost <= 15);
  assert.equal(boosted.medshot.doses, 2);
  assert.equal(boosted.adrenaline.doses, 2);
  await point(60, 85, 'adrenaline');
  await checkInjector('adrenaline');
  await shot('cooldowns');
  await confirm();
  assert.equal((await kit()).adrenaline.doses, 2);
  await page.keyboard.press('e');
  await delay(400);
  const full = await kit();
  assert.equal(full.adrenaline.doses, 3);
  assert.equal(full.medshot.doses, 3);
  assert(full.adrenaline.remaining > 0);
  report.checks.push({
    milestone: '15.5',
    healed: 90,
    boost: true,
    repeatBlocked: true,
    resupply: true,
  });
  await point(100, 0, 'right', 100);
  const slot = (key) => page.locator(`[data-slot="${key}"]`);
  assert.equal(await active.getAttribute('data-slot'), 'pistol');
  assert.notEqual(
    await slot('rifle').locator('path').first().getAttribute('fill'),
    await active.locator('path').first().getAttribute('fill'),
  );
  assert.match(await slot('rifle').textContent(), /^LANCER12 \/ 25< 2 of 7 >/);
  assert.match(await slot('pistol').textContent(), /^VIPER12 \/ 48< 1 of 6 >/);
  await shot('collection');
  await confirm();
  assert.equal((await kit()).carried.rifle, 'scout');
  await page.keyboard.down('Tab');
  await center.locator('[data-firearm="scout"]').waitFor();
  assert.match(await center.textContent(), /LANCER.*12 \/ 25DAMAGE.*EQUIPPED/);
  await shot('equipped-longarm');
  await page.keyboard.up('Tab');
  await center.waitFor({ state: 'hidden' });
  await point(-100, 0, 'left', -100);
  assert.equal(await active.getAttribute('data-slot'), 'rifle');
  assert.match(await slot('pistol').textContent(), /SIDEARMNONE< 6 of 6 >/);
  await page.locator('[data-center-icon="empty"]').waitFor();
  assert.equal(await page.locator('[data-firearm]').count(), 0);
  await shot('no-sidearm');
  await confirm();
  assert.equal((await kit()).carried.pistol, null);
  await page.keyboard.press('Tab');
  await delay(970);
  await shot('lancer-stowed');
  await point(100, 0, 'right', -100);
  await page.mouse.wheel(0, -100);
  await page.getByText('NO LONGARM', { exact: true }).waitFor();
  await page.locator('[data-center-icon="empty"]').waitFor();
  assert.equal(await page.locator('[data-firearm]').count(), 0);
  await shot('no-longarm');
  await confirm();
  assert.deepEqual((await kit()).carried, { pistol: null, rifle: null });
  assert.equal(await page.getByLabel('Rifle scope').count(), 0);
  await shot('empty-strap');
  await point(-100, 0, 'left', 100);
  assert.equal(await active.count(), 0);
  await page.mouse.wheel(0, 100);
  await confirm();
  assert.equal((await kit()).carried.pistol, 'patrol');
  await point(100, 0, 'right', 100);
  await page.keyboard.press('Escape');
  await page.keyboard.up('Tab');
  assert.equal((await kit()).carried.rifle, null);
  await hold(page, 'd', () => window.eventHorizonLab.status().foot.x >= -0.1, null, 6500);
  await page.keyboard.down('Shift');
  await hold(page, 'w', () => window.eventHorizonLab.status().foot.z < -33, null, 10000);
  await page.keyboard.up('Shift');
  await delay(500);
  assert.equal((await read()).collection, false);
  await point(100, 0, 'right', -100);
  assert.match(await slot('pistol').textContent(), /^SPECTRE/);
  assert.doesNotMatch(await slot('rifle').textContent(), / of /);
  await shot('field');
  await confirm();
  assert.equal((await kit()).carried.rifle, null);
  await page.keyboard.press('Alt');
  await delay(450);
  report.checks.push({
    milestone: '15.6',
    collection: true,
    emptySlots: true,
    cancel: true,
    fieldLocked: true,
  });
  await leave(page);
}

// Exercise real inputs and read the development status only after each action.
export async function playEnergy(
  page,
  { enter, scenario, menu, restart, from, leave, report, output },
) {
  const realm = 'ground-combat';
  const capture = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  const read = () => from(page);
  const ready = () =>
    page.waitForFunction(() => window.eventHorizonLab.status().pistol?.state === 'ready');
  await enter(page, realm);
  await scenario(page, realm, 'inspection');
  await delay(1100);
  await page.keyboard.press('e');
  await delay(2000);
  await capture('inspection');
  for (const time of ['Day', 'Night']) {
    await menu(page);
    await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('energy');
    await page
      .getByRole('combobox', { name: 'Environment', exact: true })
      .selectOption({ label: time });
    await restart(page, 'Start scenario', realm, 'energy');
    await delay(980);
    let x = 683,
      y = 384;
    await page.mouse.click(x, y);
    await page.waitForFunction(() => !!document.pointerLockElement);
    const results = [];
    for (const [id, side] of [
      ['pistol', -1],
      ['patrol', -1],
      ['outlaw', -1],
      ['wasp', -1],
      ['nova', -1],
      ['rifle', 1],
      ['scout', 1],
      ['raptor', 1],
      ['cerberus', 1],
      ['tempest', 1],
      ['vulcan', 1],
    ]) {
      const initial = await read();
      y += Math.round((-0.105 - initial.foot.pitch) / 0.003);
      await page.mouse.move(x, y);
      await delay(200);
      await page.keyboard.down('Tab');
      await page.locator('[data-weapon-wheel="center"]').waitFor();
      x += side * 77;
      await page.mouse.move(x, y, { steps: 4 });
      await page.locator(`[data-weapon-wheel="${side === 1 ? 'right' : 'left'}"]`).waitFor();
      if (id !== 'pistol' && id !== 'rifle') await page.mouse.wheel(0, 100);
      const icon = page.locator(`[data-firearm="${id}"]`);
      await icon.waitFor();
      const slot = side === 1 ? 'rifle' : 'pistol';
      const preview = page.locator(`[data-slot="${slot}"] path[fill-rule="evenodd"]`);
      assert.equal(await icon.getAttribute('d'), await preview.getAttribute('d'));
      if (id === 'nova') await capture(`${time}-sidearm-wheel`);
      if (id === 'cerberus') await capture(`${time}-comparison`);
      await page.keyboard.up('Tab');
      await delay(180);
      await ready();
      const p = (await read()).pistol;
      assert.equal(p.inventory.carried[p.active], id);
      await page.mouse.down({ button: 'right' });
      await delay(320);
      await page.mouse.down();
      if (id === 'nova') {
        await delay(520);
        await capture(`${time}-charge`);
      }
      if (['raptor', 'wasp', 'vulcan'].includes(id)) await delay(290);
      await page.mouse.up();
      await page.waitForFunction(
        (count) => window.eventHorizonLab.status().pistol.shots > count,
        p.shots,
      );
      await capture(`${time}-${id}`);
      await delay(510);
      await page.mouse.up({ button: 'right' });
      const after = await read();
      const shots = after.pistol.shots - p.shots;
      assert(shots > 0, `${id} missing fire`);
      if (id === 'tempest') assert.equal(shots, 3);
      const board = after.plates.find((t) => t.id === 'pattern');
      const previous = results.at(-1)?.hits ?? 0;
      assert(board.hits > previous, `${id} missed the pattern board`);
      if (id === 'cerberus') assert.equal(board.hits - previous, 10);
      if (id === 'patrol' || id === 'scout') assert.equal(board.travel, 0);
      else assert(board.travel > 0);
      results.push({ id, shots, hits: board.hits, damage: board.damage, travel: board.travel });
      await page.keyboard.press('r');
      await page.waitForFunction(
        () => window.eventHorizonLab.status().pistol?.state === 'reloading',
      );
      await delay(250);
      if (id === 'vulcan') await ready();
    }
    await capture(`${time}-board`);
    report.checks.push({ time, results });
    await page.keyboard.press('Alt');
    await delay(500);
  }
  await leave(page);
}
