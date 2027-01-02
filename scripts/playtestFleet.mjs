import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { engageDocking } from './engageDocking.mjs';

const [base = 'http://127.0.0.1:43170', output = 'test-results/fleet', suite = 'local'] =
  process.argv.slice(2);
if (!process.env.PLAYWRIGHT_MODULE || !['local', 'main', 'network', 'flight'].includes(suite))
  throw new Error('Set PLAYWRIGHT_MODULE and select local, main, network or flight.');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const viewport =
  suite === 'flight'
    ? { width: 1920, height: 1080 }
    : process.env.FLEET_SMALL_VIEWPORT === 'true'
      ? { width: 1100, height: 680 }
      : { width: 1366, height: 768 };
const dpr = suite === 'flight' ? 1.5 : 1;
const report = {
  suite,
  viewport,
  dpr,
  browser: browser.version(),
  checks: [],
  errors: [],
  seconds: 0,
};
const begun = performance.now();
await mkdir(output, { recursive: true });

const main = 'event-horizon';
const lab = 'fleet-lab';
const mainKey = 'event-horizon:main:offline-fleet:v1';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const select = (page, name, value) =>
  page.getByRole('combobox', { name, exact: true }).selectOption(value);
const observe = (page) => page.evaluate(() => window.eventHorizonLab?.status());
const expectLab = (page, predicate, arg, timeout = 45_000) =>
  page.waitForFunction(predicate, arg, { timeout });
const previewReady = (page) => page.locator('[data-preview-status=ready]').waitFor();
const image = (page, name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 90 });

async function pageIn(realm) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  page.setDefaultTimeout(30_000);
  page.on('pageerror', (error) => report.errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.push(message.text());
  });
  const url = new URL(base);
  if (dpr === 1.5) url.searchParams.set('verifyDpr', '1.5');
  await page.goto(url.href);
  await enter(page, realm);
  return page;
}

async function enter(page, id) {
  await page.locator(`[data-launch-id="${id}"]`).click();
  await page.locator(`[data-active-realm="${id}"]`).waitFor();
  await page.getByRole('region', { name: 'Realm loading' }).waitFor({ state: 'hidden' });
  if (id === lab)
    await expectLab(page, () => window.eventHorizonLab?.status().flightPhase === 'flying');
}

async function tab(page, name) {
  const section = page.getByRole('tab', { name, exact: true });
  if (!(await section.isVisible())) await page.keyboard.press('Escape');
  await section.click();
}

async function dock(page) {
  await page.bringToFront();
  await engageDocking(page);
  try {
    if (suite === 'local') {
      // The physical cockpit shows the secured berth on an in-world display.
      await expectLab(
        page,
        () => window.eventHorizonLab?.status().padStatus === 'landed',
        null,
        95_000,
      );
    } else await page.getByText(/^LANDED /).waitFor({ timeout: 95_000 });
  } catch (error) {
    report.checks.push({
      failedDock: await observe(page),
      guidance: await page.getByRole('region', { name: 'Landing guidance' }).allTextContents(),
    });
    await image(page, 'failed-dock');
    throw error;
  }
}

async function go(page, id, destroyed = false) {
  await tab(page, 'Laboratory');
  await select(page, 'Scenario', id);
  await button(page, 'Start scenario').click();
  await expectLab(
    page,
    ({ id, destroyed }) => {
      const status = window.eventHorizonLab?.status();
      return (
        status?.scenarioId === id &&
        (destroyed ? status.fleet?.hull === 0 : status.flightPhase === 'flying')
      );
    },
    { id, destroyed },
  );
}

async function result(page, matching) {
  const feedback = page.getByRole('status', { name: 'Fleet operation result' });
  await feedback.filter({ hasText: matching }).waitFor();
}

