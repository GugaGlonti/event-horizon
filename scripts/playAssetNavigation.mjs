import assert from 'node:assert/strict';

export async function playAssetNavigation({ page, base, shot, report }) {
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const search = page.getByLabel('Search usage');
  const current = () => new URL(page.url()).searchParams;
  const waitFor = async (fields) => {
    await page.waitForFunction((wanted) => {
      const params = new URLSearchParams(location.search);
      return Object.entries(wanted).every(([key, value]) => params.get(key) === value);
    }, fields);
  };
  const ready = () => page.getByText('Ready', { exact: true }).waitFor();
  const url = (query) => new URL(`?realm=${query}`, base).href;
  const key = (value) => page.locator(`[data-asset-key="${value}"]`);
  const size = () => page.evaluate(() => history.length);
  const clip = 'clip/crew-pip/Walk';
  const pending = Promise.withResolvers();
  const survey = /\/usage\.worker\.ts(?:\?|$)/;
  await page.route(survey, async (route) => {
    const response = await route.fetch();
    await pending.promise;
    await route.fulfill({ response });
  });
  await page.setViewportSize({ width: 980, height: 600 });
  await page.goto(url('assets&renderDebug#catalogue'));
  await search.waitFor();
  assert(await search.evaluate((el) => el === document.activeElement));
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(current().get('tab'), null);
  await shot('all-assets');
  await page.getByLabel('Usage category').selectOption('Animations');
  await search.fill('crew-pip');
  await search.press('ArrowDown');
  await page.keyboard.press('End');
  await key(clip).focus();
  await key(clip).press('Space');
  await waitFor({ item: clip });
  const before = page.url();
  const scroll = await key(clip).evaluate((el) => el.parentElement.scrollTop);
  const length = await size();
  await key(clip).press('Enter');
  await ready();
  pending.resolve();
  await page.waitForFunction(() =>
    document.querySelector('[data-usage="actor/crew-pip"]')?.textContent.includes('×'),
  );
  await page.unroute(survey);
  await waitFor({ actor: 'crew-pip', clip: 'Walk', mode: 'Profile', item: null });
  assert.equal(await size(), length + 1);
  assert(current().has('renderDebug'));
  assert.equal(new URL(page.url()).hash, '#catalogue');
  await page.goBack();
  await search.waitFor();
  assert.equal(page.url(), before);
  assert.equal(await search.inputValue(), 'crew-pip');
  await page.waitForFunction((clip) => document.activeElement.dataset.assetKey === clip, clip);
  // The pending survey banner disappeared, so the list can now show another row.
  const restored = await key(clip).evaluate(({ parentElement: list }) => ({
    top: list.scrollTop,
    max: list.scrollHeight - list.clientHeight,
  }));
  assert(scroll > 0 && Math.abs(restored.top - Math.min(scroll, restored.max)) < 2);
  await page.goForward();
  await ready();
  await page.reload();
  await ready();
  await waitFor({ actor: 'crew-pip', clip: 'Walk' });
  await page.keyboard.press('Escape');
  await search.waitFor();
  assert.equal(await search.inputValue(), 'crew-pip');
  report({ catalogue: 'keyboard, scroll, focus, history, reload, Escape', survey: 'late', clip });

  await page.goto(url('assets&tab=characters&actor=crew-pip&mode=Profile&clip=Walk&light=Night'));
  await ready();
  const start = await size();
  await tab('3D Models');
  await waitFor({ asset: 'crew-pip', clip: 'Walk', actor: null, mode: 'Showroom' });
  await page.getByLabel('Asset statistics').getByText('Pip', { exact: true }).waitFor();
  assert.equal(await size(), start + 1);
  await tab('Characters & Interiors');
  await ready();
  await waitFor({ actor: 'crew-pip', clip: 'Walk', light: 'Night', mode: 'Profile' });
  await page.getByRole('combobox', { name: 'Animation', exact: true }).selectOption('Trot');
  await tab('3D Models');
  await waitFor({ asset: 'crew-pip', clip: null });
  await page.getByText(/no embedded clip/).waitFor();
  await tab('Characters & Interiors');
  await ready();
  assert.equal(current().get('clip'), 'Trot');
  await button('Search Assets').click();
  await search.fill('crew-pip happy');
  await key('clip/crew-pip/Happy').click();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await waitFor({ actor: 'crew-pip', clip: 'Trot', usage: null });
  await button('Search Assets').click();
  await search.fill('crew-pip happy');
  await search.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await waitFor({ actor: 'crew-pip', clip: 'Trot', usage: null });
  report({ actor: 'crew-pip', compatible: 'Walk', stageOnly: 'Trot', modal: 'closed first' });

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto(
    url(
      'structure-lab&category=Space+Stations&asset=eclipse&scope=all&bookmark=Observation+window&light=Night&visibility=Isolated',
    ),
  );
  await waitFor({
    realm: 'assets',
    tab: 'architecture',
    asset: 'eclipse',
    scope: 'all',
    bookmark: 'Observation window',
    light: 'Night',
    visibility: 'Isolated',
  });
  await page.reload();
  await page.locator('[aria-label="Space Stations"][role=tabpanel]').waitFor();
  assert.equal(current().get('bookmark'), 'Observation window');
  await page.goto(url('character-lab&actor=crew-pip&mode=Profile&clip=Walk'));
  await ready();
  assert.equal(current().get('actor'), 'crew-pip');
  report({
    aliases: ['structure-lab', 'character-lab'],
    site: 'eclipse',
    bookmark: 'Observation window',
  });

  await page.goto(url('assets&tab=architecture'));
  await tab('Landing Spots');
  await waitFor({ category: 'Landing Spots', asset: 'landing-studio' });
  await button('Edit').click();
  await page.getByLabel('Yaw (°)').fill('90');
  await button('Apply placement').click();
  await page.getByText(/· Draft/).waitFor();
  await page.getByText('Yaw · 90°', { exact: true }).waitFor();
  const spot = page.url();
  const decline = () =>
    page.waitForEvent('dialog').then(async (dialog) => {
      assert.match(dialog.message(), /Discard unsaved library edits/);
      await dialog.dismiss();
    });
  const exit = decline();
  await button('Exit library').click();
  await exit;
  assert.equal(page.url(), spot);
  const back = decline();
  await page.evaluate(() => history.back());
  await back;
  await page.waitForURL(spot);
  await page.getByText(/· Draft/).waitFor();
  await button('Reset spot').click();
  await page.getByText(/· Draft/).waitFor({ state: 'hidden' });
  report({ spot: 'declined exit and Back, then reset' });

  await page.addInitScript(() => {
    history.replaceState({ probe: 42 }, '');
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
  });
  await page.goto(
    url('assets&tab=models&asset=missing&clip=NoClip&lod=999&time=0&other=keep#test'),
  );
  await page.getByText(/Unavailable asset/).waitFor();
  await waitFor({ asset: 'meridian-peregrine', clip: null, lod: null, time: null, other: 'keep' });
  assert.equal(new URL(page.url()).hash, '#test');
  assert.equal(await page.evaluate(() => history.state.probe), 42);
  await page.goto(url('assets&tab=models&asset=aster-wayfarer'));
  await waitFor({ asset: 'aster-wayfarer', mode: 'Showroom' });
  await page.locator('button[value="aster-wayfarer"][aria-pressed=true]').waitFor();
  await shot('wayfarer');
  report({
    storage: 'blocked',
    stale: 'corrected',
    historyState: 'preserved',
    model: 'aster-wayfarer',
  });
}
