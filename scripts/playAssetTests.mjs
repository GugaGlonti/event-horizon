import assert from 'node:assert/strict';

export async function playAssetTests({ page, base, shot, report }) {
  page.setDefaultTimeout(30000);
  const button = (name, root = page) => root.getByRole('button', { name, exact: true });
  const play = (root) => button('Test in Game', root).click();
  const back = () => button('Back to library').click();
  const current = () => new URL(page.url()).searchParams;
  const open = async (query) => {
    await page.goto(new URL(`?realm=assets&${query}`, base).href);
    await button('Test in Game').first().waitFor();
  };
  const canvases = async (n) =>
    page.waitForFunction((count) => document.querySelectorAll('canvas').length === count, n);
  const storage = () =>
    page.evaluate(() => ({
      local: Object.fromEntries(
        Object.entries(localStorage).filter(([k]) => k !== 'event-horizon:realm-picker:recent:v1'),
      ),
      tab: Object.fromEntries(
        Object.entries(sessionStorage).filter(
          ([k]) => k.includes('story-lab') || k.includes('main:') || k.endsWith(':pilot:v1'),
        ),
      ),
    }));
  const focused = async (row) =>
    page.waitForFunction(
      (key) =>
        key
          ? document.activeElement?.getAttribute('data-asset-key') === key
          : document.activeElement?.textContent === 'Test in Game',
      row ?? null,
    );
  const checkpoint = async () => ({
    href: page.url(),
    data: await storage(),
    length: await page.evaluate(() => history.length),
  });
  const returned = async (start, name, row, scenes = 0) => {
    await page.waitForURL(start.href);
    await focused(row);
    await canvases(scenes);
    assert.equal(await page.evaluate(() => !!window.eventHorizonLab), false);
    assert.deepEqual(await storage(), start.data);
    assert((await page.evaluate(() => history.length)) <= start.length + 1);
    report({
      name,
      caller: row ?? current().get('asset'),
      focus: true,
      protectedStorage: 'unchanged',
      canvases: scenes,
    });
  };
  const flight = async (id, model = 'peregrine') => {
    await page.waitForFunction((scenario) => {
      const state = window.eventHorizonLab?.status();
      return state?.scenarioId === scenario && state.flightPhase === 'flying';
    }, id);
    await canvases(1);
    const status = await page.evaluate(() => window.eventHorizonLab.status());
    assert.equal(status.model, model);
    return status;
  };
  const menu = async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Laboratory', exact: true }).click();
  };

  await page.goto(base);
  await page.evaluate(() => {
    localStorage.setItem(
      'event-horizon:realm:event-horizon:profile:v1',
      JSON.stringify({ systemId: 'lyra' }),
    );
    for (const id of [
      'main:offline-fleet',
      'offline:mission-01',
      'realm:event-horizon:pause-unfocused',
    ])
      localStorage.setItem(`event-horizon:${id}:v1`, `protected-${id}`);
    for (const id of ['story-lab:checkpoint', 'story-lab:mission-01', 'character-lab:pilot'])
      sessionStorage.setItem(`event-horizon:${id}:v1`, `protected-${id}`);
  });
  const scenario = 'scenario/landed-p8';
  const launch = `item=${scenario}&assetQuery=landed`;
  const pending = Promise.withResolvers();
  const app = /\/src\/app\/App\.tsx(?:\?|$)/;
  await page.route(app, async (route) => {
    const response = await route.fetch();
    await pending.promise;
    await route.fulfill({ response });
  });
  await open(launch);
  const start = await checkpoint();
  await shot('fixed-start');
  const intercepted = page.waitForRequest(app);
  await play();
  const url = (await intercepted).url();
  await button('Cancel realm loading').click();
  await page.waitForURL(start.href);
  pending.resolve();
  await page.unrouteAll({ behavior: 'wait' });
  await page.evaluate(async (url) => {
    await import(url);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }, url);
  await returned(start, 'cancelled loading and late completion', scenario);
  await play();
  assert.equal((await flight('landed-p8')).berth, 'hangar-1');
  assert.equal(current().has('assetQuery'), false);
  await menu();
  await button('Reset scenario').click();
  await flight('landed-p8');
  await menu();
  await back();
  await returned(start, 'reserved berth, reset and pause return', scenario);

  await open('item=actor/crew-pip&assetQuery=crew-pip');
  const pip = await checkpoint();
  await page.getByLabel('Test destination').selectOption({ index: 1 });
  await play();
  const walk = page.locator('[data-walk]');
  await walk.waitFor();
  await canvases(1);
  assert.equal(current().get('actor'), 'crew-pip');
  assert.equal(current().get('course'), 'rotating-deck');
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => JSON.parse(document.querySelector('[data-walk]').dataset.walk).speed > 0,
  );
  await page.keyboard.press('Escape');
  await page.getByText('Paused · Esc to resume').waitFor();
  await button('Reset course').click();
  await walk.waitFor();
  await page.keyboard.up('w');
  assert.equal(await walk.evaluate((el) => JSON.parse(el.dataset.walk).speed), 0);
  await back();
  await returned(pip, 'Pip moving station, pause and reset', 'actor/crew-pip');

  await open('tab=models&asset=meridian-peregrine&mode=Materials');
  const search = page.getByLabel('Search models');
  await search.fill('peregrine');
  const model = await checkpoint();
  await page.getByLabel('Test destination').selectOption({ index: 2 });
  await play();
  await flight('worn-p8');
  await button('Test controls').click();
  await back();
  await returned(model, 'model inspector and worn ship', null, 1);
  assert.equal(await search.inputValue(), 'peregrine');
  await shot('returned-model');

  await open('tab=characters&actor=crew-socket&mode=Profile&category=Walking+Scenarios');
  const filter = page.getByLabel('Search walking scenarios', { exact: true });
  await filter.fill('Lounge visit');
  const role = page.locator('[data-inspector-key="scenario/crowded-room"]');
  await role.waitFor();
  const chooser = await checkpoint();
  await role.click();
  await flight('crowded-room');
  await button('Test controls').click();
  await button('Back to stage').click();
  await page.waitForURL(chooser.href);
  await page.waitForFunction(
    () => document.activeElement?.getAttribute('data-inspector-key') === 'scenario/crowded-room',
  );
  assert.equal(await filter.inputValue(), 'Lounge visit');
  assert.deepEqual(await storage(), chooser.data);
  report({
    name: 'Walking Scenarios and crowded room',
    actor: current().get('actor'),
    focus: true,
    protectedStorage: 'unchanged',
  });
  await button('Search Assets').click();
  const modal = page.getByRole('dialog', { name: 'Asset usage' });
  await modal.getByLabel('Search usage').fill('landed-p8');
  await modal.locator('[data-asset-key="scenario/landed-p8"]').click();
  const dialog = await checkpoint();
  await play(modal);
  await flight('landed-p8');
  await page.goBack();
  await returned(dialog, 'browser Back into Search Assets', scenario, 1);
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });

  await open('item=model/meridian-swift');
  const swift = await checkpoint();
  assert.equal(await page.getByLabel('Test destination').locator('option').count(), 2);
  await play();
  await flight('landing-approach', 'swift');
  await back();
  await returned(swift, 'Swift private approach', 'model/meridian-swift');

  const station = /\/src\/engine\/stations\/StationSimulation\.ts(?:\?|$)/;
  await page.route(station, async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    const body = code.replace(/restorePadLanding\([^)]*\)\s*\{/, '$& return false;');
    assert.notEqual(body, code);
    await route.fulfill({ response, body });
  });
  await open(launch);
  const refused = await checkpoint();
  await play();
  await page.getByText(/selected berth could not be reserved/).waitFor();
  await returned(refused, 'refused parked berth', scenario);
  await open('item=pad/orbital/hangar-1');
  const privateStart = await checkpoint();
  await page.getByLabel('Test destination').selectOption({ index: 1 });
  await play();
  await page
    .getByRole('alert')
    .filter({ hasText: 'selected spot could not be reserved' })
    .waitFor();
  assert.equal(await page.evaluate(() => !!window.eventHorizonLab), false);
  await back();
  await returned(privateStart, 'refused private berth', 'pad/orbital/hangar-1');
  await page.unroute(station);

  for (const [item, mode, id] of [
    ['02/1', 'Walkthrough', null],
    ['site/orbital/all', 'Flight', 'structure-orbital-flight'],
    ['pad/orbital/hangar-1', 'Boarding', 'landing-boarding'],
    ['pad/orbital/hangar-1', 'Approach', 'landing-approach'],
  ]) {
    await open(`item=${item}`);
    const before = await checkpoint();
    const visit = await page.evaluate(() =>
      sessionStorage.getItem('event-horizon:character-lab:survey-visit:v1'),
    );
    if (id?.startsWith('landing'))
      await page
        .getByLabel('Test destination')
        .selectOption({ index: mode === 'Boarding' ? 1 : 0 });
    await play();
    await page.waitForFunction(
      (value) => new URLSearchParams(location.search).get('mode') === value,
      mode,
    );
    if (id) await flight(id);
    else await canvases(1);
    await back();
    await returned(before, mode, item);
    assert.equal(
      await page.evaluate(() =>
        sessionStorage.getItem('event-horizon:character-lab:survey-visit:v1'),
      ),
      visit,
    );
  }
}
