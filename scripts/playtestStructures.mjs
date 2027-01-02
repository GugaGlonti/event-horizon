import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { playAssetArchitecture } from './playAssetArchitecture.mjs';
import { playAssetInspectors } from './playAssetInspectors.mjs';
import { playAssetNavigation } from './playAssetNavigation.mjs';
import { playAssetStatistics } from './playAssetStatistics.mjs';
import { playAssetTests } from './playAssetTests.mjs';

const [base = 'http://127.0.0.1:43170', suite = 'tour', output = 'test-results/structures'] =
  process.argv.slice(2);
if (
  !process.env.PLAYWRIGHT_MODULE ||
  ![
    'assets',
    'search',
    'playable',
    'statistics',
    'navigation',
    'inspectors',
    'architecture',
    'usage',
    'sidebar',
    'ports',
    'elevators',
    'station-elevators',
    'kit-lifts',
    'tour',
    'spaceport',
    'construction',
    'lifetime',
    'catalogue',
    'finishes',
    'performance',
  ].includes(suite)
)
  throw Error(
    'Set PLAYWRIGHT_MODULE and select assets, search, navigation, playable, statistics, inspectors, architecture, usage, sidebar, ports, elevators, station-elevators, kit-lifts, tour, spaceport, construction, lifetime, catalogue, finishes or performance.',
  );
