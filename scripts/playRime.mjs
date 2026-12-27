import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { walkToRelay } from './walkToRelay.mjs';

const [base = 'http://127.0.0.1:43170', output = 'test-results/rime'] = process.argv.slice(2);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const scenes = {
  approach: ['approach', 'Blue hour'],
  day: ['approach-day', 'Day'],
  night: ['approach-night', 'Night'],
  snow: ['approach-snow', 'Snow front'],
  'pad-1': ['pad-1', 'Pad 1'],
  'pad-2': ['pad-2', 'Pad 2'],
  'walk-1': ['pad-1', 'Pad 1', true],
  'walk-2': ['pad-2', 'Pad 2', true],
  hall: ['hall', 'Arrivals', true],
  emergency: ['emergency', 'Emergency', true],
  relay: ['relay', 'Relay', true],
  cafe: ['cafe', 'Night Shift', true],
  receiver: ['receiver', 'Receiver', true],
  log: ['log', 'Watch log', true],
};
const selected = process.env.RIME_SCENES?.split(',') ?? Object.keys(scenes);
for (const name of selected) assert.ok(Object.hasOwn(scenes, name), `Unknown Rime scene: ${name}`);
const viewport = { width: 1600, height: 900 };
const settle = Number(process.env.RIME_SETTLE_MS ?? 3500);
const duration = Number(process.env.RIME_SAMPLE_MS ?? 2500);
const report = { base, viewport, settle, duration, scenes: {} };
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE || undefined,
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});

async function capture(page, name) {
  const [id, label, walk] = scenes[name];
  const errors = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
    console.error(error.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  page.setDefaultTimeout(35000);
  await page.goto(base);
  await page.locator('[data-realm-id="character-lab"]').click();
  await page.getByText('Ready', { exact: true }).waitFor();
  await page.getByRole('button', { name: `Rime Survey · ${label}`, exact: true }).click();
  await page.waitForFunction((wanted) => {
    const s = window.eventHorizonLab?.status();
    return s?.scenarioId === wanted && s.flightPhase === 'flying' && s.rendering.draws > 0;
  }, `rime-survey-${id}`);
  if (!id.startsWith('approach')) {
    await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    if (walk) {
      if (id.startsWith('pad-')) await page.keyboard.press('f');
      await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'walking');
    }
  }
  await delay(settle);
  // Sample before screenshot capture, with the regular flight overlay active.
  const metrics = await page.evaluate(async (ms) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const intervals = [];
    let last = await frame();
    const start = last;
    do {
      const now = await frame();
      intervals.push(now - last);
      last = now;
    } while (last - start < ms);
    intervals.sort((a, b) => a - b);
    const state = window.eventHorizonLab.status();
    return {
      fps: +((1000 * intervals.length) / (last - start)).toFixed(2),
      p95Ms: +intervals[Math.ceil(intervals.length * 0.95) - 1].toFixed(2),
      frames: intervals.length,
      state,
    };
  }, duration);
  const { state } = metrics;
  assert.equal(state.realmId, 'character-lab');
  assert.equal(state.systemId, 'vesper');
  assert.equal(state.rendering.workerFailures, 0);
  if (id.startsWith('approach')) {
    assert.equal(state.surface.phase, 'flying');
  } else {
    assert.equal(state.surface.phase, 'landed');
    assert.equal(state.berth, id.startsWith('pad-') ? id : 'pad-1');
    assert.equal(state.pilot, walk ? 'walking' : 'seated');
    if (walk) assert.equal(state.grounded, true);
    if (name === 'emergency') assert.equal(state.wing?.emergency, true);
  }
  assert.deepEqual(errors, []);
  await page.screenshot({
    path: join(output, `${name}.jpg`),
    quality: 96,
    style:
      process.env.RIME_HUD === '1'
        ? ''
        : 'body * { visibility: hidden !important } canvas[data-engine] { visibility: visible !important }',
  });
  const action = {
    relay: 'Talk to Juniper',
    cafe: 'Night Shift Café',
    receiver: 'Listen to the receiver',
    log: 'Read the watch log',
  }[name];
  if (action) {
    const button = page.getByRole('button', { name: `E · ${action}` });
    await button.waitFor({ timeout: 5000 });
    await page.keyboard.press('e');
    const panel = page.getByRole('dialog');
    await panel.waitFor({ timeout: 5000 });
    if (name === 'relay') {
      await panel.getByRole('button', { name: /Why keep watch/i }).click();
    }
    await delay(700);
    await page.screenshot({ path: join(output, `${name}-interaction.jpg`), quality: 94 });
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden', timeout: 5000 });
    metrics.interaction = action;
    assert.deepEqual(errors, []);
  }
  const { draws, triangles, geometries, textures } = state.rendering;
  console.log({
    name,
    fps: metrics.fps,
    p95Ms: metrics.p95Ms,
    draws,
    triangles,
    geometries,
    textures,
  });
  if (name === 'hall' && process.env.RIME_TOUR === '1') {
    metrics.walk = await walkToRelay(page, output);
    assert.deepEqual(errors, []);
  }
  report.scenes[name] = metrics;
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
}

try {
  for (const name of selected) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    try {
      await capture(page, name);
    } catch (error) {
      await page.screenshot({ path: join(output, `${name}-error.jpg`) });
      console.error(await page.evaluate(() => window.eventHorizonLab?.status()));
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
