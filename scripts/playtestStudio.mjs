import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const [base = 'http://127.0.0.1:5173', out = 'test-results/studio'] = process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});

const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.setDefaultTimeout(35000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const status = () => page.evaluate(() => window.eventHorizonLab?.status()?.direction);
const wait = async (tick) => {
  await page.waitForFunction((t) => window.eventHorizonLab?.status().direction?.tick === t, tick);
  await page.waitForTimeout(200);
};
const saved = () =>
  page.evaluate(() => sessionStorage.getItem('event-horizon:story-lab:checkpoint:v1'));
const click = (name) => page.getByRole('button', { name, exact: true }).click();
const input = (name) => page.getByLabel(name, { exact: true });
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
const pick = async (id, at) => {
  await input('Inspect clip').selectOption(id);
  await wait(at);
};
const change = async (name, value, area = page) => {
  const field = area.getByRole('spinbutton', { name, exact: true });
  await field.fill(String(value));
  await field.press('Enter');
};
try {
  // Protect an existing disposable save, including its fleet and cast, across the entire edit.
  await page.goto(new URL('/?realm=story-lab&scenario=direction', base).href);
  await page.waitForFunction(() => window.eventHorizonLab?.status()?.direction?.phase === 'ready');
  await page.goto(new URL('/?realm=story-lab&scenario=studio', base).href);
  await input('Production').waitFor();
  const original = await saved();
  assert.equal(JSON.parse(original).labCast, 'relay');
  await input('Production').selectOption('last-contact');
  await pick('keeper', 490);
  await page.getByRole('img', { name: 'Recorded waveform' }).waitFor();
  await shot('editor');
  await change('FOV', 39, page.getByRole('group', { name: 'Lens in' }));
  await change('socket X', 0.09);
  await change('Revision', 2);
  await wait(490);
  assert.equal((await status()).fov, 39);
  await click('Capture current view as static');
  await pick('message', 36);
  await click('Audition');
  await page.waitForFunction(
    () => window.eventHorizonLab.status().direction.playback === 'playing',
  );
  await pick('loop', 660);
  assert.equal((await status()).playback, null);
  await change('Length', 350);
  await change('Start tick', 671);
  await wait(671);
  await pick('eject', 1231);
  await change('Y', 1.18, page.getByRole('group', { name: 'Velocity m/s' }));
  await input('Scene tick').press('ArrowRight');
  await wait(1232);
  await click('Next tick');
  await wait(1233);
  const before = await status();
  const download = page.waitForEvent('download');
  await click('Export JSON');
  const dest = join(out, 'last-contact.json');
  await (await download).saveAs(dest);
  const data = JSON.parse(await readFile(dest, 'utf8'));
  assert.equal(data.revision, 2);
  assert.equal(data.blocking.socket, 0.09);
  assert.equal(data.shots[1].anchor, 'mark');
  assert.equal(data.cues.find((c) => c.id === 'loop').duration, 350);
  assert.equal(data.cues.find((c) => c.id === 'loop').at, 671);
  assert.equal(data.cues.find((c) => c.id === 'eject').velocity[1], 1.18);
  await input('Production').selectOption('dead-air');
  await input('Scene file').setInputFiles(dest);
  await page.getByText('Validated · last-contact', { exact: true }).waitFor();
  await pick('eject', 1231);
  await click('Next tick');
  await click('Next tick');
  await wait(1233);
  const after = await status();
  assert.deepEqual(after.preview, before.preview);
  assert.equal(before.fov, after.fov);
  const report = page.waitForEvent('download');
  await click('Shot report');
  const reportPath = join(out, 'performance.json');
  await (await report).saveAs(reportPath);
  const metrics = JSON.parse(await readFile(reportPath, 'utf8'));
  assert.ok(metrics.shots['capsule/full/motion'].calls > 0);
  await input('Scene file').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...data, station: 'other' })),
  });
  await page.getByText('Unbound scene').waitFor();
  assert.equal((await status()).tick, 1233);
  await click('Half res');
  await click('Still');
  await click('Loop shot');
  await click('Play');
  await page.waitForFunction(() => window.eventHorizonLab.status().direction.tick > 1350);
  await page.waitForFunction(() => window.eventHorizonLab.status().direction.tick < 1300);
  await click('Pause');
  assert.ok((await status()).reduced);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Return to realm selection' }).waitFor();
  await page.keyboard.press('Escape');
  await click('Handoff');
  await page.waitForFunction(() => window.eventHorizonLab.status().direction.fov === 51);
  await click('Back to edit');
  await page.setViewportSize({ width: 1060, height: 660 });
  await pick('keeper', 490);
  await input('Reference image').setInputFiles('docs/verification/milestone-14/signal.png');
  await page.getByRole('img', { name: 'Local reference board' }).waitFor();
  await shot('compare');
  assert.equal(await saved(), original);
  assert.deepEqual(errors, []);
  console.log('Round trip, prompt-free seek, audio, loop, handoff and isolation passed');
} catch (e) {
  console.log(
    await status(),
    errors.slice(0, 3),
    (await page.locator('body').textContent()).slice(0, 380),
  );
  await shot('error');
  throw e;
} finally {
  await browser.close();
}
