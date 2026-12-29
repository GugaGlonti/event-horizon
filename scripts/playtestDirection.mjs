import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const [base = 'http://127.0.0.1:5173', out = 'test-results/direction'] = process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});

let pending;
try {
  for (const mode of ['watch', 'skip', 'failure']) {
    const skip = mode === 'skip';
    const page = await browser.newPage({
      viewport: skip ? { width: 1060, height: 660 } : { width: 1366, height: 768 },
      reducedMotion: skip ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !(mode === 'failure' && m.location().url.includes('crew-socket')))
        errors.push(m.text());
    });
    const get = () => page.evaluate(() => window.eventHorizonLab?.status());
    const wait = (field, value) =>
      page.waitForFunction(
        ([k, v]) => window.eventHorizonLab?.status()?.direction?.[k] === v,
        [field, value],
      );
    const phase = (v) => wait('phase', v);
    const press = (k) => page.keyboard.press(k);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
    const save = () =>
      page.evaluate(
        () => JSON.parse(sessionStorage.getItem('event-horizon:story-lab:checkpoint:v1'))?.story,
      );
    const begin = async () => {
      await phase('ready');
      assert.equal((await get()).cast.held, 'socket');
      await press('Enter');
      await phase('playing');
      assert.equal((await get()).direction.owner, 'director');
    };
    const pause = async (key) => {
      const toggle = async (v) => {
        if (key) await press('Escape');
        else await page.evaluate((v) => window.dispatchEvent(new Event(v ? 'blur' : 'focus')), v);
        await wait('held', v);
      };
      await toggle(true);
      const frozen = await get();
      await page.waitForTimeout(420);
      assert.equal((await get()).direction.tick, frozen.direction.tick);
      assert.equal((await get()).worldSeconds, frozen.worldSeconds);
      await toggle(false);
    };
    try {
      const rig = '**/crew-socket*.glb*';
      if (mode === 'failure') await page.route(rig, (r) => r.abort());
      await page.goto(new URL('/?realm=story-lab&scenario=direction', base).href);
      if (mode === 'failure') {
        await phase('failed');
        assert.equal((await get()).cast.held, null);
        await page.unroute(rig);
        await press('r');
        await begin();
        await press('Escape');
        await button('Return to realm selection').click();
        await page.waitForFunction(
          () => !window.eventHorizonLab?.status() && !document.querySelector('canvas'),
        );
      } else {
        await phase('ready');
        const start = await get();
        if (skip) {
          await begin();
          await press('Enter');
          await wait('canAnswer', true);
          await page.reload();
          await phase('ready');
          await press('Escape');
          await page.getByRole('tab', { name: 'Audio' }).click();
          await button('NPC voices on').click();
          await press('Escape');
          await wait('held', false);
        }
        await begin();
        if (skip) {
          assert.ok((await get()).direction.reduced);
          await press('Enter');
          await wait('canAnswer', true);
          await press('Enter');
          await phase('miss');
          assert.ok(!(await save())?.pending);
          await press('r');
        } else {
          await page.waitForTimeout(380);
          await shot('coast');
          await wait('shot', 'arrivals');
          await shot('arrivals');
          await wait('shot', 'signal');
          await wait('playback', 'captions');
          const lens = (await get()).direction.fov;
          assert.ok(lens >= 36 && lens <= 40);
          await shot('signal');
          await pause(true);
          await pause(false);
        }
        await wait('canAnswer', true);
        await page.keyboard.down('Space');
        if (!skip) await shot('prompt');
        await press('e');
        await phase('reaction');
        if (skip) await press('Enter');
        else {
          await wait('shot', 'reply');
          await wait('playback', 'playing');
          await shot('intercom');
        }
        await phase('gameplay');
        await page.keyboard.up('Space');
        await page.waitForFunction(() => window.eventHorizonLab.status().target === 'socket');
        const end = await get();
        assert.equal(end.shipId, start.shipId);
        assert.equal(end.berth, start.berth);
        assert.equal(end.leases, 1);
        assert.equal(end.pilot, 'walking');
        assert.equal(end.cast.held, null);
        assert.equal(end.direction.owner, 'player');
        assert.equal(end.direction.cues, 0);
        assert.equal(end.direction.playback, null);
        assert.equal(end.direction.mix, 'running');
        assert.equal(end.direction.fov, 51);
        assert.deepEqual(end.foot, start.foot);
        const story = await save();
        assert.equal(story.pending.node, 'socket.test');
        if (pending) assert.deepEqual(story, pending);
        pending = story;
        if (!skip) {
          await shot('walking');
          await press('e');
          await button('Mission briefing').press('Enter');
          await button('Accept mission').press('Enter');
          await button('Confirm reply').press('Enter');
          await phase('done');
          assert.equal((await get()).story.checkpoint, 'departure');
        }
      }
      assert.deepEqual(errors, []);
      console.log(mode, 'passed');
    } catch (e) {
      console.log(
        mode,
        (await get())?.direction,
        errors.slice(0, 3),
        (await page.locator('body').textContent()).slice(0, 350),
      );
      await shot('error');
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
