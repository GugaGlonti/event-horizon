import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import pip from '../src/engine/characters/dialogue/pip.json' with { type: 'json' };
import { compareNetworkLighting } from './compareNetworkLighting.mjs';
import { engageDocking } from './engageDocking.mjs';
import { playMainEndurance } from './mainRealmEndurance.mjs';
import { measureExposure } from './measureExposure.mjs';
import { playArsenal, playEnergy, playInventory } from './playArsenal.mjs';
import { playArtificialLighting } from './playArtificialLighting.mjs';
import { playDynamicShadows } from './playDynamicShadows.mjs';
import { playExcursions } from './playExcursions.mjs';
import { playExposure } from './playExposure.mjs';
import { playGalaxyLighting } from './playGalaxyLighting.mjs';
import { playGroundAim } from './playGroundAim.mjs';
import { playGroundCombat } from './playGroundCombat.mjs';
import { playGroundPve } from './playGroundPve.mjs';
import { playIndirectLighting } from './playIndirectLighting.mjs';
import { playLauncher } from './playLauncher.mjs';
import { playThrowables } from './playThrowables.mjs';
import { driveBoostRoute, playPlanetaryRoutes } from './playtestPlanetaryRoutes.mjs';
import { beginCpuSamples, collectProfile } from './renderReport.mjs';

const sharedReply = pip.replies.find((reply) => reply.id === pip.hangar.replies[0]);
assert(sharedReply && pip.radio.replies.includes(sharedReply.id));
const [base = 'http://127.0.0.1:43170', suite = 'smoke', output = 'test-results/realms'] =
  process.argv.slice(2);
const suites = [
  'ground-aim',
  'arsenal',
  'ground-pve',
  'throwables',
  'energy',
  'inventory',
  'ground-combat',
  'controls',
  'arena',
  'continuous',
  'autopilot',
  'panels',
  'links',
  'destinations',
  'launcher',
  'smoke',
  'characters',
  'residents',
  'radio',
  'excursions',
  'minimap',
  'wings',
  'chamber',
  'pilot-lifetime',
  'lighting-lifetime',
  'crew-profile',
  'solo-walk',
  'hangar',
  'focus',
  'descent',
  'terrain',
  'landscapes',
  'lighting',
  'galaxy-lighting',
  'exposure-benchmark',
  'atmosphere-exposure',
  'indirect-lighting',
  'artificial-lighting',
  'dynamic-shadows',
  'planetary-course',
  'context-loss',
  'gameplay',
  'travel',
  'main',
  'main-landing',
  'main-flight',
  'field-walk',
  'endurance',
  'benchmark',
  'network',
  'lighting-network',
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
const speechMode = process.env.SPEECH_MODE;
if (speechMode && !['playing', 'muted', 'missing'].includes(speechMode))
  throw new Error('Use SPEECH_MODE=playing, muted or missing.');
async function prepareSpeech(page) {
  if (speechMode === 'missing') {
    await page.route('**/assets/voices/manifest.json', (route) =>
      route.fulfill({ json: { version: 1, clips: [] } }),
    );
  }
  if (speechMode === 'muted') {
    await menu(page, 'Audio');
    const toggle = button(page, 'NPC voices on');
    if (await toggle.isVisible()) await toggle.click();
    await button(page, 'NPC voices off').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.eventHorizonLab.status().flightPhase === 'flying');
  }
}
async function checkSpeech(panel, line) {
  if (!speechMode) return;
  const state =
    speechMode === 'playing' && !['socket.hangar', 'socket.service', 'socket.radio'].includes(line)
      ? 'playing'
      : 'captions';
  await panel
    .locator(`[data-speech-line="${line}"][data-playback="${state}"]`)
    .waitFor({ timeout: 5000 });
  report.checks.push({ line, speechMode, state });
}
const profileHangar = suite === 'hangar' && process.env.HANGAR_PROFILE === '1';
const profileExcursions = suite === 'excursions' && process.env.EXCURSION_PROFILE === '1';
const isBenchmark =
  suite === 'crew-profile' ||
  profileExcursions ||
  suite === 'benchmark' ||
  suite === 'exposure-benchmark' ||
  suite === 'lighting' ||
  profileHangar;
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
  'ground-combat',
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
  if (process.env.RENDER_PROFILE && (suite === 'benchmark' || suite === 'exposure-benchmark')) {
    assert.ok(['cpu', 'frame', 'passes'].includes(process.env.RENDER_PROFILE));
    url.searchParams.set('renderProfile', process.env.RENDER_PROFILE);
  }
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
  await page.locator(`[data-launch-id="${id}"]`).click();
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
  assert.deepEqual(
    page.workers().map((worker) => worker.url()),
    [],
  );
}

async function hold(page, key, condition, argument, timeout) {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(condition, argument, { timeout });
  } finally {
    await page.keyboard.up(key);
  }
}

// Keep only constructor counts. Heap snapshots are expensive, so take them
// outside the frame benchmark in a disposable browser context.
async function retainedCrew(client) {
  const chunks = [];
  const append = ({ chunk }) => chunks.push(chunk);
  client.on('HeapProfiler.addHeapSnapshotChunk', append);
  try {
    await client.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  } finally {
    client.off('HeapProfiler.addHeapSnapshotChunk', append);
  }
  const { snapshot, nodes, strings } = JSON.parse(chunks.join(''));
  const { node_fields: fields, node_types: types } = snapshot.meta;
  const type = fields.indexOf('type');
  const name = fields.indexOf('name');
  const counts = {
    SkinnedMesh: 0,
    Skeleton: 0,
    AnimationMixer: 0,
    WebGLRenderer: 0,
    FixtureBank: 0,
    FixtureField: 0,
    ViewCulling: 0,
    ViewBounds: 0,
    PlanetCover: 0,
    StarShadowPass: 0,
    LocalAtmosphere: 0,
    WebGLRenderTarget: 0,
  };
  for (let i = 0; i < nodes.length; i += fields.length) {
    if (types[type][nodes[i + type]] !== 'object') continue;
    const label = strings[nodes[i + name]];
    if (Object.hasOwn(counts, label)) counts[label]++;
  }
  return counts;
}

async function exportVisit(page, name) {
  await page.waitForFunction(
    () => window.eventHorizonLab.status().rendering.benchmarkComplete,
    null,
    { timeout: 75000 },
  );
  await menu(page);
  const file = join(output, name);
  const download = page.waitForEvent('download');
  await button(page, 'Export benchmark JSON').click();
  await (await download).saveAs(file);
  const { metrics } = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(metrics.valid, true);
  assert.equal(metrics.pixelRatio, 1.5);
  report.checks.push({ metrics });
}

