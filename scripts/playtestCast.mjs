import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [base = 'http://127.0.0.1:5173', out = 'test-results/cast'] = process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const measurements = [];
try {
  for (const id of ['pip', 'juniper', 'socket']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.setDefaultTimeout(40000);
    const get = () => page.evaluate(() => window.eventHorizonLab?.status());
    const wait = (field, value) =>
      page.waitForFunction(([k, v]) => window.eventHorizonLab?.status()?.[k] === v, [field, value]);
    const press = (key) => page.keyboard.press(key);
    const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
    async function measure(view) {
      await page.waitForTimeout(1200);
      // Capture frame intervals separately from screenshots.
      const sample = await page.evaluate(async () => {
        const times = [],
          frames = [];
        let last = performance.now();
        for (let i = 0; i < 180; i++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const now = performance.now();
          times.push(now - last);
          last = now;
          if (i % 15 === 0) {
            const { draws, triangles, geometries, textures, terrainPatches, visualMiB } =
              window.eventHorizonLab.status().rendering;
            frames.push({ draws, triangles, geometries, textures, terrainPatches, visualMiB });
          }
        }
        return { times, frames, dpr: devicePixelRatio };
      });
      const sorted = sample.times.toSorted((a, b) => a - b);
      const result = {
        id,
        view,
        viewport: [1366, 768],
        dpr: sample.dpr,
        frames: sorted.length,
        median: sorted[89],
        p95: sorted[170],
        p99: sorted[178],
        peak: Object.fromEntries(
          Object.keys(sample.frames[0]).map((k) => [
            k,
            Math.max(...sample.frames.map((f) => f[k])),
          ]),
        ),
      };
      console.log(result);
      measurements.push(result);
    }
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
      await page.goto(new URL(`/?realm=story-lab&scenario=cast-${id}`, base).href);
      await wait('pilot', 'walking');
      await wait('target', id);
      await page.waitForFunction(() =>
        Object.values(window.eventHorizonLab.status().crew).every((v) => v === 'ready'),
      );
      const start = await get();
      const person = start.cast.actors.find((a) => a.id === id);
      assert.equal(start.cast.scale, id === 'socket' ? 1 : 0.82);
      assert.equal(start.leases, 1);
      if (id === 'pip') assert.ok(person.mark.x > person.x + 1);
      if (id === 'socket') assert.equal(person.x, 8);
      if (id === 'socket') await measure('arrivals');
      await shot(`${id}-meeting`);
      const modal = page.getByRole('dialog', { name: 'Local briefing' });
      async function openBriefing() {
        await press('e');
        await wait('interaction', id);
        await page.getByRole('button', { name: 'Mission briefing' }).press('Enter');
        await modal.waitFor();
      }
      await openBriefing();
      const key = (name) => modal.getByRole('button', { name, exact: true }).press('Enter');
      await modal.locator('img[src*="/talk-"]').waitFor();
      await page.waitForTimeout(850);
      await shot(`${id}-speech`);
      await press('0');
      await page.waitForTimeout(400);
      await shot(`${id}-portrait`);
      const live = await get();
      assert.equal(live.cast.held, id);
      assert.equal(live.shipId, start.shipId);
      assert.equal(live.berth, start.berth);
      if (id === 'socket') {
        await measure('briefing');
        assert.equal((await get()).socketZ, live.socketZ);
      }
      // A reload restores the staged room and pilot, leaving the interaction unlocked.
      await page.reload();
      await wait('target', id);
      const restored = await get();
      assert.equal(restored.cast.held, null);
      assert.equal(restored.cast.scale, start.cast.scale);
      assert.equal(restored.cast.actors.find((a) => a.id === id).x, person.x);
      assert.equal(restored.shipId, start.shipId);
      assert.equal(restored.berth, start.berth);
      await openBriefing();
      await key('Skip to choice');
      await key('Accept mission');
      await key('Confirm reply');
      await wait('interaction', null);
      const after = await get();
      assert.equal(after.cast.held, null);
      assert.equal(after.destination, 'ship');
      assert.equal(after.story.checkpoint, 'departure');
      if (id === 'socket') {
        await move('s', -94.1);
        await move('d', 19.6, true);
        await move('s', -4.9, true);
        assert.ok(Object.values((await get()).crew).every((v) => v === 'loading'));
        await move('a', 3.65, true);
        await move('s', -1.6);
        await press('f');
        await wait('pilot', 'seated');
        const end = await get();
        assert.equal(end.shipId, start.shipId);
        assert.equal(end.berth, start.berth);
        assert.equal(end.story.cargo, 1);
        await shot('return');
      }
      assert.deepEqual(errors, []);
      console.log(id, 'verified', start.berth);
    } catch (error) {
      const s = await get();
      console.error(id, s?.pilot, s?.foot, s?.blocked, s?.target, s?.cast, errors.slice(0, 2));
      await shot(`${id}-error`);
      throw error;
    } finally {
      await page.close();
    }
  }
  await writeFile(join(out, 'performance.json'), JSON.stringify(measurements, null, 2));
} finally {
  await browser.close();
}
