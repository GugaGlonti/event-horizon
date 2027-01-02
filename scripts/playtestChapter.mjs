import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function playtestChapter(
  browser,
  base,
  out,
  { skip = false, width = 1366, height = 768 } = {},
) {
  await mkdir(out, { recursive: true });
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: skip ? 'reduce' : 'no-preference',
  });
  const errors = [],
    timeline = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const press = (key) => page.keyboard.press(key);
  try {
    await page.goto(base);
    await click('Chapter I');
    if (skip) await page.getByLabel('Mute audio').check();
    await click('Start chapter');
    const start = Date.now();
    let last = '',
      keys = [],
      image = '',
      objective = '';
    while (Date.now() - start < 650000) {
      const [p, t, task, body] = await page
        .locator('[data-chapter]')
        .evaluate((el) => [
          el.dataset.chapter,
          Number(el.dataset.time),
          el.dataset.objective,
          el.textContent,
        ]);
      if (p !== last || task !== objective) {
        const row = { seconds: (Date.now() - start) / 1000, p, t, task };
        timeline.push(row);
        console.log(row);
        objective = task;
      }
      if (p !== last) {
        for (const key of keys) await page.keyboard.up(key);
        keys =
          {
            forest: ['w', 'Tab'],
            aft: ['w'],
            turret: ['Tab', 'Space'],
            attack: ['Tab', 'Space'],
            retreat: ['Tab'],
          }[p] ?? [];
        for (const key of keys) await page.keyboard.down(key);
        if (
          skip &&
          [
            'credits',
            'clearing',
            'counter',
            'boarding',
            'climb',
            'tunnel',
            'arrival',
            'failure',
          ].includes(p)
        )
          await press('Enter');
        last = p;
      }
      if (p === 'forest' && task !== 'Cover the boarding crew' && task !== 'Board the shuttle') {
        if (body.includes('cell 0 /')) await press('r');
        else await press('Space');
      }
      if (p === 'pin' && t >= 0.25) await press('e');
      if (p === 'retreat' && t >= 11.2) await press('Enter');
      assert(!body.includes('Retry checkpoint'), body);
      const frame = `${p}-${Math.floor(t / 5)}`;
      if (frame !== image) {
        await page.screenshot({ path: join(out, `${frame}.png`) });
        image = frame;
      }
      if (p === 'black') break;
      await page.waitForTimeout(140);
    }
    const save = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('event-horizon:offline:mission-01:v1')),
    );
    assert.equal(save?.receipt?.panel, 126);
    assert.deepEqual(errors, []);
    await click('Return to launcher');
    await page.getByRole('button', { name: 'Chapter I', exact: true }).waitFor();
    await writeFile(
      join(out, 'run.json'),
      JSON.stringify({ width, height, skip, save, timeline }, null, 2),
    );
  } finally {
    await page.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base = 'http://127.0.0.1:5173', out = 'test-results/chapter'] = process.argv.slice(2);
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({
    ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
    args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
  });
  try {
    await playtestChapter(browser, base, join(out, 'complete'));
    await playtestChapter(browser, base, join(out, 'skip'), {
      skip: true,
      width: 1060,
      height: 680,
    });
  } finally {
    await browser.close();
  }
}
