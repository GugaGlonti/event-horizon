import assert from 'node:assert/strict';
import { engageDocking } from './engageDocking.mjs';

// Collect animation intervals separately from visual captures. The lab publishes
// HUD counters at a slower cadence. Keep their peaks for older baselines.
async function measure(page, phase, report) {
  const data = await page.evaluate(() => {
    const samples = [],
      intervals = [];
    let last;
    const start = performance.now();
    return new Promise((resolve) => {
      function frame() {
        const now = performance.now();
        if (last !== undefined) intervals.push(now - last);
        last = now;
        const s = window.eventHorizonLab.status();
        samples.push(s.rendering);
        if (now - start < 60000) {
          requestAnimationFrame(frame);
          return;
        }
        intervals.sort((a, b) => a - b);
        const canvas = document.querySelector('canvas');
        const max = (f) => Math.max(...samples.map(f));
        resolve({
          peaks:
            s.rendering.frame &&
            Object.fromEntries(
              Object.keys(s.rendering.frame).map((key) => [key, max((r) => r.frame[key])]),
            ),
          dpr: devicePixelRatio,
          w: canvas.width,
          h: canvas.height,
          graphics: s.graphics,
          frames: intervals.length,
          ms: [0.5, 0.95, 0.99].map((q) =>
            intervals[Math.ceil(q * intervals.length) - 1].toFixed(2),
          ),
          slow: intervals.filter((dt) => dt > 33.4).length,
          draws: max((r) => r.draws),
          triangles: max((r) => r.triangles),
          visualMiB: max((r) => r.visualMiB),
          slots: max((r) => r.fixtures.active),
          changes: max((r) => r.fixtures.changes),
          missing: max((r) => r.scenery.missing),
          errors: max((r) => r.workerFailures),
          shadow: max((r) => r.starShadow.draws),
          updates: max((r) => r.starShadow.updates),
          intervalUpdates: s.rendering.starShadow.updates - samples[0].starShadow.updates,
          cloudPixels: max((r) => r.cloudPixels),
          bytes: max((r) => r.starShadow.bytes),
          x: s.foot?.x,
        });
      }
      requestAnimationFrame(frame);
    });
  });
  report.checks.push({ phase, ...data });
  assert.equal(data.graphics, 'high');
  if (data.peaks) {
    assert.equal(data.peaks.failures, 0);
    assert.ok(data.peaks.visualBytes <= 32 * 1024 ** 2);
  }
  assert.equal(data.errors, 0);
  assert.ok(data.visualMiB <= 32);
}

export async function measureExposure(page, base, report, { ready, button }) {
  const orbital = process.env.EXPOSURE_SITE === 'solara';
  if (orbital) {
    await page.locator('[data-realm-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Hangar approach').click();
    await ready(page, 'character-lab', 'hangar-approach');
  } else {
    const query = new URLSearchParams({
      realm: 'assets',
      tab: 'architecture',
      category: 'Cities',
      asset: 'helios',
      scope: 'port',
      bookmark: 'Arrivals',
      light: 'Night',
      mode: 'Overview',
      verifyDpr: '1.5',
    });
    await page.goto(new URL(`?${query}`, base).href);
    await page.locator('[data-site="helios"][data-view="Arrivals"]').waitFor();
    await page.waitForFunction(() => window.eventHorizonLab?.status()?.rendering.cityBlocks > 0);
    await page.keyboard.press('i');
  }
  await page.waitForTimeout(9000);
  await measure(page, orbital ? 'approach' : 'held', report);
  if (!orbital) {
    await page.keyboard.down('w');
    try {
      await measure(page, 'walk', report);
    } finally {
      await page.keyboard.up('w');
    }
    return;
  }
  const wait = (key, value) =>
    page.waitForFunction(([k, v]) => window.eventHorizonLab.status()[k] === v, [key, value], {
      timeout: 45000,
    });
  async function visit() {
    await engageDocking(page);
    await wait('padStatus', 'landed');
    await wait('blocked', '');
    await page.keyboard.press('f');
    await wait('pilot', 'walking');
    await page.waitForTimeout(1500);
    await page.keyboard.press('f');
    await wait('pilot', 'seated');
    await page.keyboard.press('Tab');
    await wait('leases', 0);
  }
  await Promise.all([measure(page, 'visit', report), visit()]);
}