async function buyAndRefit(page, { name, color, mountUpgrade = false }) {
  await tab(page, 'Shipyard');
  await button(page, 'Dealership').click();
  await select(page, 'Compare spacecraft', 'bastion');
  await button(page, 'Hardpoints').click();
  await previewReady(page);
  await image(page, `${suite}-comparison`);
  await select(page, 'Compare spacecraft', 'mule');
  await page.getByText('Single-seat · Freighter · Industrial hauling', { exact: true }).waitFor();
  assert.equal(await page.locator('optgroup[label="Single-seat"] option[value="mule"]').count(), 1);
  await button(page, 'Purchase · 8,100 CR').click();
  await result(page, 'purchased and stored');
  await button(page, 'Hangar').click();
  await select(page, 'Owned spacecraft', { label: 'M-42 Mule · stored · solara-orbital' });
  await button(page, 'Retrieve spacecraft').click();
  await result(page, 'retrieved');
  await select(page, 'Primary', { label: color });
  await page.getByRole('textbox', { name: 'Spacecraft name' }).fill(name);
  await page.getByRole('textbox', { name: 'Registration' }).fill('NX-42');
  await button(page, 'Save appearance').click();
  await result(page, 'customization saved');
  await previewReady(page);
  await image(page, `${suite}-painted`);
  await button(page, 'Equipment').click();
  await select(page, 'Vendor equipment', 'fin-radiator');
  await button(page, 'Buy equipment').click();
  await result(page, 'Fin Radiator added to inventory');
  await select(page, 'Uninstalled inventory', { label: 'Fin Radiator · 100%' });
  await button(page, `Install on ${name}`).click();
  await result(page, 'Loadout updated');
  await image(page, `${suite}-refitted`);
  await button(page, 'Save current loadout').click();
  await result(page, 'Current loadout saved');
  await button(page, 'Apply saved loadout').click();
  await result(page, 'Saved loadout applied');
  await page.getByRole('spinbutton', { name: 'Ballast load (tonnes)' }).fill('6');
  await button(page, 'Set ballast').click();
  await result(page, '6 t of ballast loaded');
  if (mountUpgrade) {
    await select(page, 'Vendor equipment', 'repeater');
    await button(page, 'Buy equipment').click();
    await result(page, 'I6 Beam Repeater added to inventory');
    await select(page, 'Uninstalled inventory', { label: 'I6 Beam Repeater · 100%' });
    const asset = page.waitForResponse(
      (response) => response.url().includes('cinder-i6-repeater') && response.status() === 200,
    );
    await button(page, `Install on ${name}`).click();
    await result(page, 'Loadout updated');
    await asset;
  }
}

async function switchRepeatedly(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const sample = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const bytes = metrics.find(({ name }) => name === 'JSHeapUsedSize')?.value ?? 0;
    const { rendering } = await observe(page);
    return {
      heapMiB: Math.round((bytes / 1048576) * 10) / 10,
      geometries: rendering.geometries,
      textures: rendering.textures,
    };
  };
  await button(page, 'Hangar').click();
  await previewReady(page);
  const lifecycle = [];
  const frames = await flightWindow(page, 10_000, async () => {
    for (let cycle = 0; cycle < 4; cycle++) {
      for (const [name, model] of [
        ['Kestrel', 'peregrine'],
        ['Northwind', 'mule'],
      ]) {
        await select(page, 'Owned spacecraft', { label: `${name} · stored · solara-orbital` });
        await button(page, 'Retrieve spacecraft').click();
        await expectLab(
          page,
          (wanted) => window.eventHorizonLab?.status().fleet?.model === wanted,
          model,
        );
        await previewReady(page);
      }
      lifecycle.push(await sample());
    }
  });
  const first = lifecycle[0];
  const last = lifecycle.at(-1);
  assert(last.heapMiB < first.heapMiB + 48, 'Heap rose after repeated storage and retrieval');
  assert(
    last.geometries < first.geometries + 24,
    'Geometry ownership grew after repeated retrieval',
  );
  assert(last.textures < first.textures + 12, 'Texture ownership grew after repeated retrieval');
  await cdp.detach();
  return { lifecycle, frames };
}

async function connect(page, name, pool) {
  await page.bringToFront();
  await tab(page, 'Multiplayer');
  await page.getByRole('textbox', { name: 'Guest callsign' }).fill(name);
  if (pool) await page.getByRole('textbox', { name: 'Instance name' }).fill(pool);
  await button(page, 'Connect multiplayer').click();
  await page.getByText('Network: online', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await expectLab(page, () => {
    const status = window.eventHorizonLab?.status();
    return (
      status?.flightPhase === 'flying' && status.network.status === 'online' && status.network.room
    );
  });
  await page.waitForTimeout(500);
}

async function flightWindow(page, milliseconds, controls) {
  const sampling = page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const samples = [];
        let began = 0;
        let previous = 0;
        const frame = (timestamp) => {
          if (!began) began = timestamp;
          if (previous) samples.push(timestamp - previous);
          previous = timestamp;
          if (timestamp - began < duration) requestAnimationFrame(frame);
          else {
            const values = [...samples].sort((a, b) => a - b);
            const percentile = (fraction) => values[Math.ceil(values.length * fraction) - 1];
            resolve({
              fps: (1000 * samples.length) / (timestamp - began),
              frames: samples.length,
              medianMs: percentile(0.5),
              p95Ms: percentile(0.95),
              p99Ms: percentile(0.99),
              elapsedMs: timestamp - began,
            });
          }
        };
        requestAnimationFrame(frame);
      }),
    milliseconds,
  );
  try {
    await controls();
  } finally {
    for (const key of ['w', 's', 'v', 'r', 'Space', 'ArrowUp', 'ArrowDown'])
      await page.keyboard.up(key);
  }
  return sampling;
}

