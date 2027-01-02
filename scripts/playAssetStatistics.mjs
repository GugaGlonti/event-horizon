import assert from 'node:assert/strict';

// Hold the first request until exit. Keep the actual second reply in the page
// so game playback and inspection can be checked against the same Map.
function observeUsage() {
  const probe = { starts: 0, stops: 0, replies: 0 };
  window.surveyProbe = probe;
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      if (!String(url).includes('usage.worker')) return;
      this.visit = ++probe.starts;
      this.addEventListener('message', ({ data }) => {
        probe.replies++;
        probe.index = data.index;
        probe.before = JSON.stringify([...data.index]);
      });
    }
    postMessage(...args) {
      if (this.visit !== 1) return super.postMessage(...args);
      const handler = this.onmessage;
      probe.late = () => handler({ data: { error: 'Obsolete survey' } });
    }
    terminate() {
      if (this.visit) probe.stops++;
      super.terminate();
    }
  };
}

export async function playAssetStatistics({ page, base, shot, report }) {
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const select = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value);
  const category = (value) => select('Asset category', value);
  const search = (value) => page.getByLabel('Search statistics').fill(value);
  const row = (key) => page.locator(`[data-ranking-key="${key}"]`);
  const dialog = page.getByRole('dialog', { name: 'Asset usage' });
  const params = () => Object.fromEntries(new URL(page.url()).searchParams);
  const picker = page.locator('[data-launch-id="structure-lab"]');
  const ready = () => page.getByText('Ready', { exact: true }).waitFor();
  const checkSurvey = async () => {
    const state = await page.evaluate(() => {
      const { starts, stops, replies, index, before } = window.surveyProbe;
      return { starts, stops, replies, unchanged: JSON.stringify([...index]) === before };
    });
    assert.deepEqual(state, { starts: 2, stops: 2, replies: 1, unchanged: true });
    return state;
  };
  async function inspect(item, action) {
    const control = item.locator(`[data-action="${action}"]`);
    await control.scrollIntoViewIfNeeded();
    const filters = params();
    const position = () =>
      control.evaluate((el) => {
        const list = el.closest('table').parentElement;
        return [list.scrollTop, list.scrollLeft, list.querySelectorAll('tbody tr').length];
      });
    const before = await position();
    const key = await item.getAttribute('data-ranking-key');
    await control.click();
    return async () => {
      await click('Back to ranking');
      await control.waitFor();
      assert.deepEqual(params(), filters);
      assert.equal(await control.evaluate((el) => el === document.activeElement), true);
      assert.deepEqual(await position(), before);
      report({ key, action, rows: before[2], restored: ['filters', 'sort', 'scroll', 'focus'] });
    };
  }
  await page.addInitScript(observeUsage);
  await page.goto(base);
  await picker.click();
  await page.waitForFunction(() => !!window.surveyProbe.late);
  await click('Exit library');
  await picker.click();
  await page.getByRole('tab', { name: 'Usage & Statistics' }).click();
  await page.getByText('Asset utilization', { exact: true }).waitFor();
  await page.evaluate(() => window.surveyProbe.late());
  report({ cancelledPendingVisit: true, ...(await checkSurvey()) });

  await page.setViewportSize({ width: 1060, height: 630 });
  await click('Reuse Opportunities');
  await category('Animations');
  await select('Rank assets', 'Never used');
  await search('Idle');
  await page.getByRole('button', { name: /Show more/ }).click();
  const reuse = await inspect(page.locator('tbody tr').nth(54), 'inspect');
  await ready();
  await page.locator('[data-usage^="clip/"]').first().waitFor();
  await shot('ranking-inspector');
  await reuse();
  await shot('ranking-return');

  await click('Rankings');
  await category('Characters');
  await search('Pip');
  const actor = await inspect(row('actor/crew-pip'), 'where');
  await dialog.getByRole('button', { name: /Pip · skeleton/i }).click();
  await ready();
  await page.waitForURL(
    (url) =>
      url.searchParams.get('category') === 'Rigs' && url.searchParams.get('actor') === 'crew-pip',
  );
  await actor();
  const nested = await inspect(row('actor/crew-pip'), 'inspect');
  await ready();
  await page.locator('[data-usage="actor/crew-pip"]').first().click();
  await dialog.getByRole('button', { name: /Pip · skeleton/i }).click();
  await ready();
  await page.waitForURL((url) => url.searchParams.get('category') === 'Rigs');
  await nested();

  await category('Parts');
  await search('Parts case');
  const parts = await inspect(row('13/2/Parts case'), 'where');
  await dialog.getByText('Indirect · Lab assemblies · 1', { exact: true }).waitFor();
  await dialog.getByText('Lab examples · 4', { exact: true }).click();
  await dialog.getByRole('button', { name: /Relay perch/ }).click();
  await page.waitForURL((url) => url.searchParams.get('part') === 'Parts case');
  await parts();

  await click('Distribution');
  await category('Kits');
  const site = await inspect(row('08'), 'helios');
  await page.getByText('Highlight active · Restore').waitFor();
  await site();
  await click('Group by system');
  await row('08').locator('[data-action="solara"]').click();
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await category('Single-seat');
  await page.locator('button[data-action="assignments"]').first().click();
  await dialog
    .getByText(/gameplay assignments$/)
    .first()
    .waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await checkSurvey();

  await click('Search Assets');
  await dialog.getByLabel('Search usage').fill('landed-p8');
  await dialog.locator('[data-asset-key="scenario/landed-p8"]').click();
  const caller = params();
  await dialog.getByRole('button', { name: 'Test in Game', exact: true }).click();
  await page.waitForFunction(
    () => {
      const state = window.eventHorizonLab?.status();
      return state?.scenarioId === 'landed-p8' && state.flightPhase === 'flying';
    },
    null,
    { timeout: 30000 },
  );
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Laboratory', exact: true }).click();
  await click('Back to library');

  await dialog.locator('[data-asset-key="scenario/landed-p8"]:focus').waitFor();
  assert.deepEqual(params(), caller);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(
    await page.getByRole('button', { name: 'Group by system' }).getAttribute('aria-pressed'),
    'true',
  );
  await click('Exit library');
  await picker.waitFor();
  report({ playback: 'landed-p8', ...(await checkSurvey()) });
}
