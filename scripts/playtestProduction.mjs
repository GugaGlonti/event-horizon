import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [base = 'http://127.0.0.1:5173', out = 'test-results/production'] = process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});

const results = [];
try {
  for (const [model, outcome, skip] of [
    ['peregrine', 'public', false],
    ['mule', 'private', true],
    ['peregrine', 'public', true],
  ]) {
    const id = `${model}-${skip ? 'skip' : 'watch'}`;
    if (process.env.RUN && process.env.RUN !== id) continue;
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const get = () => page.evaluate(() => window.eventHorizonLab?.status());
    const save = () =>
      page.evaluate(() =>
        JSON.parse(sessionStorage.getItem('event-horizon:story-lab:checkpoint:v1')),
      );
    const phase = (v) =>
      page.waitForFunction((v) => window.eventHorizonLab?.status()?.direction?.phase === v, v);
    const wait = (field, value) =>
      page.waitForFunction(([k, v]) => window.eventHorizonLab?.status()?.[k] === v, [field, value]);
    const press = (k) => page.keyboard.press(k);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const shot = (name) => page.screenshot({ path: join(out, `${id}-${name}.png`) });
    const timings = {};
    let mark;
    const lap = (k) => {
      const now = performance.now();
      if (mark) timings[k] = Math.round(now - mark) / 1000;
      mark = now;
      console.log(id, k, timings[k]);
    };
    async function move(key, goal, run = false) {
      if (run) await page.keyboard.down('Shift');
      await page.keyboard.down(key);
      try {
        await page.waitForFunction(
          ([axis, goal, sign]) => {
            const p = window.eventHorizonLab.status().foot;
            return p && (p[axis] - goal) * sign >= 0;
          },
          ['ad'.includes(key) ? 'x' : 'z', goal, 'ds'.includes(key) ? 1 : -1],
          { timeout: 60000 },
        );
      } finally {
        await page.keyboard.up(key);
        if (run) await page.keyboard.up('Shift');
      }
      await page.waitForTimeout(400);
    }
    try {
      await page.goto(
        new URL(`/?realm=story-lab&scenario=last-contact${model === 'mule' ? '-mule' : ''}`, base)
          .href,
      );
      await phase('ready');
      const start = await get();
      assert.equal(start.model, model);
      if (skip) {
        await press('Escape');
        await page.getByRole('tab', { name: 'Audio' }).click();
        for (const name of [
          'NPC voices',
          'Engine audio',
          'Collision & fuel audio',
          'Combat audio',
        ]) {
          if (await button(`${name} on`).isVisible()) await button(`${name} on`).click();
          await button(`${name} off`).waitFor();
        }
        await press('Escape');
      }
      await press('Enter');
      await phase('playing');
      lap('start');
      if (skip) await press('Enter');
      else {
        await page.waitForFunction(
          () => window.eventHorizonLab.status().direction.shot === 'keeper',
        );
        await shot('keeper');
      }
      const ready = () =>
        page.waitForFunction(() => window.eventHorizonLab.status().direction.canAnswer);
      await ready();
      lap('opening');
      if (model === 'mule') {
        await phase('miss');
        assert.equal((await save()).story.active, null);
        await press('r');
        await ready();
        lap('retry');
      }
      await press('e');
      await phase('reaction');
      if (skip) await press('Enter');
      await phase('gameplay');
      lap('reaction');
      await press('e');
      await button('Mission briefing').press('Enter');
      await button('Accept mission').press('Enter');
      await button('Confirm reply').press('Enter');
      await phase('done');
      lap('briefing');
      assert.equal((await get()).story.checkpoint, 'departure');
      await move('s', -94.1);
      await move('d', 19.6, true);
      await move('s', model === 'mule' ? -7 : -4.9, true);
      await move('a', model === 'mule' ? 0.15 : 3.65, true);
      await move('s', model === 'mule' ? -5 : -1.6);
      console.log('boarding', (await get()).foot, (await get()).target);
      await press('f');
      await wait('pilot', 'seated');
      lap('walk');
      assert.equal((await get()).shipId, start.shipId);
      await press('Tab');
      await wait('padStatus', 'none');
      lap('launch');
      await page.keyboard.down('w');
      try {
        await button('Open transmitter').waitFor();
      } finally {
        await page.keyboard.up('w');
      }
      lap('drive');
      assert.equal((await get()).story.checkpoint, 'transmit');
      await button('Open transmitter').press('Enter');
      await button(outcome === 'public' ? 'All ships' : 'Rescue only').press('Enter');
      await button('Confirm reply').press('Enter');
      await page.waitForFunction(() => window.eventHorizonLab.status().story.outcome);
      lap('transmission');
      const end = await get(),
        saved = await save();
      assert.equal(end.story.outcome, outcome);
      assert.equal(end.credits, start.credits + 420);
      assert.equal(end.story.cargo, 0);
      assert.equal(saved.story.receipts.length, 1);
      assert.equal(end.flightPhase, 'flying');
      assert.ok(end.ships <= 42);
      await page.keyboard.down('w');
      await page.waitForTimeout(600);
      await page.keyboard.up('w');
      assert.ok((await get()).speed > end.speed);
      await shot('complete');
      assert.deepEqual(errors, []);
      const result = {
        id,
        outcome,
        timings,
        receipt: saved.story.receipts[0],
        facts: saved.story.facts,
      };
      results.push(result);
      await writeFile(join(out, 'runs.json'), JSON.stringify(results, null, 2));
    } catch (e) {
      const s = await get();
      console.log(
        id,
        s?.direction,
        s?.foot,
        s?.target,
        s?.story,
        s?.pilot,
        s?.padStatus,
        errors.slice(0, 2),
        (await page.locator('body').textContent()).slice(0, 550),
      );
      await shot('error');
      throw e;
    } finally {
      await page.close();
    }
  }
  if (results.length === 3) {
    assert.deepEqual(results[0].receipt, results[2].receipt);
    assert.deepEqual(results[0].facts, results[2].facts);
  }
} finally {
  await browser.close();
}
