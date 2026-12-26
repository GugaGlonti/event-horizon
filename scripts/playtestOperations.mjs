import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { engageDocking } from './engageDocking.mjs';

const [base = 'http://127.0.0.1:43921', out = 'test-results/universe', mode = 'battle'] =
  process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const high = mode === 'battle' || mode === 'stress',
  viewport = high ? { width: 1920, height: 1080 } : { width: 1366, height: 768 };
const report = {
  mode,
  viewport,
  dpr: high ? 1.5 : 1,
  browser: browser.version(),
  samples: [],
  errors: [],
};
await mkdir(out, { recursive: true });
let current;
const button = (p, name) => p.getByRole('button', { name, exact: true });
const click = (p, name) => button(p, name).click();
async function snap(p, name) {
  await p.waitForFunction(
    () => Array.from(document.images).every((image) => image.complete),
    null,
    { timeout: 4000 },
  );
  await p.screenshot({ path: join(out, `${name}.jpg`), quality: 90 });
}
const key = (p, k) => p.keyboard.press(k);
const status = (p) => p.evaluate(() => window.eventHorizonLab?.status());
async function tab(p, name = 'Operations') {
  await p.bringToFront();
  const t = p.getByRole('tab', { name, exact: true });
  if (!(await t.isVisible())) await key(p, 'Escape');
  await t.click();
}
async function page(main = false) {
  const p = await browser.newPage({ viewport, deviceScaleFactor: report.dpr });
  current = p;
  p.setDefaultTimeout(16000);
  p.on('pageerror', (err) => report.errors.push(err.message));
  p.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  await p.goto(base + (high ? '/?verifyDpr=1.5' : ''));
  const id = main ? 'event-horizon' : 'fleet-lab';
  await p.locator(`[data-realm-id="${id}"]`).click();
  await p.locator(`[data-active-realm="${id}"]`).waitFor();
  await p
    .getByRole('region', { name: 'Realm loading' })
    .waitFor({ state: 'hidden', timeout: 45000 });
  if (!main)
    await p.waitForFunction(() => window.eventHorizonLab?.status().flightPhase === 'flying');
  await p.waitForTimeout(600);
  return p;
}
async function result(p, re) {
  await p.getByRole('status', { name: 'Operations result' }).filter({ hasText: re }).waitFor();
}
async function identity(p, name, face) {
  await tab(p);
  await click(p, 'Pilot');
  await p.getByLabel('Callsign', { exact: true }).fill(name);
  await click(p, `Select ${face}`);
  await click(p, 'Save pilot');
  await result(p, /updated/i);
}
async function connect(p, name) {
  await tab(p, 'Multiplayer');
  await p.getByRole('textbox', { name: 'Guest callsign' }).fill(name);
  await click(p, 'Connect multiplayer');
  await p.getByText('Network: online', { exact: true }).waitFor();
  await p.waitForTimeout(700);
}
async function scenario(p, id) {
  await tab(p, 'Laboratory');
  await p.getByRole('combobox', { name: 'Scenario' }).selectOption(id);
  await click(p, 'Start scenario');
  await p.waitForFunction(
    (expected) =>
      window.eventHorizonLab?.status().scenarioId === expected &&
      window.eventHorizonLab.status().flightPhase === 'flying',
    id,
  );
  await p.waitForTimeout(1200);
}
async function battle(p) {
  await scenario(p, 'daybreak');
  await tab(p);
  await click(p, 'Contracts');
  await click(p, 'Accept contract');
  await result(p, /accepted/);
  await snap(p, 'contracts');
  await click(p, 'Task force');
  if (mode === 'stress') await p.getByRole('slider').press('End');
  await click(p, 'Answer fleet call');
  await key(p, 'Escape');
  await key(p, 'f');
  await p.locator('[data-engagement]').waitFor({ timeout: 5000 });
  await key(p, 'n');
  if (mode !== 'stress') await p.keyboard.down('Space');
  const sample = p.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const dt = [];
        let start, prev;
        function frame(now) {
          start ??= now;
          if (prev) dt.push(now - prev);
          prev = now;
          if (now - start < duration) requestAnimationFrame(frame);
          else {
            dt.sort((a, b) => a - b);
            resolve({
              fps: (dt.length * 1000) / (now - start),
              median: dt[Math.floor(dt.length * 0.5)],
              p95: dt[Math.floor(dt.length * 0.95)],
              p99: dt[Math.floor(dt.length * 0.99)],
            });
          }
        }
        requestAnimationFrame(frame);
      }),
    mode === 'stress' ? 60000 : 30000,
  );
  for (let i = 0; i < (mode === 'stress' ? 28 : 14); i++) {
    await p.waitForTimeout(2200);
    const obs = await status(p);
    const hud = await p
      .getByLabel('Mission radio')
      .textContent({ timeout: 800 })
      .catch(() => null);
    console.log(i, hud, obs.hostiles, obs.hull, obs.rendering.fps);
    report.samples.push({ hud, ...obs });
    if (mode !== 'stress' && [0, 2, 6, 10].includes(i)) await snap(p, `battle-${i}`);
  }
  await p.keyboard.up('Space');
  report.frametimes = await sample;
  if (mode === 'stress') {
    await snap(p, 'stress-end');
    assert.equal(Math.max(...report.samples.map((s) => s.hostiles)), 10);
    return;
  }
  await snap(p, 'outcome');
  await p.getByText(/recovery decks open/i).waitFor({ timeout: 40000 });
  await key(p, 'Tab');
  await p.waitForFunction(
    () => window.eventHorizonLab?.status().dockingPhase === 'docked',
    undefined,
    { timeout: 42000 },
  );
  await snap(p, 'recovery');
  await tab(p);
  await click(p, 'Contracts');
  await click(p, 'Claim reward');
  await result(p, /paid/);
  await snap(p, 'reward');
  await key(p, 'Escape');
  await key(p, 'Tab');
  await p.waitForFunction(() => window.eventHorizonLab?.status().dockingPhase === 'undocked');
  report.recovery = await status(p);
}
try {
  if (high) await battle(await page());
  else if (mode === 'crew') {
    const p = await page();
    await identity(p, 'Beacon', 'Miso');
    await p.getByLabel('Affiliation', { exact: true }).selectOption('survey');
    await p.getByLabel('Portrait animation').selectOption('talk');
    await p.getByLabel('Expression', { exact: true }).selectOption('stressed');
    const portraits = p.getByRole('img', { name: 'Miso', exact: true });
    await p.waitForFunction(() =>
      Array.from(document.images).some(
        (image) => image.src.endsWith('talk-stressed.webp') && image.naturalWidth === 256,
      ),
    );
    await snap(p, 'crew');
    report.samples.push(await portraits.first().getAttribute('src'));
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForFunction(() =>
      Array.from(document.images).some(
        (image) => image.src.endsWith('expressions/stressed.webp') && image.naturalWidth === 256,
      ),
    );
    report.samples.push(await portraits.first().getAttribute('src'));
  } else if (mode === 'surface') {
    const p = await page();
    await scenario(p, 'planetary-stress');
    await engageDocking(p, 'Port Helios');
    await p.waitForTimeout(4800);
    await snap(p, 'helios-approach');
    await p.getByText(/^DOCKED /).waitFor({ timeout: 95000 });
    const initial = await status(p);
    await tab(p);
    await click(p, 'Exchange');
    await p.getByText('surface exchange', { exact: true }).waitFor();
    await click(p, 'buy grain');
    await result(p, /Loaded/);
    await snap(p, 'helios-trade');
    await key(p, 'Escape');
    await p.waitForFunction(
      (initial) => window.eventHorizonLab?.status().fleet.credits === initial - 107,
      initial.fleet.credits,
    );
    report.samples.push(initial, await status(p));
  } else if (mode === 'survey') {
    const p = await page(true);
    await identity(p, 'Beacon', 'Miso');
    await click(p, 'Contracts');
    await p.getByRole('button', { name: /Chart the relay/ }).click();
    await click(p, 'Accept contract');
    await result(p, /accepted/);
    await key(p, 'Escape');
    await key(p, 'm');
    await click(p, 'Galaxy');
    await click(p, 'Select Vesper');
    await click(p, 'Engage hyperdrive');
    await p.getByRole('region', { name: 'Hyperspace lane map' }).waitFor({ timeout: 38000 });
    await snap(p, 'survey-transit');
    await p.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem('event-horizon:main:offline-fleet:v1')).career.contract
          ?.progress === 1,
      null,
      { timeout: 75000 },
    );
    await p
      .getByRole('region', { name: 'Hyperspace lane map' })
      .waitFor({ state: 'hidden', timeout: 45000 });
    await p.waitForTimeout(6000);
    await tab(p);
    await click(p, 'Contracts');
    await click(p, 'Claim reward');
    await result(p, /paid/);
    await snap(p, 'survey-paid');
    const profile = await p.evaluate(() =>
      JSON.parse(localStorage.getItem('event-horizon:main:offline-fleet:v1')),
    );
    assert.equal(profile.credits, 13400);
    report.samples.push(profile.career);
  } else if (mode === 'market' || mode === 'journey' || mode === 'freight') {
    const p = await page(true);
    await identity(p, 'Argo', 'General Voss');
    await snap(p, 'pilot');
    await key(p, 'Escape');
    await engageDocking(p);
    await p.getByText(/^DOCKED /).waitFor({ timeout: 95000 });
    await tab(p);
    await click(p, 'Exchange');
    await click(p, 'buy circuits');
    await result(p, /Loaded/);
    await snap(p, 'market');
    if (mode !== 'freight') {
      await click(p, 'sell circuits');
      await result(p, /Sold/);
      await click(p, 'Task force');
      await button(p, 'Hire 650').first().click();
      await result(p, /will join/);
      await click(p, 'intercept');
      await result(p, /acknowledged/);
      await snap(p, 'wing');
    }
    await click(p, 'Contracts');
    if (mode === 'freight') await p.getByRole('button', { name: /Cold chain/ }).click();
    await click(p, 'Accept contract');
    await result(p, /accepted/);
    const read = () =>
      p.evaluate(
        () => JSON.parse(localStorage.getItem('event-horizon:main:offline-fleet:v1')).career,
      );
    const career = await read();
    assert.equal(career.wing, mode === 'freight' ? null : 'crosswind');
    assert.equal(career.contract.job, mode === 'freight' ? 'courier' : 'defense');
    report.samples.push(career);
    if (mode !== 'market') {
      await key(p, 'Escape');
      await key(p, 'Tab');
      await p.getByText(/^DOCKED /).waitFor({ state: 'hidden' });
      await p.waitForTimeout(6500);
      await key(p, 'm');
      await click(p, 'Galaxy');
      await click(p, 'Select Vesper');
      await click(p, 'Engage hyperdrive');
      await p.getByRole('region', { name: 'Hyperspace lane map' }).waitFor({ timeout: 38000 });
      await snap(p, `${mode}-jump`);
      await p
        .getByRole('region', { name: 'Hyperspace lane map' })
        .waitFor({ state: 'hidden', timeout: 85000 });
      await p.waitForTimeout(5800);
    }
    if (mode === 'freight') {
      await tab(p);
      await click(p, 'Contracts');
      await p.getByText('Bring the parcel to a permanent port in vesper.').waitFor();
      assert.equal(await button(p, 'Claim reward').isEnabled(), false);
      await key(p, 'Escape');
      await engageDocking(p, 'Vesper Outpost');
      // The clear arrival corridor can place the pilot almost 500 km from Nacre.
      const docked = p.getByText(/^DOCKED /);
      for (let i = 0; i < 12 && !(await docked.isVisible()); i++) {
        await docked.waitFor({ timeout: 30000 }).catch((error) => {
          if (error.name !== 'TimeoutError') throw error;
        });
        if (i % 3 === 0 && !(await docked.isVisible())) await snap(p, `freight-route-${i}`);
      }
      await docked.waitFor();
      await tab(p);
      await click(p, 'Exchange');
      await click(p, 'sell circuits');
      await result(p, /Sold/);
      await snap(p, 'freight-sale');
      await click(p, 'Contracts');
      await click(p, 'Claim reward');
      await result(p, /paid/);
      await snap(p, 'freight-paid');
      const completed = await read();
      assert.equal(completed.ledger[0].balance, 12500 - 451 + 787 + 1800);
      assert.equal(completed.freightSystem, undefined);
      assert.equal(completed.history[0].result, 'paid');
      report.samples.push(completed);
    } else if (mode === 'journey') {
      await key(p, 'f');
      await p.waitForTimeout(7400);
      await tab(p);
      await click(p, 'Task force');
      await click(p, 'Answer fleet call');
      await key(p, 'Escape');
      await p.locator('[data-engagement]').waitFor();
      await key(p, 'n');
      await p.keyboard.down('Space');
      await p.waitForTimeout(5200);
      await snap(p, 'journey-fight');
      await p.getByText(/recovery decks open/i).waitFor({ timeout: 62000 });
      await p.keyboard.up('Space');
      await key(p, 'Tab');
      await p.getByText(/^DOCKED /).waitFor({ timeout: 42000 });
      await tab(p);
      await click(p, 'Contracts');
      await click(p, 'Claim reward');
      await result(p, /paid/);
      await snap(p, 'journey-paid');
      const complete = await read();
      assert.equal(complete.completed, 1);
      assert.equal(complete.wing, 'crosswind');
      assert.ok(complete.discoveries.includes('vesper'));
      report.samples.push(complete);
    }
    await p.reload();
    assert.deepEqual(await read(), report.samples.at(-1));
  } else if (mode === 'social') {
    const a = await page(true);
    await connect(a, 'Vega');
    await identity(a, 'Vega', 'General Voss');
    const b = await page(true);
    await connect(b, 'Argo');
    await identity(b, 'Argo', 'Miso');
    await click(b, 'Squadron');
    await a.bringToFront();
    current = a;
    await click(a, 'Squadron');
    await a.getByLabel('Squadron name').fill('Blue Meridian');
    await a
      .getByLabel('Tag', { exact: true })
      .fill(Date.now().toString(36).slice(-5).toUpperCase());
    await click(a, 'Create squadron');
    await button(a, 'Leave').waitFor();
    await a.getByRole('button', { name: /Argo/ }).first().click();
    await click(a, 'Invite');
    await b.bringToFront();
    current = b;
    await click(b, 'Accept');
    await a.bringToFront();
    current = a;
    await click(a, 'pilot');
    await click(a, 'Share rally & contract');
    await a.getByLabel('Channel', { exact: true }).selectOption('squad');
    await a.getByLabel('Message', { exact: true }).fill('Rendezvous at Solara.');
    await click(a, 'Send');
    await b.bringToFront();
    current = b;
    await b
      .getByRole('log')
      .getByText(/Rendezvous/)
      .waitFor();
    await snap(b, 'squadron');
    report.samples.push(await b.getByRole('log').textContent());
    await click(b, 'Contracts');
    await click(b, 'Accept contract');
    await result(b, /accepted/);
    await click(b, 'Task force');
    await click(b, 'Answer fleet call');
    await key(b, 'Escape');
    await key(b, 'f');
    await b.locator('[data-engagement]').waitFor();
    await b.waitForTimeout(500);
    await key(b, 'n');
    await b.keyboard.down('Space');
    await b.waitForTimeout(3000);
    await snap(b, 'multiplayer-battle');
    await b.getByText(/recovery decks open/i).waitFor({ timeout: 60000 });
    await b.keyboard.up('Space');
    await key(b, 'Tab');
    await b.getByText(/^DOCKED /).waitFor({ timeout: 42000 });
    await snap(b, 'multiplayer-deck');
    await tab(b);
    await click(b, 'Contracts');
    await click(b, 'Claim reward');
    await result(b, /paid/);
    await snap(b, 'multiplayer-paid');
    report.samples.push('Daybreak recovered and paid');
    await click(b, 'Exchange');
    await snap(b, 'sickbay');
    await b.getByRole('button', { name: /Take medical pod/ }).click();
    await result(b, /accepted/);
    await key(b, 'Escape');
    await key(b, 'Tab');
    await b.getByText(/^DOCKED /).waitFor({ state: 'hidden' });
    await b.waitForTimeout(7400);
    await key(b, 'f');
    await b.waitForTimeout(1200);
    await engageDocking(b);
    await b.waitForTimeout(5000);
    await snap(b, 'medevac-route');
    await b.getByText(/^DOCKED /).waitFor({ timeout: 97000 });
    await tab(b);
    await click(b, 'Contracts');
    await click(b, 'Claim reward');
    await result(b, /paid/);
    await snap(b, 'medevac-paid');
    report.samples.push('Medical evacuation paid at Solara Orbital');
  } else throw new Error('Invalid operations replay mode');
  assert.deepEqual(report.errors, []);
} catch (e) {
  console.error(e, report.errors.slice(-3));
  if (current) {
    console.error((await current.locator('body').textContent())?.slice(-900));
    await snap(current, `${mode}-failure`);
  }
  process.exitCode = 1;
} finally {
  await writeFile(join(out, `${mode}.json`), JSON.stringify(report, null, 2));
  await browser.close();
}