const ids = Array.from({ length: 26 }, (_, i) => String(i + 1).padStart(2, '0'));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' || /WebGL.*warning|THREE.*warn/i.test(m.text()))
    errors.push(m.text().slice(0, 800));
});
const shot = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 94 });
const wait = (ms) => page.waitForTimeout(ms);
const click = (name) => page.getByRole('button', { name, exact: true }).click();
const select = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value);
const choose = async (value) => {
  const kit = ids.includes(value);
  await page.getByRole('tab', { name: kit ? 'Kits' : 'Assemblies', exact: true }).click();
  const toggle = page.getByRole('button', { name: 'Catalogue', exact: true });
  const collapsed = (await toggle.getAttribute('aria-expanded')) === 'false';
  if (collapsed) await toggle.click();
  const list = page.getByRole('region', {
    name: kit ? 'Construction kit' : 'Assembly',
    exact: true,
  });
  await list.locator(`button[value="${value}"]`).click();
  if (collapsed) await toggle.click();
};
const readout = () => page.locator('#lab-readout').textContent();
const press = (key) => page.keyboard.press(key);
const capture = async (name) => {
  await press('h');
  await wait(180);
  await shot(name);
  await press('h');
};
const logs = [];
const report = (x) => {
  console.log(JSON.stringify(x));
  logs.push(x);
};
async function enter() {
  await page.locator('[data-launch-id="structure-lab"]').click();
  await page.getByRole('tab', { name: 'Architecture', exact: true }).click();
  await page
    .getByRole('complementary', { name: 'Parts catalogue' })
    .locator('img')
    .nth(5)
    .waitFor();
  assert.deepEqual(
    await page
      .getByLabel('Construction kit', { exact: true })
      .locator('button[value]')
      .evaluateAll((nodes) => nodes.map((node) => node.value)),
    ids,
  );
}
async function assets() {
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Asset usage' });
  const stat = () => tab('Usage & Statistics');
  const stage = () => tab('Characters & Interiors');
  const counter = (key) => page.locator(`[data-usage="${key}"]`).first().click();
  const ready = () => page.getByText('Ready', { exact: true }).waitFor();
  await stat();
  await page.getByText('Asset utilization', { exact: true }).waitFor();
  await shot('assets-overview');
  await click('Rankings');
  await select('Rank assets', 'Most concentrated');
  await shot('assets-rankings');
  await click('Distribution');
  await shot('assets-distribution');
  await page.getByRole('button', { name: /^08 · .* · Port Helios · [0-9]+$/ }).click();
  await page.getByText('Highlight active · Restore').waitFor();
  await stat();
  await click('Group by system');
  await page.setViewportSize({ width: 1060, height: 630 });
  await shot('assets-systems');
  await click('Reuse Opportunities');
  await select('Asset category', 'Characters');
  await select('Rank assets', 'Never used');
  await shot('assets-opportunities');
  await page.getByRole('button', { name: 'Where used', exact: true }).first().click();
  await panel.getByText('No Main assignments or placements.').waitFor();
  await panel.getByRole('button', { name: 'Inspect ↗' }).click();
  await ready();
  await shot('assets-reference');
  await stat();
  assert.equal(await page.getByLabel('Asset category').inputValue(), 'Characters');
  await click('Rankings');
  await select('Asset category', 'Animations');
  await page.getByLabel('Search statistics').fill('Pip / Happy');
  await click('Inspect');
  await ready();
  await page.locator('[data-usage="clip/crew-pip/Happy"]').first().waitFor();
  await page.setViewportSize({ width: 1600, height: 900 });
  await shot('assets-clip');
  await counter('actor/crew-pip');
  await panel.getByText('Port Helios', { exact: false }).first().waitFor();
  await shot('assets-role');
  await press('Escape');
  await click('Equipment');
  await ready();
  await page.locator('button[value="suit/expedition"]').click();
  await ready();
  await wait(350);
  await shot('assets-suit');
  await click('Wardrobe');
  await page.locator('button[value="look/coat/Cinnamon"]').click();
  await page.getByRole('button', { name: 'Save pilot' }).waitFor();
  await shot('assets-fitting');
  await stat();
  await stage();
  await ready();
  assert.equal(await page.getByRole('combobox', { name: /^coat$/i }).inputValue(), 'Cinnamon');
  await click('Cancel');
  await tab('Architecture');
  await tab('Furniture & Props');
  await page.getByLabel('Search furniture & props').fill('Intake desk');
  await page.locator('[aria-label="Structure catalogue"] button[value]').first().click();
  await page.getByRole('button', { name: 'Intake desk', exact: true }).waitFor();
  await shot('assets-prop');
  await tab('Interiors');
  await page.getByLabel('Search interiors').waitFor();
  await click('Explore on foot');
  await page.getByRole('button', { name: 'Explore on foot', pressed: true }).waitFor();
  await tab('3D Models');
  const model = page.getByLabel('Asset', { exact: true });
  await page.getByLabel('Asset statistics').getByText('Meridian P-8 Peregrine').waitFor();
  await shot('assets-model');
  await counter('model/meridian-peregrine');
  await panel.getByText(/^Fleet · /).waitFor();
  await panel.getByText('Lab examples · 2').waitFor();
  await press('Escape');
  await click('Multi-seat');
  await page.getByLabel('Asset statistics').getByText('Foundry T-36 Tern').waitFor();
  await click('Capital');
  assert.equal(await page.getByLabel('Category', { exact: true }).inputValue(), 'capital');
  await page.setViewportSize({ width: 1060, height: 630 });
  await click('Materials');
  await page.getByLabel('Asset statistics').getByText('DD-19 Halberd').waitFor();
  await shot('assets-model-small');
  await click('Search Assets');
  await select('Usage category', 'Production models');
  await page.getByLabel('Search usage').fill('crew-pip');
  await panel.getByRole('button', { name: '3D Models ↗' }).click();
  assert.equal(await model.inputValue(), 'crew-pip');
  await counter('actor/crew-pip');
  await panel.getByText('Port Helios', { exact: false }).first().waitFor();
  await panel.getByRole('button', { name: 'Inspect ↗' }).click();
  await ready();
  await stat();
  await click('Distribution');
  await select('Asset category', 'Single-seat');
  await page.getByRole('button', { name: /Peregrine · Assignments · 1/ }).click();
  await panel.getByText(/^Fleet · /).waitFor();
  await press('Escape');
  await click('Reuse Opportunities');
  await select('Asset category', 'Equipment');
  await select('Rank assets', 'Never used');
  await click('Inspect');
  assert.equal(await model.inputValue(), 'foundry-drive');
  await page.setViewportSize({ width: 1600, height: 900 });
  await stage();
  await ready();
  await shot('assets-stage');
  await click('Walking Scenarios');
  await counter('scenario/survey-course');
  await panel.getByText('3 lab roles · Selectable actors').waitFor();
  await panel.getByRole('button', { name: 'Test in Game' }).click();
  await page.locator('[data-walk]').waitFor();
  await shot('assets-course');
  await click('Back to library');
  await panel.getByText('3 lab roles · Selectable actors').waitFor();
  await page.keyboard.press('Escape');
  await ready();
  await click('Return to realm selection');
  await page.getByRole('button', { name: 'Enter Characters & Walking' }).waitFor();
  assert.equal(await page.locator('[data-realm-id="asset-lab"]').count(), 0);
  await page.getByRole('button', { name: 'Enter Asset Library' }).waitFor();
  await shot('assets-launcher');
}

