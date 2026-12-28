import assert from 'node:assert/strict';

// Called after the tab and registry checks in playStructureSites.
export async function inspectArchitecture({
  page,
  report,
  tab,
  click,
  field,
  catalogue,
  selected,
  choose,
  scope,
  capture,
  shot,
}) {
  const panel = page.getByRole('complementary', { name: 'Architecture Breakdown' });
  const total = panel.locator('[data-total]');
  const family = (name) => panel.locator(`[data-family="${name}"]`).click();
  const expand = (name) => click(`Expand ${name}`);
  const reset = () => click('Clear selection');
  const toggle = () => click('Architecture Breakdown');
  const restore = () => panel.getByRole('button', { name: /active · Restore/ }).click();
  const summary = async (name) => {
    const begin = Date.now();
    await total.waitFor();
    const measurements = { waitMs: Date.now() - begin };
    for (const metric of ['coverage', 'instances', 'triangles']) {
      await choose('Measurement', metric);
      const result = await panel.evaluate((el) => {
        const entries = Array.from(el.querySelectorAll('[data-origin]'));
        return {
          total: Number(el.querySelector('[data-total]').dataset.total),
          origins: Object.fromEntries(
            entries.map((b) => [b.dataset.origin, Number(b.dataset.value)]),
          ),
          missing: entries.reduce((n, x) => n + Number(x.dataset.missing), 0),
        };
      });
      assert.equal(result.missing, 0);
      assert.equal(
        result.total,
        Object.values(result.origins).reduce((a, b) => a + b, 0),
      );
      if (['orbital', 'hangar', 'ring'].includes(name))
        assert(result.origins['Bespoke Architecture'] > 0);
      else if (name === 'supports') {
        // Rime's current foundations have no raised kit fascia. The synthetic
        // raised quay in architectureBreakdown.test.ts covers that case.
        assert.equal(result.origins['Procedural Architecture'], result.total);
      } else if (name !== 'residential') assert(result.origins['Modular Kits'] > 0);
      assert(result.total > 0);
      measurements[metric] = result;
    }
    report.scopes[name] = measurements;
    console.log(name, measurements.waitMs, measurements.instances.total);
    await choose('Measurement', 'coverage');
  };
  report.scopes = {};
  const workers = () =>
    page.workers().filter((w) => w.url().includes('architecture.worker')).length;
  await toggle();
  await summary('helios');
  await capture('helios');
  await scope('port', 'Authored');
  await summary('helios-port');
  await expand('Modular Kits');
  const deckName = await panel.locator('[data-family^="08 ·"]').getAttribute('data-family');
  await family(deckName);
  await click('Isolate');
  // The GPU discards hidden instances after submission. Count non-background
  // pixels in the isolated view, away from the stationary camera hints.
  const occupied = async () =>
    page.evaluate(
      async (base64) => {
        const img = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${base64}`)).blob(),
        );
        const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d');
        ctx.drawImage(img, 0, 0);
        // Fractional CSS bounds can capture a one-pixel strip of the sidebar.
        const { data } = ctx.getImageData(2, 2, img.width - 4, img.height - 62);
        let count = 0;
        for (let i = 0; i < data.length; i += 4)
          if (data[i] !== data[0] || data[i + 1] !== data[1] || data[i + 2] !== data[2]) count++;
        img.close();
        return count;
      },
      (await page.locator('canvas').screenshot()).toString('base64'),
    );
  await capture('helios-decks');
  const deckPixels = await occupied();
  await expand(deckName);
  await expand('Port installation');
  await panel.locator('[data-placement^="portParts/Landing marks"]').first().click();
  await capture('helios-deck');
  const one = await occupied();
  report.deckPixels = { one, all: deckPixels };
  assert(one > 0 && one < deckPixels * 0.75);
  await click('Inspect source');
  await click('Open Kit 08');
  await page.locator('[aria-label="Parts catalogue"] img').first().waitFor();
  assert.equal(await selected('Construction kit'), '08');
  await shot('kit08');
  await click('← Return to Cities');
  await total.waitFor();
  assert.equal(await selected('District / Facility'), 'port');
  await choose('City', 'haven');
  await summary('haven');
  await capture('haven');
  await scope('port', 'Authored');
  await summary('haven-port');
  await expand('Bespoke Architecture');
  await family('Conservatory');
  await click('Highlight');
  await capture('conservatory');
  await click('Locate');
  await capture('garden');
  await choose('City', 'rime');
  await summary('rime');
  await capture('rime');
  await scope('port', 'Authored');
  await choose('Lighting', 'Twilight');
  await summary('post');
  await toggle();
  await capture('post-base', false, true);
  await toggle();
  await capture('post', false, true);
  await choose('Visibility', 'Highlighted');
  await expand('Bespoke Architecture');
  await family('Dish');
  await click('Highlight');
  await capture('dish-highlight', false, true);
  await click('Isolate');
  await capture('dish-isolate', false, true);
  await click('Hide');
  await capture('dish-hide', false, true);
  await restore();
  assert.equal(await field('Visibility').inputValue(), 'Highlighted');
  await choose('Visibility', 'In Context');
  await click('Locate');
  await click('Inspect source');
  await capture('dish-detail');
  await reset();
  await click('Overview');
  await family('Radio desk');
  await click('Locate');
  await capture('desk');
  assert(report.views.desk.triangles > 0);
  await reset();
  await expand('Insulated gallery');
  await panel.locator('[data-placement^="rimeApron/Insulated gallery"]').first().click();
  await click('Locate');
  await click('Inspect source');
  await capture('link');
  await click('View Kit 21 reference');
  await page.locator('[aria-label="Parts catalogue"] img').nth(5).waitFor();
  assert.equal(await selected('Construction kit'), '21');
  await shot('kit21');
  await click('← Return to Cities');
  await capture('returned');
  assert.equal(await selected('District / Facility'), 'port');
  assert.equal(await field('Lighting').inputValue(), 'Twilight');
  assert.equal(await total.getAttribute('data-total'), String(report.scopes.post.coverage.total));
  await restore();
  await choose('Bookmark', { label: 'Arrivals' });
  await capture('walk', true);
  assert(await panel.getByRole('button', { name: 'Isolate', exact: true }).isDisabled());
  assert.equal(await total.getAttribute('data-total'), String(report.scopes.post.coverage.total));
  await scope('lots-habitat', 'Procedural');
  await summary('residential');
  await choose('Measurement', 'instances');
  await expand('Modular Kits');
  const skyline = await panel.locator('[data-family^="18 ·"]').getAttribute('data-family');
  await expand(skyline);
  await expand('Rime skyline');
  await panel.locator('[data-placement]').first().click();
  await click('Isolate');
  await capture('housing');
  await click('Locate');
  await capture('house');
  await scope('high-street', 'Hybrid');
  await choose('Visibility', 'Isolated');
  await capture('high-street');
  assert((await occupied()) > 0);
  await click('Layout');
  await page.getByRole('img', { name: /street plan/ }).waitFor();
  await shot('street-layout');
  await click('Overview');
  const venue = await catalogue('District / Facility')
    .locator('button[value^="venue-"]')
    .first()
    .getAttribute('value');
  await scope(venue, 'Authored');
  await choose('Visibility', 'Isolated');
  await capture('venue');
  assert((await occupied()) > 0);
  await click('Explore on foot');
  await capture('venue-entry', true);
  await scope('transit', 'Hybrid');
  await summary('transit');
  await choose('Visibility', 'Highlighted');
  await capture('transit');
  await scope('foundations', 'Procedural');
  await summary('supports');
  await choose('Visibility', 'Isolated');
  await capture('supports');
  assert((await occupied()) > 0);
  const supports = page.locator('[data-usage="site/rime/foundations"]');
  assert.equal(
    await supports.textContent(),
    `×${report.scopes.supports.instances.total.toLocaleString('en-US')}`,
  );
  await expand('Procedural Architecture');
  assert(await panel.locator('[data-family="Lot paving"]').count());
  await scope('decks', 'Procedural');
  await choose('Measurement', 'instances');
  const decks = Number(await total.getAttribute('data-total'));
  assert(decks > 0 && decks < report.scopes.supports.instances.total);
  await expand('Procedural Architecture');
  await expand('Lot paving');
  await panel.locator('[data-placement^="lot/"]').first().click();
  await click('Locate');
  await capture('lot');
  assert((await occupied()) > 0);
  await scope('roads', 'Procedural');
  await choose('Bookmark', { label: 'Slope' });
  await capture('slope');
  await expand('Modular Kits');
  assert(await panel.locator('[data-family^="19 ·"]').count());
  await expand('Procedural Architecture');
  await expand('Street segment');
  await panel.locator('[data-placement^="street/"]').first().click();
  await click('Locate');
  await capture('street');
  await tab('Space Stations');
  await toggle();
  await summary('orbital');
  await capture('orbital');
  await scope('hangar', 'Authored');
  await summary('hangar');
  await toggle();
  await capture('hangar-base', false, true);
  await toggle();
  await choose('Measurement', 'triangles');
  await capture('hangar', false, true);
  await expand('Bespoke Architecture');
  await family('Pressure walls');
  for (const action of ['Highlight', 'Isolate', 'Hide']) {
    await click(action);
    await capture(`shell-${action.toLowerCase()}`, false, true);
  }
  await click('Locate');
  await click('Inspect source');
  await capture('shell-detail');
  await scope('ring', 'Authored');
  await summary('ring');
  await choose('Measurement', 'instances');
  await capture('ring');
  await page.setViewportSize({ width: 1060, height: 630 });
  for (let i = 0; i < 2; i++) {
    for (const name of ['Cities', 'Space Stations']) {
      await tab(name);
      await toggle();
      await total.waitFor();
      await capture(`${name}-${i}`);
      assert.equal(workers(), 0);
      assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth));
    }
  }
  await tab('Cities');
  await toggle();
  await choose('City', 'helios');
  await tab('Assemblies');
  await page.waitForTimeout(1400);
  assert.equal(workers(), 0);
  assert.equal(await page.locator('canvas').count(), 1);
}