async function returnFromCockpit(page) {
  for (const mode of ['rear view', 'cinematic', 'chase']) {
    await page.keyboard.press('c');
    await button(page, `Switch camera (${mode})`).waitFor();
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
  await button(page, 'Galaxy').click();
  await button(page, `Select ${destination}`).click();
  await button(page, 'GO').click();
}

try {
  const page = await openPage();
  if (suite === 'ground-pve') {
    await playGroundPve(page, { enter, scenario, from, leave, report, output, menu, restart });
  } else if (suite === 'throwables') {
    await playThrowables(page, { enter, scenario, menu, restart, from, leave, report, output });
  } else if (suite === 'energy') {
    await playEnergy(page, { enter, scenario, menu, restart, from, leave, report, output });
  } else if (suite === 'inventory') {
    await playInventory(page, { enter, scenario, from, hold, leave, report, output });
  } else if (suite === 'arsenal') {
    await playArsenal(page, { enter, scenario, from, hold, leave, report, output });
  } else if (suite === 'ground-aim') {
    await playGroundAim(page, { enter, from, hold, menu, leave, report, output });
  } else if (suite === 'ground-combat') {
    await playGroundCombat(page, { enter, from, hold, menu, restart, leave, report, output });
  } else if (suite === 'launcher') {
    await playLauncher(page, { base, button, leave, menu, ready, report, output });
  } else if (suite === 'destinations') {
    const picker = page.getByRole('main', { name: 'Realm selection' });
    const archive = page.getByRole('main', { name: 'Performance' });
    const library = page.getByRole('tablist', { name: 'Asset Library' });
    const flight = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/src/app/App.tsx') flight.push(request.url());
    });
    const sockets = [];
    page.on('websocket', (socket) => {
      const url = new URL(socket.url());
      // Vite reconnects its own development socket on every full navigation.
      if (url.host === new URL(base).host && url.pathname === '/' && url.searchParams.has('token'))
        return;
      sockets.push(url.pathname);
    });
    // Hold the real module until a newer selection is mounted, then wait for its
    // evaluation in the same document. No assumption about download speed.
    const modulePath = '**/src/features/assets/AssetsRealm.tsx*';
    const release = Promise.withResolvers();
    await page.route(
      modulePath,
      async (route) => {
        await release.promise;
        await route.continue();
      },
      { times: 1 },
    );
    const [pending] = await Promise.all([
      page.waitForRequest(modulePath),
      button(page, 'Enter Asset Library').click(),
    ]);
    await loading(page).waitFor();
    await button(page, 'Cancel realm loading').click();
    await button(page, 'Enter Performance').click();
    await archive.waitFor();
    release.resolve();
    await page.evaluate(async (url) => {
      await import(url);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, pending.url());
    assert(await archive.isVisible());
    assert.equal(await library.count(), 0);
    await archive.getByText('Read only', { exact: true }).waitFor();
    const storage = () =>
      page.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]);
    const before = await storage();
    for (const name of ['Frame analysis', 'History', 'Screenshots', 'Overview'])
      await button(page, name).click();
    await archive
      .getByRole('combobox', { name: 'Report', exact: true })
      .selectOption('13.11.2-review');
    await button(page, '3D trajectories').click();
    const sample = archive.getByLabel('Trajectory sample', { exact: true });
    const unavailable = archive.locator('[data-trajectory-state="unavailable"]');
    await sample.or(unavailable).waitFor();
    const recorded = await sample.isVisible();
    if (recorded) {
      await sample.press('Home');
      await page.waitForURL((url) => url.searchParams.get('perfSample') === '1');
      await page.reload();
      await sample.waitFor();
      assert.equal(await sample.inputValue(), '1');
      assert.equal(
        await page.evaluate(() => {
          const archive = window.eventHorizonPerformance;
          const copy = archive.trajectory();
          copy.samples.length = 0;
          return Object.isFrozen(archive) && archive.trajectory().samples.length > 0;
        }),
        true,
      );
    }
    await button(page, 'Overview').click();
    assert.equal(new URL(page.url()).searchParams.has('trajectory'), false);
    assert.equal(await page.evaluate(() => !!window.eventHorizonPerformance), false);
    assert.deepEqual(await storage(), before);
    report.checks.push({ archive: 'read only', recorded, storage: 'unchanged' });
    await page.keyboard.press('Escape');
    await picker.waitFor();
    await button(page, 'Enter Asset Library').click();
    await library.waitFor();
    await page.getByRole('tabpanel', { name: 'All Assets' }).waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
    await button(page, 'Exit library').click();
    await picker.waitFor();
    await page.goBack();
    await library.waitFor();
    await page.goForward();
    await picker.waitFor();
    report.checks.push({ lateImportIgnored: true, retry: true, history: true });

    for (const [realm, tool] of [
      ['assets', library],
      ['performance', archive],
    ]) {
      await page.goto(new URL(`?realm=${realm}&scenario=studio&online=1`, base).href);
      await tool.waitFor();
      assert.equal(await from(page), undefined);
    }
    await page.goto(new URL('?realm=character-lab', base).href);
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.deepEqual(flight, []);
    assert.deepEqual(sockets, []);
    report.checks.push({ toolFlightImports: flight.length, toolSockets: sockets.length });

    await button(page, 'Test controls').click();
    await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('landed-p8');
    await ready(page, 'character-lab', 'landed-p8');
    assert.equal(await page.evaluate(() => history.state?.parkedScenario), 'landed-p8');
    await page.reload();
    await ready(page, 'character-lab', 'landed-p8');
    await button(page, 'Test controls').click();
    await button(page, 'Back to stage').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'characters');
    assert.equal(await from(page), undefined);
    await leave(page);
    report.checks.push({ visit: 'landed-p8', refresh: true, stage: true });

    await page.goto(new URL('?realm=character-lab&scenario=bad-start&renderDebug', base).href);
    await page
      .getByRole('alert')
      .filter({ hasText: 'The selected scenario is unavailable.' })
      .waitFor();
    await page.waitForURL((url) => !url.searchParams.has('realm'));
    assert(new URL(page.url()).searchParams.has('renderDebug'));
    assert.equal(await from(page), undefined);
    await button(page, 'Chapter I').click();
    await page.locator('[data-chapter="credits"]').waitFor();
    const chapterSaves = () =>
      page.evaluate(() => {
        const main = 'event-horizon:offline:mission-01:v1';
        const trial = 'event-horizon:story-lab:mission-01:v1';
        return {
          main: JSON.parse(localStorage.getItem(main)),
          trial: JSON.parse(sessionStorage.getItem(trial)),
          misplaced: sessionStorage.getItem(main) ?? localStorage.getItem(trial),
        };
      });
    await button(page, 'Start chapter').click();
    await page.keyboard.press('Enter');
    await page.locator('[data-chapter="clearing"]').waitFor();
    await page.keyboard.press('Enter');
    await page.locator('[data-chapter="pin"]').waitFor();
    const saved = await chapterSaves();
    assert.equal(saved.main?.checkpoint, 'pin');
    assert.equal(saved.trial, null);
    await page.goto(new URL('?realm=story-lab&scenario=mission-01-climb', base).href);
    await button(page, 'Play · Rear cannons').click();
    await page.keyboard.press('Enter');
    await page.locator('[data-chapter="aft"]').waitFor();
    await page.goto(new URL('?realm=story-lab&scenario=mission-01-aft', base).href);
    await page.locator('[data-chapter="aft"]').waitFor();
    const after = await chapterSaves();
    assert.deepEqual(after.main, saved.main);
    assert.equal(after.trial?.checkpoint, 'aft');
    assert.equal(after.misplaced, null);
    report.checks.push({
      malformedScenario: true,
      chapter: ['credits', 'aft'],
      mainCheckpoint: saved.main.checkpoint,
      trialCheckpoint: after.trial.checkpoint,
    });
  } else if (suite === 'links') {
    const params = () => new URL(page.url()).searchParams;
    const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
    const kit = page.locator('[aria-label="Construction kit"] button[value="04"]');
    await page.locator('[data-launch-id="structure-lab"]').click();
    await tab('Architecture');
    await kit.click();
    await page.locator('[aria-label="Parts catalogue"] img').first().waitFor();
    assert.equal(params().get('asset'), '04');
    const link = page.url();
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    assert(box);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const centre = () =>
      page.screenshot({ clip: { x: x - 110, y: y - 110, width: 220, height: 220 } });
    const original = await centre();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 92, y + 50, { steps: 9 });
    await page.mouse.up();
    await page.mouse.wheel(0, -180);
    await delay(350);
    const moved = await centre();
    assert(!original.equals(moved));
    assert.equal(page.url(), link);
    await page.reload();
    await page.locator('[aria-label="Parts catalogue"] img').first().waitFor();
    assert.equal(await kit.getAttribute('aria-pressed'), 'true');
    assert(moved.equals(await centre()), 'Static kit camera should survive reload');
    await button(page, 'Search Assets').click();
    const results = page.locator('dialog button[data-placements]');
    await results.nth(1).click();
    const usage = params().get('usage');
    assert(usage);
    await page.reload();
    await results.first().waitFor();
    assert.equal(params().get('usage'), usage);
    await button(page, 'Close · Esc').click();
    assert(!params().has('usage'));
    await tab('3D Models');
    const model = page.locator(
      '[aria-label="Production catalogue"] button[value="aster-wayfarer"]',
    );
    await model.click();
    await page.reload();
    assert.equal(await model.getAttribute('aria-pressed'), 'true');
    await tab('Characters & Interiors');
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Profile').click();
    await page.getByRole('combobox', { name: 'Animation', exact: true }).selectOption('Walk');
    await page.reload();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(await button(page, 'Profile').getAttribute('aria-pressed'), 'true');
    assert.equal(
      await page.getByRole('combobox', { name: 'Animation', exact: true }).inputValue(),
      'Walk',
    );
    await page.goBack();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(params().get('clip'), 'Idle');
    await page.goForward();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(params().get('clip'), 'Walk');
    await leave(page);
    assert(!params().has('realm'));
    report.checks.push({ assets: true, camera: true, history: true });
    await page.setViewportSize({ width: 980, height: 600 });
    for (const id of labs) {
      await enter(page, id);
      const scenario = (await from(page)).scenarioId;
      assert.equal(params().get('realm'), id);
      assert.equal(params().get('scenario'), scenario);
      await page.reload();
      await ready(page, id, scenario);
      await leave(page);
    }
    await page.goto(new URL('?realm=sandbox&scenario=field&asteroids=2&time=0', base).href);
    await ready(page, 'sandbox', 'field');
    assert.equal((await from(page)).asteroidCount, 2);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), mainProfile), null);
    await leave(page);
    await page.goto(new URL('?realm=sandbox&scenario=missing', base).href);
    await page.getByRole('alert').waitFor();
    assert(!params().has('realm'));
    await enter(page, mainId);
    assert(!params().has('realm'));
    await page.reload();
    await page.getByRole('main', { name: 'Realm selection' }).waitFor();
    report.checks.push({ setup: true, fallback: true, main: true });
  } else if (suite === 'panels') {
    const panel = page.getByRole('complementary', { name: 'Test realm controls' });
    const picker = panel.getByRole('combobox', { name: 'Scenario', exact: true });
    const reset = button(panel, 'Reset scenario');
    const open = async () => {
      await button(page, 'Test controls').click();
      await picker.waitFor();
      assert(await reset.isEnabled());
      assert.equal(await panel.getByText('Esc → Laboratory').count(), 0);
      assert((await panel.locator('kbd').count()) >= 2);
    };
    const shot = async (id) => {
      assert(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth));
      await page.screenshot({ path: join(output, `${id}.jpg`) });
    };
    for (const id of labs) {
      await enter(page, id);
      await open();
      assert.equal(await picker.inputValue(), (await from(page)).scenarioId);
      assert.equal(await button(panel, 'Start patrol').count(), 0);
      assert.equal(await panel.getByText('Rendering diagnostics').count(), 0);
      if (id === 'sandbox') {
        const rocks = panel.getByRole('spinbutton', { name: 'Asteroid count' });
        await rocks.fill('1.5');
        assert(await button(panel, 'Start scenario').isDisabled());
        await rocks.fill('2');
        await restart(page, 'Start scenario', id, 'field');
        assert.equal((await from(page)).asteroidCount, 2);
        await open();
        await picker.selectOption('pelagos');
        await restart(page, 'Reset scenario', id, 'field');
        assert.equal((await from(page)).asteroidCount, 2);
        await open();
      } else if (id === 'planetary-lab') {
        await picker.selectOption('low-orbit');
        await panel.getByLabel('Altitude (m)').fill('25000');
        const heading = panel.getByLabel('Heading (°)');
        await heading.fill('181');
        assert(await button(panel, 'Start scenario').isDisabled());
        await heading.fill('-25');
        await panel.getByLabel('World time (s)').fill('2400');
        await restart(page, 'Start scenario', id, 'low-orbit');
        await open();
        assert.equal(await heading.inputValue(), '-25');
        const status = await from(page);
        assert(status.surface.altitude > 24000 && status.worldSeconds >= 2400);
      } else if (id === 'flight-range') {
        await picker.selectOption('inspection');
        await restart(page, 'Start scenario', id, 'inspection');
        await open();
        await button(panel, 'Inspect hull').click();
        await button(panel, 'Restore flight camera').click();
      } else if (id === 'combat-arena') {
        await picker.selectOption('arena');
        await restart(page, 'Start scenario', id, 'arena');
        await open();
        await panel.getByLabel('Hostile count').fill('3');
        await button(panel, 'Start patrol').click();
        await page.waitForFunction(() => window.eventHorizonLab.status().hostiles === 3);
        await restart(page, 'Reset scenario', id, 'arena');
        assert.equal((await from(page)).hostiles, 0);
        await open();
      } else {
        const next = await picker.locator('option').nth(1).getAttribute('value');
        await picker.selectOption(next);
        await restart(page, 'Start scenario', id, next);
        await open();
      }
      await shot(id);
      await menu(page);
      await button(page, 'Rendering diagnostics').waitFor();
      assert.equal(await picker.count(), 0);
      await leave(page);
    }
    for (const [id, mode] of [
      ['production', 'Materials'],
      ['structure-lab', 'Noclip'],
    ]) {
      await page.locator('[data-launch-id="structure-lab"]').click();
      await page
        .getByRole('tab', { name: id === 'production' ? '3D Models' : 'Architecture' })
        .click();
      await open();
      await picker.selectOption(mode);
      await panel.getByLabel('Lighting').selectOption({ index: 1 });
      const canvas = await page.locator('canvas').first().elementHandle();
      await reset.click();
      await page.waitForFunction((node) => !node.isConnected, canvas);
      await canvas.dispose();
      await page.locator('canvas').first().waitFor();
      assert.equal(await picker.inputValue(), mode);
      await shot(id);
      await button(page, 'Exit library').click();
      await verifyRealmExit(page);
      report.checks.push({ id, mode });
    }
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await open();
    await panel.getByRole('combobox', { name: 'View', exact: true }).selectOption('Profile');
    await reset.click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await shot('stage');
    for (const course of ['survey-course', 'rotating-deck', 'sealed-chamber']) {
      await picker.selectOption(course);
      await page.locator('[data-walk]').waitFor();
      await open();
      await button(panel, 'Pause course').click();
      await button(panel, 'Resume course').waitFor();
      await reset.click();
      await page.locator('[data-walk]').waitFor();
      assert.equal(await picker.inputValue(), course);
      await shot(course);
    }
    await picker.selectOption('landed-p8');
    await ready(page, 'character-lab', 'landed-p8');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    await open();
    await button(panel, 'Lower boarding gate').click();
    await page.waitForFunction(() => window.eventHorizonLab.status().gate);
    await button(panel, 'Raise boarding gate').click();
    await page.waitForFunction(() => !window.eventHorizonLab.status().gate);
    await button(panel, 'Back to stage').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await leave(page);
    report.checks.push({ id: 'character-lab', stage: true, courses: 3, gate: true });
  } else if (suite === 'autopilot') {
    const range = 'flight-range';
    await enter(page, range);
    await scenario(page, range, 'solara');
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => window.eventHorizonLab.status().speed > 120);
    await page.keyboard.press('s');
    await page.keyboard.press('s');
    await page.waitForFunction(() => {
      const state = window.eventHorizonLab.status();
      return state.autopilotStage === 'Position hold' && state.speed < 20;
    });
    await page.keyboard.press('w');
    await page.waitForFunction(() => window.eventHorizonLab.status().speed > 60);
    await page.keyboard.press('q');
    await page.waitForFunction(() => window.eventHorizonLab.status().autopilotStage === null);
    const handoff = (await from(page)).speed;
    await delay(500);
    assert(Math.abs((await from(page)).speed - handoff) < 5);
    report.checks.push({ hold: true, resume: true, handoff });

    await page.setViewportSize({ width: 1024, height: 650 });
    await menu(page);
    const picker = page.getByRole('combobox', { name: 'Ship · factory fit' });
    await picker.selectOption('swift');
    await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('braking');
    await restart(page, 'Start scenario', range, 'braking');
    const fast = await from(page);
    assert.equal(fast.model, 'swift');
    assert(Math.abs(fast.speed - fast.maximumSpeed) < 0.01);
    await page.screenshot({ path: join(output, 'fitted-drive.jpg') });
    await menu(page);
    await picker.selectOption('mule');
    await page
      .getByRole('combobox', { name: 'Scenario', exact: true })
      .selectOption('solara-landing');
    await restart(page, 'Start scenario', range, 'solara-landing');
    const slow = await from(page);
    assert.equal(slow.model, 'mule');
    assert(slow.maximumSpeed < fast.maximumSpeed);
    await page.keyboard.press('m');
    await button(page, 'GO').click();
    await page.waitForFunction(() => window.eventHorizonLab.status().autopilotStage === 'Landing');
    await page.screenshot({ path: join(output, 'auto-descent.jpg') });
    await page.waitForFunction(
      () => window.eventHorizonLab.status().surface.phase === 'landed',
      null,
      { timeout: 35000 },
    );
    const landed = await from(page);
    assert.equal(landed.surface.zoneId, 'pelagos-survey');
    assert.equal(landed.hull, slow.hull);
    report.checks.push({
      swift: fast.maximumSpeed,
      mule: slow.maximumSpeed,
      landed: landed.surface.zoneId,
    });
    await scenario(page, range, 'course');
    assert((await from(page)).maximumSpeed > 0);
    await leave(page);
  } else if (suite === 'continuous') {
    const range = 'flight-range';
    const mode = button(page, 'Switch Sublight or Combat mode');
    const toggle = button(page, 'Test controls');
    await enter(page, range);
    assert.equal((await from(page)).scenarioId, 'continuous');
    assert.equal(await mode.count(), 0);
    await page.keyboard.press('g');
    await page.keyboard.press('w');
    await page.keyboard.press('w');
    await delay(400);
    assert((await from(page)).speed < 10);
    await hold(page, 'w', () => window.eventHorizonLab.status().speed > 80, null, 10000);
    await delay(200);
    const cruise = (await from(page)).speed;
    await delay(400);
    assert.equal((await from(page)).speed, cruise);
    await page.keyboard.press('s');
    await page.keyboard.press('s');
    await page.waitForFunction(() => window.eventHorizonLab.status().speed === 0);
    await hold(page, 's', () => window.eventHorizonLab.status().speed > 10, null, 6000);
    await page.getByText('Reverse', { exact: true }).waitFor();
    await page.setViewportSize({ width: 1024, height: 650 });
    await page.screenshot({ path: join(output, 'reverse.jpg') });
    await menu(page);
    await restart(page, 'Reset scenario', range, 'continuous');
    assert.equal((await from(page)).speed, 0);
    await toggle.click();
    assert.equal(await button(page, 'Practice target').count(), 0);
    await toggle.click();
    await page.keyboard.press('b');
    assert.equal((await from(page)).hostiles, 0);
    await page.setViewportSize(options.viewport);
    await scenario(page, range, 'braking');
    assert(Math.abs((await from(page)).speed - 100000) < 1e-8);
    await page.keyboard.down('Shift');
    await hold(page, 's', () => window.eventHorizonLab.status().speed < 97000, null, 5000);
    await page.keyboard.up('Shift');
    await delay(300);
    const reduced = (await from(page)).speed;
    assert(reduced > 5000);
    await delay(400);
    assert.equal((await from(page)).speed, reduced);
    for (const id of ['orbital', 'atmosphere']) {
      await scenario(page, range, id);
      await page.waitForFunction(
        () => window.eventHorizonLab.status().surface.bodyId === 'pelagos',
      );
      const speed = (await from(page)).speed;
      assert(id === 'orbital' ? Math.abs(speed - 2000) < 10 : speed > 260 && speed < 310);
      await page.screenshot({ path: join(output, `${id}.jpg`) });
    }
    await scenario(page, range, 'solara');
    assert.equal((await from(page)).systemId, 'solara');
    assert.equal(await mode.count(), 0);
    await page.keyboard.press('m');
    const chart = page.getByRole('region', { name: 'Local system chart' });
    for (const contact of [
      'Solara',
      'Pelagos',
      'Lyra',
      'Cairn',
      'Aureole',
      'Tala',
      'Solara Orbital',
    ])
      await button(chart, `Target ${contact}`).waitFor();
    await page.getByText('Solara → Cairn', { exact: true }).waitFor();
    await button(chart, 'Target Lyra').click();
    await page.getByText('Solara → Lyra', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    const guidance = page.getByRole('region', { name: 'Flight path' });
    const alert = page.locator('[data-braking-warning]');
    await guidance.waitFor({ state: 'hidden' });
    await scenario(page, range, 'solara');
    await hold(page, 'w', () => window.eventHorizonLab.status().speed >= 99999.99, null, 150000);
    await guidance.getByText('Stop ≈ 601.6 km').waitFor();
    await alert.getByText('Prepare to brake').waitFor({ timeout: 110000 });
    await page.screenshot({ path: join(output, 'cairn-approach.jpg') });
    await alert.getByText('Brake now').waitFor({ timeout: 10000 });
    assert.equal(await alert.locator('kbd').textContent(), 'S');
    const onset = await from(page);
    assert(onset.speed > 99999 && onset.surface.bodyId === 'cairn');
    assert(onset.surface.altitude > 700000 && onset.surface.altitude < 830000);
    await page.screenshot({ path: join(output, 'cairn-brake.jpg') });
    await page.keyboard.press('s');
    await page.keyboard.press('s');
    await page.waitForFunction(() => window.eventHorizonLab.status().speed < 1, null, {
      timeout: 65000,
    });
    const stopped = await from(page);
    assert(stopped.surface.altitude > 0);
    await alert.waitFor({ state: 'hidden' });
    report.checks.push({
      brakeAt: onset.surface.altitude,
      stoppedAboveCairn: stopped.surface.altitude,
    });
    await scenario(page, range, 'solara-approach');
    await page.waitForFunction(
      () => {
        const { speed, surface } = window.eventHorizonLab.status();
        return speed > 99000 && surface.bodyId === 'pelagos' && surface.altitude < 40000;
      },
      null,
      { timeout: 50000 },
    );
    const pass = await from(page);
    await guidance.getByText('Clear flyby').waitFor();
    assert.equal(await alert.count(), 0);
    assert.equal(await page.getByText('Descent too fast').count(), 0);
    await page.screenshot({ path: join(output, 'solara-flyby.jpg') });
    await guidance.getByText('Range opening').waitFor({ timeout: 15000 });
    assert.equal(await alert.count(), 0);
    await scenario(page, range, 'solara-landing');
    await hold(
      page,
      'v',
      () => window.eventHorizonLab.status().surface.phase === 'landed',
      null,
      30000,
    );
    const landing = await from(page);
    assert.equal(landing.systemId, 'solara');
    assert.equal(landing.surface.zoneId, 'pelagos-survey');
    await page.getByText('Landed · ground speed', { exact: true }).waitFor();
    await page.getByText('Take off', { exact: true }).first().waitFor();
    await page.screenshot({ path: join(output, 'solara-landing.jpg') });
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => window.eventHorizonLab.status().surface.phase === 'flying');
    report.checks.push({ flyby: pass.speed, landing: landing.surface.zoneId, takeoff: true });
    await scenario(page, range, 'course');
    assert.equal(await mode.count(), 0);
    await leave(page);
    await enter(page, mainId);
    await page.getByRole('meter', { name: 'Throttle' }).waitFor();
    assert.equal(await toggle.count(), 0);
    assert.equal(await mode.count(), 0);
    await leave(page);
    report.checks.push({ cruise, reduced, peaceful: true, main: true });
  } else if (suite === 'arena') {
    const arena = 'combat-arena';
    const toggle = button(page, 'Test controls');
    await enter(page, mainId);
    await page.keyboard.press('b');
    await page.getByRole('meter', { name: 'Throttle' }).waitFor();
    assert.equal(await toggle.count(), 0);
    await leave(page);
    await enter(page, 'flight-range');
    await page.keyboard.press('b');
    await toggle.click();
    assert.equal(await button(page, 'Start patrol').count(), 0);
    assert.equal((await from(page)).hostiles, 0);
    await leave(page);
    await enter(page, arena);
    assert.equal((await from(page)).scenarioId, 'patrol');
    assert.equal((await from(page)).hostiles, 10);
    await page.getByText('Scouts · 2', { exact: true }).waitFor();
    await page.screenshot({ path: join(output, 'patrol.jpg') });
    await page.setViewportSize({ width: 1024, height: 650 });
    await toggle.click();
    const picker = page.getByRole('combobox', { name: 'Scenario', exact: true });
    await page.screenshot({ path: join(output, 'arena-controls.jpg') });
    await picker.selectOption('duel');
    const opponent = page.getByLabel('Opponent · factory fit');
    await opponent.selectOption('mule:loaded');
    await page.getByLabel('Ship · factory fit').selectOption('swift');
    await restart(page, 'Start scenario', arena, 'duel');
    assert.equal((await from(page)).hostiles, 1);
    await page.getByText(/M-42 Mule 1$/).waitFor();
    await page.screenshot({ path: join(output, 'duel.jpg') });
    await toggle.click();
    const review = page.getByRole('region', { name: 'Duel review' });
    await review.getByText('S-19 Swift vs M-42 Mule +10 t').waitFor();
    await page.screenshot({ path: join(output, 'duel-review.jpg') });
    await picker.selectOption('dogfight');
    await opponent.selectOption('');
    await page.getByLabel('Ship · factory fit').selectOption('swift');
    await restart(page, 'Start scenario', arena, 'dogfight');
    assert.equal((await from(page)).model, 'swift');
    assert.equal((await from(page)).hostiles, 3);
    await toggle.click();
    assert.equal(await review.count(), 0);
    await toggle.click();
    const guide = page.getByRole('region', { name: 'Combat speed guidance' });
    const target = page.getByRole('region', { name: 'Combat target and weapon status' });
    await page.keyboard.press('n');
    await guide.waitFor();
    await target.getByText(/(Closing|Opening|Steady) \d+ m\/s/).waitFor();
    const turnBand = await guide.getByText(/\d+–\d+ m\/s/).textContent();
    assert(turnBand);
    await page.screenshot({ path: join(output, 'turn-chase.jpg') });
    await page.keyboard.press('c');
    await page.locator('[data-flight-deck]').waitFor();
    await guide.getByText(turnBand, { exact: true }).waitFor();
    await page.screenshot({ path: join(output, 'turn-cockpit.jpg') });
    await page.keyboard.press('x');
    await guide.waitFor({ state: 'hidden' });
    report.checks.push({ turnBand, cameraParity: true, cleared: true });
    await returnFromCockpit(page);
    await scenario(page, arena, 'survival');
    assert.equal((await from(page)).hostiles, 2);
    await scenario(page, arena, 'debris');
    assert.equal((await from(page)).asteroidCount, 8);
    await scenario(page, arena, 'arena');
    await page.keyboard.press('b');
    await delay(250);
    assert.equal((await from(page)).hostiles, 0);
    await toggle.click();
    await page.getByLabel('Hostile count').fill('4');
    await button(page, 'Start patrol').click();
    assert.equal((await from(page)).hostiles, 4);
    await toggle.click();
    await scenario(page, arena, 'practice');
    await hold(page, 'Space', () => window.eventHorizonLab.status().hostiles === 0, null, 16000);
    await scenario(page, arena, 'patrol');
    await hold(page, 'w', () => window.eventHorizonLab.status().position[2] < -3900, null, 16000);
    await page.keyboard.press('n');
    await target.getByText(/Corsair [12]$/).waitFor();
    await page.screenshot({ path: join(output, 'scouts.jpg') });
    await leave(page);
  } else if (suite === 'controls') {
    const toggle = button(page, 'Test controls');
    const panel = page.getByRole('complementary', { name: 'Test realm controls' });
    await enter(page, mainId);
    const mode = button(page, 'Switch Sublight or Combat mode');
    await page.getByRole('meter', { name: 'Throttle' }).waitFor();
    assert.equal(await toggle.count(), 0);
    await page.keyboard.press('b');
    await delay(250);
    assert.equal(await mode.count(), 0);
    await leave(page);

    await enter(page, 'combat-arena');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await toggle.click();
    assert.equal(await panel.getByText('B', { exact: true }).count(), 0);
    await page.screenshot({ path: join(output, 'arena.jpg') });
    await toggle.click();
    await scenario(page, 'combat-arena', 'practice');
    await hold(page, 'Space', () => window.eventHorizonLab.status().hostiles === 0, null, 16000);
    await page.keyboard.press('b');
    assert.equal((await from(page)).hostiles, 0);
    await scenario(page, 'combat-arena', 'patrol');
    assert.equal((await from(page)).hostiles, 10);
    report.checks.push({ patrol: await from(page) });
    await leave(page);

    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Landed P-8').click();
    await ready(page, 'character-lab', 'landed-p8');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    await toggle.click();
    await panel.getByText('O', { exact: true }).waitFor();
    assert.equal(await button(page, 'Practice target').count(), 0);
    await page.screenshot({ path: join(output, 'gate.jpg') });
    await toggle.click();
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'walking');
    await page.keyboard.press('b');
    assert.equal((await from(page)).destination, null);
    await button(page, 'F · Board Peregrine').waitFor();
    report.checks.push({ walking: await from(page) });
    await leave(page);

    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Sealed chamber').click();
    await page.locator('[data-walk]').waitFor();
    await toggle.click();
    await panel.getByText('Clip or release the tether').waitFor();
    await page.screenshot({ path: join(output, 'chamber.jpg') });
    await page.mouse.click(10, 300);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await button(page, 'Back to stage').click();
    await leave(page);
  } else if (suite === 'crew-profile') {
    const sample = process.env.CREW_SAMPLE ?? 'pair';
    const cases = {
      flight: ['P-8 flight only', 'flight-baseline'],
      seat: ['Quiet hangar', 'empty-hangar'],
      solo: ['Quiet hangar', 'empty-hangar'],
      pair: ['Lounge duo', 'workshop-pair'],
      shift: ['Hangar approach', 'hangar-approach'],
    };
    assert(Object.hasOwn(cases, sample), 'Unknown CREW_SAMPLE');
    const [label, id] = cases[sample];
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, label).click();
    await ready(page, 'character-lab', id);
    const wait = (key, value, timeout = 20000) =>
      page.waitForFunction(([k, v]) => window.eventHorizonLab.status()[k] === v, [key, value], {
        timeout,
      });
    if (sample === 'flight') assert.equal((await from(page)).pilot, undefined);
    else await wait('pilotAsset', 'ready');
    await delay(5000);
    const start = await from(page);
    if (sample === 'pair' || sample === 'shift') {
      assert.equal(start.crew.pip, 'ready');
      assert.equal(start.crew.socket, 'ready');
    }
    if (sample !== 'flight') {
      assert.deepEqual(start.residents, []);
      assert.deepEqual(start.rounds, []);
    }
    await menu(page);
    await button(page, 'Record 60 seconds').click();
    await wait('flightPhase', 'flying');
    const began = performance.now();
    const marks = {};
    const mark = async (phase) => {
      const state = await from(page);
      const { draws, triangles, geometries, textures } = state.rendering;
      marks[phase] = {
        seconds: (performance.now() - began) / 1000,
        draws,
        triangles,
        geometries,
        textures,
      };
    };
    await engageDocking(page);
    await wait('padStatus', 'landed', 45000);
    await mark('landed');
    if (sample === 'solo' || sample === 'pair' || sample === 'shift') {
      await wait('blocked', '');
      await page.keyboard.press('f');
      await wait('pilot', 'walking');
      // Identical lane and boarding route. Leave the workers free to run their schedules.
      await hold(page, 'a', () => window.eventHorizonLab.status().foot.x >= 5.05);
      await delay(1400);
      await mark('walking');
      await hold(page, 'd', () => window.eventHorizonLab.status().foot.x <= 3.49);
      await delay(400);
      await page.keyboard.press('f');
      await wait('pilot', 'seated');
    } else await delay(22500);
    await mark('aboard');
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => window.eventHorizonLab.status().surface.phase === 'flying');
    await mark('departure');
    report.checks.push({ sample, marks });
    await exportVisit(page, `${sample}-profile.json`);
    await leave(page);
  } else if (suite === 'radio') {
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Landed P-8').click();
    await ready(page, 'character-lab', 'landed-p8');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    const before = await from(page);
    await prepareSpeech(page);
    const panel = page.getByRole('complementary', { name: 'Crew radio' });
    const capture = async (name) =>
      page.screenshot({ path: join(output, `${name}.jpg`), quality: 94 });
    const portrait = async (name, clip) => {
      const img = panel.getByRole('img', { name, exact: true });
      await img.waitFor();
      await page.waitForFunction(
        ({ name, clip }) =>
          Array.from(document.images).some(
            (image) =>
              image.alt === name &&
              image.src.endsWith(`${clip}.webp`) &&
              image.complete &&
              image.naturalWidth > 0,
          ),
        { name, clip },
      );
    };
    await button(page, 'Crew radio').click();
    await panel.getByText('Who do you want to call?').waitFor();
    await capture('contacts');
    await page.keyboard.press('5');
    await panel.locator('[aria-live]').filter({ hasText: pip.radio.text }).waitFor();
    await checkSpeech(panel, pip.radio.id);
    await portrait('Pip', `talk-${pip.radio.mood}`);
    const caption = panel.locator('[data-radio-caption]');
    await caption.filter({ hasText: /\S/ }).waitFor();
    const initial = await caption.textContent();
    assert(initial.length > 0 && pip.radio.text.startsWith(initial));
    await page.keyboard.press('0');
    await caption.filter({ hasText: pip.radio.text }).waitFor();
    await panel.getByRole('button').filter({ hasText: sharedReply.question }).click();
    await panel.locator('[aria-live]').filter({ hasText: sharedReply.text }).waitFor();
    await checkSpeech(panel, sharedReply.id);
    await portrait('Pip', `talk-${sharedReply.mood}`);
    await caption.filter({ hasText: sharedReply.text }).waitFor();
    await capture('clocks');
    const accepted = (await from(page)).lastInteraction;
    assert.equal(accepted.lineId, sharedReply.id);
    assert.equal(accepted.channel, 'radio');
    await portrait('Pip', 'animations/idle');
    await page.keyboard.press('7');
    await checkSpeech(panel, sharedReply.id);
    await portrait('Pip', `talk-${sharedReply.mood}`);
    assert.equal((await from(page)).lastInteraction.sequence, accepted.sequence);
    await page.keyboard.press('8');
    await page.setViewportSize({ width: 980, height: 600 });
    await page.keyboard.press('6');
    await panel
      .locator('[aria-live]')
      .filter({ hasText: /Socket on the line/ })
      .waitFor();
    await page.keyboard.press('5');
    await panel
      .locator('[aria-live]')
      .filter({ hasText: /worn fittings/ })
      .waitFor();
    await checkSpeech(panel, 'socket.service');
    await portrait('Socket', 'talk-serious');
    await page.keyboard.press('0');
    await caption.filter({ hasText: /worn fittings/ }).waitFor();
    await capture('service');
    await page.keyboard.press('y');
    await panel.waitFor({ state: 'hidden' });
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'walking');
    const pa = page.locator('[data-comms="station"]');
    await pa.filter({ hasText: /arriving pilots/ }).waitFor();
    await capture('announcement');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('y');
    await pa.waitFor({ state: 'hidden', timeout: 1000 });
    await page.keyboard.press('7');
    await checkSpeech(panel, 'miso.radio');
    await portrait('Miso', 'expressions/happy');
    await page.keyboard.press('6');
    await panel
      .locator('[aria-live]')
      .filter({ hasText: /Six kinds/ })
      .waitFor();
    await hold(page, 'w', () => window.eventHorizonLab.status().foot.z > 0);
    await capture('walking');
    await page.keyboard.press('8');
    await page.keyboard.press('8');
    await checkSpeech(panel, 'juniper.radio');
    await portrait('Juniper', 'expressions/neutral');
    await panel
      .locator('[aria-live]')
      .filter({ hasText: /night relay/ })
      .waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    const after = await from(page);
    assert.equal(after.lastInteraction.target, 'juniper');
    assert.equal(after.lastInteraction.outcome, 'cancelled');
    assert.equal(before.credits, after.credits);
    assert.equal(before.ledgerSequence, after.ledgerSequence);
    report.checks.push({ radio: accepted, walking: after.foot.z, reduced: true });
    await button(page, 'Return to realm selection').click();
    await verifyRealmExit(page);
    // A corrupt clip should leave the still and subtitles usable while piloting.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(options.viewport);
    await page.route('**/birds/juniper/animations/talk-neutral.webp', (route) =>
      route.fulfill({ contentType: 'image/webp', body: 'invalid clip' }),
    );
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Hangar approach').click();
    await ready(page, 'character-lab', 'hangar-approach');
    await page.keyboard.press('y');
    await page.keyboard.press('8');
    await checkSpeech(panel, 'juniper.radio');
    await portrait('Juniper', 'expressions/neutral');
    await caption.filter({ hasText: /night relay/ }).waitFor();
    const speed = (await from(page)).speed;
    await hold(
      page,
      'w',
      (initial) => window.eventHorizonLab.status().speed > initial + 1,
      speed,
      6000,
    );
    await capture('flight');
    await page.keyboard.press('5');
    await portrait('Juniper', 'talk-happy');
    await page.keyboard.press('m');
    await panel.waitFor({ state: 'hidden' });
    assert.equal((await from(page)).lastInteraction.outcome, 'cancelled');
    await button(page, 'Close map').click();
    await leave(page);
    report.checks.push({ inFlight: true, stillFallback: true });
  } else if (suite === 'residents') {
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Landed P-8').click();
    await ready(page, 'character-lab', 'landed-p8');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'walking');
    // Visit the aft service lane where a courier used to walk.
    await hold(page, 'a', () => window.eventHorizonLab.status().foot.x >= 3.65);
    await hold(page, 'w', () => window.eventHorizonLab.status().foot.z >= 4.1);
    await delay(350);
    await page.keyboard.press('c');
    const visit = await from(page);
    assert.deepEqual(visit.rounds, []);
    assert.deepEqual(visit.residents, []);
    assert.equal(await page.getByRole('button', { name: /E · Talk to/ }).count(), 0);
    assert(await button(page, 'F · Board Peregrine').isVisible());
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'seated');
    report.checks.push({ roamingResidents: 0, boarded: true });
    await leave(page);
  } else if (suite === 'pilot-lifetime' || suite === 'lighting-lifetime') {
    const lighting = suite === 'lighting-lifetime';
    const cycles = lighting ? 10 : 5;
    const inspect = lighting || process.env.CREW_HEAP === '1';
    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      const seen = new WeakSet();
      const counts = { opened: 0, lost: 0, audio: 0, closed: 0 };
      window.lifetime = counts;
      window.AudioContext = class extends AudioContext {
        constructor(...args) {
          super(...args);
          counts.audio++;
          const closed = () => {
            if (this.state !== 'closed') return;
            counts.closed++;
            this.removeEventListener('statechange', closed);
          };
          this.addEventListener('statechange', closed);
        }
      };
      HTMLCanvasElement.prototype.getContext = function (...args) {
        const context = original.apply(this, args);
        if (context && args[0] === 'webgl2' && !seen.has(context)) {
          seen.add(context);
          window.lifetime.opened++;
          this.addEventListener('webglcontextlost', () => window.lifetime.lost++, { once: true });
        }
        return context;
      };
    });
    if (lighting) {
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
      await delay(800);
      await verifyRealmExit(page);
      report.checks.push({ cancelled: true });
    }
    const id = 'character-lab';
    const stage = async (label) => {
      await page.locator('[data-launch-id="structure-lab"]').click();
      await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
      await page.getByText('Ready', { exact: true }).waitFor();
      await button(page, label).click();
      await ready(page, id);
      await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
    };
    const client = await page.context().newCDPSession(page);
    // Fiber holds its last frame's subscriber array even after disposing
    // the context. Compare like-for-like against an unloaded Flight Range.
    let baseline;
    if (lighting) {
      await enter(page, 'flight-range');
      await delay(1100);
      await leave(page);
      await delay(1200);
      await client.send('HeapProfiler.collectGarbage');
      baseline = await retainedCrew(client);
      report.checks.push({ baseline });
    }
    for (let i = 0; i < cycles; i++) {
      await stage('Lounge visit');
      if (lighting) {
        if (i === 0) {
          for (const [preset, limit] of [
            ['low', 2],
            ['ultra', 8],
            ['custom', 4],
            ['adaptive', 0],
            ['high', 6],
          ]) {
            await menu(page, 'Graphics');
            const select = (name, value) =>
              page.getByRole('combobox', { name }).selectOption(value);
            await select('Planetary detail', preset);
            if (preset === 'custom') {
              await select('Ground shadows', '0');
              await select('Post and surface effects', '1');
            }
            await page.setViewportSize(
              preset === 'ultra' ? { width: 1024, height: 640 } : options.viewport,
            );
            await page.keyboard.press('Escape');
            await delay(1400);
            const { graphics, rendering: r } = await from(page);
            assert.equal(graphics, preset);
            if (limit) assert.equal(r.fixtures.limit, limit);
            assert.ok(
              r.fixtures.active <= r.fixtures.limit && r.frame.visualBytes <= 32 * 1024 ** 2,
            );
            if (preset === 'low' || preset === 'custom') assert.equal(r.starShadow.bytes, 0);
            report.checks.push({
              preset,
              viewport: page.viewportSize(),
              fixtures: r.fixtures,
              map: r.starShadow,
              bytes: r.frame.visualBytes,
            });
          }
        }
        const { scenarioId } = await from(page);
        await menu(page);
        await restart(page, 'Reset scenario', id, scenarioId);
        await page.waitForFunction(() => window.eventHorizonLab.status().pilotAsset === 'ready');
      }
      await delay(1200);
      const { geometries, textures, fixtures } = (await from(page)).rendering;
      const live = inspect && i === 0 ? await retainedCrew(client) : undefined;
      await leave(page);
      await enter(page, 'flight-range');
      assert.equal((await from(page)).pilot, undefined);
      await leave(page);
      // Allow Fiber's deferred root and WebGL teardown to complete first.
      await delay(1200);
      await client.send('HeapProfiler.collectGarbage');
      const heap = await client.send('Runtime.getHeapUsage');
      const retained =
        inspect && (i === 0 || i === cycles - 1) ? await retainedCrew(client) : undefined;
      await verifyRealmExit(page);
      const contexts = await page.evaluate(() => window.lifetime);
      assert.ok(contexts.opened >= (i + 1) * 3 + Number(lighting));
      assert.equal(contexts.opened, contexts.lost, JSON.stringify(contexts));
      assert.equal(contexts.audio, contexts.closed, JSON.stringify(contexts));
      report.checks.push({
        contexts,
        live,
        retained,
        cycle: i + 1,
        programs: fixtures.programs,
        geometries,
        textures,
        workers: page.workers().length,
        heap,
      });
    }
    if (lighting) {
      const first = report.checks.find((row) => row.cycle === 1);
      const last = report.checks.at(-1);
      for (const key of Object.keys(baseline)) {
        assert.ok(first.live[key] > 0, key);
        assert.ok(first.retained[key] <= baseline[key], key);
        assert.ok(last.retained[key] <= baseline[key], key);
      }
    }
    await client.detach();
    await stage('Landed P-8');
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().pilot === 'walking');
    assert(
      await page.locator('canvas[data-engine]').evaluate((canvas) => {
        const loss = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
        loss?.loseContext();
        return !!loss;
      }),
    );
    await page.getByText(/graphics context was lost/i).waitFor();
    // A launch from the library returns to its caller, even on renderer failure.
    await page.getByRole('tabpanel', { name: 'Characters & Interiors' }).waitFor();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(await from(page), undefined);
    assert.equal(await page.locator('canvas').count(), 1);
    await button(page, 'Resume parked visit').click();
    await ready(page, id, 'landed-p8');
    assert.equal((await from(page)).pilot, 'walking');
    await leave(page);
    await page.waitForFunction(() => {
      const { opened, lost, audio, closed } = window.lifetime;
      return opened === lost && audio === closed;
    });
    report.checks.push({
      contextLoss: true,
      caller: 'characters',
      resumed: true,
      contexts: await page.evaluate(() => window.lifetime),
    });
  } else if (suite === 'solo-walk') {
    const key = 'event-horizon:main:offline-fleet:v1';
    const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const press = (k) => page.keyboard.press(k);
    const shot = async (label) =>
      page.screenshot({ path: join(output, `${label}.jpg`), quality: 94 });
    const site = {
      helios: 'Port Helios',
      haven: 'Pelagos Haven',
      rime: 'Rime Survey',
      orbital: 'Solara Orbital',
    }[process.env.MAIN_SITE ?? 'orbital'];
    assert(site, 'Unsupported MAIN_SITE');
    const supplies = process.env.SUPPLIES === '1';
    if (supplies) assert(['Port Helios', 'Pelagos Haven'].includes(site));
    const regional = site === 'Pelagos Haven' || site === 'Rime Survey';
    const walking = page.getByText(/WASD Walk/);
    await enter(page, mainId);
    await page.getByText('Flight active', { exact: true }).waitFor();
    assert.equal(await button(page, 'F · Exit ship').count(), 0);
    await menu(page, 'Operations');
    await button(page, 'Customize pilot').click();
    await page.getByText('P-8 · Drag to orbit').waitFor();
    await page.getByRole('combobox', { name: /^coat$/i }).selectOption('Cinnamon');
    await page.getByRole('combobox', { name: /^harness$/i }).selectOption('Cobalt');
    await button(page, 'Seated').click();
    await delay(800);
    await shot('fit');
    await button(page, 'Save fitting').click();
    await press('Escape');
    assert.equal((await read()).fitting.coat, 'Cinnamon');
    if (regional) {
      await press('m');
      if (site === 'Rime Survey') {
        await button(page, 'Galaxy').click();
        await button(page, 'Select Vesper').click();
        await button(page, 'Local system').click();
        await button(page, 'Preview Rime').click();
        await button(page, 'Planet').click();
        await selectRimeSurvey(page);
      } else {
        await button(page, 'Target Pelagos').click();
        await button(page, 'Planet').click();
        await page
          .getByRole('complementary', { name: 'Planetary destinations' })
          .getByRole('button', { name: /Pelagos Haven/i })
          .click();
      }
      await button(page, 'GO').click();
    } else await engageDocking(page, site);
    await page.getByText(/^LANDED /).waitFor({ timeout: 230000 });
    await shot('landed');
    await button(page, 'F · Exit ship').waitFor();
    if (site === 'Rime Survey') await button(page, 'Equip Expedition suit').click();
    const before = await read();
    assert(before.parked);
    const destination =
      supplies || site === 'Pelagos Haven' ? 'clinic' : site === 'Rime Survey' ? 'relay' : 'apron';
    await press('f');
    await walking.waitFor();
    await shot('on-foot');
    const selectGear = async (sector, dx, dy, scroll = 0) => {
      await page.mouse.move(683, 384);
      await page.keyboard.down('Tab');
      await page.locator('[data-weapon-wheel="center"]').waitFor();
      await page.mouse.move(683 + dx, 384 + dy);
      const wheel = page.locator(`[data-weapon-wheel="${sector}"]`);
      await wheel.waitFor();
      if (scroll) await page.mouse.wheel(0, scroll);
      await delay(310);
      const text = await wheel.textContent();
      await page.keyboard.up('Tab');
      await delay(1450);
      return text;
    };
    const emptyLoadout = site === 'Solara Orbital' && process.env.MOUSE_LOOK !== '1';
    if (emptyLoadout) {
      assert.match(await selectGear('throwables', 0, 100, -120), /FLASH3 \/ 3 IN STOCK< 6 of 6 >/);
      await page.keyboard.down('Tab');
      await page
        .locator('[data-weapon-wheel="center"] [data-slot="throwables"][aria-current="true"]')
        .waitFor();
      await page.locator('[data-weapon-wheel="center"] [data-throwable="flash"]').waitFor();
      await shot('flash-center');
      await page.keyboard.up('Tab');
      await page.locator('[data-weapon-wheel]').waitFor({ state: 'hidden' });
      await press('Tab');
      assert.match(await selectGear('left', -100, 0, -120), /NO SIDEARM/);
      assert.match(await selectGear('right', 100, 0, -120), /NO LONGARM/);
      await shot('no-firearms');
      await page.keyboard.down('Tab');
      await page.locator('[data-weapon-wheel="center"] [data-center-icon="empty"]').waitFor();
      await shot('unarmed-center');
      await page.keyboard.up('Tab');
      await page.locator('[data-weapon-wheel]').waitFor({ state: 'hidden' });
    }
    if (supplies) {
      assert.match(await selectGear('left', -100, 0, 120), /SPECTRE/);
      await page.getByLabel('Spectre', { exact: true }).waitFor();
      await page.mouse.click(683, 384);
      await page.waitForFunction(() => !!document.pointerLockElement);
      await page.mouse.down({ button: 'right' });
      await delay(800);
      await page.mouse.click(683, 384);
      await delay(280);
      await shot('spectre');
      assert.equal(await page.locator('[data-pistol-ammo]').textContent(), '15 / 48');
      await page.mouse.up({ button: 'right' });
      await press('Alt');
      await page.waitForFunction(() => !document.pointerLockElement);
      await press('Tab');
      await delay(600);
      await selectGear('adrenaline', 65, 90);
      await page.getByLabel('Injector status').waitFor();
      report.checks.push({ shipLoadout: true, boost: true });
    }
    if (process.env.MOUSE_LOOK === '1') {
      // No laboratory bridge. Check the visible sight and browser pointer owner.
      await page.mouse.click(683, 384);
      await page.waitForFunction(() => document.pointerLockElement?.tagName === 'CANVAS');
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await delay(350);
      await page.mouse.down({ button: 'right' });
      const sight = page.locator('[data-flight-reticle]:visible');
      await sight.waitFor();
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      await page.mouse.move(683, 260, { steps: 6 });
      await press('q');
      for (const key of ['a', 'd', 's', 'w']) {
        await page.keyboard.down(key);
        await delay(450);
        await page.keyboard.up(key);
        await delay(190);
      }
      assert.equal((await sight.boundingBox()).width, 76);
      await shot('main-aim');
      if (process.env.PISTOL === '1') {
        const ammo = page.locator('[data-pistol-ammo]');
        assert.equal(await ammo.textContent(), '12 / 48');
        await page.mouse.down({ button: 'left' });
        await delay(600);
        await page.mouse.up({ button: 'left' });
        assert.equal(await ammo.textContent(), '11 / 48');
        await press('r');
        await page.getByLabel('Reload', { exact: true }).waitFor();
        await page.getByLabel('Reload', { exact: true }).waitFor({ state: 'hidden' });
        assert.equal(await ammo.textContent(), '12 / 47');
        await shot('main-pistol');
      }
      await page.mouse.up({ button: 'right' });
      await sight.waitFor({ state: 'hidden' });
      if (process.env.ARSENAL === '1') {
        const choose = async (x, y, id) => {
          await page.keyboard.down('Tab');
          await page.locator('[data-weapon-wheel="center"]').waitFor();
          await page.mouse.move(x, y);
          await page.locator(`[data-weapon-wheel="${id}"]`).waitFor();
          await page.keyboard.up('Tab');
          await delay(1650);
        };
        await choose(805, 260, 'right');
        const rifle = page.getByLabel('Horizon', { exact: true });
        await rifle.waitFor();
        await page.mouse.down({ button: 'right' });
        await page.getByLabel('Rifle scope').waitFor();
        await page.mouse.wheel(0, -100);
        await delay(560);
        await page.mouse.click(805, 260);
        await delay(400);
        assert.equal(await rifle.locator('[data-pistol-ammo]').textContent(), '4 / 25');
        await page.mouse.up({ button: 'right' });
        await choose(805, 135, 'top');
        await page.getByLabel('Canine melee').waitFor();
        await page.mouse.click(805, 135);
        await delay(620);
        await press('1');
        await delay(960);
        assert.equal(await page.locator('[data-pistol-ammo]').textContent(), '12 / 47');
        await shot('main-arsenal');
        report.checks.push({ rifle: true, melee: true, sidearmRestored: true });
      }
      await press('Alt');
      await page.waitForFunction(() => !document.pointerLockElement);
      report.checks.push({
        mouseLook: true,
        aimOverridesRun: true,
        reticle: 76,
        shoulderSwitch: true,
      });
    }
    // Main offers no automation bridge. Read the pilot's visible range to the exit point.
    async function walk(key, metres, sign = 1, run = false) {
      if (run) await page.keyboard.down('Shift');
      await hold(
        page,
        key,
        ([target, dir]) => {
          const text = document.body.textContent;
          const range = text?.match(/Exit point · ([0-9.]+) m/i);
          return range && (Number(range[1]) - target) * dir >= 0;
        },
        [metres, sign],
        run ? 96000 : 26000,
      );
      if (run) await page.keyboard.up('Shift');
      await delay(350);
    }
    // On regional routes read the saved metre coordinates at each corner.
    // No injected transforms or lab status in Main.
    const position = async () => {
      await menu(page, 'Flight');
      const p = (await read()).parked.anchor;
      await press('Escape');
      await delay(350);
      return p;
    };
    // P-8 exit in the berth frame. Along a straight aisle the other coordinate
    // stays constant, so the HUD range gives the distance to the next turn.
    const exit = { x: 3.35, z: -1.434 };
    const stationLeg = async (axis, goal, reversed = false) => {
      const origin = exit[axis];
      const across = axis === 'x' ? 'z' : 'x';
      for (let attempt = 0; attempt < 8; attempt++) {
        const p = await position();
        const delta = goal - p[axis];
        if (Math.abs(delta) < 0.28) return;
        const positive = reversed ? delta < 0 : delta > 0;
        const k = axis === 'x' ? (positive ? 'a' : 'd') : positive ? 'w' : 's';
        const other = p[across] - exit[across];
        const run = Math.abs(delta) > 6;
        // A near-axis range changes by less than one HUD digit at the
        // turn. Aim short of it at running speed, then walk into the turn.
        // Leave the pilot facing down the new leg for camera recentering.
        if (run && axis === 'z' && Math.abs(delta) < 14) {
          const short = goal - Math.sign(delta) * 2.4;
          const range = Math.hypot(short - origin, other);
          await walk(k, range, range > Math.hypot(p[axis] - origin, other) ? 1 : -1, true);
          continue;
        }
        // Release just before the turn to allow for braking after key-up.
        const stop = goal - Math.sign(delta) * (run ? 0.51 : 0.13);
        const range = Math.hypot(stop - origin, other);
        const initial = Math.hypot(p[axis] - origin, other);
        // The range first falls, then rises when passing the ship's exit axis.
        // Start the rising leg from inside its target radius, never its mirror.
        const crossesExit = (goal - origin) * (p[axis] - origin) < 0;
        if (run && Math.abs(goal - origin) < 5 && Math.abs(delta) > 10) {
          // A long run finishing level with the exit has a nearly flat range
          // reading. Stop short and take the last metres at walking speed.
          await walk(k, Math.hypot(goal - origin - 4 * Math.sign(delta), other), -1, true);
        } else if (run && crossesExit && range <= initial + 0.21) {
          await walk(k, Math.hypot((goal - origin) / 2, other), -1, true);
        } else if (Math.abs(range - initial) < 0.21) {
          // A short correction can be below the 0.1 m resolution of the HUD.
          await page.keyboard.down(k);
          // A reversal spends the first quarter turn rotating in place.
          const yaw = axis === 'x' ? (-Math.sign(delta) * Math.PI) / 2 : delta > 0 ? Math.PI : 0;
          const turn = Math.acos(Math.cos(p.yaw - yaw));
          const lost = (turn - Math.sin(Math.min(turn, Math.PI / 2))) / 5.5;
          await delay(Math.min(2400, Math.abs(delta) * 880 + lost * 1000));
          await page.keyboard.up(k);
          await delay(400);
        } else await walk(k, range, range > initial ? 1 : -1, run);
      }
      const p = await position();
      assert(Math.abs(goal - p[axis]) < 0.66, JSON.stringify({ p, goal, axis }));
    };
    // A final position correction can leave the pilot facing back out of
    // the room. Finish turning before recentering the camera for the next leg.
    const reverseCamera = async () => {
      const p = await position();
      const turn = Math.acos(Math.cos(p.yaw - p.orbit - Math.PI));
      if (turn > 0.001) {
        await page.keyboard.down('s');
        await delay((turn / 5.5) * 1000 + 100);
        await page.keyboard.up('s');
        await delay(350);
      }
      await press('c');
      await delay(480);
    };
    // Each regional terminal has one shared desk. Express its approach and
    // cross aisle in the frame of the pad assigned by the station.
    const padX =
      site === 'Port Helios'
        ? 100 * (Number(before.parked.port.slice(-1)) - 2)
        : before.parked.port === 'pad-1'
          ? -50
          : 50;
    const service =
      site === 'Rime Survey'
        ? { cross: -73.5, x: 71 - padX, z: -84, dialog: 'Survey relay' }
        : {
            cross: -94,
            x: (site === 'Port Helios' ? -104 : -115) - padX,
            z: -105.35,
            dialog: 'Clinic reception',
          };
    const door = async () => {
      if (site !== 'Rime Survey') return;
      await button(page, 'E · Open pressure door').waitFor();
      await press('e');
      await button(page, 'Door open · Cross').waitFor();
    };
    if (site !== 'Solara Orbital') {
      await walk('s', 3);
      await walk('a', 6.1);
      await door();
      if (process.env.STREET_WALK === '1') {
        // Follow the amber ramp to the east turn, then the green lane to the street.
        await walk('a', 14.9);
        await walk('w', 30.7, 1, true);
        await walk('a', 37.85, 1, true);
        await page.getByText('Street exit', { exact: true }).waitFor();
        await shot('street-exit');
        await walk('w', 103, 1, true);
        await page.getByText(/Apron ramp ·/i).waitFor();
        await shot('street');
        await page.reload();
        await enter(page, mainId);
        await walking.waitFor();
        await page.getByText(/Apron ramp ·/i).waitFor();
        const away = (await read()).parked;
        assert(away.walkingFrame);
        assert.equal(away.station, before.parked.station);
        assert.equal(away.port, before.parked.port);
        await walk('s', 38.7, -1, true);
        await walk('d', 31.4, -1, true);
        await page.getByText('Public apron', { exact: true }).waitFor();
        await shot('apron-return');
        await page.keyboard.down('Shift');
        await hold(
          page,
          's',
          () => /Terminal apron|Approach shelter/.test(document.body.textContent),
          null,
          35000,
        );
        await page.keyboard.up('Shift');
        await delay(450);
        await menu(page, 'Flight');
        const apron = (await read()).parked;
        assert(!apron.walkingFrame);
        await press('Escape');
        await walk('s', Math.round(10 * Math.hypot(apron.anchor.x - 3.35, 3.04)) / 10);
        await walk('d', 12.7, -1);
        report.checks.push({ site, street: true, port: away.port, reloaded: true });
      } else {
        await walk('a', 12.6);
      }
      await page.getByLabel('Walking route').selectOption(destination);
      await page.getByText(/Guide · /).waitFor();
      await shot('minimap');
      assert.equal((await read()).parked.destination, destination);
      if (regional || supplies) {
        await stationLeg('x', 19.8);
        await stationLeg('z', service.cross);
        await stationLeg('x', service.x);
        await stationLeg('z', service.z);
        await reverseCamera();
        await button(page, `E · ${service.dialog}`).waitFor();
        await press('e');
        await page.getByRole('dialog', { name: service.dialog }).waitFor();
        await shot('desk');
        if (supplies) {
          await page
            .getByText(/Adrenaline 3.3/)
            .first()
            .waitFor();
          await press('Escape');
          await page.getByRole('dialog', { name: service.dialog }).waitFor({ state: 'hidden' });
          await page.waitForFunction(
            (k) => JSON.parse(localStorage.getItem(k)).loadout.inventory.adrenaline.doses === 3,
            key,
          );
          if (process.env.THROWS === '1') {
            assert.match(await selectGear('throwables', 0, 100, -120), /FLASH/);
            await page.getByLabel('Throwables', { exact: true }).waitFor();
            await page.mouse.click(683, 384);
            await page.waitForFunction(() => !!document.pointerLockElement);
            await page.mouse.down({ button: 'right' });
            await delay(500);
            assert.equal(await page.locator('[data-flight-reticle]:visible').count(), 0);
            await shot('clinic-arc');
            await page.mouse.down();
            await delay(560);
            await page.mouse.up();
            await page.mouse.up({ button: 'right' });
            await press('Alt');
            await page.waitForFunction(() => !document.pointerLockElement);
            await page.waitForFunction(
              (k) => JSON.parse(localStorage.getItem(k)).loadout.inventory.grenades.flash === 2,
              key,
            );
            report.checks.push({ fieldThrow: 'flash', stock: 2 });
          }
          const clinic = await position();
          const restored = await read();
          assert.equal(restored.loadout.inventory.adrenaline.doses, 3);
          assert.equal(restored.loadout.inventory.carried.pistol, 'patrol');
          report.checks.push({ clinic: site, at: clinic, refilled: true });
          await page.getByLabel('Walking route').selectOption('gun-shop');
          await stationLeg('z', service.cross, true);
          service.x += 17;
          await stationLeg('x', service.x, true);
          await stationLeg('z', service.z, true);
          await button(page, 'E · Gun shop counter').waitFor();
          await shot('shop');
          await press('e');
          await page.getByRole('dialog', { name: 'Gun shop counter' }).waitFor();
          await shot('counter');
          await press('Escape');
          await position();
          const after = await read();
          assert.equal(after.credits, restored.credits);
          assert.deepEqual(after.loadout.inventory.carried, restored.loadout.inventory.carried);
          for (const slot of ['pistol', 'rifle'])
            assert.deepEqual(after.loadout[slot], restored.loadout[slot]);
          assert.match(await selectGear('right', 100, 0, 120), /LANCER/);
          await page.getByLabel('Lancer', { exact: true }).waitFor();
          await press('Tab');
          await page.getByLabel('Walking route').selectOption('clinic');
          await delay(1050);
          report.checks.push({ shop: site, counter: true, scout: true });
        }
      } else {
        await stationLeg('x', 18);
        await page.getByText(/Guide · .*Public apron/i).waitFor();
        await shot('ramp-guide');
      }
      if (!supplies && destination !== 'apron') await press('Escape');
    }
    await menu(page, 'Flight');
    assert.equal(await page.getByRole('tab', { name: 'Multiplayer' }).count(), 0);
    const checkpoint = (await read()).parked.anchor;
    await press('Escape');
    await page.reload();
    await enter(page, mainId);
    await walking.waitFor();
    await shot('resumed');
    const saved = await read();
    if (emptyLoadout) {
      assert.deepEqual(saved.loadout.inventory.carried, { pistol: null, rifle: null });
      await press('1');
      await delay(550);
      assert.equal(await page.locator('[data-pistol-ammo]').count(), 0);
      report.checks.push({ emptyLoadoutRestored: true });
    }
    if (process.env.PISTOL === '1' && process.env.MOUSE_LOOK === '1') {
      if (process.env.ARSENAL === '1')
        assert.deepEqual(saved.loadout.rifle, { loaded: 4, reserve: 25 });
      assert.deepEqual(saved.loadout.pistol, { loaded: 12, reserve: 47 });
      await press('1');
      await delay(620);
      assert.equal(await page.locator('[data-pistol-ammo]').textContent(), '12 / 47');
      report.checks.push({ pistol: true, reloadedMagazine: true, restored: true });
    }
    if (supplies) {
      assert.deepEqual(saved.loadout.inventory.carried, { pistol: 'patrol', rifle: 'scout' });
      assert.equal(saved.loadout.inventory.patrol, 15);
      assert.equal(saved.loadout.inventory.scout, 12);
      if (process.env.THROWS === '1') {
        assert.equal(saved.loadout.inventory.grenades.flash, 2);
        assert.equal(saved.loadout.inventory.throwable, 'flash');
        report.checks.push({ restoredFlash: 2 });
      }
      report.checks.push({ spectre: 15, lancer: 12 });
    }
    assert.equal(saved.activeId, before.activeId);
    assert.deepEqual(saved.fitting, before.fitting);
    assert.equal(saved.credits, before.credits);
    assert(saved.parked.anchor);
    assert.equal(saved.parked.station, before.parked.station);
    assert.equal(saved.parked.port, before.parked.port);
    if (site !== 'Solara Orbital') {
      if (!regional && !supplies) assert(saved.parked.anchor.x > 17);
      assert.equal(saved.parked.destination, destination);
      await page.getByText(/Guide · /).waitFor();
      if (regional || supplies) {
        const restored = saved.parked.anchor;
        for (const axis of ['x', 'z']) {
          assert(
            Math.abs(restored[axis] - checkpoint[axis]) < 0.01,
            JSON.stringify({ checkpoint, restored }),
          );
          assert(
            Math.abs(restored[axis] - service[axis]) < 0.66,
            JSON.stringify({ service, restored }),
          );
        }
        await stationLeg('z', service.cross, true);
        await reverseCamera();
        await stationLeg('x', 19.8);
        await stationLeg('z', -4.6);
      }
      await walk('d', 8.55, -1);
      await door();
      if (regional || supplies) {
        await page.keyboard.down('d');
        await page.getByText(/F · Board Peregrine/).waitFor();
        await delay(910);
        await page.keyboard.up('d');
      } else await walk('d', Math.round(Math.abs(saved.parked.anchor.z + 1.434) * 10) / 10, -1);
      await hold(page, 'w', () => document.body.textContent.includes('F · Board Peregrine'));
      await delay(250);
    }
    await button(page, 'F · Board Peregrine').waitFor();
    await press('f');
    await button(page, 'F · Exit ship').waitFor();
    await press('Tab');
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).parked === null, key);
    await page.getByText(/^LANDED /).waitFor({ state: 'hidden' });
    if (process.env.PISTOL === '1' && process.env.MOUSE_LOOK === '1')
      assert.deepEqual((await read()).loadout.pistol, { loaded: 12, reserve: 47 });
    if (supplies && process.env.THROWS === '1')
      assert.equal((await read()).loadout.inventory.grenades.flash, 2);
    report.checks.push({
      site,
      station: saved.parked.station,
      port: saved.parked.port,
      reloaded: true,
    });
    await leave(page);
  } else if (suite === 'chamber') {
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Sealed chamber').click();
    const read = async () =>
      JSON.parse(await page.locator('[data-walk]').getAttribute('data-walk'));
    const phase = async (name) =>
      page.waitForFunction((value) => {
        const state = document.querySelector('[data-walk]')?.dataset.walk;
        return state && JSON.parse(state).chamber.phase === value;
      }, name);
    await phase('Supported');
    await page.keyboard.press('h');
    await page.getByText(/vacuum outside/i).waitFor();
    await page.keyboard.press('e');
    await phase('Drift');
    await page.keyboard.down('ArrowLeft');
    await delay(644);
    await page.keyboard.up('ArrowLeft');
    await delay(460);
    await page.screenshot({ path: join(output, 'coast.jpg'), quality: 94 });
    await page.keyboard.press('Escape');
    await delay(250);
    const paused = await read();
    assert(paused.y > 0.3 && !paused.grounded);
    await delay(350);
    assert.deepEqual(await read(), paused);
    await page.keyboard.press('Escape');
    await page.keyboard.press('e');
    await phase('Recapture');
    await phase('Supported');
    assert.equal((await read()).y, 0);
    await page.setViewportSize({ width: 980, height: 600 });
    await page.keyboard.press('e');
    await phase('Drift');
    await button(page, 'Reset course').click();
    await phase('Supported');
    assert.equal((await read()).grounded, true);
    await page.keyboard.press('t');
    await phase('Drift');
    assert.equal((await read()).chamber.exercise, 'pulse');
    await phase('Supported');
    await page.keyboard.press('e');
    await phase('Drift');
    await hold(
      page,
      'r',
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).y > 0.9,
    );
    const brake = () =>
      hold(page, 'Space', () => {
        const state = JSON.parse(document.querySelector('[data-walk]').dataset.walk);
        return state.speed < 0.08 && Math.abs(state.chamber.roll) < 0.05;
      });
    await brake();
    await hold(
      page,
      'q',
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).chamber.roll > 1,
    );
    await page.screenshot({ path: join(output, 'practice.jpg'), quality: 94 });
    // Counter the rotating deck's apparent rightward drift on the final approach.
    await page.keyboard.down('w');
    await page.waitForFunction(
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).z < 0.25,
    );
    await hold(
      page,
      'a',
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).z < -1.95,
    );
    await page.keyboard.up('w');
    await page.waitForFunction(
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).z < -2.55,
    );
    const practice = await read();
    assert.equal(practice.chamber.phase, 'Drift');
    assert.equal(practice.chamber.exercise, 'practice');
    assert.equal(practice.chamber.assist, 0);
    assert(practice.speed > 1 && practice.chamber.roll > 1);
    await hold(
      page,
      'Space',
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).chamber.hold === 1,
      undefined,
      5000,
    );
    await page.getByText('Station keeping complete').waitFor();
    const steady = await read();
    assert(steady.speed < 0.08 && Math.abs(steady.chamber.roll) < 0.05);
    await page.screenshot({ path: join(output, 'hold.jpg'), quality: 94 });
    await hold(
      page,
      'v',
      () =>
        JSON.parse(document.querySelector('[data-walk]').dataset.walk).chamber.relative[1] < -0.3,
    );
    await page.keyboard.press('h');
    await page.getByText(/vacuum outside/i).waitFor();
    await page.keyboard.press('e');
    await phase('Supported');
    assert.equal((await read()).y, 0);
    await button(page, 'Reset course').click();
    await page.waitForFunction(() => {
      const state = document.querySelector('[data-walk]')?.dataset.walk;
      return state && JSON.parse(state).time < 1;
    });
    const press = (key) => page.keyboard.press(key);
    const notice = (pattern) => page.getByText(pattern).waitFor({ timeout: 5000 });
    await press('i');
    await notice(/equalize with cabin first/i);
    await press('p');
    await notice(/filling/i);
    await press('h');
    await notice(/pressure changing/i);
    await notice(/equalized/i);
    await press('i');
    await notice(/inner open · outer bulkhead/i);
    await press('p');
    await notice(/close inner door before pumping/i);
    await press('g');
    await notice(/close the inner door before release/i);
    const interlocked = await read();
    assert(interlocked.grounded && !interlocked.chamber.lock.outerOpen);
    await page.screenshot({ path: join(output, 'interlock.jpg'), quality: 94 });
    await press('i');
    await notice(/inner sealed · ready to vent/i);
    await press('p');
    await notice(/venting/i);
    await press('b');
    await notice(/harness clipped/i);
    await press('g');
    await phase('Drift');
    assert.equal((await read()).y, 0);
    await hold(
      page,
      'z',
      () =>
        JSON.parse(document.querySelector('[data-walk]').dataset.walk).chamber.tether.length < 2.4,
    );
    const winch = await read();
    assert(winch.y > 0.6 && winch.chamber.tether.attached);
    await brake();
    await hold(
      page,
      'd',
      () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).chamber.tether.taut,
    );
    await page.screenshot({ path: join(output, 'tether.jpg'), quality: 94 });
    await press('Escape');
    await delay(200);
    const frozen = await read();
    await delay(250);
    assert.deepEqual(await read(), frozen);
    await press('Escape');
    await hold(
      page,
      'x',
      () =>
        JSON.parse(document.querySelector('[data-walk]').dataset.walk).chamber.tether.length > 3.5,
    );
    await brake();
    await press('g');
    await phase('Descent');
    await press('g');
    await phase('Drift');
    assert.equal((await read()).chamber.gravity, 0);
    await press('g');
    await phase('Supported');
    const landed = await read();
    assert(landed.grounded && !landed.chamber.tether.attached);
    assert.equal(landed.chamber.lock.pressure, 0);
    await press('h');
    await notice(/vacuum outside/i);
    await button(page, 'Reset course').click();
    await notice(/Test cell ready to fill/i);
    await press('b');
    await press('g');
    await press('p');
    await notice(/filling/i);
    await press('Escape');
    await delay(200);
    const pumping = await read();
    assert(pumping.chamber.tether.attached && pumping.chamber.lock.pressure > 0);
    await delay(250);
    assert.deepEqual(await read(), pumping);
    await button(page, 'Reset course').click();
    await phase('Supported');
    const reset = await read();
    assert(!reset.chamber.tether.attached && reset.chamber.lock.inner === 'Sealed');
    assert.equal(reset.chamber.lock.pressure, 0);
    await button(page, 'Back to stage').click();
    await button(page, 'Return to realm selection').click();
    await verifyRealmExit(page);
    report.checks.push({ paused, practice, restored: true }, { interlocked, winch, landed });
  } else if (suite === 'excursions' || suite === 'minimap' || suite === 'wings') {
    await playExcursions({
      page,
      button,
      ready,
      hold,
      from,
      leave,
      output,
      report,
      menu,
      exportVisit,
      profile: profileExcursions,
    });
  } else if (suite === 'hangar') {
    const id = 'character-lab';
    const start = async (label, scenarioId) => {
      await page.locator('[data-launch-id="structure-lab"]').click();
      await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
      await page.getByText('Ready', { exact: true }).waitFor();
      await button(page, label).click();
      await ready(page, id, scenarioId);
      await page.waitForFunction(() => {
        const s = window.eventHorizonLab.status();
        return s.pilotAsset === 'ready' && s.crew.pip === 'ready' && s.crew.socket === 'ready';
      });
    };
    const wait = (field, value, timeout = 20000) =>
      page.waitForFunction(
        ([field, value]) => window.eventHorizonLab.status()[field] === value,
        [field, value],
        { timeout },
      );
    const walk = async (key, axis, value) => {
      const direction = key === 'w' || key === 'a' ? 1 : -1;
      await hold(
        page,
        key,
        ([axis, end, sign]) => {
          const { foot } = window.eventHorizonLab.status();
          return foot && (foot[axis] - end) * sign >= 0;
        },
        [axis, value, direction],
        25000,
      );
      await delay(350);
    };
    const mainStorage = () =>
      page.evaluate(() => [
        localStorage.getItem('event-horizon:main:offline-fleet:v1'),
        localStorage.getItem('event-horizon:realm:event-horizon:profile:v1'),
      ]);
    const initial = await mainStorage();
    for (const outside of profileHangar ? [true] : [false, true]) {
      const label = outside ? 'approach' : 'worn';
      const capture = async (name) => {
        await delay(500);
        if (profileHangar) return;
        await page.screenshot({ path: join(output, `${label}-${name}.jpg`), quality: 93 });
      };
      await start(
        outside ? 'Hangar approach' : 'Worn P-8',
        outside ? 'hangar-approach' : 'worn-p8',
      );
      if (outside) {
        const node = await page.locator('[data-active-realm]').elementHandle();
        assert.equal((await from(page)).leases, 0);
        await engageDocking(page);
        await wait('padStatus', 'landed', 45000);
        await page.waitForFunction(() => window.eventHorizonLab.status().blocked === '');
        assert(await node.evaluate((n) => n.isConnected));
        await node.dispose();
      }
      await prepareSpeech(page);
      const ship = await from(page);
      assert.equal(ship.berth, 'hangar-1');
      assert.equal(ship.leases, 1);
      const canvas = await page.locator('canvas').first().elementHandle();
      if (profileHangar) {
        await menu(page);
        await button(page, 'Record 60 seconds').click();
        await wait('flightPhase', 'flying');
      }
      if (!outside) {
        await page.setViewportSize({ width: 980, height: 600 });
        await button(page, 'Repair Ship').click();
        const pay = page.getByRole('button', { name: /Confirm repair/i });
        const amount = Number((await pay.textContent()).match(/(\d+) CR/)[1]);
        assert(amount > 0);
        await capture('quote');
        await pay.click();
        await wait('ledgerSequence', ship.ledgerSequence + 1);
        const paid = await from(page);
        assert.equal(paid.credits, ship.credits - amount);
        assert.equal(paid.hull, 100);
        assert.equal(paid.fuel, ship.fuel);
        await capture('receipt');
        await page.setViewportSize(options.viewport);
        await page.reload();
        await ready(page, id, 'worn-p8');
        await wait('pilot', 'seated');
        const restored = await from(page);
        for (const field of [
          'shipId',
          'berth',
          'leases',
          'credits',
          'ledgerSequence',
          'hull',
          'fuel',
        ])
          assert.equal(restored[field], paid[field], field);
        report.checks.push({ amount, credits: paid.credits, restored: true });
      }
      await page.keyboard.press('f');
      await wait('pilot', 'walking');
      await page.getByRole('region', { name: 'Walking minimap' }).waitFor();
      assert.equal(await button(page, 'Repair Ship').count(), 0);
      await page.getByLabel('Walking route').selectOption('orbital');
      await wait('destination', 'orbital');
      await capture('deck');
      await walk('w', 'z', 1.45);
      await capture('under-wing');
      await walk('s', 'z', -1.28);
      await page.getByLabel('Walking route').selectOption('ship');
      await wait('destination', 'ship');
      const before = await from(page);
      await page.keyboard.press('f');
      await wait('pilot', 'seated');
      const returned = await from(page);
      assert.equal(returned.camera, ship.camera);
      assert.equal(returned.shipId, ship.shipId);
      assert.equal(returned.leases, 1);
      assert.equal(returned.surface.phase, 'landed');
      await page.keyboard.press('Tab');
      await page.waitForFunction(
        () => window.eventHorizonLab.status().surface.phase === 'taking-off',
      );
      assert.equal((await from(page)).leases, 1);
      await wait('leases', 0, 30000);
      assert.equal((await from(page)).surface.phase, 'flying');
      if (outside) assert(await canvas.evaluate((node) => node.isConnected));
      if (profileHangar) await exportVisit(page, 'visit-profile.json');
      await canvas.dispose();
      report.checks.push({
        label,
        leaseReleased: true,
        continuous: outside,
        draws: before.rendering.draws,
        triangles: before.rendering.triangles,
      });
      await leave(page);
      assert.deepEqual(await mainStorage(), initial);
    }
    if (!profileHangar) {
      await start('Solara Orbital · Gate 01', 'orbital-lounge');
      await wait('pilot', 'walking');
      await prepareSpeech(page);
      const capture = async (name) => page.screenshot({ path: join(output, `lounge-${name}.jpg`) });
      const origin = (await from(page)).foot;
      await capture('arrival');
      const move = async (key, axis, offset) => {
        const sign = key === 'a' || key === 'w' ? -1 : 1;
        await hold(
          page,
          key,
          ([axis, end, sign]) => {
            const { foot } = window.eventHorizonLab.status();
            return foot && (foot[axis] - end) * sign >= 0;
          },
          [axis, origin[axis] + offset, sign],
          15000,
        );
        await delay(350);
      };
      await move('a', 'x', -2.52);
      await move('w', 'z', -1.72);
      const talk = async (who, question) => {
        await wait('target', who);
        await page.keyboard.press('e');
        await wait('interaction', who);
        const dialog = page.getByRole('dialog', {
          name: who === 'pip' ? 'Pip' : 'Socket',
          exact: true,
        });
        await dialog.waitFor();
        await checkSpeech(dialog, `${who}.hangar`);
        const pos = (await from(page)).foot;
        await page.keyboard.down('w');
        await page.keyboard.press('m');
        await page.keyboard.press('e');
        await capture(who);
        await page.keyboard.up('w');
        const still = await from(page);
        assert.equal(still.foot.x, pos.x);
        assert.equal(still.foot.z, pos.z);
        assert.equal(still.interaction, who);
        await page.keyboard.press('Tab');
        assert(await dialog.evaluate((node) => node.contains(document.activeElement)));
        await dialog.getByRole('button', { name: question }).click();
        const replyId = who === 'pip' ? sharedReply.id : 'socket.service';
        await checkSpeech(dialog, replyId);
        if (speechMode) {
          const sequence = (await from(page)).lastInteraction.sequence;
          const previous = await dialog.locator('[data-speech-line]').elementHandle();
          await page.keyboard.press('7');
          await page.waitForFunction((node) => !node.isConnected, previous);
          await previous.dispose();
          await checkSpeech(dialog, replyId);
          assert.equal((await from(page)).lastInteraction.sequence, sequence);
          await page.keyboard.press('0');
        }
        await dialog
          .locator('[data-speech-caption]')
          .filter({ hasText: who === 'pip' ? sharedReply.text : /worn fittings/ })
          .waitFor();
        await page.keyboard.press('Escape');
        await wait('interaction', null);
        await dialog.waitFor({ state: 'hidden' });
      };
      await talk('socket', /How do I repair/i);
      await move('w', 'z', -4.9);
      await talk('pip', sharedReply.question);
      await move('s', 'z', -2.35);
      await move('d', 'x', 3.88);
      await move('w', 'z', -3.54);
      await wait('target', 'freight-crate');
      await button(page, 'E · Inspect freight crate').click();
      await page
        .getByRole('dialog', { name: 'Freight crate' })
        .getByText(/clocks tick/)
        .waitFor();
      await capture('case');
      await page.keyboard.press('Escape');
      report.checks.push({ room: 'Gate 01 Lounge', crew: ['pip', 'socket'], crate: true });
      await leave(page);
    }
  } else if (suite === 'characters') {
    const id = 'character-lab';
    const enterStage = async () => {
      await page.locator('[data-launch-id="structure-lab"]').click();
      await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
      await page.getByText('Ready', { exact: true }).waitFor();
    };
    const capture = async (label) => {
      await delay(300);
      await page.screenshot({ path: join(output, `${label}.jpg`), quality: 92 });
    };
    const storage = () =>
      page.evaluate(() => [
        localStorage.getItem('event-horizon:main:offline-fleet:v1'),
        localStorage.getItem('event-horizon:realm:event-horizon:profile:v1'),
      ]);
    const initial = await storage();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterStage();
    await button(page, 'Play').waitFor();
    await capture('lineup');
    const timeline = page.getByRole('slider', { name: 'Animation position' });
    const animation = page.getByRole('combobox', { name: 'Animation' });
    await button(page, 'Bears').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(await animation.inputValue(), 'Idle');
    await capture('bears-seated');
    await button(page, 'Play motion study').click();
    await page.waitForFunction(
      () => Number(document.querySelector('[aria-label="Animation position"]').value) > 0,
    );
    assert.equal(await animation.inputValue(), 'Study');
    await timeline.fill('460');
    await button(page, 'Play').waitFor();
    await capture('bears-running');
    await button(page, 'Profile').click();
    await capture('bear-profile');
    assert.equal(await timeline.inputValue(), '460');
    await button(page, 'Portrait').click();
    for (const bear of ['Hearth', 'North', 'Gravel', 'Guile']) {
      await page.getByRole('button', { name: new RegExp(`^${bear} `, 'i') }).click();
      await timeline.fill('720');
      await capture(bear);
    }
    await button(page, 'Lineup').click();
    await animation.selectOption('Idle');
    const checkWholeLineup = async (groups, family) => {
      const pages = await groups.locator('option:not([value="all"])').allTextContents();
      const names = pages.flatMap((page) => page.split(' · '));
      await groups.selectOption({ label: 'Whole lineup' });
      await page.getByText('Ready', { exact: true }).waitFor();
      const actors = page.locator('aside section').filter({ hasText: '02 / Actor' });
      const members = actors.getByRole('button').filter({ hasText: /[0-9] m$/ });
      assert.deepEqual(
        (await members.allTextContents()).map((text) => text.replace(/[0-9.]+ m$/, '').trim()),
        names,
      );
      await members.last().click();
      await animation.selectOption('Talk');
      await timeline.fill('430');
      await capture(`${family}-whole`);
      await button(page, 'Profile').click();
      await capture(`${family}-last`);
      await button(page, 'Lineup').click();
      return pages;
    };
    const roster = JSON.parse(
      await readFile(new URL('../src/engine/fleet/roster.json', import.meta.url), 'utf8'),
    );
    const manifest = JSON.parse(
      await readFile(new URL('../src/features/assets/manifest.json', import.meta.url), 'utf8'),
    );
    for (const [family, name, clip] of [
      ['Bear', 'Kettle', 'Study'],
      ['Feline', 'Miso', 'Pounce'],
      ['Primate', 'Bramble', 'Grasp'],
      ['Bird', 'Juniper', 'Fly'],
      ['Reptile', 'Cowl', 'Hood'],
    ]) {
      await button(page, `${family}s`).click();
      const groups = page.getByRole('combobox', { name: `${family} lineup` });
      const choices = await checkWholeLineup(groups, family);
      // A family can have a partially filled final page. Count only shipped rigs.
      const ready = Object.entries(roster).filter(
        ([id, actor]) =>
          actor.folder.startsWith(`${family.toLowerCase()}s/`) &&
          manifest.assets.some((asset) => asset.id === `crew-${id}`),
      );
      assert.equal(choices.length, Math.ceil(ready.length / 4));
      assert.equal(choices.flatMap((group) => group.split(' · ')).length, ready.length);
      for (const [index, names] of choices.entries()) {
        await groups.selectOption(String(index));
        await page.getByText('Ready', { exact: true }).waitFor();
        await capture(`${family}-${index}`);
        if (!names.split(' · ').includes(name)) continue;
        await page.getByRole('button', { name: new RegExp(`^${name} `, 'i') }).click();
        await animation.selectOption(clip);
        await timeline.fill('430');
        await capture(`${name}-${clip}`);
        await button(page, 'Portrait').click();
        await animation.selectOption('Talk');
        const portrait = page.getByRole('img', { name: `${name} reference portrait` });
        await portrait.evaluate((image) => image.decode());
        await capture(`${name}-Talk`);
        await button(page, 'Lineup').click();
      }
      assert(choices.some((names) => names.split(' · ').includes(name)));
      report.checks.push({ family, name, clip, pages: choices.length });
    }
    await button(page, 'Dogs').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(await animation.inputValue(), 'Idle');
    const dogLineup = page.getByRole('combobox', { name: 'Dog lineup' });
    const lineups = (await checkWholeLineup(dogLineup, 'Dog')).length;
    assert.equal(lineups, 5);
    for (let group = 1; group < lineups; group++) {
      await dogLineup.selectOption(String(group));
      await page.getByText('Ready', { exact: true }).waitFor();
      await capture(`dogs-${group}`);
      await animation.selectOption('Run');
      await timeline.fill('250');
      await capture(`dogs-${group}-running`);
    }
    await dogLineup.selectOption('0');
    await page.getByText('Ready', { exact: true }).waitFor();
    assert.equal(await animation.inputValue(), 'Idle');
    report.checks.push({ bearStudy: true, backToDogs: true, dogLineups: lineups });
    await button(page, 'Profile').click();
    await animation.selectOption('Run');
    await button(page, 'Play').click();
    await page.waitForFunction(
      () => Number(document.querySelector('[aria-label="Animation position"]').value) > 0,
    );
    await timeline.press('Home');
    await button(page, 'Play').waitFor();
    await timeline.fill('250');
    await capture('planted');
    assert.equal(await timeline.inputValue(), '250');
    await timeline.fill('750');
    await capture('opposite');
    assert.equal(await timeline.inputValue(), '750');
    await animation.selectOption('Jump');
    await timeline.fill('385');
    await capture('jump-profile');
    await animation.selectOption('Idle');
    await button(page, 'Lineup').click();
    const walking = page.locator('[data-walk]');
    const pose = async () => JSON.parse(await walking.getAttribute('data-walk'));
    const until = async (field, comparison, value) =>
      page.waitForFunction(
        ([key, op, expected]) => {
          const sample = document.querySelector('[data-walk]')?.dataset.walk;
          if (!sample) return false;
          const input = JSON.parse(sample)[key];
          const actual = key === 'orbit' ? Math.abs(input) : input;
          return op === '>'
            ? actual > expected
            : op === '<'
              ? actual < expected
              : actual === expected;
        },
        [field, comparison, value],
      );
    await button(page, 'Collision course').click();
    await walking.waitFor();
    await capture('course');
    await page.keyboard.down('Space');
    await until('gait', '=', 'Jump');
    await until('y', '>', 0.4);
    await capture('course-jump');
    await until('grounded', '=', true);
    await delay(260);
    assert.equal((await pose()).y, 0);
    await page.keyboard.up('Space');
    await page.keyboard.down('w');
    await until('gait', '=', 'Walk');
    await page.keyboard.down('Shift');
    await until('gait', '=', 'Run');
    await until('speed', '>', 4);
    await page.keyboard.press('Space');
    await until('grounded', '=', false);
    await until('grounded', '=', true);
    await until('z', '<', 1.33);
    await capture('course-stairs');
    await until('z', '<', -4.1);
    await until('blocked', '=', 'solid');
    const corner = await pose();
    assert.equal(corner.y, 0.45);
    await page.keyboard.up('Shift');
    await page.keyboard.up('w');
    await page.keyboard.down('ArrowLeft');
    await until('orbit', '>', 2.95);
    await page.keyboard.up('ArrowLeft');
    await capture('crate-camera');
    assert((await pose()).distance > 1);
    await page.keyboard.press('c');
    await until('orbit', '<', 0.1);
    await page.keyboard.down('s');
    await until('z', '>', -4);
    await page.keyboard.press('Escape');
    await button(page, 'Resume').waitFor();
    const paused = await pose();
    await delay(350);
    assert.deepEqual(await pose(), paused);
    await page.keyboard.press('Escape');
    await until('gait', '=', 'Idle');
    await page.keyboard.up('s');
    await button(page, 'Reset course').click();
    await until('z', '=', 4.7);
    await page.keyboard.down('ArrowUp');
    await until('pitch', '>', 0.65);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.down('d');
    await until('x', '>', 0.4);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await until('speed', '=', 0);
    await page.keyboard.up('d');
    assert((await pose()).x < 1.6);
    await button(page, 'Back to stage').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    report.checks.push({ corner, pauseAndBlur: true });
    await page.setViewportSize({ width: 980, height: 600 });
    await page.getByRole('button', { name: /^Pip/i }).click();
    await button(page, 'Moving station').click();
    await until('origin', '=', 1024);
    const rebase = await pose();
    assert.equal(rebase.z, 4.7);
    assert.equal(rebase.speed, 0);
    await page.keyboard.down('w');
    await until('gait', '=', 'Walk');
    await page.keyboard.up('w');
    await capture('moving-station');
    await button(page, 'Back to stage').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await page.setViewportSize(options.viewport);
    await page.getByRole('button', { name: /^Flight pilot/i }).click();
    report.checks.push({ rebase });
    await button(page, 'Profile').click();
    await capture('profile');
    await button(page, 'Twins').click();
    await page.getByRole('combobox', { name: 'Animation' }).selectOption('Talk');
    await button(page, 'Play').click();
    await capture('independent');
    await button(page, 'Pause').click();
    for (const name of ['Pip', 'Flight pilot', 'Socket']) {
      await page.getByRole('button', { name: new RegExp(`^${name}`, 'i') }).click();
      await button(page, 'Profile').click();
      await capture(`profile-${name.split(' ')[0]}`);
      await button(page, 'Portrait').click();
      await capture(name.split(' ')[0]);
      await button(page, 'Cockpit').click();
      const gap = page.getByText(/^Headroom /);
      await gap.waitFor();
      const stock = await gap.textContent();
      assert.match(stock, /Headroom 0\./);
      await button(page, 'Paw controls · mockup').click();
      const pads = await page.getByText(/^Pad height /).textContent();
      await capture(`canopy-${name.split(' ')[0]}`);
      report.checks.push({ name, stock, pads });
    }
    await button(page, 'Berth').click();
    await page.getByText(/^Gear gap 4\.60/).waitFor();
    await capture('deck');
    await button(page, 'Service platform · mockup').click();
    await capture('support');
    await button(page, 'Lineup').click();
    await page.getByRole('button', { name: /^Flight pilot/i }).click();
    await button(page, 'Play').click();
    await page.getByRole('combobox', { name: 'Animation' }).selectOption('Walk');
    for (const light of ['Hangar', 'Daylight', 'Night']) {
      await button(page, light).click();
      for (const view of ['Lineup', 'Profile', 'Cockpit']) {
        await button(page, view).click();
        await capture(`${light}-${view}`);
      }
    }
    await page.setViewportSize({ width: 980, height: 600 });
    await button(page, 'Reset stage').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await capture('small');
    await leave(page);
    await enterStage();
    await button(page, 'Landed P-8').click();
    await ready(page, id, 'landed-p8');
    assert.equal((await from(page)).surface.phase, 'landed');
    const landed = await from(page);
    assert.equal(landed.berth, 'hangar-1');
    assert.equal(landed.leases, 1);
    const full = landed.hull;
    const pilot = async (mode, camera = landed.camera) => {
      await page.waitForFunction((wanted) => {
        const state = window.eventHorizonLab.status();
        return state.pilot === wanted && state.pilotAsset === 'ready';
      }, mode);
      const current = await from(page);
      for (const field of ['shipId', 'leases', 'ships', 'fuel', 'berth', 'hull'])
        assert.equal(current[field], landed[field], field);
      assert.equal(current.surface.phase, 'landed');
      assert.equal(current.camera, camera);
      return current;
    };
    await pilot('seated');
    await capture('seated-small');
    await page.setViewportSize(options.viewport);
    await page.keyboard.press('o');
    await page.keyboard.press('f');
    assert.match((await pilot('seated')).blocked, /obstructed/);
    await page.keyboard.press('o');
    await page.keyboard.press('f');
    await pilot('exiting');
    await page.waitForFunction(() => window.eventHorizonLab.status().accessTime > 0.6);
    await page.keyboard.press('o');
    await page.waitForFunction(() => !!window.eventHorizonLab.status().blocked);
    await capture('blocked');
    await page.keyboard.press('f');
    assert((await pilot('exiting')).blocked);
    await page.keyboard.press('o');
    await pilot('walking');
    await page.keyboard.press('f');
    await pilot('seated');
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().accessTime > 1.3);
    await page.keyboard.press('Escape');
    const pausedAccess = (await from(page)).accessTime;
    await delay(400);
    assert.equal((await from(page)).accessTime, pausedAccess);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.eventHorizonLab.status().accessTime > 2.65);
    await capture('cockpit-hop');
    await page.waitForFunction(() => window.eventHorizonLab.status().accessTime > 4.35);
    await capture('wing');
    await page.waitForFunction(() => window.eventHorizonLab.status().accessTime > 5.85);
    await capture('jump-out');
    await pilot('walking');
    await page.keyboard.press('Tab');
    await hold(
      page,
      'ArrowLeft',
      () => Math.abs(window.eventHorizonLab.status().foot.orbit - Math.PI) > 0.88,
    );
    await capture('deck-pilot');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.eventHorizonLab.status().grounded === false);
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.eventHorizonLab.status().grounded === true);
    assert.equal((await from(page)).pilot, 'walking');
    await page.keyboard.press('m');
    await button(page, 'GO').waitFor();
    assert(await button(page, 'GO').isDisabled());
    await page.keyboard.press('Escape');
    await hold(page, 'w', () => window.eventHorizonLab.status().foot.x > 3.47);
    await delay(400);
    const onFoot = await pilot('walking');
    await page.reload();
    await ready(page, id, 'landed-p8');
    assert.deepEqual((await pilot('walking')).foot, onFoot.foot);
    await page.keyboard.press('f');
    await pilot('entering');
    await page.waitForFunction(() => window.eventHorizonLab.status().accessTime < 3.45);
    await capture('boarding');
    await pilot('seated');
    await capture('returned');
    report.checks.push({ roundTrip: true, restored: onFoot.foot, lease: landed.berth });
    if (process.env.BOARDING_CYCLES === '10') {
      await page.keyboard.press('c');
      await page.waitForFunction(() => window.eventHorizonLab.status().camera === 'cockpit');
      await capture('cockpit-before');
      for (let cycle = 1; cycle <= 10; cycle++) {
        await page.keyboard.press('f');
        await pilot('walking', 'cockpit');
        await delay(500);
        const { draws, triangles, geometries, textures } = (await from(page)).rendering;
        await page.keyboard.press('f');
        await pilot('seated', 'cockpit');
        report.checks.push({ cycle, draws, triangles, geometries, textures });
        console.log('Boarding cycle', cycle, { draws, triangles, geometries, textures });
      }
      await capture('cockpit-after');
    }
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => window.eventHorizonLab.status().surface.phase !== 'landed');
    await scenario(page, id, 'worn-p8');
    const worn = await from(page);
    assert.equal(worn.surface.phase, 'landed');
    assert(worn.hull < full);
    assert.equal(worn.berth, 'hangar-1');
    assert.notEqual(worn.shipId, landed.shipId);
    await scenario(page, id, 'hangar-approach');
    const approach = await from(page);
    assert.equal(approach.surface.phase, 'flying');
    assert.equal(approach.hull, full);
    assert.equal(approach.leases, 0);
    await leave(page);
    assert.deepEqual(await storage(), initial);
    report.checks.push({ full, worn: worn.hull, initialStoragePreserved: true });
  } else if (suite === 'exposure-benchmark') {
    await measureExposure(page, base, report, { ready, button, output });
  } else if (suite === 'atmosphere-exposure') {
    await playExposure(page, base, output, report, { enter, leave, menu, ready, button, scenario });
  } else if (suite === 'indirect-lighting') {
    await playIndirectLighting(page, base, output, report);
  } else if (suite === 'artificial-lighting') {
    await playArtificialLighting(page, base, output, report);
  } else if (suite === 'dynamic-shadows') {
    await playDynamicShadows(page, base, output, report);
  } else if (suite === 'galaxy-lighting') {
    await playGalaxyLighting(page, base, output, report);
  } else if (suite === 'lighting') {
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
    const cdp = await page.context().newCDPSession(page);
    const checkBrowserActions = async (target, nativeText = false) => {
      const allowed = await target.evaluate((node) => {
        const options = { bubbles: true, cancelable: true };
        return {
          contextMenu: node.dispatchEvent(new MouseEvent('contextmenu', { ...options, button: 2 })),
          middle: node.dispatchEvent(new MouseEvent('mousedown', { ...options, button: 1 })),
          zoom: node.dispatchEvent(new WheelEvent('wheel', { ...options, ctrlKey: true })),
          scroll: node.dispatchEvent(new WheelEvent('wheel', { ...options, deltaY: 100 })),
        };
      });
      assert.deepEqual(allowed, {
        contextMenu: nativeText,
        middle: nativeText,
        zoom: false,
        scroll: true,
      });
    };
    const checkPinch = async (target) => {
      const box = await target.boundingBox();
      assert(box);
      const scale = () => page.evaluate(() => window.visualViewport.scale);
      const before = await scale();
      await cdp.send('Input.synthesizePinchGesture', {
        x: Math.round(box.x + box.width / 2),
        y: Math.round(box.y + box.height / 2),
        scaleFactor: 1.75,
        gestureSourceType: 'mouse',
      });
      assert.equal(await scale(), before, 'Trackpad pinch changed the page zoom');
    };
    const fullscreen = (active) =>
      page.waitForFunction((wanted) => Boolean(document.fullscreenElement) === wanted, active);
    const toggle = page.getByRole('button', { name: /^Fullscreen/i });
    const exit = page.getByRole('button', { name: /^Exit fullscreen/i });
    const press = (key) => page.keyboard.press(key);
    await page.setViewportSize({ width: 1024, height: 640 });
    report.viewport = page.viewportSize();
    await page.getByRole('searchbox').focus();
    await checkBrowserActions(page.getByRole('searchbox'), true);
    await checkBrowserActions(toggle);
    await checkPinch(page.getByRole('searchbox'));
    await press('Alt+Enter');
    assert.equal(await page.evaluate(() => document.fullscreenElement), null);
    await toggle.click();
    await fullscreen(true);
    await exit.waitFor();
    await page.screenshot({ path: join(output, 'fullscreen-launcher.png') });
    await enter(page, 'transition-range');
    const canvas = page.locator('canvas').first();
    const cursor = () => canvas.evaluate((node) => getComputedStyle(node).cursor);
    await canvas.hover();
    await checkBrowserActions(canvas);
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('canvas')).cursor === 'none',
    );
    await page.mouse.move(450, 320);
    assert.notEqual(await cursor(), 'none');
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
      const search = page.getByRole('combobox', { name: 'Search destinations' });
      await checkBrowserActions(search, true);
      await checkBrowserActions(page.getByRole('dialog'));
      await checkPinch(search);
      assert.notEqual(await cursor(), 'none');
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
      await menu(page, 'Controls');
      const controls = page.getByRole('tabpanel', { name: 'Controls' });
      await checkBrowserActions(controls);
      await checkPinch(controls);
      await controls.hover();
      await page.mouse.wheel(0, 180);
      await page.waitForFunction(
        () => document.getElementById('flight-menu-panel-controls').scrollTop > 0,
      );
      await menu(page, 'Flight');
      await button(page, 'Map').click();
      await page.getByRole('dialog', { name: 'Navigation map' }).waitFor();
      await close.click();
      await page.getByRole('region', { name: 'Ship configuration' }).waitFor();
      if (active && (await exit.isVisible())) await exit.click();
      await fullscreen(false);
      if (active) await button(page, 'Resume').click();
      else await press('Escape');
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
    const cards = page.locator('[data-launch-id]');
    await search.fill('Performance');
    await button(page, 'Enter Performance').waitFor();
    await search.fill('Characters & Interiors');
    await button(page, 'Inspect characters · Character stage').waitFor();
    await button(page, 'Enter Characters & Walking').waitFor();
    assert.equal(await cards.count(), 2);
    await search.fill('Cities & Weather');
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute('data-realm-id'), 'capital-lab');
    await search.fill('main universe');
    await button(page, 'Resume Main Universe').waitFor();
    await search.fill('missing realm');
    assert.equal(await cards.count(), 0);
    assert.equal(await button(page, 'Next realm').count(), 0);
    await search.fill('');
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (image) => image.decode()));
    });
    const labsGrid = page.getByRole('region', { name: 'Test Realms' }).locator('[data-launch-id]');
    assert.equal(await labsGrid.count(), 11);
    await search.blur();
    await page.screenshot({ path: join(output, 'launcher.png'), fullPage: true });
    await cards.first().press('ArrowRight');
    assert(await labsGrid.first().evaluate((node) => node === document.activeElement));
    await page.keyboard.press('ArrowDown');
    assert(await labsGrid.nth(4).evaluate((node) => node === document.activeElement));
    await page.keyboard.press('ArrowUp');
    assert(await labsGrid.first().evaluate((node) => node === document.activeElement));
    await page.setViewportSize({ width: 980, height: 600 });
    const edge = (name, disabled) => page.getByRole('button', { name, disabled }).waitFor();
    await edge('Previous realm', true);
    await labsGrid.first().hover();
    await page.mouse.wheel(120, 0);
    await edge('Previous realm', false);
    await page.mouse.wheel(0, -240);
    await edge('Previous realm', true);
    await button(page, 'Next realm').click();
    await page.waitForFunction(() => {
      const second = document.querySelector('[data-launch-id="combat-arena"]');
      return Math.abs(second.offsetLeft - second.parentElement.scrollLeft) < 1;
    });
    await labsGrid.nth(1).press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await edge('Next realm', true);
    await page.keyboard.press('ArrowRight');
    assert(
      await page
        .locator('[data-launch-id="structure-lab"]')
        .evaluate((node) => node === document.activeElement),
    );
    await page.keyboard.press('End');
    assert(await cards.last().evaluate((node) => node === document.activeElement));
    await page.keyboard.press('Home');
    assert(await cards.first().evaluate((node) => node === document.activeElement));
    await page.keyboard.press('ArrowRight');
    await edge('Previous realm', true);
    await page.setViewportSize(options.viewport);
    await page.route(
      '**/src/app/App.tsx*',
      async (route) => {
        await delay(600);
        await route.continue().catch(() => {});
      },
      { times: 1 },
    );
    await page.locator('[data-realm-id="planetary-lab"]').click();
    await loading(page).getByText('Loading Planets & Terrain…').waitFor();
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
          await page.getByText('Main Universe / Vesper', { exact: true }).waitFor();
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
  } else if (suite === 'field-walk') {
    const key = 'event-horizon:main:offline-fleet:v1';
    const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const press = (code) => page.keyboard.press(code);
    const exit = button(page, 'F · Exit ship');
    const board = button(page, 'F · Board Peregrine');
    await enter(page, mainId);
    await page.getByText('Flight active', { exact: true }).waitFor();
    const body = process.env.FIELD_BODY ?? 'Pelagos';
    await press('m');
    await button(page, `Target ${body}`).click();
    await press('Enter');
    const takeoff = page.getByRole('button', { name: /^Take off\b/i });
    await takeoff.waitFor({ timeout: 230000 });
    await page.screenshot({ path: join(output, 'field-landed.jpg') });
    await exit.waitFor({ timeout: 40000 });
    const conditions = page.getByLabel('Surface conditions');
    const outside = await conditions.textContent();
    let protectedHealth;
    const health = () => conditions.getByLabel('Pilot health').evaluate((meter) => meter.value);
    if (body === 'Lyra') {
      assert.match(outside, /vacuum[\s\S]*12 HP\/s/i);
      await button(page, 'Equip Pressure suit').click();
      await conditions.getByText(/Outside.*cold.*2 HP/i).waitFor();
      if (speechMode === 'playing') await button(page, 'Equip Expedition suit').click();
    }
    const before = await read();
    assert.equal(before.parked.body, body.toLowerCase());
    assert.equal(before.parked.station, null);
    await press('f');
    await board.waitFor({ timeout: 40000 });
    if (body === 'Lyra') {
      if (speechMode === 'playing') {
        const suit = page.locator('[data-comms="suit"]');
        await suit.waitFor();
        await suit.waitFor({ state: 'hidden' });
        await press('y');
        await press('5');
        const panel = page.getByRole('complementary', { name: 'Crew radio' });
        await checkSpeech(panel, pip.radio.id);
        const caption = panel.locator('[data-radio-caption]');
        await caption.filter({ hasText: /Pip here/ }).waitFor();
        await press('h');
        await page
          .locator('[data-comms="warning"]')
          .filter({ hasText: /exposure/i })
          .waitFor();
        await panel.locator('[data-playback="interrupted"]').waitFor();
        const held = await caption.textContent();
        await delay(700);
        assert.equal(await caption.textContent(), held);
        await page.screenshot({ path: join(output, 'suit-warning.jpg') });
        await checkSpeech(panel, pip.radio.id);
        await button(page, 'Equip Pressure suit').click();
        await panel.locator('[data-playback="ended"]').waitFor();
        assert.equal(await caption.textContent(), pip.radio.text);
        await press('y');
        report.checks.push({ suitInterrupt: true, held });
      }
      await page.waitForFunction(
        () => document.querySelector('meter[aria-label="Pilot health"]')?.value < 99,
      );
      await page.screenshot({ path: join(output, 'field-exposure.jpg') });
      await press('h');
      await conditions.getByText('Safe for current conditions').waitFor();
      protectedHealth = await health();
      assert(protectedHealth > 0 && protectedHealth < 99);
      assert.equal(
        await button(page, 'Equip Expedition suit').getAttribute('aria-pressed'),
        'true',
      );
      await press('Space');
      await board.waitFor({ state: 'hidden' });
      await delay(1900);
      await page.screenshot({ path: join(output, 'field-jump.jpg') });
      await board.waitFor();
    }
    const rangeReached = ([metres, sign]) => {
      const match = document.body.textContent.match(/Exit point · ([0-9.]+) m/);
      return match && (Number(match[1]) - metres) * sign >= 0;
    };
    await page.keyboard.down('Shift');
    await hold(page, 'a', rangeReached, [95, 1], 90000);
    await page.keyboard.up('Shift');
    await delay(500);
    await page.screenshot({ path: join(output, 'field-walk.jpg') });
    await page.reload();
    await enter(page, mainId);
    await page.getByText(/WASD Walk/).waitFor();
    const saved = await read();
    assert.deepEqual(saved.parked.direction, before.parked.direction);
    assert.deepEqual(saved.parked.orientation, before.parked.orientation);
    assert.equal(saved.activeId, before.activeId);
    assert.equal(saved.parked.destination, undefined);
    assert(saved.parked.walkingFrame);
    if (body === 'Lyra') {
      assert.equal(saved.surfaceSuit, 'expedition');
      assert.equal(Math.ceil(saved.parked.pilotHealth), protectedHealth);
      assert.equal(await health(), protectedHealth);
      assert.equal(
        await button(page, 'Equip Expedition suit').getAttribute('aria-pressed'),
        'true',
      );
    }
    await page.waitForFunction(rangeReached, [94, 1]);
    assert.equal(await board.count(), 0);
    await page.setViewportSize({ width: 1100, height: 700 });
    await delay(700);
    await page.screenshot({ path: join(output, 'field-resumed.jpg') });
    await page.keyboard.down('Shift');
    await hold(page, 'd', rangeReached, [5, -1], 90000);
    await page.keyboard.up('Shift');
    await hold(page, 'd', () => document.body.textContent.includes('F · Board Peregrine'));
    await delay(250);
    await press('f');
    await exit.waitFor({ timeout: 40000 });
    await press('Tab');
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).parked === null, key);
    await takeoff.waitFor({ state: 'hidden' });
    report.checks.push({
      body: saved.parked.body,
      outside,
      walkedMetres: 95,
      reloaded: true,
      takeoff: true,
    });
    await leave(page);
  } else if (suite === 'main-flight') {
    await enter(page, mainId);
    assert.equal(await from(page), undefined);
    await page.keyboard.press('m');
    const overview = button(page, 'Overview');
    const columns = ['Galaxy chart', 'Local system chart', 'Planet survey'].map((name) =>
      page.getByRole('region', { name, exact: true }),
    );
    const checkOverview = async () => {
      assert.equal(await overview.getAttribute('aria-pressed'), 'true');
      let edge = 0;
      for (const column of columns) {
        const bounds = await column.boundingBox();
        assert(bounds && bounds.x >= edge - 1 && bounds.width > 0);
        edge = bounds.x + bounds.width;
      }
    };
    await button(page, 'Select Vesper').waitFor();
    await checkOverview();
    await button(page, 'Select Vesper').click();
    await button(page, 'Preview Rime').click();
    await selectRimeSurvey(page);
    assert.equal(await button(page, 'Preview Rime').getAttribute('aria-pressed'), 'true');
    await page.screenshot({ path: join(output, 'route-overview.jpg') });
    for (const [index, label] of ['Galaxy', 'Local system', 'Planet'].entries()) {
      const expand = button(page, `Expand ${label}`);
      await expand.focus();
      await page.keyboard.press('Enter');
      const restore = button(page, 'Restore overview');
      await restore.waitFor();
      assert(await restore.evaluate((node) => node === document.activeElement));
      for (const [i, column] of columns.entries())
        assert.equal(await column.isVisible(), i === index);
      assert.equal(await button(page, 'GO').count(), 1);
      await page.keyboard.press('Space');
      await expand.waitFor();
      await checkOverview();
      await page.getByText('Vesper → Rime → Rime Survey', { exact: true }).waitFor();
    }
    await page.keyboard.press('Escape');
    await page.keyboard.press('m');
    await button(page, 'Target Pelagos').waitFor();
    assert.equal(await button(page, 'Target Pelagos').getAttribute('aria-pressed'), 'true');
    await checkOverview();
    await page.keyboard.press('Escape');
    report.checks.push({ overview: true, expandAndRestore: 3, remotePreview: 'Rime Survey' });
    await page.getByRole('meter', { name: 'Throttle' }).waitFor();
    assert.equal(await button(page, 'Switch Sublight or Combat mode').count(), 0);
    const drive = button(page, 'Drive page');
    const landing = page.getByRole('region', { name: 'Landing guidance' });
    assert.equal(await drive.getAttribute('aria-pressed'), 'false');
    assert.equal(await landing.count(), 0);
    await page.screenshot({ path: join(output, 'cruise.jpg') });
    await drive.click();
    await page.getByRole('region', { name: 'Drive instruments' }).getByText('Fuel burn').waitFor();
    assert.equal(await landing.count(), 0);
    await page.screenshot({ path: join(output, 'drive.jpg') });
    await page.keyboard.press('6');
    await page
      .getByRole('region', { name: 'Route instruments' })
      .getByText(/free berths/)
      .waitFor();
    await button(page, 'Return to flight').click();
    const speed = page.locator('output[aria-label="Speed"]');
    const readSpeed = async () => Number(await speed.textContent());
    await page.keyboard.down('w');
    await page.waitForFunction(
      () => Number(document.querySelector('output[aria-label="Speed"]')?.textContent) > 40,
    );
    await page.keyboard.up('w');
    await delay(500);
    const cruise = await readSpeed();
    await page.keyboard.press('g');
    await page.keyboard.press('Shift');
    await delay(500);
    assert(Math.abs((await readSpeed()) - cruise) <= 1);
    await page.keyboard.press('s');
    await page.keyboard.press('s');
    await page.waitForFunction(
      () => Number(document.querySelector('output[aria-label="Speed"]')?.textContent) < 1,
    );
    await engageDocking(page);
    await button(page, 'Release autopilot').waitFor();
    await landing.waitFor();
    await page.waitForFunction(
      () => Number(document.querySelector('output[aria-label="Speed"]')?.textContent) > 35,
    );
    await page.keyboard.press('s');
    await page.keyboard.press('s');
    await button(page, 'Resume autopilot').waitFor();
    await page.screenshot({ path: join(output, 'hold.jpg') });
    await page.keyboard.press('w');
    await button(page, 'Release autopilot').waitFor();
    await page.getByText(/^LANDED /).waitFor({ timeout: 125000 });
    await button(page, 'F · Exit ship').waitFor();
    await page.screenshot({ path: join(output, 'landed.jpg') });
    await button(page, 'Refuel').click();
    await page.keyboard.press('c');
    const terminal = page.locator('[data-deck-terminal="berth"]');
    await terminal.waitFor();
    await page.keyboard.press('5');
    await terminal.waitFor({ state: 'detached' });
    await button(page, 'Return to flight').click();
    const recharge = button(terminal, 'Recharge shields');
    await recharge.focus();
    await page.keyboard.press('Enter');
    await terminal.waitFor();
    await page.screenshot({ path: join(output, 'services.jpg') });
    report.checks.push({
      cruise,
      hold: true,
      resumed: true,
      landed: 'Solara Orbital',
      services: ['Refuel', 'Recharge shields'],
    });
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
      // The recessed cockpit presents parked actions on the in-world panel.
      // Return to the chase HUD for its keyboard cues and Take off button.
      await returnFromCockpit(page);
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
    await button(page, 'Planet page').click();
    await page.getByRole('region', { name: 'Planet instruments' }).getByText('Gravity').waitFor();
    await page.keyboard.press('0');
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
    // Preserve the high-speed terrain coverage across changes in drive tuning.
    await hold(page, 'w', () => window.eventHorizonLab.status().speed > 2750, null, 90000);
    for (let frame = 0; frame < 14; frame++) {
      const sample = await from(page);
      assert.equal(sample.rendering.workerFailures, 0);
      assert(sample.rendering.terrainPatches >= 6);
      boost.push(sample);
      await delay(570);
    }
    assert(
      boost.some((sample) => sample.speed > 2750),
      'Expected a high-speed biome traverse.',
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
        .getByText('The graphics context was lost. Choose a start to fly again.', {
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
    await scenario(page, 'combat-arena', 'arena');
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
    const search = page.getByRole('combobox', { name: 'Search destinations' });
    await search.waitFor();
    assert(await search.evaluate((node) => node === document.activeElement));
    await page.keyboard.type('mixxyz');
    assert.equal(await search.inputValue(), 'mixxyz');
    await page.keyboard.press('Enter');
    await page.getByText('No destinations found').waitFor();
    await search.fill('Rime Survy');
    await page.keyboard.press('Enter');
    await page.getByText('Vesper → Rime → Rime Survey', { exact: true }).waitFor();
    await page.keyboard.press('Shift+Tab');
    assert(await page.getByRole('dialog').locator(':focus').count());
    await page.keyboard.press('/');
    await page.keyboard.type('Vespr');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.getByText('Hyperspace → Manual flight', { exact: true }).waitFor();
    await page.keyboard.press('/');
    await page.keyboard.type('Pelgaos');
    await page.getByRole('option', { selected: true, name: /^Pelagos Solara/i }).click();
    await page.getByText('Solara → Pelagos', { exact: true }).waitFor();
    const galaxyCrew = button(page, 'Select Solara');
    const localCrew = button(page, 'Chart target Pelagos');
    const listCrew = button(page, 'Target Pelagos');
    const roster = page.getByRole('region', { name: 'Crew in system' });
    const checkCrew = async (group) => {
      const names = await group.locator('img').evaluateAll(async (images) => {
        await Promise.all(images.map((image) => image.decode()));
        return images.map((image) => image.alt);
      });
      assert.deepEqual(names, ['Pip', 'Socket', 'Juniper']);
    };
    await checkCrew(localCrew);
    await checkCrew(listCrew);
    await listCrew.getByRole('img', { name: 'Pip' }).click();
    await button(page, 'Galaxy').click();
    await checkCrew(galaxyCrew);
    await checkCrew(roster);
    await galaxyCrew.getByRole('img', { name: 'Socket' }).click();
    await button(page, 'Local system').click();
    assert.equal(await listCrew.getAttribute('aria-pressed'), 'false');
    await localCrew.getByRole('img', { name: 'Juniper' }).click();
    assert.equal(await listCrew.getAttribute('aria-pressed'), 'true');
    await button(page, 'Galaxy').click();
    await galaxyCrew.click();
    const go = button(page, 'GO');
    assert.equal(await go.count(), 1);
    assert(await go.isDisabled());
    await page.keyboard.press('Enter');
    await button(page, 'Select Vesper').focus();
    await page.keyboard.press('Space');
    assert.equal(await roster.count(), 0);
    await button(page, 'Local system').click();
    await button(page, 'Preview Rime').waitFor();
    assert.equal(
      await page.getByRole('region', { name: 'Local system chart' }).locator('img').count(),
      0,
    );
    assert(await go.isEnabled());
    await page.getByText('Hyperspace → Manual flight', { exact: true }).waitFor();
    assert(await button(page, 'Planet').isDisabled());
    await button(page, 'Preview Rime').click();
    await button(page, 'Planet').click();
    await page.getByRole('button', { name: /^Rotate Rime/ }).waitFor();
    await page.getByText('Hyperspace → Land', { exact: true }).waitFor();
    await selectRimeSurvey(page);
    assert.equal(
      await page.getByRole('button', { name: /^(Target|Autopilot to) spaceport/ }).count(),
      0,
    );
    await button(page, 'Galaxy').click();
    await page.getByText('Vesper → Rime → Rime Survey', { exact: true }).waitFor();
    await button(page, 'Select Aether').click();
    assert(await button(page, 'Planet').isDisabled());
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
        const tunnel = (await from(page)).rendering;
        assert.equal(tunnel.exposure, 1);
        assert.equal(tunnel.fogDensity, 0);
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
      const { speed, rendering } = await from(page);
      assert.equal(rendering.fogDensity, 0);
      assert.ok(rendering.exposure >= 1 && rendering.exposure <= 1.32);
      assert(
        Math.abs(speed - (await from(page)).maximumSpeed) < 1,
        'Expected fitted maximum speed after arrival',
      );
      await page.locator('meter[aria-label="Throttle"][value="1"]').waitFor({ state: 'attached' });
      await page
        .getByRole('region', { name: 'Flight telemetry' })
        .getByText('THR 100%', { exact: true })
        .waitFor();
      report.checks.push({
        arrival: id,
        exposure: rendering.exposure,
        fogDensity: rendering.fogDensity,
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
    await page.getByText('Main Universe / Vesper', { exact: true }).waitFor();
    await leave(page);
    await enter(page, 'sandbox');
    await menu(page);
    await page.getByRole('spinbutton', { name: 'Asteroid count' }).fill('2');
    await restart(page, 'Start scenario', 'sandbox', 'field');
    assert.equal((await from(page)).asteroidCount, 2);
    await leave(page);
    await enter(page, mainId);
    await menu(page, 'Flight');
    await page.getByText('Main Universe / Vesper', { exact: true }).waitFor();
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
      assert.equal(id, 'combat-arena', 'Patrol capture requires Combat Arena.');
      await page.getByRole('spinbutton', { name: 'Hostile count' }).fill(String(patrolCount));
      await button(page, 'Stage patrol').click();
      assert.equal((await from(page)).hostiles, patrolCount);
    }
    const stopCpu =
      process.env.BENCH_CPU_PROFILE === '1'
        ? await beginCpuSamples(page, output, `${id}-${selected}`)
        : null;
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
      return { started, samples, timer: setInterval(sample, 500) };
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
    if (process.env.RENDER_PROFILE || stopCpu) {
      const [start, end] = await flight.evaluate(({ started }) => [started, performance.now()]);
      if (stopCpu) report.cpuSamples = await stopCpu(start, end);
      if (process.env.RENDER_PROFILE)
        report.profile = await collectProfile(page, start, end, 'flight', output);
    }
    await flight.dispose();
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
  } else if (suite === 'network' || suite === 'lighting-network') {
    const lighting = suite === 'lighting-network';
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
    if (lighting) await connect(page, 'transition-range', 'Control Pilot', 'control');
    else await connect(page, mainId, 'Main Pilot');
    await connect(alpha, 'transition-range', 'Lab Pilot', 'verification');
    await connect(wing, 'transition-range', 'Lab Wing', 'verification');
    const states = await Promise.all([from(alpha), from(wing)]);
    assert(states[0].network.room);
    assert.equal(states[0].network.room, states[1].network.room);
    await wing.getByText('Shared sector / 2 pilots / PvP enabled', { exact: true }).waitFor();
    if (lighting) {
      assert.notEqual((await from(page)).network.room, states[0].network.room);
      await delay(2500);
      report.checks.push({ lighting: await compareNetworkLighting([alpha, wing]) });
      await alpha.screenshot({ path: join(output, 'alpha.png') });
      await wing.screenshot({ path: join(output, 'wing.png') });
    }
    await leave(wing);
    await alpha.bringToFront();
    await alpha.getByText('Shared sector / 1 pilots / PvP enabled', { exact: true }).waitFor();
    await alpha.keyboard.press('m');
    await button(alpha, 'Galaxy').click();
    await button(alpha, 'Select Vesper').click();
    await button(alpha, 'Local system').click();
    await button(alpha, 'Preview Rime').click();
    await button(alpha, 'Planet').click();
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
    report.checks.push({ transferredTo: destination.systemId, changedRoom: true });
    try {
      await alpha.waitForFunction(
        () => window.eventHorizonLab?.status().padStatus === 'landed',
        null,
        { timeout: 240000 },
      );
    } catch (error) {
      // The default failure screenshot belongs to the wing, not the transferring client.
      const state = await from(alpha);
      report.checks.push({
        system: state.systemId,
        sameRoom: state.network.room === destination.network.room,
        status: state.network.status,
        speed: state.speed,
        altitude: state.surface.altitude,
        padStatus: state.padStatus,
        notice: state.notice,
      });
      await alpha.screenshot({ path: join(output, 'arrival-timeout.png') });
      throw error;
    }
    await alpha.getByText('Rime Survey Spaceport', { exact: true }).waitFor();
    const docked = await from(alpha);
    assert.equal(docked.network.room, destination.network.room);
    assert.equal(docked.network.status, 'online');
    await alpha.screenshot({ path: join(output, 'rime-survey-docked.png') });
    await page.bringToFront();
    await page.getByText('Shared sector / 1 pilots / PvP enabled', { exact: true }).waitFor();
    report.checks.push({
      sharedTestRoom: states[0].network.room,
      transferredTo: destination.systemId,
      arrival: docked.padStatus,
      hull: docked.hull,
      ...(lighting ? { controlPilots: 1 } : { mainPilots: 1 }),
    });
  } else {
    for (const query of [
      'realm=assets',
      'realm=performance',
      'realm=story-lab&scenario=mission-01-aft',
      'realm=character-lab&scenario=landed-p8',
      'realm=assets&tab=characters&course=sealed-chamber',
    ]) {
      await page.goto(new URL(`?${query}`, base).href);
      await button(page, 'Chapter I').waitFor();
      assert.equal(await page.locator('[data-realm-id]').count(), 1);
      assert.equal(await page.locator('[data-active-realm], [data-chapter], canvas').count(), 0);
    }
    await page.goBack();
    await button(page, 'Chapter I').waitFor();
    assert.equal(await page.locator('[data-realm-id]').count(), 1);
    await page.goForward();
    await button(page, 'Chapter I').waitFor();
    assert.equal(await page.locator('[data-realm-id]').count(), 1);
    await page.goto(base);
    await button(page, 'Chapter I').waitFor();
    report.checks.push({ blockedDevelopmentLinks: true, history: true });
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
          .filter((name) =>
            /\/(RealmLauncher|App|SpaceScene|terrainWorker)-[^/]+\.js$|\.glb$/i.test(name),
          ),
      );
      assert.deepEqual(flightResources, []);
      report.checks.push({ device, desktopNotice: true, flightResources });
    }
  }
  if (
    [
      'atmosphere-exposure',
      'indirect-lighting',
      'artificial-lighting',
      'dynamic-shadows',
      'galaxy-lighting',
      'hangar',
    ].includes(suite)
  ) {
    assert.deepEqual(
      report.warnings.filter((message) => message.includes('GL_INVALID_')),
      [],
    );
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
