import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function playThrowables(
  page,
  { enter, scenario, menu, restart, from, leave, report, output },
) {
  const realm = 'ground-combat';
  const capture = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 92 });
  await enter(page, realm);
  await scenario(page, realm, 'throwables');
  let clicks;
  for (const time of ['Day', 'Night']) {
    if (time === 'Night') {
      await menu(page);
      await page
        .getByRole('combobox', { name: 'Environment', exact: true })
        .selectOption({ label: time });
      await restart(page, 'Start scenario', realm, 'throwables');
    }
    await delay(1100);
    let y = 384;
    await page.mouse.click(683, y);
    await page.waitForFunction(() => !!document.pointerLockElement);
    const results = [];
    for (const kind of ['he', 'fire', 'emp', 'smoke', 'gravity', 'flash']) {
      const before = await from(page);
      assert(!before.collection);
      await page.keyboard.down('Tab');
      await page.locator('[data-weapon-wheel="center"]').waitFor();
      y += 68;
      await page.mouse.move(683, y, { steps: 4 });
      await page.locator('[data-weapon-wheel="throwables"]').waitFor();
      if (kind !== 'he') await page.mouse.wheel(0, 100);
      await delay(240);
      const sector = page.locator('[data-slot="throwables"]');
      await sector.getByText(`< ${results.length + 1} of 6 >`, { exact: true }).waitFor();
      const marks = sector.locator('g[stroke-linecap] path');
      assert.equal(await marks.count(), 6);
      assert.equal(await marks.nth(results.length).getAttribute('stroke-width'), '9');
      const details = page.locator(`[data-throwable="${kind}"]`);
      await details.waitFor();
      assert.deepEqual(
        (await sector.locator('text').allTextContents()).slice(0, 2),
        (await details.locator('text').allTextContents()).slice(0, 2),
      );
      assert.equal(
        await details.locator('path').first().getAttribute('d'),
        await sector.locator('path[fill-rule="evenodd"]').getAttribute('d'),
      );
      assert(
        (await details.textContent()).includes(`${before.pistol.inventory.grenades[kind]} / `),
      );
      if (kind === 'he') await capture(`${time}-wheel`);
      if (time === 'Day' && kind !== 'he') await capture(`wheel-${kind}`);
      await page.keyboard.up('Tab');
      await page.getByLabel('Throwables', { exact: true }).waitFor();
      await page.mouse.down({ button: 'right' });
      await page.waitForFunction(() => window.eventHorizonLab.status().trajectory?.dots > 1);
      await delay(220);
      assert.equal(await page.locator('[data-flight-reticle]:visible').count(), 0);
      const { trajectory, pistol } = await from(page);
      assert.equal(pistol.throws.ready, kind);
      if (kind === 'he') await capture(`${time}-arc`);
      await page.mouse.down();
      if (time === 'Night') await delay(660);
      await page.mouse.up();
      await page.waitForFunction(
        (k) =>
          window.eventHorizonLab.status().pistol.throws?.pool.some((b) => b.kind === k && b.active),
        kind,
      );
      const after = await from(page);
      const b = after.pistol.throws.pool.find((g) => g.kind === kind);
      assert.equal(
        after.pistol.inventory.grenades[kind],
        before.pistol.inventory.grenades[kind] - 1,
      );
      assert.equal(after.pistol.throws.ready, undefined);
      const error = Math.hypot(...b.point.map((v, i) => v - trajectory.point[i]));
      assert(error < 0.02, `${kind} missed forecast by ${error}`);
      assert.equal(b.bounces, trajectory.bounces);
      await delay(142);
      await capture(`${time}-${kind}`);
      await page.mouse.up({ button: 'right' });
      results.push({
        kind,
        error,
        bounces: b.bounces,
        landed: b.point,
        remaining: after.pistol.inventory.grenades[kind],
      });
      await delay(210);
    }
    if (time === 'Day') clicks = results;
    else assert.deepEqual(results, clicks, 'Press duration changed the outcome');
    report.checks.push({ time, results });
    await page.keyboard.press('Alt');
    await delay(400);
  }
  await leave(page);
}
