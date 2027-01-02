import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function playGroundPve(
  page,
  { enter, scenario, from, leave, report, output, menu, restart },
) {
  const realm = 'ground-combat';
  const shot = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  const fire = async () => {
    await page.mouse.down();
    await page.mouse.up();
  };
  await enter(page, realm);
  if (process.env.DUELS === 'traversal') {
    await scenario(page, realm, 'traversal');
    for (const [name, z] of [
      ['door', -23.7],
      ['cover', -27],
      ['ascent', -32],
      ['descent', -38],
      ['steps', -42],
      ['return', -45],
    ]) {
      await page.waitForFunction((z) => window.eventHorizonLab.status().opponents[0]?.z < z, z, {
        timeout: 35000,
      });
      const a = (await from(page)).opponents[0];
      console.log(name, a);
      assert.equal(a.family, 'bear');
      assert.equal(a.weapon, 'rifle');
      if (name === 'cover') assert.ok(a.crouch > 0.95);
      if (name === 'ascent') assert.ok(a.incline > 0.2 && a.crouch === 0);
      if (name === 'descent') assert.ok(a.incline < -0.2);
      if (name === 'door' || name === 'cover') await shot(name);
      report.checks.push({ name, actor: a });
    }
    await page.waitForFunction(() => window.eventHorizonLab.status().opponents[0]?.z > -44, null, {
      timeout: 12000,
    });
    await leave(page);
    return;
  }
  if (process.env.DUELS === 'flight') {
    await scenario(page, realm, 'raven');
    await delay(800);
    await page.mouse.click(683, 384);
    await page.waitForFunction(() => !!document.pointerLockElement);
    await page.mouse.down({ button: 'right' });
    await delay(750);
    await fire();
    await page.waitForFunction(() => window.eventHorizonLab.status().pve[0].phase === 'Countdown');
    await page.keyboard.down('d');
    await page.waitForFunction(() => window.eventHorizonLab.status().foot.x <= -39.92);
    await page.keyboard.up('d');
    for (const phase of ['Takeoff', 'Fly', 'Land', 'Grounded']) {
      await page.waitForFunction(
        (phase) => {
          const bird = window.eventHorizonLab.status().opponents[0];
          return bird?.flight === phase && (phase !== 'Fly' || bird.airShots > 0);
        },
        phase,
        { timeout: 12000 },
      );
      const bird = (await from(page)).opponents[0];
      console.log(phase, bird);
      assert.equal(bird.family, 'bird');
      if (phase === 'Fly') assert.ok(bird.height > 1 && bird.airShots > 0);
      if (phase === 'Grounded') assert.equal(bird.height, 0);
      report.checks.push({ phase, bird });
      await shot(phase);
    }
    await page.mouse.up({ button: 'right' });
    await leave(page);
    return;
  }
  if (process.env.EXTRACT === '1') {
    await menu(page);
    const select = (name) => page.getByRole('combobox', { name, exact: true });
    await select('Scenario').selectOption('extraction');
    await page.getByText('Ground PvE · opponents and diagnostics', { exact: true }).click();
    await select('Enemy count').selectOption('1');
    await select('Loadout').selectOption('melee');
    await restart(page, 'Start scenario', realm, 'extraction');
    await delay(800);
    await page.mouse.click(683, 384);
    await page.waitForFunction(() => !!document.pointerLockElement);
    await page.mouse.down({ button: 'right' });
    await delay(750);
    await fire();
    await page.waitForFunction(() => window.eventHorizonLab.status().pve[5].phase === 'Countdown');
    await page.keyboard.down('d');
    await page.waitForFunction(() => window.eventHorizonLab.status().foot.x <= 38.1);
    await page.keyboard.up('d');
    await page.mouse.up({ button: 'right' });
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await page.waitForFunction(() => window.eventHorizonLab.status().foot.z >= -0.15, undefined, {
      timeout: 8500,
    });
    await page.keyboard.up('w');
    await page.keyboard.down('d');
    await page.waitForFunction(() => window.eventHorizonLab.status().foot.x < 4.4, undefined, {
      timeout: 15500,
    });
    await page.keyboard.up('d');
    await page.keyboard.up('Shift');
    await delay(420);
    const at = await from(page);
    console.log(at.foot, at.opponents, at.pve[5]);
    assert.equal(at.opponents.length, 1);
    await shot('boarding');
    await page.keyboard.press('f');
    await page.waitForFunction(
      () => window.eventHorizonLab.status().pilot === 'seated',
      undefined,
      { timeout: 12000 },
    );
    await page.keyboard.press('Tab');
    await delay(1100);
    const end = await from(page);
    console.log(end.pve?.[5], end.surface.phase);
    assert.equal(end.pve[5].outcome, 'Departed');
    assert.notEqual(end.surface.phase, 'landed');
    report.checks.push({
      before: at.pve[5],
      opponents: at.opponents,
      after: end.pve[5],
      phase: end.surface.phase,
    });
    await shot('departed');
    await page.keyboard.press('Alt');
    await leave(page);
    return;
  }
  if (process.env.DUELS === '1' || process.env.DUELS === 'rigs') {
    const roster =
      process.env.DUELS === 'rigs'
        ? [
            ['snake', 'Day', 0.37],
            ['primate', 'Day', 0.69],
            ['bird', 'Day', 0.45],
            ['reptile', 'Day', 0.42],
          ]
        : [
            ['dog', 'Day', 0.51],
            ['feline', 'Night', 0.48],
            ['bear', 'Rain', 1.03],
          ];
    for (const [family, time, center] of roster) {
      await menu(page);
      const select = (name) => page.getByRole('combobox', { name, exact: true });
      await select('Scenario').selectOption('duel');
      await page.getByText('Ground PvE · opponents and diagnostics', { exact: true }).click();
      await select('Species').selectOption(family);
      await select('Loadout').selectOption('pistol');
      await select('Environment').selectOption({ label: time });
      if (family === 'bear') {
        for (const label of ['Health', 'Awareness', 'Vision cones', 'Paths', 'Spawns'])
          await page.getByRole('checkbox', { name: label, exact: true }).check();
      }
      await restart(page, 'Start scenario', realm, 'duel');
      await delay(800);
      let x = 683,
        y = 384;
      await page.mouse.click(x, y);
      await page.waitForFunction(() => !!document.pointerLockElement);
      await page.mouse.down({ button: 'right' });
      await delay(750);
      await fire();
      await page.waitForFunction(
        () => window.eventHorizonLab.status().pve[0].phase === 'Countdown',
      );
      await page.keyboard.down('d');
      await page.waitForFunction(() => window.eventHorizonLab.status().foot.x <= -39.92);
      await page.keyboard.up('d');
      await page.waitForFunction(() => window.eventHorizonLab.status().opponents.length === 1);
      await delay(480);
      await shot(family);
      for (let i = 0; i < 10; i++) {
        const { foot, opponents, pve } = await from(page);
        if (pve[0].phase !== 'Active') break;
        const a = opponents[0];
        assert.equal(a.family, family);
        const yaw = Math.atan2(foot.x - a.x, foot.z - a.z) - foot.orbit;
        const pitch =
          Math.atan2(1.12 - center - a.height, Math.hypot(foot.x - a.x, foot.z - a.z)) -
          0.105 -
          foot.pitch;
        x -= Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) / 0.0018);
        y += Math.round(pitch / 0.0018);
        await page.mouse.move(x, y);
        await delay(105);
        await fire();
        await delay(205);
      }
      const result = (await from(page)).pve[0];
      console.log(family, result);
      assert.equal(result.outcome, 'Victory');
      assert.equal(result.stats.kills, 1);
      assert.equal(result.stats.damage, result.stats.hits * 25);
      report.checks.push({ family, time, result });
      // Return to the entrance to inspect the physical results board.
      await page.keyboard.down('a');
      await page.waitForFunction(() => window.eventHorizonLab.status().foot.x >= -37.8);
      await page.keyboard.up('a');
      await page.mouse.move(x - 250, y - 25, { steps: 4 });
      await delay(260);
      await page.mouse.up({ button: 'right' });
      await page.keyboard.press('Alt');
      await delay(400);
      await shot(`${family}-victory`);
    }
    await leave(page);
    return;
  }
  for (const [id, count] of [
    ['duel', 1],
    ['firefight', 5],
    ['survival', 2],
    ['compound', 8],
    ['ambush', 6],
    ['extraction', 5],
  ]) {
    await scenario(page, realm, id);
    await delay(800);
    if (id === 'duel') await shot('ready');
    await page.mouse.click(683, 384);
    await page.waitForFunction(() => !!document.pointerLockElement);
    await page.mouse.down({ button: 'right' });
    await delay(750);
    await fire();
    await page.waitForFunction(
      (id) =>
        window.eventHorizonLab.status().pve?.some((b) => b.id === id && b.phase === 'Countdown'),
      id,
      { timeout: 3500 },
    );
    const start = await from(page);
    if (id === 'duel') await shot('countdown');
    await page.keyboard.down('d');
    const middle = start.foot.x - 3;
    await page.waitForFunction((x) => window.eventHorizonLab.status().foot.x <= x + 0.12, middle);
    await page.keyboard.up('d');
    await page.waitForFunction(() => window.eventHorizonLab.status().opponents.length > 0);
    await delay(510);
    await shot(`${id}-active`);
    const active = await from(page);
    assert.equal(active.opponents.length, count);
    const angle = Math.atan2(3 + active.foot.x - middle, 4.5);
    await page.mouse.move(683 + Math.round(angle / 0.0018), 384, { steps: 5 });
    await delay(280);
    await fire();
    await delay(280);
    const end = await from(page);
    const result = end.pve.find((b) => b.id === id);
    console.log(id, active.opponents.length, result.phase, end.foot.x);
    assert.equal(result.phase, 'Ready');
    assert.equal(end.opponents.length, 0);
    report.checks.push({ id, opponents: active.opponents, abort: result.phase });
    await page.mouse.up({ button: 'right' });
    await page.keyboard.press('Alt');
    await delay(400);
  }
  await leave(page);
}
