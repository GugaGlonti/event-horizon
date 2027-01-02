import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { playStoryActivities } from './playStoryActivities.mjs';
import { playStoryContacts } from './playStoryContacts.mjs';

const [base = 'http://127.0.0.1:5173', out = 'test-results/story'] = process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
try {
  const traces = [];
  for (const [device, width, height] of [
    ['iPhone', 390, 844],
    ['iPad', 1024, 768],
  ]) {
    const mobile = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width, height },
      userAgent: `Mozilla/5.0 (${device}; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148`,
    });
    await mobile.goto(new URL('/?realm=story-lab&scenario=approach', base).href);
    await mobile.getByText('Mobile devices are not supported', { exact: true }).waitFor();
    assert.equal(await mobile.locator('canvas, [data-realm-id]').count(), 0);
    const flight = await mobile.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((e) => new URL(e.name).pathname)
        .filter((p) =>
          /\/story\/|\/(RealmLauncher|App|SpaceScene|FlightSession)[.-]|\.glb$/.test(p),
        ),
    );
    assert.deepEqual(flight, []);
    await mobile.close();
    console.log(device, 'blocked before story or flight load');
  }
  for (const [label, outcome, width] of [
    ['Open broadcast', 'public', 1366],
    ['Station only', 'private', 1060],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 720 } });
    if (outcome === 'private') await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(45000);
    const lab = page.getByRole('region', { name: 'Story & Missions' });
    const button = (name) => lab.getByRole('button', { name, exact: true });
    const save = () =>
      page.evaluate(() =>
        JSON.parse(sessionStorage.getItem('event-horizon:story-lab:checkpoint:v1')),
      );
    const capture = async (point) => {
      const { story, credits } = await save();
      const status = await page.evaluate(() => window.eventHorizonLab.status().story);
      assert.equal(status.cargo, point === 'complete' ? 0 : 1);
      assert.equal(status.checkpoint, story.active?.step ?? null);
      assert.equal(status.outcome, story.receipts.at(-1)?.outcome ?? null);
      traces.push({
        point,
        outcome,
        width,
        step: story.active?.step,
        attempt: story.attempts,
        credits,
      });
      await page.screenshot({ path: join(out, `${outcome}-${point}.png`) });
    };
    try {
      await page.goto(new URL('/?realm=story-lab&scenario=resume', base).href);
      await button('Fresh run').click();
      await button('Confirm').click();
      await page.locator('[data-scenario="fresh"]').waitFor();
      await button('Start chapter').click();
      await button('Abandon').click();
      await button('Confirm').click();
      await button('Start chapter').click();
      await button('Abandon').waitFor();
      const start = await save();
      assert.equal(start.story.active.attempt, 2);
      assert.equal(start.story.active.tonnes, 1);
      await capture('departure');
      await page.keyboard.press('Escape');
      await lab.waitFor({ state: 'hidden' });
      if (outcome === 'private') {
        await page.getByRole('tab', { name: 'Audio' }).click();
        await page.getByRole('button', { name: 'NPC voices on' }).click();
      }
      assert.equal((await save()).story.active.step, 'departure');
      await page.keyboard.press('Escape');
      await lab.waitFor();
      await page.keyboard.press('Tab');
      await page.waitForTimeout(3600);
      await page.keyboard.down('w');
      await button('Open transmitter').waitFor();
      await page.keyboard.up('w');
      await page.locator('[data-speech-line="socket.ready"]').waitFor();
      await capture('release');
      if (outcome === 'public') {
        await page.locator('[data-speech-line="socket.watch"] img[src*="talk-stressed"]').waitFor();
        await page
          .locator('[data-speech-line="juniper.watch-reply"][data-playback="playing"]')
          .waitFor();
        await page.keyboard.press('Escape');
        await lab.waitFor({ state: 'hidden' });
        assert.ok(
          (await save()).story.active.transcript.some((text) =>
            text.includes('Open the transmitter'),
          ),
        );
        await page.keyboard.press('Escape');
        await lab.waitFor();
      }
      await button('Continue').click();
      await page.locator('[data-scenario="resume"]').waitFor();
      await button('Open transmitter').waitFor();
      assert.equal((await save()).story.active.attempt, 2);
      const tx = page.getByRole('dialog', { name: 'Ship transmitter' });
      const key = async (name) => tx.getByRole('button', { name, exact: true }).press('Enter');
      await button('Open transmitter').press('Enter');
      await tx.waitFor();
      if (outcome === 'public') {
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await tx.locator('[data-playback="interrupted"]').waitFor();
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await tx.locator('[data-playback="captions"]').waitFor();
      }
      if (outcome === 'private') await tx.locator('img[src*="/expressions/neutral"]').waitFor();
      await key('Skip to choice');
      await key('Leave');
      await tx.waitFor({ state: 'hidden' });
      assert.ok(await button('Open transmitter').evaluate((el) => el === document.activeElement));
      await page.keyboard.press('Enter');
      await tx.locator('[data-speech-line="pip.channel"]').waitFor();
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press(i < 5 ? 'Tab' : 'Shift+Tab');
        assert.ok(await tx.evaluate((el) => el.contains(document.activeElement)));
      }
      await page.keyboard.press('1');
      await page.keyboard.press('Escape');
      await key('Resume');
      assert.equal((await save()).story.pending.node, 'pip.channel');
      await key('Confirm reply');
      if (outcome === 'public') {
        await tx.locator('img[src*="laugh"]').waitFor();
        await page.keyboard.press('7');
        await capture('laugh');
      }
      await key('Advance');
      if (outcome === 'public') await tx.locator('img[src*="talk-happy"]').waitFor();
      assert.equal((await save()).story.pending.node, 'pip.ready');
      if (outcome === 'private') {
        await page.route('**/assets/characters/**/expressions/happy.webp', (route) =>
          route.abort(),
        );
        await page.route('**/assets/voices/manifest.json', (route) => route.abort());
      }
      await page.reload();
      await button('Open transmitter').press('Enter');
      await tx.locator('[data-speech-line="pip.ready"]').waitFor();
      if (outcome === 'private') {
        await tx.locator('span[role="img"]').waitFor();
        await tx
          .getByText('You’ve got a clear signal now. Which channel do you want?', { exact: true })
          .waitFor();
      }
      await page.keyboard.press('0');
      await key(label);
      await capture('decision');
      await key('Confirm reply');
      await lab.getByText('Complete', { exact: true }).waitFor();
      await capture('complete');
      await page.reload();
      await lab.getByText('Complete', { exact: true }).waitFor();
      const final = await save();
      assert.equal(final.story.receipts.length, 1);
      assert.equal(final.story.receipts[0].outcome, outcome);
      assert.equal(final.credits, start.credits + 350);
      assert.equal(final.story.active, null);
      await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: 'Operations' }).click();
      await page.getByRole('button', { name: 'Story', exact: true }).click();
      const journal = page.getByRole('region', { name: 'Story journal' });
      const reaction = outcome === 'public' ? /Pip · Three crews/ : /Socket · You kept/;
      const hidden = outcome === 'public' ? /private uplink/ : /survey feed/;
      await journal.getByText(reaction).waitFor();
      assert.equal(await journal.getByText(hidden).count(), 0);
      assert.equal(await journal.getByText(/Access granted/).count(), outcome === 'public' ? 1 : 0);
      assert.equal(await journal.getByText(/Juniper/).count(), 0);
      await page.screenshot({ path: join(out, `${outcome}-consequence.png`) });
      await journal.getByText('Replay transcript').click();
      await journal.getByText(label, { exact: true }).waitFor();
      await journal.getByText(/Calibration run · \+350 CR/).waitFor();
      await page.getByRole('button', { name: 'Contracts', exact: true }).click();
      assert.equal(
        await page.evaluate(() => localStorage.getItem('event-horizon:main:offline-fleet:v1')),
        null,
      );
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem('event-horizon:realm:event-horizon:profile:v1'),
        ),
        null,
      );
      assert.deepEqual(errors, []);
      console.log(outcome, 'verified at', width, 'px');
    } catch (error) {
      console.error((await page.locator('body').textContent()).slice(0, 1000), errors);
      await page.screenshot({ path: join(out, `${outcome}-error.png`) });
      throw error;
    } finally {
      await page.close();
    }
  }
  await playStoryContacts(browser, base, out);
  await playStoryActivities(browser, base, out);
  await writeFile(join(out, 'traces.json'), JSON.stringify(traces, null, 2));
} finally {
  await browser.close();
}