// Fail only the placement survey. The catalogue and all inspectors run normally.
async function searchAssets() {
  const panel = page.getByRole('dialog', { name: 'Asset usage' });
  const result = (key) => panel.locator(`[data-asset-key="${key}"]`);
  const query = panel.getByLabel('Search usage');
  const pending = Promise.withResolvers();
  let requests = 0;
  let glbs = 0;
  page.on('request', (request) => {
    if (request.url().includes('.glb')) glbs++;
  });
  const survey = /\/usage\.worker\.ts(?:\?|$)/;
  await page.route(survey, async (route) => {
    requests++;
    await pending.promise;
    await route.fulfill({
      contentType: 'text/javascript',
      body: "self.onmessage = () => self.postMessage({error:'Test survey failure'})",
    });
  });
  await page.setViewportSize({ width: 980, height: 600 });
  await page.goto(new URL('?realm=assets&tab=statistics&usage=', base).href);
  await query.waitFor();
  assert(await query.evaluate((el) => el === document.activeElement));
  await panel.getByText('Counting placements and assignments…').waitFor();
  await panel.locator('[data-asset-key]').first().press('End');
  assert(
    await panel
      .locator('[data-asset-key][aria-pressed=true]')
      .evaluate((el) => el === document.activeElement),
  );
  await select('Usage category', 'Sources');
  await panel.getByText('Sources require the placement survey.').waitFor();
  await select('Usage category', 'Production models');
  await query.fill('crew-pip');
  const pip = result('actor/crew-pip');
  await pip.click();
  const unknown = async () => {
    assert.equal(await panel.locator('[data-placements]').count(), 0);
    assert.deepEqual((await pip.textContent()).match(/—/g), ['—', '—', '—']);
    assert(await panel.getByLabel('Sort usage').isDisabled());
    assert(await panel.getByRole('button', { name: 'Unused' }).isDisabled());
    assert.equal(await panel.locator('img,canvas').count(), 0);
  };
  await unknown();
  await shot('search-pending');
  assert(requests > 0);
  pending.resolve();
  await panel.getByText(/Test survey failure/).waitFor();
  await page.unroute(survey);
  await unknown();
  await shot('search-failed');
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(glbs, 0);
  report({
    state: 'pending and failed',
    width: 980,
    glbs,
    selected: 'actor/crew-pip',
    counts: 'unknown',
  });

  await panel.getByRole('button', { name: '3D Models ↗' }).click();
  await page.getByLabel('Asset statistics').getByText('Pip', { exact: true }).waitFor();
  await click('Character stage ↗');
  await page.getByText('Ready', { exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('actor'), 'crew-pip');
  await page.setViewportSize({ width: 1600, height: 900 });
  await click('Search Assets');
  await select('Usage category', 'Animations');
  await query.fill('crew-pip happy');
  const clip = result('clip/crew-pip/Happy');
  await clip.click();
  await panel.getByRole('button', { name: 'Retry' }).click();
  await panel.getByText('Counting placements and assignments…').waitFor();
  await panel.locator('[data-asset-key="clip/crew-pip/Happy"][data-placements="1"]').waitFor();
  assert.equal(await clip.getAttribute('aria-pressed'), 'true');
  assert.equal(await query.inputValue(), 'crew-pip happy');
  assert.equal(await page.getByLabel('Usage category').inputValue(), 'Animations');
  await shot('search-retry');
  await select('Usage category', 'Cities');
  await query.fill('Port Helios');
  await panel.locator('summary').first().click();
  await panel.getByRole('button', { name: 'Source', exact: true }).first().click();
  const source = await panel
    .locator('[data-asset-key][aria-pressed=true]')
    .getAttribute('data-asset-key');
  assert(source.startsWith('source/') || /^\d{2}\//.test(source));
  await shot('search-source');
  report({ state: 'recovered', width: 1600, clip: 'clip/crew-pip/Happy', placements: 1, source });
}

async function usage() {
  const panel = page.getByRole('dialog', { name: 'Asset usage' });
  const counter = (id) => page.locator(`[data-usage="${id}"]`).first();
  await page.waitForFunction(() =>
    document.querySelector('[data-usage="08"]')?.textContent.startsWith('×'),
  );
  await shot('usage-kits');
  await counter('08').click();
  await panel.getByText('08 · Hangars & Landing Pads', { exact: true }).first().waitFor();
  await click('Unused');
  assert((await panel.locator('[data-placements="0"]').count()) > 0);
  assert.equal(await panel.locator('[data-placements]:not([data-placements="0"])').count(), 0);
  await click('Unused');
  await select('Usage category', 'Parts');
  await select('Sort usage', 'Least used');
  await page.getByLabel('Search usage').fill('Approach lights');
  await panel.locator('summary').first().click();
  await page.setViewportSize({ width: 1060, height: 630 });
  await shot('usage-parts');
  await panel.getByRole('button', { name: 'Spot ↗' }).first().click();
  await page
    .locator('[aria-label="Environment"] button[value="eclipse"][aria-pressed=true]')
    .waitFor();
  await shot('usage-pad');
  await page.getByRole('button', { name: /Usage of 08 .*Approach lights/ }).click();
  await panel.locator('summary').first().click();
  await panel
    .getByRole('button', { name: /^Approach lights / })
    .first()
    .click();
  await page.getByText('Highlight active · Restore').waitFor();
  await wait(1200);
  await shot('usage-highlight');
  await click('Open Kit 08');
  await page.getByRole('button', { name: 'Approach lights', exact: true }).waitFor();
  await counter('08').click();
  await panel.getByRole('button', { name: /^Landing & Guidance/ }).click();
  await page.getByRole('complementary', { name: 'Tour starts' }).waitFor();
  await counter('assembly/boarding').click();
  await shot('usage-assembly');
  await press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.getByRole('complementary', { name: 'Tour starts' }).waitFor();
}

async function sidebar() {
  const kits = page.getByRole('region', { name: 'Construction kit' });
  const selected = () => kits.locator('[aria-pressed=true]').getAttribute('value');
  const search = page.getByRole('searchbox', { name: 'Search kits' });
  const canvas = page.locator('canvas');
  assert.equal(await kits.locator('img').count(), ids.length);
  await shot('sidebar');
  await page.setViewportSize({ width: 1060, height: 630 });
  await search.fill('elevators');
  assert.equal(await kits.locator('button[value]').count(), 1);
  await search.press('Enter');
  assert.equal(await selected(), '26');
  await search.press('Escape');
  assert.equal(await kits.locator('button[value]').count(), ids.length);
  await kits.locator('[aria-pressed=true]').press('Home');
  await press('ArrowDown');
  assert.equal(await selected(), '26');
  await press('Enter');
  assert.equal(await selected(), '02');
  await page
    .getByRole('complementary', { name: 'Parts catalogue' })
    .locator('img')
    .nth(5)
    .waitFor();
  await shot('sidebar-compact');
  const width = (await canvas.boundingBox()).width;
  await click('Catalogue');
  await kits.waitFor({ state: 'hidden' });
  await page.waitForFunction((w) => document.querySelector('canvas').clientWidth > w, width);
  await click('Catalogue');
  assert.equal(await selected(), '02');
  await choose('wheel');
  await shot('sidebar-assembly');
  await click('Explore on foot');
  await click('Catalogue');
  await page.getByRole('searchbox').pressSequentially('he');
  assert.equal(await page.getByRole('searchbox').inputValue(), 'he');
  await press('Escape');
  await press('Escape');
  await press('h');
  await page
    .getByRole('complementary', { name: 'Structure catalogue' })
    .waitFor({ state: 'hidden' });
  await press('h');
  await choose('route');
  await press('Escape');
  await page.getByRole('complementary', { name: 'Tour starts' }).waitFor();
  assert.equal(await canvas.count(), 1);
}
async function productionAssemblies() {
  const retained = new Map();
  for (let i = 0; i < 2; i++) {
    for (const id of ['boarding', 'reception', 'medical', 'engineering', 'relay', 'access']) {
      await choose(id);
      await click('Layout');
      const starts = page
        .getByRole('complementary', { name: 'Tour starts' })
        .locator('button[aria-pressed]');
      const names = await starts.allTextContents();
      if (id === 'boarding') assert.equal(names.length, 1);
      else assert(names.length >= 4);
      await wait(400);
      if (!i) await shot(id);
      await starts.first().click();
      await click('Explore on foot');
      if (!i && id === 'boarding') await click('Stats');
      await wait(800);
      const text = await readout();
      report([id, names, text]);
      assert.equal(await page.locator('canvas').count(), 1);
      const resources = text.match(/\d+ geo · \d+ tex/)?.[0];
      assert(resources);
      if (retained.has(id)) assert.equal(resources, retained.get(id));
      retained.set(id, resources);
      await page.keyboard.down('w');
      await wait(420);
      await page.keyboard.up('w');
      await capture(`${id}-walk${i}`);
      await press('Escape');
      if (i && names.length > 1) {
        await starts.nth(1).click();
        await click('Explore on foot');
        await wait(600);
        await capture(`${id}-inside`);
        await press('Escape');
      } else {
        await click('Noclip');
        await wait(420);
        await capture(`${id}-fly`);
        await press('Escape');
      }
    }
  }
  await click('Exit library');
  await page.locator('canvas').waitFor({ state: 'detached' });
  await enter();
}
async function elevators() {
  await choose('26');
  await page
    .getByRole('complementary', { name: 'Parts catalogue' })
    .locator('img')
    .nth(5)
    .waitFor();
  await shot('elevator-parts');
  await click('Assembled');
  await wait(350);
  await shot('elevator-assembled');
  await click('Layout');
  await click('Express');
  await select('Floor spacing', '6');
  await select('Upper exit', 'Opposite');
  await shot('elevator-layout');
  await click('Explore on foot');
  await click('Stats');
  const atFloor = (n) =>
    page.waitForFunction(
      (floor) => document.querySelector('#lab-readout')?.textContent.includes(`Floor ${floor} · E`),
      n,
      { timeout: 30000 },
    );
  await atFloor(1);
  await wait(900);
  await press('3');
  await atFloor(3);
  assert.match(await readout(), /Y 12\.00 m/);
  report(await readout());
  await shot('elevator-upper');
  await press('1');
  await atFloor(1);
  report(await readout());
  await press('Escape');
  await page.setViewportSize({ width: 1060, height: 630 });
  await click('Industrial');
  await select('Operation', 'Manual');
  await select('Floors', '2');
  await shot('elevator-small');
  await click('Explore on foot');
  await atFloor(1);
  await wait(900);
  await press('e');
  await atFloor(2);
  assert.match(await readout(), /Y 8\.00 m/);
  report(await readout());
  await capture('elevator-industrial');
  await press('Escape');
  await select('Elevator start', 'Top landing');
  await click('Explore on foot');
  await page.waitForFunction(() =>
    document.querySelector('#lab-readout')?.textContent.includes('Call elevator'),
  );
  await wait(600);
  await press('e');
  await page.waitForFunction(() =>
    document.querySelector('#lab-readout')?.textContent.includes('Step inside'),
  );
  await page.keyboard.down('w');
  await atFloor(2);
  await wait(850);
  await page.keyboard.up('w');
  await press('e');
  await atFloor(1);
  assert.match(await readout(), /Y 0\.00 m/);
  report(await readout());
}
async function kitLifts() {
  await choose('26');
  await click('Layout');
  const atHeight = (height) =>
    page.waitForFunction(
      (y) => document.querySelector('#lab-readout')?.textContent.includes(`Y ${y} m`),
      height,
    );
  for (const [name, id, rise] of [
    ['Vertical Access', 'vertical', '3.20'],
    ['Cargo', 'cargo', '2.80'],
    ['Cargo', 'cold', '2.80'],
  ]) {
    await click(name);
    if (id === 'cold') await select('Cargo layout', 'Cold storage');
    await page
      .getByText('E · Call, ride or reverse the lift.', { exact: true })
      .scrollIntoViewIfNeeded();
    await shot(`elevator-${id}-layout`);
    assert.equal(await page.getByLabel('Operation', { exact: true }).count(), 0);
    await click('Assembled');
    await page
      .getByRole('complementary', { name: 'Parts catalogue' })
      .locator('img')
      .nth(3)
      .waitFor();
    await wait(300);
    await shot(`elevator-${id}`);
    await click('Exploded');
    await wait(300);
    await shot(`elevator-${id}-exploded`);
    await click('Lift');
    await wait(300);
    await shot(`elevator-${id}-lift`);
    await click('Explore on foot');
    if (id === 'vertical') await click('Stats');
    await atHeight('0.00');
    await wait(650);
    await press('e');
    await atHeight(rise);
    report([id, await readout()]);
    await shot(`elevator-${id}-upper`);
    await press('e');
    await atHeight('0.00');
    await press('Escape');
  }
}
async function stationElevators() {
  await choose('26');
  await click('Layout');
  for (const [site, id, rise] of [
    ['Solara Orbital', 'solara', '46.00'],
    ['Rime Survey', 'rime', '12.00'],
  ]) {
    await click(site);
    assert.equal(await page.getByLabel('Operation', { exact: true }).inputValue(), 'Auto');
    assert.equal(await page.getByLabel('Floor spacing', { exact: true }).count(), 0);
    await shot(`elevator-${id}-layout`);
    await click('Assembled');
    await page
      .getByRole('complementary', { name: 'Parts catalogue' })
      .locator('img')
      .nth(4)
      .waitFor();
    await wait(400);
    await shot(`elevator-${id}`);
    await click('Explore on foot');
    if (id === 'solara') await click('Stats');
    await page.waitForFunction(() =>
      document.querySelector('#lab-readout')?.textContent.includes('Floor 1 · Automatic'),
    );
    await wait(750);
    await shot(`elevator-${id}-cabin`);
    await page.waitForFunction(
      () => document.querySelector('#lab-readout')?.textContent.includes('Floor 2 · Automatic'),
      null,
      { timeout: 45000 },
    );
    const text = await readout();
    assert(text.includes(`Y ${rise} m`), text);
    report([site, text]);
    await shot(`elevator-${id}-upper`);
    await press('Escape');
  }
}
async function tour() {
  await choose('route');
  await wait(440);
  await shot('route');
  await click('Explore on foot');
  await click('Stats');
  await wait(1000);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  const visited = new Set(),
    locks = new Set();
  const deadline = Date.now() + 100000;
  while (Date.now() < deadline) {
    const text = await readout();
    const kit = text.slice(0, 2);
    if (/^0[1-9]$/.test(kit) && !visited.has(kit)) {
      visited.add(kit);
      report(text);
      await shot(`tour-${kit}`);
    }
    const lock = text.match(/E · Lock ([AB])/i)?.[1];
    if (lock && !locks.has(lock)) {
      locks.add(lock);
      await press('e');
    }
    if (kit === '09' && Number(text.match(/Z ([-\d.]+)/)?.[1]) < -145) break;
    await wait(115);
  }
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  assert.equal(visited.size, 9);
  assert.equal(locks.size, 2);
  assert(Number((await readout()).match(/Z ([-\d.]+)/)?.[1]) < -145);
  assert.match(await readout(), /Y 3\.20 m/);
  await shot('arrival');
  await press('Escape');
  await choose('04');
  await click('Express lift');
  await click('Explore on foot');
  await wait(680);
  await press('e');
  await page.waitForFunction(() =>
    document.querySelector('#lab-readout')?.textContent.includes('Y 3.20 m'),
  );
  await capture('lift-top');
  await press('e');
  await page.waitForFunction(() =>
    document.querySelector('#lab-readout')?.textContent.includes('Y 0.00 m'),
  );
  await press('Escape');
  await click('Collision');
  await wait(250);
  await shot('lift-collision');
  await click('Collision');
  await click('Noclip');
  await wait(300);
  await capture('fly');
  await press('Escape');
  await click('Exit library');
  await enter();
  await page.setViewportSize({ width: 1060, height: 630 });
  await choose('08');
  await page
    .getByRole('complementary', { name: 'Parts catalogue' })
    .locator('img')
    .nth(5)
    .waitFor();
  await shot('compact');
  const headers = page.locator('header');
  assert.equal(await headers.count(), 3); // Library, categories and kit controls.
  assert(await headers.evaluateAll((rows) => rows.every((el) => el.scrollWidth <= el.clientWidth)));
}
async function spaceport() {
  const arrive = async (check) => {
    const until = Date.now() + 20000;
    let text = '';
    while (Date.now() < until) {
      text = await readout();
      if (check(text)) {
        report(text);
        return;
      }
      await wait(55);
    }
    throw Error(`Route stopped at ${text}`);
  };
  const at = (marker) => arrive((t) => t.includes(marker));
  const z = (txt) => Number(txt.match(/Z ([-\d.]+)/)?.[1]);
  await choose('port');
  await wait(650);
  await shot('districts');
  await click('hub · Grand interchange');
  await click('Explore on foot');
  await click('Stats');
  await at('Grand interchange');
  await wait(900);
  await capture('interchange');
  await page.keyboard.down('Shift');
  await page.keyboard.down('d');
  await arrive((t) => Number(t.match(/X ([-\d.]+)/)?.[1]) >= 39.5);
  await page.keyboard.up('d');
  await wait(350);
  await capture('east');
  await page.keyboard.down('w');
  await at('09 Exterior');
  await at('16 Public');
  await arrive((t) => z(t) < -127.5);
  await press('e');
  await at('In transit');
  await wait(1800);
  await capture('ride');
  await at('11 Habitation');
  await wait(700);
  await page.keyboard.up('w');
  await wait(500);
  await capture('residences');
  await page.keyboard.down('s');
  await arrive((t) => z(t) > -148.6);
  await press('e');
  await at('In transit');
  await at('09 Exterior');
  await page.keyboard.up('s');
  await page.keyboard.up('Shift');
  await press('Escape');
  await click('04 · Vertical Access');
  await click('Explore on foot');
  await at('04 Vertical');
  await wait(1100);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await at('17 Command');
  await wait(700);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  assert.match(await readout(), /Y 3\.20 m/);
  await capture('tower');
  await press('Escape');
  for (const [id, expected] of [
    ['11', 'Resting'],
    ['12', 'Seated'],
    ['15', 'power −'],
  ]) {
    await choose(id);
    await click('Explore on foot');
    await wait(800);
    await press('e');
    await at(expected);
    await wait(650);
    await shot(`use-${id}`);
    await press('e');
    await arrive((t) => t.includes('E ·') && !t.includes(expected));
    await press('Escape');
  }
  await choose('port');
  await click('16 · Public Transportation');
  await click('Noclip');
  await at('16 Public');
  await wait(450);
  await capture('platform');
  await press('Escape');
  await click('Exit library');
  await enter();
}
async function construction() {
  const reach = async (match) => {
    const timeout = Date.now() + 32000;
    let label = '';
    while (Date.now() < timeout) {
      label = await readout();
      if (label.includes(match)) {
        report(label);
        return;
      }
      await wait(75);
    }
    throw Error(`Did not reach ${match}. Last reading ${label}`);
  };
  const start = async (name) => {
    if (name) await click(name);
    await click('Explore on foot');
    await wait(1250);
  };
  const run = async (key) => {
    await page.keyboard.down('Shift');
    await page.keyboard.down(key);
  };
  const stop = async (key) => {
    await page.keyboard.up(key);
    await page.keyboard.up('Shift');
    await wait(360);
  };
  await choose('campus');
  await wait(500);
  await shot('campus');
  await start();
  await click('Stats');
  await reach('Terminal Square');
  await capture('square');
  await run('w');
  for (const name of ['19 Urban', 'Orbital Exchange', '04 Vertical', '20 Orbital', '24 Spacecraft'])
    await reach(name);
  await stop('w');
  assert.match(await readout(), /Y 3\.20 m/);
  await capture('cutter');
  await press('Escape');
  await start('25 · Security & Defense');
  await reach('Emergency bulkhead');
  await press('e');
  await run('w');
  await reach('100%');
  await wait(1550);
  await stop('w');
  await capture('checkpoint');
  await press('Escape');
  await click('18 · Large-scale Architecture & Infrastructure');
  await click('Noclip');
  await wait(700);
  await capture('terminal');
  await click('Flight bounds');
  await wait(300);
  await shot('envelopes');
  await click('Flight bounds');
  await press('Escape');
  await choose('wheel');
  await select('Finish', 'Solara Orbital');
  await wait(480);
  await shot('wheel');
  await start();
  await reach('arc-1');
  await capture('arc');
  await run('w');
  await reach('arc-2');
  await stop('w');
  await capture('arc2');
  await press('Escape');
  await click('Noclip');
  await wait(450);
  await capture('orbital');
  await press('Escape');
  await click('Exit library');
  await enter();
}
async function lifetime() {
  await click('Explore on foot');
  await click('Stats');
  await wait(1000);
  const retained = new Map();
  for (let i = 0; i < 3; i++) {
    for (const id of ['port', 'campus', 'wheel', '01']) {
      await choose(id);
      await wait(1300);
      assert.equal(await page.locator('canvas').count(), 1);
      const text = await readout();
      report([id, text]);
      const resources = text.match(/\d+ geo · \d+ tex/)?.[0];
      assert(resources);
      if (retained.has(id)) assert.equal(resources, retained.get(id));
      retained.set(id, resources);
    }
  }
  await press('Escape');
  await click('Exit library');
  await page.locator('canvas').waitFor({ state: 'detached' });
  await enter();
}
async function catalogue() {
  const { usage, kits } = JSON.parse(
    gunzipSync(await readFile('docs/verification/milestone-16/inventory.json.gz')).toString(),
  );
  for (const id of ids) {
    if (id !== '01') await choose(id);
    const parts = page.getByRole('complementary', { name: 'Parts catalogue' });
    const cards = parts.locator('button[data-inspector-key]');
    await cards.first().waitFor();
    const keys = await cards.evaluateAll((nodes) => nodes.map((n) => n.dataset.inspectorKey));
    const expected = Object.values(usage).filter(
      (r) => r.kind === 'Parts' && r.kit.id === id && r.kit.variant === 0,
    );
    for (const part of expected) assert(keys.includes(part.key), part.key);
    assert.equal(new Set(keys).size, keys.length);
    await parts
      .locator('img')
      .nth(keys.length - 1)
      .waitFor();
    await shot(`exploded-${id}`);
    for (let i = 0; i < keys.length; i++) {
      await cards.nth(i).click();
      assert.equal(await cards.nth(i).getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(() => document.querySelector('footer')?.textContent.includes('×'));
      await wait(95);
    }
    await click('Assembled');
    await wait(180);
    await shot(`assembled-${id}`);
    await click('Layout');
    await wait(220);
    await shot(`layout-${id}`);
    if (id !== '01') {
      const variants = await page
        .getByRole('complementary', { name: 'Kit layout' })
        .locator('button[aria-pressed]')
        .allTextContents();
      for (const variant of kits[id]) assert(variants.includes(variant), `${id} / ${variant}`);
      report([id, variants]);
      for (const variant of variants) {
        await click(variant);
        await click('Explore on foot');
        await wait(550);
        await capture(`${id}-${variant}`);
        await press('Escape');
      }
    }
    await click('Exploded');
  }
}
async function finishes() {
  await click('Explore on foot');
  await click('Stats');
  await wait(1000);
  for (const id of [...ids, '01']) {
    if (id !== '01' || logs.length) await choose(id);
    for (const light of ['Daylight', 'Night', 'Emergency', 'Blackout']) {
      await select('Lighting', light);
      for (const style of ['Signature', 'Port Helios', 'Pelagos Haven', 'Solara Orbital']) {
        await select('Finish', style);
        await wait(260);
        assert.equal(await page.locator('canvas').count(), 1);
        if (light === 'Daylight' || ((id === '03' || Number(id) >= 18) && style === 'Signature'))
          await capture(`${id}-${style}-${light}`);
      }
    }
    await select('Finish', 'Signature');
    await select('Lighting', 'Daylight');
    await wait(470);
    report([id, await readout()]);
  }
}
function counters() {
  // Count browser submissions across all render targets, including the pilot and mirror.
  const gl = WebGL2RenderingContext.prototype;
  let draws = 0,
    triangles = 0,
    previous = 0;
  for (const fn of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = gl[fn];
    gl[fn] = function (...args) {
      draws++;
      if (args[0] === 4)
        triangles +=
          (args[fn.startsWith('drawArrays') ? 2 : 1] / 3) *
          (fn.endsWith('Instanced') ? args.at(-1) : 1);
      return draw.apply(this, args);
    };
  }
  window.samples = [];
  function record(t) {
    window.samples.push([t - previous, draws, triangles]);
    previous = t;
    draws = triangles = 0;
    requestAnimationFrame(record);
  }
  requestAnimationFrame(record);
}
async function sample(id) {
  await page.evaluate(() => {
    window.samples = [];
  });
  await wait(2200);
  const frames = await page.evaluate(() => window.samples.slice(1));
  const average = (i) => Math.round(frames.reduce((sum, f) => sum + f[i], 0) / frames.length);
  const sorted = frames.map((f) => f[0]).sort((a, b) => a - b);
  report({
    id,
    frames: frames.length,
    draws: average(1),
    triangles: average(2),
    rafMedian: sorted[Math.floor(frames.length * 0.5)].toFixed(1),
    rafP95: sorted[Math.floor(frames.length * 0.95)].toFixed(1),
  });
}
async function performanceRun() {
  await wait(600);
  await sample('exploded idle');
  await click('Assembled');
  await wait(400);
  await click('Explore on foot');
  await wait(1400);
  await sample('walk idle');
  for (const id of [...ids, 'campus', 'wheel', 'route']) {
    if (id !== '01') await choose(id);
    await wait(1000);
    await page.keyboard.down('w');
    await sample(id);
    await page.keyboard.up('w');
  }
  let route = 'route';
  for (const name of [
    '04 · Vertical Access',
    '05 · Service Corridors',
    '08 · Hangars & Landing Pads',
    'hub · Grand interchange',
    '04 · Vertical Access',
    '16 · Public Transportation',
  ]) {
    await press('Escape');
    if (name.startsWith('08')) {
      route = 'port';
      await choose(route);
    }
    await click(name);
    await click('Explore on foot');
    await wait(1000);
    await page.keyboard.down('w');
    await sample(`${route} ${name}`);
    await page.keyboard.up('w');
  }
}
try {
  if (suite === 'performance') await page.addInitScript(counters);
  if (suite === 'playable') await playAssetTests({ page, base, shot, report });
  else if (suite === 'statistics') await playAssetStatistics({ page, base, shot, report });
  else if (suite === 'navigation') await playAssetNavigation({ page, base, shot, report });
  else if (suite === 'architecture') await playAssetArchitecture({ page, base, shot, report });
  else if (suite === 'inspectors') await playAssetInspectors({ page, base, shot, report });
  else if (suite === 'search') await searchAssets();
  else {
    await page.goto(base);
    await enter();
  }
  await page.mouse.move(8, 8);
  if (suite === 'assets') await assets();
  if (suite === 'usage') await usage();
  if (suite === 'sidebar') await sidebar();
  if (suite === 'ports') await productionAssemblies();
  if (suite === 'tour') await tour();
  if (suite === 'elevators') await elevators();
  if (suite === 'station-elevators') await stationElevators();
  if (suite === 'kit-lifts') await kitLifts();
  if (suite === 'construction') await construction();
  if (suite === 'lifetime') await lifetime();
  if (suite === 'spaceport') await spaceport();
  if (suite === 'catalogue') await catalogue();
  if (suite === 'finishes') await finishes();
  if (suite === 'performance') await performanceRun();
  assert.deepEqual(errors, []);
} catch (error) {
  await shot(`${suite}-failure`);
  throw error;
} finally {
  await writeFile(join(output, `${suite}.json`), JSON.stringify({ logs, errors }, null, 2));
  await browser.close();
}
