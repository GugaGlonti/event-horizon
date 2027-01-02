import assert from 'node:assert/strict';

// Observe the actual development worker. Keep the payload in the page until sampling ends
// so serializing the inventory cannot inflate preview or teardown timings.
function observeLibrary(cycles) {
  const probe = { workers: 0, surveys: 0, deliveries: 0 };
  window.libraryProbe = probe;
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      probe.workers++;
      if (!String(url).includes('usage.worker')) return;
      probe.surveys++;
      const start = performance.now();
      this.addEventListener('message', ({ data }) => {
        probe.usageMs = performance.now() - start;
        probe.error = data.error;
        if (probe.deliveries + 1 === cycles) probe.index = data.index;
        probe.deliveries++;
      });
    }
    terminate() {
      if (!this.stopped) probe.workers--;
      this.stopped = true;
      super.terminate();
    }
  };
  document.addEventListener(
    'click',
    (event) => {
      if (event.target.closest('[data-launch-id="structure-lab"]')) {
        probe.start = performance.now();
        probe.exitMs = undefined;
        probe.catalogueMs = undefined;
        probe.architecture = undefined;
      }
      if (event.target.closest('[role="tab"]')?.textContent === 'Architecture')
        probe.architecture = performance.now();
      if (event.target.closest('[aria-label="Exit library"]')) probe.exit = performance.now();
    },
    true,
  );
  new MutationObserver(() => {
    if (
      probe.start &&
      probe.catalogueMs === undefined &&
      document.querySelector('[data-asset-key]')
    )
      probe.catalogueMs = performance.now() - probe.start;
    if (!document.querySelector('[data-launch-id="structure-lab"]')) return;
    probe.picker ??= performance.now();
    if (probe.exit && !document.querySelector('canvas')) {
      probe.exitMs = performance.now() - probe.exit;
      probe.exit = null;
    }
  }).observe(document, { childList: true, subtree: true });
}

const card = '[data-launch-id="structure-lab"]';
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const query = (page) => new URL(page.url()).search;

async function visit(page) {
  const previous = await page.evaluate(() => window.libraryProbe.deliveries);
  await page.locator(card).click();
  await page.getByRole('tabpanel', { name: 'All Assets' }).waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
  await tab(page, 'Architecture');
  const preview = await page.waitForFunction(() => {
    const image = document.querySelector('[aria-label="Parts catalogue"] img');
    if (
      image?.naturalWidth &&
      image.getBoundingClientRect().width &&
      document.querySelector('canvas')
    )
      return performance.now() - window.libraryProbe.start;
  });
  const previewMs = await preview.jsonValue();
  await preview.dispose();
  await page.waitForFunction((n) => window.libraryProbe.deliveries > n, previous);
  const { usageMs, error, surveys, deliveries } = await page.evaluate(() => {
    const { usageMs, error, surveys, deliveries } = window.libraryProbe;
    return { usageMs, error, surveys, deliveries };
  });
  assert.equal(
    surveys,
    previous + 1,
    'Start only one usage worker per visit, including Strict Mode',
  );
  assert.equal(deliveries, surveys);
  assert.ifError(error);
  await page.getByRole('button', { name: 'Exit library', exact: true }).click();
  await page.locator(card).waitFor();
  await page.waitForFunction(
    () => window.libraryProbe.workers === 0 && !document.querySelector('canvas'),
  );
  return page.evaluate(
    ({ previewMs, usageMs }) => {
      const { catalogueMs, start, architecture, exitMs, workers } = window.libraryProbe;
      return {
        catalogueMs,
        architectureMs: previewMs - (architecture - start),
        previewMs,
        usageMs,
        exitMs,
        workers,
        canvases: document.querySelectorAll('canvas').length,
      };
    },
    { previewMs, usageMs },
  );
}

