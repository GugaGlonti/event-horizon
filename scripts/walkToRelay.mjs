import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Real walking inputs in the Pad 01 frame. Keep the assigned berth and
// walking controller throughout. Lab status only determines key release.
export async function walkToRelay(page, output) {
  const read = () => page.evaluate(() => window.eventHorizonLab.status());
  const initial = await read();
  const checkpoints = [];
  async function leg(key, axis, to, dir, run = true) {
    if (run) await page.keyboard.down('Shift');
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ([axis, to, dir, margin]) =>
          (window.eventHorizonLab.status().foot[axis] - to) * dir >= -margin,
        [axis, to, dir, run ? 0.45 : 0.15],
        { timeout: 25000 },
      );
    } finally {
      await page.keyboard.up(key);
      if (run) await page.keyboard.up('Shift');
    }
    await delay(280);
    const { foot, room, footY, berth, shipId, grounded } = await read();
    assert.equal(grounded, true);
    assert.equal(berth, initial.berth);
    assert.equal(shipId, initial.shipId);
    checkpoints.push({ room, foot, footY });
  }
  async function faceForward() {
    await page.keyboard.press('c');
    await delay(430);
  }
  await leg('w', 'x', 2.96, -1);
  await leg('d', 'z', -81, -1);
  await leg('w', 'x', -48, -1);
  assert.ok(Math.abs((await read()).footY - initial.footY - 12) < 0.02);
  await leg('a', 'z', -76, 1);
  await faceForward();
  await leg('w', 'z', -43, 1);
  await leg('d', 'x', -52, -1);
  await faceForward();
  await leg('w', 'x', -57.9, -1);
  await leg('a', 'z', -38.95, 1, false);
  await faceForward();
  assert.equal((await read()).target, 'receiver');
  await page.keyboard.press('e');
  await page.getByRole('dialog', { name: 'Listen to the receiver' }).waitFor({ timeout: 5000 });
  await delay(1200);
  await page.screenshot({ path: join(output, 'watch.jpg'), quality: 94 });
  await page.keyboard.press('Escape');
  return checkpoints;
}