try {
  if (suite === 'main') {
    const page = await pageIn(main);
    await dock(page);
    await buyAndRefit(page, { name: 'Northwind', color: 'Cobalt' });
    const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), mainKey);
    const first = await read();
    assert.equal(first.credits, 3720);
    const active = first.ships.find(({ id }) => id === first.activeId);
    assert.equal(active.registration, 'NX-42');
    assert.deepEqual(
      { name: active.name, model: active.model, color: active.appearance[0] },
      { name: 'Northwind', model: 'mule', color: 4 },
    );
    await page.reload();
    await enter(page, main);
    await page.getByText(/^LANDED /).waitFor();
    assert.deepEqual((await read()).ships, first.ships);
    await image(page, 'main-restored-berth');
    report.checks.push({ offlineReload: true, model: active.model, credits: first.credits });
  } else if (suite === 'network') {
    const buyer = await pageIn(lab);
    const pool = `fleet-${Date.now().toString(36)}`;
    await connect(buyer, 'Fleet Tester', pool);
    await dock(buyer);
    const observer = await pageIn(lab);
    await connect(observer, 'Fleet Observer', pool);
    await expectLab(observer, () =>
      window.eventHorizonLab?.status().fleet.remotes.some(({ model }) => model === 'peregrine'),
    );
    await buyer.bringToFront();
    await buyAndRefit(buyer, { name: 'Remote Mule', color: 'Oxide', mountUpgrade: true });
    await expectLab(buyer, () =>
      window.eventHorizonLab?.status().fleet.equipped.includes('fin-radiator'),
    );
    await observer.bringToFront();
    const remote = (page) =>
      expectLab(page, () =>
        window.eventHorizonLab
          ?.status()
          .fleet.remotes.some(
            ({ model, appearance, registration }) =>
              model === 'mule' && appearance?.[0] === 1 && registration === 'NX-42',
          ),
      );
    await remote(observer);
    await image(observer, 'remote-mule');
    await buyer.bringToFront();
    await tab(buyer, 'Multiplayer');
    await button(buyer, 'Network diagnostics').click();
    await button(buyer, 'Simulate connection drop').click();
    await buyer.getByText('Network: online', { exact: true }).waitFor();
    await tab(buyer, 'Shipyard');
    await buyer
      .getByRole('combobox', { name: 'Owned spacecraft', exact: true })
      .locator('option', { hasText: 'Remote Mule' })
      .waitFor({ state: 'attached' });
    await observer.bringToFront();
    await remote(observer);
    assert.equal(await buyer.evaluate((key) => localStorage.getItem(key), mainKey), null);
    report.checks.push({
      multiplayer: true,
      isolated: true,
      reconnect: true,
      synced: (await observe(observer)).fleet.remotes,
    });
  } else if (suite === 'local') {
    const page = await pageIn(lab);
    await dock(page);
    await buyAndRefit(page, { name: 'Northwind', color: 'Cobalt', mountUpgrade: true });
    assert.equal((await observe(page)).fleet.credits, 239950);
    report.checks.push({ retrievalCycles: await switchRepeatedly(page) });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expectLab(page, () => window.eventHorizonLab?.status().padStatus === 'none');
    await page.keyboard.press('c');
    await page.waitForTimeout(700);
    await image(page, 'mule-undocked');
    await go(page, 'space-harrow');
    await tab(page, 'Laboratory');
    assert.equal(await button(page, 'Stage practice target').count(), 0);
    assert.equal(await button(page, 'Stage patrol').count(), 0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('b');
    await page.keyboard.down('Space');
    try {
      await page.waitForTimeout(600);
      assert.equal((await observe(page)).hostiles, 0);
      await image(page, 'harrow-fire');
    } finally {
      await page.keyboard.up('Space');
    }
    await go(page, 'shipyard-service');
    await dock(page);
    await tab(page, 'Shipyard');
    await button(page, 'Service').click();
    const repair = page.getByRole('button', { name: /^repair · [0-9,]+ CR$/i });
    const fee = Number((await repair.textContent()).match(/([0-9,]+) CR/i)[1].replaceAll(',', ''));
    assert(fee > 0);
    await repair.click();
    await result(page, 'Service completed');
    assert.equal((await observe(page)).fleet.hull, 162);
    assert.equal((await observe(page)).fleet.credits, 250000 - fee);
    await image(page, 'repaired-mule');
    report.checks.push({ repairFee: fee, restoredHull: 162 });
    for (const model of ['mule', 'peregrine']) {
      await go(page, `touchdown-${model}`);
      await page.keyboard.press('c');
      await page.keyboard.down('v');
      try {
        await expectLab(page, () => window.eventHorizonLab?.status().surface.phase === 'landed');
      } finally {
        await page.keyboard.up('v');
      }
      const landing = await observe(page);
      assert(Math.abs(landing.surface.altitude - 1.45) < 0.2);
      await page.waitForTimeout(1400);
      await image(page, `landed-${model}`);
      await page.keyboard.press('Tab');
      await expectLab(page, () => {
        const { surface } = window.eventHorizonLab?.status() ?? {};
        return surface?.phase === 'flying' && surface.altitude > 25;
      });
      report.checks.push({ model, landing: landing.surface, takeoff: true });
    }
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), mainKey), null);
    await go(page, 'shipyard-recovery', true);
    await button(page, 'Recover spacecraft').waitFor();
    await image(page, 'emergency-insurance');
    await button(page, 'Recover spacecraft').click();
    await expectLab(page, () => {
      const status = window.eventHorizonLab?.status();
      return (
        status?.flightPhase === 'flying' && status.fleet.hull === 100 && status.fleet.missiles === 2
      );
    });
    report.checks.push({
      emergencyInsurance: true,
      availableCredits: (await observe(page)).fleet.credits,
    });
    report.checks.push({ isolated: true, purchase: true, refit: true, combat: true });
  } else {
    const page = await pageIn(lab);
    report.gpu = await page.evaluate(() => {
      const gl = document.querySelector('canvas')?.getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL);
    });
    const seconds = Math.max(12, Math.min(120, Number(process.env.FLEET_SAMPLE_SECONDS) || 60));
    const models = process.env.FLEET_TEST_MODELS?.split(',') ?? [
      'peregrine',
      'mule',
      'finch',
      'wayfarer',
      'swift',
      'rampart',
      'nomad',
      'bastion',
    ];
    for (const model of models) {
      for (const setting of ['space', 'pelagos']) {
        await go(page, `${setting}-${model}`);
        if (process.env.FLEET_QUALITY) {
          await tab(page, 'Graphics');
          await select(page, 'Planetary detail', process.env.FLEET_QUALITY);
          await page.keyboard.press('Escape');
        }
        await page.waitForTimeout(1400);
        const start = await observe(page);
        assert.equal(start.fleet.model, model);
        const atmospheric = setting === 'pelagos';
        let powerSample;
        const frames = await flightWindow(page, seconds * 1000, async () => {
          const key = atmospheric ? 'v' : 'w';
          await page.keyboard.down(key);
          await page.waitForTimeout(atmospheric ? 9_000 : 3_000);
          powerSample = await observe(page);
          await page.keyboard.up(key);
          await page.keyboard.down('s');
          await page.waitForTimeout(1700);
          await page.keyboard.up('s');
          await page.keyboard.down('ArrowUp');
          await page.waitForTimeout(720);
          await page.keyboard.up('ArrowUp');
          await image(page, `${setting}-${model}`);
        });
        const end = await observe(page);
        assert(end.worldSeconds > start.worldSeconds, 'Simulation did not advance');
        assert.equal(end.fleet.model, model);
        report.checks.push({
          model,
          setting,
          quality: end.graphics,
          thrustSpeed: powerSample?.speed,
          start: start.surface,
          end: end.surface,
          frames,
          rendering: end.rendering,
        });
        await writeFile(join(output, `${suite}.json`), JSON.stringify(report, null, 2));
      }
    }
  }
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error instanceof Error ? error.message : String(error);
  const page = browser.contexts().at(-1)?.pages().at(-1);
  if (page) {
    report.lastStatus = await observe(page).catch(() => undefined);
    await image(page, `${suite}-failure`).catch(() => {});
  }
  throw error;
} finally {
  report.seconds = (performance.now() - begun) / 1000;
  await writeFile(join(output, `${suite}.json`), JSON.stringify(report, null, 2));
  await browser.close();
}