async function workflows(page) {
  const search = page.getByRole('searchbox', { name: 'Search realms' });
  const matches = async (term) => {
    await search.fill(term);
    return page
      .locator('[data-launch-id]')
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.launchId));
  };
  const observations = { wardrobe: await matches('wardrobe'), walking: await matches('walking') };
  assert.deepEqual(observations.wardrobe, ['wardrobe']);
  assert.deepEqual(observations.walking, ['character-lab']);
  await page.locator('[data-launch-id="character-lab"]').click();
  await page.locator('button[value="survey-course"]').waitFor();
  observations.walkingEntry = query(page);
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.locator('button[value="crew-pip"]').click();
  await page.getByText('Ready', { exact: true }).waitFor();
  observations.stage = query(page);
  await tab(page, '3D Models');
  const ready = () =>
    page.waitForFunction(() => {
      const data = document.querySelector('[data-readout]')?.dataset.readout;
      return data && JSON.parse(data).calls > 0;
    });
  await ready();
  observations.modelTab = query(page);
  assert.equal(new URL(page.url()).searchParams.get('asset'), 'crew-pip');
  await tab(page, 'Characters & Interiors');
  await page.getByText('Ready', { exact: true }).waitFor();
  observations.returnTab = query(page);
  assert.equal(new URL(page.url()).searchParams.get('actor'), 'crew-pip');
  await page.locator('[data-usage="actor/crew-pip"]').first().click();
  await page.getByRole('button', { name: '3D Models ↗' }).click();
  await ready();
  observations.usageTarget = query(page);
  assert.equal(new URL(page.url()).searchParams.get('asset'), 'crew-pip');
  await page.reload();
  await ready();
  assert.equal(query(page), observations.usageTarget);
  await tab(page, 'Usage & Statistics');
  await page.getByRole('button', { name: 'Reuse Opportunities', exact: true }).click();
  observations.reuse = query(page);
  return observations;
}

// Keep these original inputs when the launcher changes. Check rendered controls as well
// as the settled URL, since an invalid selection can silently fall back to another item.
async function legacyLinks(page, base) {
  const links = [
    [
      '?realm=assets&tab=characters&actor=crew-pip&mode=compare&clip=Walk',
      '[aria-label="Motion review"]',
    ],
    ...['survey-course', 'rotating-deck', 'sealed-chamber'].map((id) => [
      `?realm=assets&tab=characters&actor=crew-pilot&course=${id}`,
      '[data-walk]',
    ]),
    [
      '?realm=assets&tab=architecture&category=Cities&asset=helios&layer=natural',
      '[aria-label="Survey layer"]',
    ],
    [
      '?realm=assets&tab=architecture&category=Landing+Spots&asset=landing-studio&port=spot-1&hull=peregrine',
      '[aria-label="Spot inspection"]',
    ],
    [
      '?realm=assets&tab=models&asset=foundry-tern',
      'button[value="foundry-tern"][aria-pressed=true]',
    ],
    [
      '?realm=assets&tab=architecture&category=Kits&asset=04&variant=0&usage=actor%2Fcrew-pip',
      'dialog h3',
    ],
    ['?realm=performance', '[data-active-realm="performance"]'],
  ];
  const results = [];
  for (const [input, selector] of links) {
    await page.goto(new URL(input, base).href);
    await page.locator(selector).first().waitFor({ state: 'attached' });
    const output = query(page);
    const params = new URLSearchParams(output);
    for (const [key, value] of new URLSearchParams(input))
      assert.equal(params.get(key), value, `${input} ${key}`);
    results.push({ input, output, selector });
  }
  return results;
}

export async function measureLibrary(base, cycles) {
  if (!process.env.PLAYWRIGHT_MODULE)
    throw Error('Set PLAYWRIGHT_MODULE per docs/playtesting/README.md');
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({
    ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
    args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
  });
  try {
    const viewport = { width: 1440, height: 900 };
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.addInitScript(observeLibrary, cycles);
    await page.goto(base);
    await page.locator(card).waitFor();
    const pickerMs = await page.evaluate(() => window.libraryProbe.picker);
    assert.ok(Number.isFinite(pickerMs));
    const cards = await page
      .locator('[data-launch-id]')
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.launchId));
    const samples = [];
    for (let i = 0; i < cycles; i++) {
      const sample = await visit(page);
      assert.ok(
        [
          sample.catalogueMs,
          sample.architectureMs,
          sample.previewMs,
          sample.usageMs,
          sample.exitMs,
        ].every(Number.isFinite),
      );
      samples.push(sample);
    }
    const rows = await page.evaluate(() => JSON.stringify([...window.libraryProbe.index.values()]));
    const flows = await workflows(page);
    const links = await legacyLinks(page, base);
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    });
    return {
      rows: JSON.parse(rows),
      report: {
        browser: browser.version(),
        viewport,
        dpr: 1,
        renderer,
        pickerMs,
        cards,
        samples,
        flows,
        links,
        errors,
      },
    };
  } finally {
    await browser.close();
  }
}
