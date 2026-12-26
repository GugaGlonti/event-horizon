import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { engageDocking } from './engageDocking.mjs';
import { playMainEndurance } from './mainRealmEndurance.mjs';
import { driveBoostRoute, playPlanetaryRoutes } from './playtestPlanetaryRoutes.mjs';

const [base = 'http://127.0.0.1:43170', suite = 'smoke', output = 'test-results/realms'] =
  process.argv.slice(2);
const suites = [
  'smoke',
  'focus',
  'descent',
  'terrain',
  'landscapes',
  'lighting',
  'planetary-course',
  'context-loss',
  'gameplay',
  'travel',
  'main',
  'main-landing',
  'endurance',
  'benchmark',
  'network',
  'production',
];
if (!process.env.PLAYWRIGHT_MODULE || !suites.includes(suite))
  throw new Error(`Set PLAYWRIGHT_MODULE and select one suite (${suites.join(', ')}).`);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const isBenchmark = suite === 'benchmark' || suite === 'lighting';
const options = {
  viewport: isBenchmark ? { width: 1920, height: 1080 } : { width: 1366, height: 768 },
  deviceScaleFactor: isBenchmark ? 1.5 : 1,
};
const errors = [];
const report = {
  suite,
  viewport: options.viewport,
  dpr: options.deviceScaleFactor,
  checks: [],
  errors,
  warnings: [],
};
const mainId = 'event-horizon';
const mainProfile = 'event-horizon:realm:event-horizon:profile:v1';
const labs = [
  'flight-range',
  'fleet-lab',
  'planetary-lab',
  'capital-lab',
  'docking-lab',
  'combat-arena',
  'transition-range',
  'sandbox',
];
const from = (page) => page.evaluate(() => window.eventHorizonLab?.status());
const button = (page, name) => page.getByRole('button', { name, exact: true });
const loading = (page) => page.getByRole('region', { name: 'Realm loading' });

async function openPage(settings = options) {
  const page = await browser.newPage(settings);
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
    if (message.type() === 'warning') report.warnings.push(message.text());
  });
  const url = new URL(base);
  if (isBenchmark) url.searchParams.set('verifyDpr', '1.5');
  if (suite === 'endurance' || suite === 'terrain') url.searchParams.set('renderDebug', '');
  await page.goto(url.href);
  return page;
}

async function ready(page, id, scenario) {
  await page.locator(`[data-active-realm="${id}"]`).waitFor();
  await loading(page).waitFor({ state: 'hidden', timeout: 35000 });
  if (id !== mainId) {
    await page.waitForFunction((wanted) => {
      const state = window.eventHorizonLab?.status();
      return state && (!wanted || state.scenarioId === wanted) && state.flightPhase === 'flying';
    }, scenario ?? null);
  }
}

async function enter(page, id) {
  const start = performance.now();
  await page.locator(`[data-realm-id="${id}"]`).click();
  await ready(page, id);
  report.checks.push({ id, readyMs: Math.round(performance.now() - start) });
}

async function menu(page, tab = 'Laboratory') {
  const control = page.getByRole('tab', { name: tab, exact: true });
  if (!(await control.isVisible())) await page.keyboard.press('Escape');
  await control.click();
}

async function scenario(page, id, next) {
  await menu(page);
  await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption(next);
  const start = performance.now();
  await restart(page, 'Start scenario', id, next);
  report.checks.push({ id, scenario: next, readyMs: Math.round(performance.now() - start) });
}

async function restart(page, action, id, scenarioId) {
  const previous = await page.locator('[data-active-realm]').elementHandle();
  await button(page, action).click();
  await page.waitForFunction((node) => !node.isConnected, previous);
  await previous.dispose();
  await ready(page, id, scenarioId);
}

async function leave(page) {
  const exit = button(page, 'Return to realm selection');
  if (!(await exit.isVisible())) await page.keyboard.press('Escape');
  await exit.click();
  await verifyRealmExit(page);
}

async function verifyRealmExit(page) {
  await page.getByRole('main', { name: 'Realm selection' }).waitFor();
  assert.equal(await from(page), undefined);
  assert.equal(await page.locator('canvas').count(), 0);
  for (let attempt = 0; page.workers().length && attempt < 20; attempt++) await delay(50);
  assert.equal(page.workers().length, 0);
}

async function hold(page, key, condition, argument, timeout) {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(condition, argument, { timeout });
  } finally {
    await page.keyboard.up(key);
  }
}

async function selectRimeSurvey(page) {
  await page
    .getByRole('complementary', { name: 'Planetary destinations' })
    .getByRole('button', { name: /Rime Survey/i })
    .click();
  await page.getByText('Vesper → Rime → Rime Survey', { exact: true }).waitFor();
  await page.getByText('Hyperspace → Land', { exact: true }).waitFor();
}

async function jump(page, destination) {
  await page.keyboard.press('m');
  await button(page, `Select ${destination}`).click();
  await button(page, 'GO').click();
}

