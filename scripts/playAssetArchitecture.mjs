import assert from 'node:assert/strict';

export async function playAssetArchitecture({ page, base, shot, report }) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const region = (name) => page.getByRole('region', { name, exact: true });
  const params = () => new URL(page.url()).searchParams;
  const canvas = page.locator('canvas');
  const selected = async (key) => {
    await page.waitForFunction(
      (k) => document.querySelector('#assets-content')?.dataset.selectedAsset === k,
      key,
    );
    await canvas.waitFor();
    assert.equal(await canvas.count(), 1);
  };
  const siteReady = async () => {
    await page.waitForFunction(
      () => {
        const s = window.eventHorizonLab?.status();
        return s?.realmId === 'structure-lab' && s.flightPhase === 'flying' && s.rendering.fps > 0;
      },
      null,
      { timeout: 45000 },
    );
  };
  const part = '08/2/Approach lights';
  const picture = async () => {
    await page.locator('[aria-label="Parts catalogue"] img').first().waitFor();
    await page.waitForTimeout(300);
    return canvas.screenshot();
  };
  const rotate = async () => {
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2,
      y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y + 40, { steps: 10 });
    await page.mouse.up();
    await page.mouse.move(2, 2);
  };
  const pose = (suffix) =>
    page.evaluate((end) => {
      const key = Object.keys(sessionStorage).find(
        (k) => k.startsWith('event-horizon:assets:camera:v1:site/') && k.endsWith(end),
      );
      return key && JSON.parse(sessionStorage.getItem(key));
    }, suffix);
  await page.goto(
    new URL(
      '?realm=assets&tab=architecture&category=Kits&asset=08&variant=2&part=Approach+lights&mode=Assembled&style=Port+Helios&light=Emergency',
      base,
    ).href,
  );
  await selected(part);
  const original = await picture();
  await rotate();
  const framed = await picture();
  assert(!original.equals(framed));
  const kitURL = Object.fromEntries(params());
  await page.locator(`[data-usage="${part}"]`).first().click();
  const dialog = page.getByRole('dialog', { name: 'Asset usage' });
  await dialog.locator('summary').first().click();
  await dialog
    .getByRole('button', { name: /^Approach lights / })
    .first()
    .click();
  const highlighted = page.getByText('Highlight active · Restore');
  await highlighted.waitFor({ timeout: 45000 });
  await siteReady();
  const installed = params().get('highlight');
  assert(installed.startsWith(`installed/${params().get('asset')}/`));
  await selected(installed);
  const siteURL = Object.fromEntries(params());
  await rotate();
  await shot('installation');
  await button('Open Kit 08').click();
  await selected(part);
  assert.deepEqual(Object.fromEntries(params()), kitURL);
  assert((await button('Approach lights').getAttribute('aria-pressed')) === 'true');
  assert(framed.equals(await picture()), 'part framing changed');
  const before = await pose(installed);
  assert(before);
  await shot('returned-part');
  await button('← Return to Space Stations').click();
  await highlighted.waitFor();
  await selected(installed);
  await siteReady();
  assert.deepEqual(Object.fromEntries(params()), siteURL);
  // Reload the installation while the shared placement survey is unavailable.
  const survey = /\/usage\.worker\.ts(?:\?|$)/;
  await page.route(survey, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "self.onmessage = () => self.postMessage({error:'Test survey failure'})",
    }),
  );
  await page.reload();
  await button('Retry survey').waitFor();
  assert.equal(await canvas.count(), 0);
  assert.equal(params().get('highlight'), installed);
  await page.unroute(survey);
  await button('Retry survey').click();
  await highlighted.waitFor({ timeout: 45000 });
  await siteReady();
  await selected(installed);
  await button('Open Kit 08').click();
  await selected(part);
  const after = await pose(installed);
  for (const field of ['eye', 'target', 'rotation'])
    assert(before[field].every((v, i) => Math.abs(v - after[field][i]) < 1e-6));
  await page.goBack();
  await highlighted.waitFor({ timeout: 45000 });
  await selected(installed);
  await page.goForward();
  await selected(part);
  report({
    part,
    installed,
    kitFraming: 'pixel match',
    siteFraming: 'pose match',
    surveyRetry: true,
    history: true,
  });
  await tab('Assemblies');
  const assemblies = region('Assembly').locator('button[value]');
  const layouts = await assemblies.evaluateAll((nodes) => nodes.map((n) => n.value));
  assert.equal(layouts.length, 11);
  for (const id of layouts) {
    await region('Assembly').locator(`button[value="${id}"]`).click();
    await selected(`assembly/${id}`);
    const starts = page
      .getByRole('complementary', { name: 'Tour starts' })
      .locator('button[aria-pressed]');
    await starts.last().click();
    assert.equal(params().get('section'), String((await starts.count()) - 1));
    await canvas.screenshot();
    assert.equal(await page.getByRole('alert').count(), 0);
  }
  report({ layouts });
  await tab('All Assets');
  const area = 'site/helios/port';
  await page.getByLabel('Search usage').fill(area);
  await page.locator(`[data-asset-key="${area}"]`).click();
  await button('Open site ↗').click();
  await selected(area);
  await siteReady();
  assert.equal(
    await region('District / Facility').locator('[aria-pressed=true]').getAttribute('value'),
    'port',
  );
  await shot('area');
  const checked = [];
  for (const [category, list, count] of [
    ['Cities', 'City', 3],
    ['Space Stations', 'Station', 8],
  ]) {
    await tab(category);
    const ids = await region(list)
      .locator('button[value]')
      .evaluateAll((nodes) => nodes.map((n) => n.value));
    assert.equal(ids.length, count);
    for (const id of ids) {
      const host = region(list).locator(`button[value="${id}"]`);
      await host.click();
      await region('District / Facility').locator('button[value="all"]').click();
      await selected(`site/${id}/all`);
      await siteReady();
      assert.equal(params().get('asset'), id);
      checked.push(id);
    }
  }
  await button('Exit library').click();
  await canvas.waitFor({ state: 'detached' });
  report({ area, sites: checked, canvases: await canvas.count() });
}
