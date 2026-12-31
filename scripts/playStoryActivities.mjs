import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function playStoryActivities(browser, base, out) {
  const page = await browser.newPage({ viewport: { width: 1060, height: 720 } });
  page.setDefaultTimeout(40000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const state = () => page.evaluate(() => window.eventHorizonLab?.status());
  const save = () =>
    page.evaluate(() =>
      JSON.parse(sessionStorage.getItem('event-horizon:story-lab:checkpoint:v1')),
    );
  const lab = page.getByRole('region', { name: 'Story & Missions Laboratory' });
  const press = (key) => page.keyboard.press(key);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const shot = (point) => page.screenshot({ path: join(out, `activity-${point}.png`) });
  const review = button('Review signal · Carrier noise');
  const accept = button('Accept activity');
  const openOps = async (pane) => {
    await press('Escape');
    await page.getByRole('tab', { name: 'Operations' }).click();
    await button(pane).click();
  };
  try {
    await page.goto(new URL('/?realm=story-lab&scenario=carrier-noise', base).href);
    await accept.waitFor();
    await page.locator('[data-speech-line="socket.request"]').waitFor();
    const before = await save();
    const time = (await state()).worldSeconds;
    await page.waitForTimeout(3000);
    await shot('signal');
    await review.waitFor();
    assert.ok((await state()).worldSeconds - time > 12);
    assert.equal((await save()).story.attempts, 0);
    await review.press('Enter');
    await button('Decline').press('Enter');
    await review.waitFor();
    await openOps('Story');
    await page.getByText(/Review the signal in manual flight/).waitFor();
    await press('Escape');
    await review.click();
    await accept.click();
    await lab.getByText(/18% throttle/).waitFor();
    await lab.getByRole('button', { name: 'Abandon' }).click();
    await button('Confirm').click();
    await review.waitFor();
    assert.equal((await save()).credits, before.credits);
    await review.click();
    await accept.click();
    await lab.getByText(/18% throttle/).waitFor();
    assert.equal((await save()).story.active.attempt, 2);
    await openOps('Contracts');
    assert.ok(await button('Accept contract').isDisabled());
    await press('Escape');
    await lab.waitFor();
    await page.keyboard.down('w');
    await button('Open transmitter').waitFor();
    await page.keyboard.up('w');
    await button('Continue').click();
    await page.locator('[data-scenario="resume"]').waitFor();
    await button('Open transmitter').press('Enter');
    await button('Send engine trace').press('Enter');
    await button('Confirm reply').press('Enter');
    await lab.getByText('Complete', { exact: true }).waitFor();
    await page.reload();
    await lab.getByText('Complete', { exact: true }).waitFor();
    const final = await save();
    assert.equal(final.credits, before.credits + 260);
    assert.deepEqual(
      final.story.receipts.map((r) => r.beat),
      ['carrier-noise'],
    );
    assert.equal(final.story.active, null);
    assert.equal((await state()).story.signal, null);
    await openOps('Story');
    await page.getByText('Replay transcript').click();
    await page.getByText(/Socket .* Anyone near Solara Orbital/).waitFor();
    await shot('receipt');
    await button('Contracts').click();
    await page.getByRole('button', { name: /Chart the relay/ }).click();
    await button('Accept contract').click();
    assert.equal((await save()).career.contract.job, 'survey');
    await press('Escape');
    await lab.waitFor();
    await press('m');
    await button('Galaxy').click();
    await button('Select Vesper').click();
    await button('GO').click();
    await page.waitForFunction(
      () => window.eventHorizonLab?.status()?.jumpPhase === 'HYPERSPACE',
      null,
      { timeout: 90000 },
    );
    assert.equal((await state()).story.signal, null);
    await page.waitForFunction(
      () => {
        const s = window.eventHorizonLab?.status();
        return s?.systemId === 'vesper' && s.jumpPhase === 'IDLE';
      },
      null,
      { timeout: 90000 },
    );
    await openOps('Contracts');
    await button('Claim reward').click();
    assert.equal((await save()).career.completed, 1);
    assert.deepEqual((await save()).story, final.story);
    assert.deepEqual(errors, []);
    console.log('Optional activity, retry, receipt and ordinary survey jump verified');
  } catch (error) {
    await shot('error');
    const s = await state();
    console.log(
      s?.story,
      s?.systemId,
      s?.jumpPhase,
      errors,
      (await page.locator('body').textContent()).slice(0, 800),
    );
    throw error;
  } finally {
    await page.close();
  }
}