try {
  const page = await openPage();
  if (suite === 'lighting') {
    const lab = 'capital-lab';
    await enter(page, lab);
    const brightness = new Map();
    const shot = async (label) => {
      const s = await from(page);
      assert.equal(s.rendering.workerFailures, 0);
      assert.equal(s.hull, 100);
      const jpeg = await page.screenshot({
        path: join(output, `${label}.jpg`),
        quality: 94,
        scale: 'css',
      });
      // Compare broad changes in the rendered image, independently of uniforms.
      // Sample a central patch of paint and the unobstructed skyline above it.
      const display = await page.evaluate(async (encoded) => {
        const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d', {
          willReadFrequently: true,
        });
        ctx.drawImage(image, 0, 0);
        const sample = (x, y, w, h) => {
          const { data } = ctx.getImageData(
            Math.round(image.width * x),
            Math.round(image.height * y),
            Math.round(image.width * w),
            Math.round(image.height * h),
          );
          let luma = 0;
          for (let i = 0; i < data.length; i += 4)
            luma += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          return Math.round((40 * luma) / data.length) / 10;
        };
        const values = {
          bodywork: sample(0.49, 0.71, 0.02, 0.025),
          skyline: sample(0.3, 0.3, 0.4, 0.3),
        };
        image.close();
        return values;
      }, jpeg.toString('base64'));
      brightness.set(label, display);
      report.checks.push({
        label,
        display,
        seconds: s.worldSeconds,
        altitude: s.surface.altitude,
        speed: s.speed,
        phase: s.padStatus,
        rendering: s.rendering,
      });
    };
    for (const id of [
      'capital-night',
      'capital-grid',
      'capital-blackout',
      'capital-twilight',
      'capital-waterfront',
      'capital-sunrise',
      'capital-orbit',
      'capital-aurora',
      'capital-moon',
    ]) {
      await scenario(page, lab, id);
      await page.waitForTimeout(4250);
      await shot(id);
      if (id === 'capital-night') {
        await page.keyboard.press('c');
        await page.waitForTimeout(950);
        assert.equal((await from(page)).camera, 'cockpit');
        await shot('capital-cockpit');
        await page.keyboard.press('c');
        await page.waitForFunction(() => window.eventHorizonLab.status().camera === 'rear');
        await page.keyboard.press('c');
        await page.waitForFunction(() => window.eventHorizonLab.status().camera === 'cinematic');
        await page.keyboard.press('c');
        await page.waitForFunction(() => window.eventHorizonLab.status().camera === 'chase');
      } else if (id === 'capital-sunrise') {
        await page.keyboard.down('w');
        await page.waitForTimeout(1040);
        await page.keyboard.up('w');
        for (const seconds of [8, 11]) {
          await page.waitForFunction(
            (t) => window.eventHorizonLab.status().worldSeconds > t,
            62700 + seconds,
          );
          assert((await from(page)).speed > 200);
          await shot(`${id}-${seconds}`);
        }
      } else if (id === 'capital-blackout') {
        for (const seconds of [10.5, 13, 30]) {
          await page.waitForFunction(
            (t) => window.eventHorizonLab.status().worldSeconds > t,
            38000 + seconds,
            { timeout: 35000 },
          );
          await shot(`${id}-${seconds}`);
        }
      } else if (id === 'capital-orbit') {
        await engageDocking(page, 'Port Helios');
        for (const level of [13000, 3800, 290, 38]) {
          await page.waitForFunction(
            (agl) => {
              const alt = window.eventHorizonLab?.status().surface.altitude;
              return alt !== null && alt < agl;
            },
            level,
            { timeout: 60000 },
          );
          await shot(`${id}-${level}`);
        }
        await page.waitForFunction(
          () => window.eventHorizonLab.status().padStatus === 'landed',
          null,
          { timeout: 45000 },
        );
        await shot(`${id}-docked`);
        await page.keyboard.press('Tab');
        await page.waitForFunction(
          () => window.eventHorizonLab.status().padStatus === 'none',
          null,
          { timeout: 25000 },
        );
        await shot(`${id}-undocked`);
        await page.setViewportSize({ width: 1120, height: 768 });
      } else if (id === 'capital-moon') {
        await hold(
          page,
          'v',
          () => window.eventHorizonLab.status().surface.phase === 'landed',
          null,
          30000,
        );
        await shot(`${id}-landed`);
      }
    }
    const outage = brightness.get('capital-blackout-13').skyline;
    assert(brightness.get('capital-blackout').skyline > outage * 1.25, 'City failed to darken');
    assert(brightness.get('capital-blackout-30').skyline > outage * 1.25, 'City failed to relight');
    assert(
      brightness.get('capital-waterfront').bodywork >
        brightness.get('capital-night').bodywork * 1.25,
      'Hull failed to respond to darkness',
    );
    await leave(page);
  } else if (suite === 'focus') {
    const fullscreen = (active) =>
      page.waitForFunction((wanted) => Boolean(document.fullscreenElement) === wanted, active);
    const toggle = page.getByRole('button', { name: /^Fullscreen/i });
    const exit = page.getByRole('button', { name: /^Exit fullscreen/i });
    const press = (key) => page.keyboard.press(key);
    await page.setViewportSize({ width: 1024, height: 640 });
    report.viewport = page.viewportSize();
    await page.getByRole('searchbox').focus();
    await press('Alt+Enter');
    assert.equal(await page.evaluate(() => document.fullscreenElement), null);
    await toggle.click();
    await fullscreen(true);
    await exit.waitFor();
    await page.screenshot({ path: join(output, 'fullscreen-launcher.png') });
    await enter(page, 'transition-range');
    for (const active of [true, false]) {
      await fullscreen(active);
      const focused = () =>
        page.evaluate(() => document.hasFocus() && document.activeElement.matches('main'));
      assert(await focused());
      await press('Shift+Tab');
      assert(await focused());
      await page.keyboard.down('Tab');
      await page.keyboard.down('Tab');
      await page.keyboard.up('Tab');
      assert(await focused());
      await press('m');
      const close = button(page, 'Close map');
      await close.focus();
      await press('Alt+Enter');
      await fullscreen(!active);
      await press('Alt+Enter');
      await fullscreen(active);
      assert(await close.evaluate((node) => node === document.activeElement));
      await press('Shift+Tab');
      assert(await page.getByRole('dialog').locator(':focus').count());
      await press('Tab');
      assert(await close.evaluate((node) => node === document.activeElement));
      await press('m');
      assert(await focused());
      await press('Escape');
      const leaveButton = button(page, 'Return to realm selection');
      await leaveButton.focus();
      await press('Shift+Tab');
      assert(
        await button(page, 'Reset flight').evaluate((node) => node === document.activeElement),
      );
      await press('Tab');
      assert(await leaveButton.evaluate((node) => node === document.activeElement));
      await page.screenshot({ path: join(output, `focus-menu-${active}.png`) });
      if (active && (await exit.isVisible())) await exit.click();
      await fullscreen(false);
      await press('Escape');
      assert(await focused());
      report.checks.push({ fullscreen: active, flightFocus: true, mapAndMenu: true });
    }
    await press('Alt+Enter');
    await fullscreen(true);
    await press('Alt+Enter');
    await fullscreen(false);
    await leave(page);
    await toggle.click();
    await fullscreen(true);
    await page.evaluate(() => document.exitFullscreen());
    await toggle.waitFor();
    report.checks.push({ shortcut: true, browserExit: true });
  } else if (suite === 'smoke') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.waitForFunction((key) => {
      localStorage.setItem(key, JSON.stringify({ systemId: 'vesper' }));
      return true;
    }, mainProfile);
    const search = page.getByRole('searchbox', { name: 'Search realms' });
    const cards = page.locator('[data-realm-id]');
    await search.fill('capital');
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute('data-realm-id'), 'capital-lab');
    await search.fill('main universe');
    await button(page, 'Resume Main Universe').waitFor();
    await search.fill('missing realm');
    assert.equal(await cards.count(), 0);
    assert(await button(page, 'Next realm').isDisabled());
    await search.fill('');
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (image) => image.decode()));
    });
    const positions = await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().top),
    );
    assert.equal(new Set(positions).size, 1);
    assert(await button(page, 'Previous realm').isDisabled());
    await search.blur();
    await page.screenshot({ path: join(output, 'launcher.png'), fullPage: true });
    await button(page, 'Next realm').click();
    await page.waitForFunction(() => {
      const second = document.querySelectorAll('[data-realm-id]')[1];
      return Math.abs(second.offsetLeft - second.parentElement.scrollLeft) < 1;
    });
    assert(await button(page, 'Previous realm').isEnabled());
    await cards.nth(1).press('End');
    assert(await cards.last().evaluate((node) => node === document.activeElement));
    await page.getByRole('button', { name: 'Next realm', disabled: true }).waitFor();
    await page.keyboard.press('Home');
    assert(await cards.first().evaluate((node) => node === document.activeElement));
    await page.getByRole('button', { name: 'Previous realm', disabled: true }).waitFor();
    await page.route(
      '**/src/app/App.tsx*',
      async (route) => {
        await delay(600);
        await route.continue().catch(() => {});
      },
      { times: 1 },
    );
    await page.locator('[data-realm-id="planetary-lab"]').click();
    await button(page, 'Cancel realm loading').click();
    await page.getByRole('main', { name: 'Realm selection' }).waitFor();
    await delay(700);
    assert.equal(await page.locator('canvas').count(), 0);
    const cycles = Math.min(20, Math.max(1, Number(process.env.REALM_CYCLES) || 2));
    for (let cycle = 0; cycle < cycles; cycle++) {
      for (const id of [mainId, ...labs]) {
        await enter(page, id);
        if (id === mainId) {
          assert.equal(await from(page), undefined);
          await menu(page, 'Flight');
          assert.equal(await page.getByRole('tab', { name: 'Laboratory' }).count(), 0);
          await page.getByText('Vesper', { exact: true }).first().waitFor();
        } else {
          const state = await from(page);
          assert.equal(state.realmId, id);
          assert(state.position.every(Number.isFinite));
          if (id === 'flight-range')
            await hold(page, 'w', () => window.eventHorizonLab?.status().speed > 90, null, 8000);
          if (id === 'sandbox') {
            await menu(page);
            await page.getByRole('spinbutton', { name: 'Asteroid count' }).fill('2');
            await restart(page, 'Start scenario', id, 'field');
            assert.equal((await from(page)).asteroidCount, 2);
          }
          report.checks.push({ cycle, state });
        }
        await leave(page);
        assert.equal(
          await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).systemId, mainProfile),
          'vesper',
        );
      }
      await cdp.send('HeapProfiler.collectGarbage');
      const { metrics } = await cdp.send('Performance.getMetrics');
      report.checks.push({
        cycle,
        mainThreadHeapBytes: metrics.find((metric) => metric.name === 'JSHeapUsedSize')?.value,
        nodesAfterExit: metrics.find((metric) => metric.name === 'Nodes')?.value,
        listenersAfterExit: metrics.find((metric) => metric.name === 'JSEventListeners')?.value,
        workersAfterExit: page.workers().length,
      });
    }
  } else if (suite === 'descent') {
    await enter(page, 'planetary-lab');
    for (let run = 0; run < 2; run++) {
      if (run === 0) await scenario(page, 'planetary-lab', 'low-orbit');
      else {
        await menu(page);
        await restart(page, 'Reset scenario', 'planetary-lab', 'low-orbit');
      }
      const initial = await from(page);
      assert(initial.surface.altitude > 21000);
      assert.equal(initial.surface.bodyId, 'pelagos');
      if (run === 0) {
        await menu(page);
        await button(page, 'Rendering diagnostics').click();
        await page.keyboard.press('Escape');
      }
      await page.keyboard.down('v');
      try {
        if (run === 0) {
          await page.waitForFunction(
            () => window.eventHorizonLab?.status().surface.altitude < 17500,
          );
          const value = page
            .getByText('Vert', { exact: true })
            .locator('..')
            .locator('dd > span')
            .first();
          const aligned = await value.evaluate((element) => {
            const range = document.createRange();
            range.setStart(element, 0);
            range.setEnd(element, 1);
            const number = range.getBoundingClientRect();
            const unit = element.querySelector('span')?.getBoundingClientRect();
            const cell = element.parentElement?.getBoundingClientRect();
            return (
              unit &&
              cell &&
              unit.top < number.bottom &&
              unit.bottom > number.top &&
              number.left >= cell.left - 1
            );
          });
          assert(aligned, 'The high-speed descent value and unit must fit together.');
          await page.screenshot({ path: join(output, 'pelagos-descent-instruments.png') });
        }
        await page.waitForFunction(
          () => window.eventHorizonLab?.status().surface.phase === 'landed',
          null,
          { timeout: 110000 },
        );
      } finally {
        await page.keyboard.up('v');
      }
      const landed = await from(page);
      assert.equal(landed.surface.zoneId, 'pelagos-survey');
      assert.equal(landed.rendering.workerFailures, 0);
      report.checks.push({ initial, landed });
      await page.screenshot({ path: join(output, `pelagos-landed-${run + 1}.png`) });
    }
    await leave(page);
  } else if (suite === 'main-landing') {
    await enter(page, mainId);
    await page.getByText('Flight active', { exact: true }).waitFor();
    await page.keyboard.press('c');
    const cue = page
      .getByRole('region', { name: 'Planetary flight instruments' })
      .locator(':scope > p')
      .filter({ has: page.locator('kbd') });
    const takeoff = page.getByRole('button', { name: /^Take off\b/i });
    const turnKeys = { left: 'ArrowLeft', right: 'ArrowRight', down: 'ArrowUp', up: 'ArrowDown' };
    const start = performance.now();
    await page.keyboard.down('v');
    try {
      await cue.waitFor({ timeout: 70000 });
      await page.screenshot({ path: join(output, 'pelagos-attitude-cue.png') });
      for (let turn = 0; turn < 24 && !(await takeoff.isVisible()); turn++) {
        await cue.or(takeoff).waitFor();
        if (await takeoff.isVisible()) break;
        const prompt = await cue.textContent();
        const direction = prompt?.match(/(left|right|down|up) (\d+)°/);
        assert(
          direction && Object.hasOwn(turnKeys, direction[1]),
          `Unknown landing cue: ${prompt}`,
        );
        const key = turnKeys[direction[1]];
        await page.keyboard.down(key);
        try {
          await delay(Math.max(80, Math.min(850, Number(direction[2]) * 12)));
        } finally {
          await page.keyboard.up(key);
        }
        await delay(360);
      }
      await takeoff.waitFor({ timeout: 20000 });
    } finally {
      await page.keyboard.up('v');
    }
    report.checks.push({ touchdownMs: Math.round(performance.now() - start) });
    await page.screenshot({ path: join(output, 'pelagos-main-touchdown.png') });
    await page.keyboard.press('Tab');
    await page.getByText('Takeoff in progress', { exact: true }).waitFor();
    await page.getByText('R / V · Raise / lower the ship', { exact: true }).waitFor();
    report.checks.push({ takeoff: true });
    await leave(page);
  } else if (suite === 'terrain') {
    await enter(page, 'planetary-lab');
    await scenario(page, 'planetary-lab', 'lunar-handoff');
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await page.waitForFunction(
      () => window.eventHorizonLab?.status().rendering.terrainPatches >= 6,
    );
    const initial = await from(page);
    await page.screenshot({ path: join(output, 'lyra-before-climb.png') });
    for (const [key, body] of [
      ['r', 'lyra'],
      ['v', 'pelagos'],
    ]) {
      await hold(
        page,
        key,
        (outgoing) => window.eventHorizonLab?.status().rendering.terrainHandoff === outgoing,
        body,
        45000,
      );
      await page.screenshot({ path: join(output, `${body}-coverage-restored.png`) });
      await page.waitForFunction(
        () => window.eventHorizonLab?.status().rendering.terrainPatches >= 6,
      );
      report.checks.push({ outgoing: body, ...(await from(page)) });
    }
    const returned = await from(page);
    assert(returned.surface.altitude < initial.surface.altitude);
    assert.equal(returned.rendering.workerFailures, 0);
    await leave(page);
  } else if (suite === 'planetary-course') {
    await playPlanetaryRoutes(page, output, report, { enter, scenario, leave, menu, from });
  } else if (suite === 'landscapes') {
    await enter(page, 'planetary-lab');
    const views = [
      'alpine-spine',
      'forest-corridor',
      'silverglass-lake',
      'silverfall',
      'pelagos-estuary',
      'tropical-shelf',
      'cairn-canyon',
      'rime-glacier',
      'pyra-caldera',
      'serein-grove',
      'pelagos-fields',
    ];
    for (const view of views) {
      await scenario(page, 'planetary-lab', view);
      await page.waitForFunction(
        () => window.eventHorizonLab?.status().rendering.terrainPatches > 30,
      );
      await delay(1100);
      const start = await from(page);
      await page.screenshot({ path: join(output, `${view}-start.png`) });
      // Start over the feature, then fly using ordinary controls so textures and LOD update.
      const samples = [];
      await page.keyboard.down('w');
      try {
        for (let frame = 1; frame <= 4; frame++) {
          await delay(700);
          if (frame === 2 && view !== 'forest-corridor') await page.keyboard.up('w');
          const sample = await from(page);
          assert.equal(sample.rendering.workerFailures, 0);
          assert(sample.rendering.terrainPatches >= 6);
          samples.push(sample);
          if (frame >= 2 && ['forest-corridor', 'silverfall', 'tropical-shelf'].includes(view))
            await page.screenshot({ path: join(output, `${view}-${frame}.png`) });
        }
      } finally {
        await page.keyboard.up('w');
      }
      assert(
        samples.some((sample) => sample.speed > 130),
        `${view} must include moving flight.`,
      );
      report.checks.push({ view, start, samples });
      await page.keyboard.down('s');
      try {
        await page.screenshot({ path: join(output, `${view}-flight.png`) });
      } finally {
        await page.keyboard.up('s');
      }
    }
    for (const view of ['thalassa-entry', 'rime-entry']) {
      await scenario(page, 'planetary-lab', view);
      const start = await from(page);
      const layers = [];
      await page.keyboard.down('v');
      try {
        for (const top of [12000, 5400, 1800]) {
          await page.waitForFunction(
            (altitude) => window.eventHorizonLab?.status().surface.altitude < altitude,
            top,
            { timeout: 50000 },
          );
          const sample = await from(page);
          assert(sample.rendering.terrainPatches >= 6);
          assert.equal(sample.rendering.workerFailures, 0);
          layers.push(sample);
          await page.screenshot({ path: join(output, `${view}-${top}.png`) });
        }
      } finally {
        await page.keyboard.up('v');
      }
      await hold(
        page,
        'r',
        () => window.eventHorizonLab?.status().surface.altitude > 2100,
        null,
        25000,
      );
      report.checks.push({ view, start, layers, returned: await from(page) });
    }
    await scenario(page, 'planetary-lab', 'forest-fast');
    const start = await from(page);
    const boost = [];
    await page.keyboard.down('w');
    try {
      await delay(4100);
      await page.keyboard.down('Shift');
      try {
        for (let frame = 0; frame < 14; frame++) {
          await delay(570);
          const sample = await from(page);
          assert.equal(sample.rendering.workerFailures, 0);
          assert(sample.rendering.terrainPatches >= 6);
          boost.push(sample);
        }
      } finally {
        await page.keyboard.up('Shift');
      }
    } finally {
      await page.keyboard.up('w');
    }
    assert(
      boost.some((sample) => sample.speed > 2750),
      'The biome traverse must reach full boost speed.',
    );
    await page.screenshot({ path: join(output, 'forest-fast-boost.png') });
    report.checks.push({ view: 'forest-fast', start, boost });
    await leave(page);
  } else if (suite === 'context-loss') {
    await enter(page, 'planetary-lab');
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(() => window.eventHorizonLab?.status().speed > 50);
      const triggered = await page.locator('canvas').evaluate((canvas) => {
        const loss = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
        if (!loss) return false;
        loss.loseContext();
        return true;
      });
      assert(triggered, 'Chromium must support test-induced context loss.');
      await page
        .getByText('The graphics context was lost. Select a realm to start a new flight.', {
          exact: true,
        })
        .waitFor();
      await verifyRealmExit(page);
      report.checks.push({ contextLost: true, workersAfterExit: page.workers().length });
      await page.screenshot({ path: join(output, 'context-loss-notice.png') });
    } finally {
      await page.keyboard.up('w');
    }
    await enter(page, 'flight-range');
    assert.equal((await from(page)).speed, 0);
    await leave(page);
  } else if (suite === 'gameplay') {
    await enter(page, 'capital-lab');
    await scenario(page, 'capital-lab', 'capital-flyover');
    const start = await from(page);
    await hold(
      page,
      'w',
      (position) => {
        const state = window.eventHorizonLab?.status();
        return state && Math.hypot(...state.position.map((value, i) => value - position[i])) > 400;
      },
      start.position,
      10000,
    );
    await page.waitForFunction(() => window.eventHorizonLab?.status().rendering.cityBlocks > 0);
    report.checks.push({ flyover: await from(page) });
    await page.screenshot({ path: join(output, 'capital-flyover.png') });
    await leave(page);
    await enter(page, 'docking-lab');
    await engageDocking(page);
    await page.waitForFunction(
      () => window.eventHorizonLab?.status().padStatus === 'landed',
      null,
      { timeout: 35000 },
    );
    report.checks.push({ docked: await from(page) });
    await leave(page);
    await enter(page, 'combat-arena');
    await menu(page);
    await button(page, 'Stage practice target').click();
    assert.equal((await from(page)).hostiles, 1);
    await page.keyboard.press('Escape');
    await hold(page, 'Space', () => window.eventHorizonLab?.status().hostiles === 0, null, 16000);
    report.checks.push({ combat: await from(page) });
    await leave(page);
  } else if (suite === 'travel') {
    await enter(page, 'transition-range');
    await scenario(page, 'transition-range', 'jump');
    await page.keyboard.press('m');
    await button(page, 'Target Pelagos').click();
    await button(page, 'Select Solara').click();
    const go = button(page, 'GO');
    assert.equal(await go.count(), 1);
    assert(await go.isDisabled());
    await page.keyboard.press('Enter');
    await button(page, 'Select Vesper').focus();
    await page.keyboard.press('Space');
    assert(await go.isEnabled());
    await page.getByText('Hyperspace → Manual flight', { exact: true }).waitFor();
    const emptySurvey = page.getByText('No planet selected', { exact: true });
    await emptySurvey.waitFor();
    await button(page, 'Preview Rime').click();
    await page.getByRole('button', { name: /^Rotate Rime/ }).waitFor();
    await page.getByText('Hyperspace → Land', { exact: true }).waitFor();
    await selectRimeSurvey(page);
    assert.equal(
      await page.getByRole('button', { name: /^(Target|Autopilot to) spaceport/ }).count(),
      0,
    );
    await button(page, 'Select Aether').click();
    await emptySurvey.waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('m');
    assert.equal(await button(page, 'Target Pelagos').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    await menu(page);
    await button(page, 'Fail next destination load').click();
    await page.keyboard.press('Escape');
    await jump(page, 'Vesper');
    await page.waitForFunction(() =>
      window.eventHorizonLab
        ?.status()
        .notice?.includes('Simulated destination preparation failure'),
    );
    assert.equal((await from(page)).systemId, 'solara');
    await scenario(page, 'transition-range', 'jump');
    for (const [name, id] of [
      ['Vesper', 'vesper'],
      ['Aether', 'aether'],
      ['Solara', 'solara'],
    ]) {
      const start = performance.now();
      await jump(page, name);
      if (id === 'vesper') {
        await page.waitForFunction(
          () => window.eventHorizonLab?.status().jumpPhase === 'HYPERSPACE',
          null,
          { timeout: 35000 },
        );
        await page.waitForTimeout(1500);
        await page.screenshot({ path: join(output, 'tunnel.jpg'), quality: 94, scale: 'css' });
      }
      await page.waitForFunction(
        (wanted) => {
          const state = window.eventHorizonLab?.status();
          return (
            state?.systemId === wanted &&
            state.flightPhase === 'flying' &&
            (state.jumpPhase === 'COOLDOWN' || state.jumpPhase === 'IDLE')
          );
        },
        id,
        { timeout: 45000 },
      );
      const { speed } = await from(page);
      assert(Math.abs(speed - 100_000) < 1, 'Expected maximum Sublight boost after arrival');
      await page.locator('meter[aria-label="Throttle"][value="1"]').waitFor({ state: 'attached' });
      await page.locator('meter[aria-label="Boost"][value="1"]').waitFor({ state: 'attached' });
      report.checks.push({
        arrival: id,
        speed,
        milliseconds: Math.round(performance.now() - start),
      });
      await page.waitForFunction(
        () => window.eventHorizonLab?.status().jumpPhase === 'IDLE',
        null,
        { timeout: 15000 },
      );
    }
    await leave(page);
  } else if (suite === 'main') {
    await enter(page, mainId);
    assert.equal(await from(page), undefined);
    await page.keyboard.press('c');
    const start = performance.now();
    await jump(page, 'Vesper');
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem(key))?.systemId === 'vesper',
      mainProfile,
      { timeout: 60000 },
    );
    report.checks.push({ arrival: 'vesper', milliseconds: Math.round(performance.now() - start) });
    await menu(page, 'Flight');
    await page.getByText('Vesper', { exact: true }).first().waitFor();
    await leave(page);
    await enter(page, 'sandbox');
    await menu(page);
    await page.getByRole('spinbutton', { name: 'Asteroid count' }).fill('2');
    await restart(page, 'Start scenario', 'sandbox', 'field');
    assert.equal((await from(page)).asteroidCount, 2);
    await leave(page);
    await enter(page, mainId);
    await menu(page, 'Flight');
    await page.getByText('Vesper', { exact: true }).first().waitFor();
    assert.equal(await from(page), undefined);
    await leave(page);
  } else if (suite === 'endurance') {
    await enter(page, mainId);
    await playMainEndurance(page, output, report);
    assert(
      report.checks.some(
        (check) => check.action?.startsWith('Jump to ') && check.outcome === 'completed',
      ),
    );
    await leave(page);
  } else if (isBenchmark) {
    const id = process.env.BENCH_REALM ?? 'planetary-lab';
    const selected = process.env.BENCH_SCENARIO ?? 'low';
    const quality = process.env.BENCH_GRAPHICS ?? 'high';
    const patrolCount = Number(process.env.BENCH_PATROL_COUNT ?? 0);
    const warmupSeconds = 12;
    assert(labs.includes(id));
    await enter(page, id);
    await scenario(page, id, selected);
    await menu(page, 'Graphics');
    await page.getByRole('combobox', { name: 'Planetary detail' }).selectOption(quality);
    await page.keyboard.press('Escape');
    await delay(warmupSeconds * 1000);
    await menu(page);
    if (patrolCount) {
      assert.equal(id, 'combat-arena', 'Patrol capture requires the Combat & Debris Arena.');
      await page.getByRole('spinbutton', { name: 'Hostile count' }).fill(String(patrolCount));
      await button(page, 'Stage patrol').click();
      assert.equal((await from(page)).hostiles, patrolCount);
    }
    const cpu =
      process.env.BENCH_CPU_PROFILE === '1' ? await page.context().newCDPSession(page) : null;
    if (cpu) {
      await cpu.send('Profiler.enable');
      await cpu.send('Profiler.start');
    }
    await button(page, 'Record 60 seconds').click();
    const flight = await page.evaluateHandle(() => {
      const samples = [];
      const started = performance.now();
      const sample = () => {
        const state = window.eventHorizonLab?.status();
        if (!state || samples.length >= 180) return;
        samples.push({
          ms: Math.round(performance.now() - started),
          system: state.systemId,
          position: state.position,
          speed: state.speed,
          altitude: state.surface.altitude,
          surfacePhase: state.surface.phase,
          padStatus: state.padStatus,
          jumpPhase: state.jumpPhase,
          hostiles: state.hostiles,
          model: state.model,
          camera: state.camera,
          traffic: state.traffic,
          scenery: state.rendering.scenery,
          hull: state.hull,
          cityBlocks: state.rendering.cityBlocks,
          queued: state.rendering.workersQueued,
        });
      };
      sample();
      return { samples, timer: setInterval(sample, 500) };
    });
    const route =
      process.env.BENCH_ROUTE === 'boost'
        ? 'boost'
        : process.env.BENCH_ROUTE === 'authored'
          ? (await from(page)).trajectory
          : null;
    const complete = () => window.eventHorizonLab?.status().rendering.benchmarkComplete;
    if (route === 'descent' || route === 'ascent')
      await hold(page, route === 'descent' ? 'v' : 'r', complete, null, 80000);
    if (route === 'forward') {
      await page.keyboard.down('w');
      await delay(350);
      await page.keyboard.up('w');
    }
    if (route === 'boost') await driveBoostRoute(page);
    if (route === 'dock') {
      const start = (await from(page)).scenarioId;
      await engageDocking(
        page,
        start === 'surface'
          ? 'Port Helios'
          : start === 'external'
            ? 'Vesper Outpost'
            : 'Solara Orbital',
      );
    }
    if (route === 'jump') await jump(page, 'Vesper');
    if (route === 'boundary') {
      for (let pass = 0; pass < 5; pass++) {
        const key = pass % 2 === 0 ? 'r' : 'v';
        await page.keyboard.down(key);
        await delay(3200);
        await page.keyboard.up(key);
      }
    }
    if (patrolCount) {
      const respawn = button(page, 'Respawn');
      for (let pass = 0; pass < 9; pass++) {
        if (await respawn.isVisible()) {
          await respawn.click();
          await ready(page, id);
          await page.keyboard.press('f');
        }
        await page.keyboard.press('n');
        const key = pass % 2 === 0 ? 'e' : 'q';
        await page.keyboard.down('Space');
        await page.keyboard.down('w');
        try {
          await delay(800);
          await page.keyboard.down(key);
          await delay(700);
          await page.keyboard.up('w');
          await page.keyboard.up(key);
          await delay(4400);
        } finally {
          await page.keyboard.up('Space');
          await page.keyboard.up('w');
          await page.keyboard.up(key);
        }
      }
    }
    await page.waitForFunction(complete, null, { timeout: 80000 });
    const flightSamples = await flight.evaluate(({ timer, samples }) => {
      clearInterval(timer);
      return samples;
    });
    await flight.dispose();
    if (cpu) {
      const { profile } = await cpu.send('Profiler.stop');
      await writeFile(join(output, `${id}-${selected}.cpuprofile`), JSON.stringify(profile));
      await cpu.detach();
    }
    if (patrolCount && (await button(page, 'Respawn').isVisible())) {
      await button(page, 'Respawn').click();
      await ready(page, id);
    }
    await menu(page);
    const downloading = page.waitForEvent('download');
    await button(page, 'Export benchmark JSON').click();
    const download = await downloading;
    const file = join(output, download.suggestedFilename());
    await download.saveAs(file);
    const data = JSON.parse(await readFile(file, 'utf8'));
    try {
      data.harnessRevision = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
        encoding: 'utf8',
      }).trim();
      data.harnessWorkingTreeDirty = Boolean(
        execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
      );
    } catch {
      data.harnessRevision = null;
      data.harnessWorkingTreeDirty = null;
    }
    const gpu = await page.evaluate(() => {
      const gl = document.querySelector('canvas')?.getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
        timingAvailable: !!gl?.getExtension('EXT_disjoint_timer_query_webgl2'),
      };
    });
    Object.assign(data, {
      renderer: gpu.renderer,
      gpuTimerAvailable: gpu.timingAvailable,
      warmupSeconds,
      route,
      patrolCount,
      flightSamples,
      final: await from(page),
      ready: report.checks,
    });
    await writeFile(file, JSON.stringify(data, null, 2));
    assert.equal(data.metrics.complete, true);
    assert.equal(data.metrics.valid, true);
    assert.equal(data.metrics.pixelRatio, options.deviceScaleFactor);
    assert.equal(data.metrics.width, options.viewport.width * options.deviceScaleFactor);
    assert.equal(data.metrics.height, options.viewport.height * options.deviceScaleFactor);
    assert(data.metrics.frames > 60);
    if (route === 'forward' && selected === 'capital-flyover') {
      assert(
        flightSamples.every((sample) => sample.surfacePhase === 'flying'),
        'The city flyover must stay airborne.',
      );
      assert(
        flightSamples.some((sample) => sample.cityBlocks > 0 && sample.speed > 50),
        'The city flyover must exercise detailed districts while moving.',
      );
    }
    report.benchmark = file;
    await leave(page);
  } else if (suite === 'network') {
    async function connect(pilot, id, name, pool) {
      await pilot.bringToFront();
      await enter(pilot, id);
      await menu(pilot, 'Multiplayer');
      await pilot.getByRole('textbox', { name: 'Guest callsign' }).fill(name);
      if (pool) await pilot.getByRole('textbox', { name: 'Instance name' }).fill(pool);
      await button(pilot, 'Connect multiplayer').click();
      await pilot.getByText('Network: online', { exact: true }).waitFor();
      if (pool) await pilot.waitForFunction(() => window.eventHorizonLab?.status().network.room);
      await pilot.keyboard.press('Escape');
    }
    const alpha = await openPage();
    const wing = await openPage();
    await connect(page, mainId, 'Main Pilot');
    await connect(alpha, 'transition-range', 'Lab Pilot', 'verification');
    await connect(wing, 'transition-range', 'Lab Wing', 'verification');
    const states = await Promise.all([from(alpha), from(wing)]);
    assert(states[0].network.room);
    assert.equal(states[0].network.room, states[1].network.room);
    await wing.getByText(/2 pilots/).waitFor();
    await leave(wing);
    await alpha.bringToFront();
    await alpha.getByText(/1 pilots/).waitFor();
    await alpha.keyboard.press('m');
    await button(alpha, 'Select Vesper').click();
    await button(alpha, 'Preview Rime').click();
    await selectRimeSurvey(alpha);
    await alpha.keyboard.press('Enter');
    await alpha.waitForFunction(
      () => {
        const state = window.eventHorizonLab?.status();
        return (
          state?.systemId === 'vesper' &&
          state.network.status === 'online' &&
          state.flightPhase === 'flying'
        );
      },
      null,
      { timeout: 50000 },
    );
    const destination = await from(alpha);
    assert(destination.network.room && destination.network.room !== states[0].network.room);
    await alpha.waitForFunction(
      () => window.eventHorizonLab?.status().padStatus === 'landed',
      null,
      { timeout: 240000 },
    );
    await alpha.getByText('Rime Survey Spaceport', { exact: true }).waitFor();
    const docked = await from(alpha);
    assert.equal(docked.network.room, destination.network.room);
    assert.equal(docked.network.status, 'online');
    await alpha.screenshot({ path: join(output, 'rime-survey-docked.png') });
    await page.bringToFront();
    await page.getByText(/1 pilots/).waitFor();
    report.checks.push({
      sharedTestRoom: states[0].network.room,
      transferredTo: destination.systemId,
      arrival: docked.padStatus,
      hull: docked.hull,
      mainPilots: 1,
    });
  } else {
    assert.equal(await page.locator('[data-realm-id]').count(), 1);
    await page.setViewportSize({ width: 1024, height: 680 });
    report.viewport = page.viewportSize();
    await enter(page, mainId);
    assert.equal(await from(page), undefined);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1024);
    await menu(page, 'Flight');
    assert.equal(await page.getByRole('tab', { name: 'Laboratory' }).count(), 0);
    await page.route(page.url(), async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'permissions-policy': 'fullscreen=()' },
      });
    });
    await page.reload();
    const blocked = button(page, 'Fullscreen unavailable');
    await blocked.waitFor();
    assert(await blocked.isDisabled());
    await page.keyboard.press('Alt+Enter');
    await page.getByText('Fullscreen is unavailable in this browser window.').waitFor();
    report.checks.push({ fullscreenDisabled: true });
    const phone = await openPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    });
    const tablet = await openPage({
      viewport: { width: 1024, height: 768 },
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    });
    for (const [device, mobile] of [
      ['phone', phone],
      ['tablet', tablet],
    ]) {
      await mobile.getByText('Mobile devices are not supported', { exact: true }).waitFor();
      assert.equal(await mobile.locator('canvas, [data-realm-id]').count(), 0);
      const flightResources = await mobile.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map(({ name }) => new URL(name).pathname)
          .filter((name) => /\/(App|SpaceScene|terrainWorker)-[^/]+\.js$|\.glb$/i.test(name)),
      );
      assert.deepEqual(flightResources, []);
      report.checks.push({ device, desktopNotice: true, flightResources });
    }
  }
  assert.deepEqual(errors, []);
  console.log(`${suite}: ${report.checks.length} recorded checks passed`);
} catch (error) {
  report.failure = String(error);
  const page = browser.contexts().at(-1)?.pages().at(-1);
  if (page) {
    report.lastStatus = await from(page).catch(() => undefined);
    await page
      .screenshot({ path: join(output, `${suite}-failure.png`), timeout: 3000 })
      .catch(() => {});
  }
  throw error;
} finally {
  await writeFile(join(output, `${suite}.json`), JSON.stringify(report, null, 2));
  await browser.close();
}
