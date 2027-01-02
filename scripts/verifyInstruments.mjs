// Run with node --import tsx against loopback Vite. No control or benchmark hooks in the game.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SHIP_MODELS } from '../src/engine/fleet/definitions';
import { windshield } from '../src/features/flight/cockpit/deck';

const [url, out, suite = 'decks', only] = process.argv.slice(2);
assert(out && new URL(url).hostname === '127.0.0.1');
await mkdir(out, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
  args: ['--enable-webgl', '--use-angle=metal', '--enable-precise-memory-info'],
});
const errors = [];
const results = [];
async function fresh() {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    ...(process.env.RECORD && { recordVideo: { dir: out, size: { width: 1100, height: 618 } } }),
  });
  page.setDefaultTimeout(25000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text().slice(-240));
  });
  return page;
}
let page = await fresh();
const button = (name) => page.getByRole('button', { name, exact: true });
const press = (k) => page.keyboard.press(k);
const wait = (ms) => page.waitForTimeout(ms);
const primary = () => page.getByRole('region', { name: 'Primary flight instruments' });
const shot = (name) => page.screenshot({ path: join(out, `${name}.jpg`), quality: 86 });
async function detail(level) {
  await press('Escape');
  const selector = page.getByRole('combobox', { name: 'Planetary detail' });
  if (!(await selector.isVisible())) await page.getByRole('tab', { name: /Graphics/ }).click();
  await selector.selectOption(level);
  await press('Escape');
}
async function weather() {
  for (const [scenario, time] of [
    ['sky-snow', 3180],
    ['sky-snow', 3600],
    ['sky-dust'],
    ['sky-rain'],
    ['river-mist'],
    ['sky-night'],
    ['sky-sun'],
  ]) {
    await page.goto(
      `${url}/?realm=planetary-lab&scenario=${scenario}${time ? `&time=${time}` : ''}`,
    );
    await primary().waitFor();
    await wait(2800);
    const name = scenario + (time ?? '');
    const surface = await page.evaluate(() => window.eventHorizonLab.status().surface);
    if (scenario === 'sky-snow')
      assert.equal(surface.weather.kind, time === 3180 ? 'blizzard' : 'clear');
    if (scenario === 'sky-rain' || scenario === 'sky-dust') assert(surface.weather.intensity > 0.9);
    results.push({ name, surface });
    console.log(name, JSON.stringify(surface).slice(0, 200));
    await shot(name);
    await press('c');
    await wait(700);
    await shot(`${name}-cockpit`);
  }
}
// Exercise the fitted glass over a bright surface and check that held input is released on blur.
async function daylight() {
  await mainFlight('vesper');
  await page.evaluate(async () => {
    const { placeBlindArrival } = await import('/scripts/planetaryFixtures.ts');
    const { combat, exploration } = window.session;
    exploration.synchronizeTime(985800);
    placeBlindArrival(combat.simulation, 'player', 'ridge');
  });
  await wait(3400);
  const surface = await page.evaluate(() => {
    const { solarElevation, weather } = window.session.planetaryReadout;
    return { solarElevation, weather: weather.kind, visibility: weather.visibility };
  });
  assert(
    surface.solarElevation > 0 && surface.weather === 'snow' && surface.visibility > 10000,
    JSON.stringify(surface),
  );
  const chase = await tapeContrast(await shot('sunlit-chase'));
  await press('c');
  await page.locator('[data-flight-deck]').waitFor();
  await wait(650);
  const cockpit = await tapeContrast(await shot('sunlit-cockpit'));
  const views = [];
  for (const [width, height] of [
    [1366, 768],
    [1024, 720],
    [1728, 972],
  ]) {
    await page.setViewportSize({ width, height });
    await wait(350);
    const clearance = page.getByRole('button', { name: /Manual clearance/i });
    const column = page.locator('.glass-navigation');
    assert(await column.getByRole('button', { name: /Manual clearance/i }).isVisible());
    const prompt = await clearance.boundingBox();
    const guidance = await column.getByRole('region', { name: 'Landing guidance' }).boundingBox();
    const rail = await page.locator('[data-rail]').last().boundingBox();
    const heading = await page.getByLabel('Surface heading').boundingBox();
    assert(prompt && guidance && rail && heading);
    assert(prompt.x >= heading.x + heading.width && prompt.y + prompt.height <= guidance.y);
    assert(guidance.y + guidance.height <= rail.y, JSON.stringify({ width, guidance, rail }));
    views.push({ width, height, prompt, guidance, rail, heading });
    if (width === 1024) await shot('sunlit-small');
  }
  await press('5');
  await page.locator('[data-instrument-page="Drive"]').waitFor();
  const throttle = () => page.evaluate(() => window.session.controller.throttleSetting);
  await page.keyboard.down('w');
  await wait(250);
  const selected = await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    return window.session.controller.throttleSetting;
  });
  assert(selected > 0);
  await wait(350);
  assert.equal(await throttle(), selected);
  await page.keyboard.up('w');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await press('0');
  await page.locator('[data-instrument-page]').waitFor({ state: 'detached' });
  await page.keyboard.down('w');
  await wait(200);
  await page.keyboard.up('w');
  const resumed = await throttle();
  assert(resumed > selected);
  results.push({ ...surface, selected, resumed, chase, cockpit, views });
}

async function bench() {
  assert(!process.env.RECORD, 'Keep video capture off while measuring');
  await page.addInitScript(() => {
    const original = AudioBufferSourceNode.prototype.start;
    window.playing = 0;
    AudioBufferSourceNode.prototype.start = function (...args) {
      original.apply(this, args);
      window.playing++;
      this.addEventListener('ended', () => window.playing--, { once: true });
    };
  });
  const cockpit = only === 'cockpit';
  async function start() {
    await page.goto(`${url}/?realm=character-lab&scenario=rime-survey-approach-snow&time=76280`);
    await primary().waitFor();
    if (cockpit) {
      await press('c');
      await page.locator('[data-flight-deck]').waitFor();
    }
  }
  for (const vision of [false, true]) {
    await start();
    await wait(4500);
    await page.requestGC();
    const sv = button('Synthetic vision');
    if ((await sv.getAttribute('aria-pressed')) !== String(vision)) await press('t');
    await wait(500);
    assert.equal(await sv.getAttribute('aria-pressed'), String(vision));
    // Match the trajectory by starting the same automatic descent on both passes.
    await press('Shift+Tab');
    await page.getByRole('region', { name: 'Instrument approach' }).waitFor();
    await press('Shift+Tab');
    await page.waitForFunction(() =>
      document
        .querySelector('[aria-label="Instrument approach"]')
        ?.textContent.toUpperCase()
        .includes('AUTO'),
    );
    const metrics = await page.evaluate(async () => {
      const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
      const { useStationStore } = await import('/src/stores/stationStore.ts');
      const samples = [],
        frames = [];
      let published = 0,
        previous = performance.now(),
        last = 0;
      const start = previous;
      const unsubscribe = usePlanetaryStore.subscribe((next, before) => {
        if (next.readout !== before.readout) published++;
      });
      await new Promise((resolve) => {
        function frame(t) {
          if (t > previous) frames.push(t - previous);
          previous = t;
          if (t - last >= 300) {
            const {
              draws,
              triangles,
              geometries,
              textures,
              terrainPatches,
              terrainCache,
              workerFailures,
            } = window.eventHorizonLab.status().rendering;
            samples.push({
              draws,
              triangles,
              geometries,
              textures,
              terrainPatches,
              terrainCache,
              workerFailures,
              voices: window.playing,
              heap: performance.memory.usedJSHeapSize / 1048576,
              phase: useStationStore.getState().readout.phase,
            });
            last = t;
          }
          if (t - start >= 12000) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      unsubscribe();
      frames.sort((a, b) => a - b);
      const percentile = (p) => frames[Math.floor(frames.length * p)];
      const max = (key) => Math.max(...samples.map((s) => s[key]));
      return {
        frames: frames.length,
        seconds: (previous - start) / 1000,
        published,
        p50: percentile(0.5),
        p95: percentile(0.95),
        p99: percentile(0.99),
        peak: Object.fromEntries(
          Object.keys(samples[0])
            .filter((k) => k !== 'phase')
            .map((k) => [k, max(k)]),
        ),
        samples,
      };
    });
    assert(metrics.published >= 110 && metrics.published <= 123);
    assert.equal(metrics.peak.workerFailures, 0);
    assert(metrics.peak.terrainCache <= 384);
    console.log('vision', vision, JSON.stringify(metrics).slice(0, 350));
    results.push({ vision, ...metrics });
  }
  // Toggle visibility without unloading any terrain. Repeated on/off cycles must
  // not grow the geometry or texture pools after the pads and city are resident.
  await start();
  await wait(8000);
  const resources = () =>
    page.evaluate(() => {
      const { geometries, textures, draws, terrainCache } =
        window.eventHorizonLab.status().rendering;
      return { geometries, textures, draws, terrainCache, voices: window.playing };
    });
  const before = await resources();
  for (let i = 0; i < 12; i++) {
    const current = await button('Synthetic vision').getAttribute('aria-pressed');
    await press('t');
    await wait(180);
    assert.notEqual(await button('Synthetic vision').getAttribute('aria-pressed'), current);
  }
  await wait(1600);
  const after = await resources();
  console.log('resources', before, after);
  results.push({ before, after });
}

// Inspect pixels in the recorded digits, including their outline. This is a relative
// check for washed-out captures. It cannot certify glyph recognition or WCAG contrast.
async function tapeContrast(jpeg) {
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    try {
      const linear = (channel) => {
        const c = channel / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return [...document.querySelectorAll('[data-scale] span')].map((digits) => {
        const { x, y, width, height } = digits.getBoundingClientRect();
        const c = new OffscreenCanvas(Math.ceil(width), Math.ceil(height)).getContext('2d');
        c.drawImage(image, -Math.floor(x), -Math.floor(y));
        const pixels = c.getImageData(0, 0, width, height).data;
        const light = [];
        for (let i = 0; i < pixels.length; i += 4)
          light.push(
            0.2126 * linear(pixels[i]) +
              0.7152 * linear(pixels[i + 1]) +
              0.0722 * linear(pixels[i + 2]),
          );
        light.sort((a, b) => a - b);
        const ratio =
          (light[Math.floor(light.length * 0.95)] + 0.05) /
          (light[Math.floor(light.length * 0.05)] + 0.05);
        return Math.round(100 * ratio) / 100;
      });
    } finally {
      image.close();
    }
  }, jpeg.toString('base64'));
}

async function decks() {
  for (const [id, model] of Object.entries(SHIP_MODELS)) {
    if (only && id !== only) continue;
    await page.goto(`${url}/?realm=fleet-lab&scenario=pelagos-${id}`);
    await primary().waitFor();
    await wait(600);
    for (const level of ['high', 'low']) {
      if (level === 'low') await detail(level);
      const actual = await page.evaluate(async () => {
        const { useSceneStore } = await import('/src/stores/sceneStore.ts');
        return useSceneStore.getState().celestialQuality;
      });
      assert.equal(actual, level);
      for (const [width, height] of [
        [1024, 720],
        [1728, 972],
      ]) {
        await page.setViewportSize({ width, height });
        const check = async (camera) => {
          await wait(400);
          const owner =
            camera === 'chase' ? 'chase' : camera === 'drive' || width === 1024 ? 'glass' : 'panel';
          await page
            .locator(`[data-profile="${owner}"]`)
            .waitFor({ state: 'attached', timeout: 5000 });
          assert.equal(await page.locator('[data-profile]').count(), 1);
          assert.equal(
            await page.locator('[data-profile] canvas').count(),
            owner === 'panel' ? 0 : 1,
          );
          const data = await primary().evaluate((el) => {
            const box = el.getBoundingClientRect();
            const outside = [...el.querySelectorAll('*')].filter((e) => {
              const r = e.getBoundingClientRect();
              return (
                r.width &&
                (r.left < -1 ||
                  r.right > innerWidth + 1 ||
                  r.top < -1 ||
                  r.bottom > innerHeight + 1)
              );
            }).length;
            return {
              outside,
              projected: [
                ...document.querySelectorAll(
                  '[data-rail],.glass-profile,[aria-label="Surface heading"]',
                ),
              ].map((e) => {
                const { left, right, top, bottom } = e.getBoundingClientRect();
                return { left, right, top, bottom };
              }),
              panelWidth: box.width,
              agl: el.textContent.toUpperCase().includes('AGL'),
              deck: document.querySelector('[data-flight-deck]')?.dataset.flightDeck,
            };
          });
          assert(data.agl && data.panelWidth && !data.outside, JSON.stringify(data));
          assert.equal(data.projected.length, owner === 'glass' ? 4 : 3);
          for (const [i, a] of data.projected.entries()) {
            for (const b of data.projected.slice(i + 1)) {
              assert(
                a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top,
                JSON.stringify({ id, width, level, camera, a, b }),
              );
            }
          }
          if (camera === 'cockpit') assert.equal(data.deck, model.asset);
          if (camera !== 'chase') {
            const [, side, mid, upper, top, sill] = windshield[model.asset];
            for (const r of data.projected) {
              const rise = (0.5 - r.top / height) * 900;
              const edge = side + (upper - side) * Math.max(0, (rise - mid) / (top - mid));
              assert(
                rise <= top &&
                  r.bottom <= height * (0.5 + sill / 900) + 1 &&
                  Math.max(width / 2 - r.left, r.right - width / 2) <=
                    edge * Math.min(width / 1600, height / 900) + 1,
                JSON.stringify({ id, owner, width, height, r }),
              );
            }
          }
          const contrast = await tapeContrast(await shot([id, width, level, camera].join('-')));
          assert.equal(contrast.length, 2);
          results.push({ id, width, height, level, camera, owner, ...data, contrast });
        };
        await check('chase');
        await press('c');
        await page.locator('[data-flight-deck]').waitFor();
        await check('cockpit');
        await button('Drive page').focus();
        await press('Enter');
        await page.locator('[data-instrument-page="Drive"]').waitFor();
        await press('PageDown');
        assert.match(await button('Next instrument readings').textContent(), /2\/2/);
        await check('drive');
        await button('Return to flight').click();
        assert.equal(await page.locator('[data-instrument-page]').count(), 0);
        for (let i = 0; i < 3; i++) await press('c');
        await page.locator('[data-flight-deck]').waitFor({ state: 'detached' });
        console.log(id, level, width, results.length);
      }
    }
  }
}
let server;
async function pair(systemId) {
  const { Client } = await import('@colyseus/sdk');
  const { PROTOCOL_VERSION } = await import('../src/engine/network/protocol');
  const room = [...server.rooms].find(
    (r) => r.world.system.definition.id === systemId && r.clients.length === 1,
  );
  assert(room);
  const [id] = room.world.pilots.keys();
  const observer = await new Client(`ws://127.0.0.1:${server.port}`).joinById(room.roomId, {
    v: PROTOCOL_VERSION,
    systemId,
    name: 'Observer',
    realmId: 'event-horizon',
    instanceId: 'public',
  });
  observer.onMessage('welcome', () => {});
  observer.onMessage('snapshot', () => {});
  observer.onMessage('error', (e) => errors.push(e.message));
  assert.equal(room.world.pilots.size, 2);
  return { room, id, observer };
}

async function mainFlight(systemId) {
  if (page.isClosed() || page.url() !== 'about:blank') {
    if (!page.isClosed()) await page.close();
    page = await fresh();
  }
  await page.goto(url);
  await page.evaluate(async (systemId) => {
    localStorage.setItem(
      'event-horizon:realm:event-horizon:profile:v1',
      JSON.stringify({ systemId }),
    );
    // Keep a reference for the start fixture and read-only sampling, without changing the loop.
    const { FlightSession } = await import('/src/features/flight/FlightSession.ts');
    const attach = FlightSession.prototype.attach;
    FlightSession.prototype.attach = function (target) {
      window.session = this;
      return attach.call(this, target);
    };
  }, systemId);
  await page.locator('[data-realm-id="event-horizon"]').click();
  await page
    .getByText(/^Flight active/i)
    .first()
    .waitFor();
}

// Each crop comes from a running Main camera. Only the starting pose and drone are fixtures.
async function sight() {
  async function start(system) {
    await mainFlight(system);
    await page.evaluate(async () => {
      const { FlightCamera } = await import('/src/features/flight/camera/FlightCamera.ts');
      const update = FlightCamera.prototype.update;
      FlightCamera.prototype.update = function (camera, ...args) {
        update.call(this, camera, ...args);
        window.sightCamera = camera;
      };
    });
    await page.waitForFunction(() => !!window.sightCamera);
  }
  async function crop(scene, view) {
    const row = await page.evaluate(() => {
      const s = window.session;
      const camera = window.sightCamera;
      const forecast = s.collisionForecast;
      const element = (selector) => document.querySelector(selector);
      const screen = (position) => {
        const point = camera.position.clone().copy(position).sub(s.origin.position).project(camera);
        return new DOMPoint(((1 + point.x) * innerWidth) / 2, ((1 - point.y) * innerHeight) / 2);
      };
      const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const center = (node) => {
        const rect = node.getBoundingClientRect();
        return new DOMPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      };
      const nose = center(element('[data-flight-reticle]'));
      const impact = element('[data-impact]');
      const hit =
        impact.checkVisibility() && impact.getAttribute('visibility') === 'visible'
          ? new DOMPoint().matrixTransform(impact.getScreenCTM())
          : null;
      const velocity = element('[data-velocity]');
      const lock = element('[data-combat-lock]');
      const sim = s.combat.simulation;
      const gates = [
        ...document.querySelectorAll(
          '[data-trajectory][visibility="visible"], [data-held] > g[visibility="visible"]',
        ),
      ];
      return {
        noseError: distance(nose, new DOMPoint(innerWidth / 2, innerHeight / 2)),
        velocity: velocity?.dataset.velocity,
        edge: velocity?.hasAttribute('data-edge'),
        bearing: element('[data-hazard-bearing]').getAttribute('visibility') === 'visible',
        drift:
          velocity && velocity.getAttribute('display') !== 'none'
            ? distance(nose, new DOMPoint().matrixTransform(velocity.getScreenCTM()))
            : null,
        wind: s.planetaryReadout.wind?.cross,
        warning: forecast?.warning?.name,
        impactError: hit && distance(hit, screen(forecast.end)),
        gatesClear:
          !hit ||
          gates.every((g) => {
            const box = g.getBoundingClientRect();
            return (
              hit.x < box.left - 10 ||
              hit.x > box.right + 10 ||
              hit.y < box.top - 10 ||
              hit.y > box.bottom + 10
            );
          }),
        locked: sim.targetId,
        lockError: lock && distance(center(lock), screen(sim.ships.get(sim.targetId).position)),
      };
    });
    results.push({ scene, view, ...row });
    console.log(scene, view, JSON.stringify(row));
    await page.screenshot({
      path: join(out, `${scene}-${view}.png`),
      clip: { x: 555, y: 286, width: 256, height: 196 },
      style:
        '.slipstream * { -webkit-text-fill-color:transparent!important; text-shadow:none!important } .slipstream text, .slipstream kbd { visibility:hidden!important }',
    });
    assert(row.noseError < 0.1 && row.gatesClear);
    assert.equal(row.bearing, scene === 'outside');
    if (scene === 'ridge')
      assert(
        row.locked &&
          row.warning &&
          row.impactError !== null &&
          row.impactError < 0.1 &&
          row.lockError === null,
      );
    if (scene === 'outside')
      assert(row.warning && row.impactError === null && row.bearing && row.edge);
    if (scene === 'aligned')
      assert(row.velocity === 'split' && row.drift !== null && row.drift < 3);
    if (scene === 'offset') assert(row.velocity === 'split' && row.drift > 1);
    if (scene === 'drift' || scene === 'bank')
      assert(Math.abs(row.wind) > 1 && row.drift > 25 && row.velocity === 'full');
    if (scene === 'lock') assert(row.lockError !== null && row.lockError < 1);
  }
  await start('vesper');
  const place = (scene) =>
    page.evaluate(async (scene) => {
      const { placeSightFlight } = await import('/scripts/planetaryFixtures.ts');
      window.session.exploration.synchronizeTime(242);
      placeSightFlight(window.session.combat.simulation, scene);
    }, scene);
  await place('aligned');
  await wait(2600);
  await press('z');
  for (const view of ['chase', 'cockpit']) {
    if (view === 'cockpit') {
      await press('c');
      await page.locator('[data-flight-deck]').waitFor();
    }
    for (const scene of ['aligned', 'offset', 'drift', 'bank', 'outside']) {
      await place(scene);
      await wait(850);
      await place(scene);
      await wait(150);
      await crop(scene, view);
    }
  }
  await place('ridge');
  await wait(800);
  await place('ridge');
  await page.evaluate(async () => {
    const { placeSightContact } = await import('/scripts/planetaryFixtures.ts');
    placeSightContact(window.session.combat.simulation, true);
  });
  await press('n');
  await wait(350);
  await crop('ridge', 'cockpit');
  for (let i = 0; i < 3; i++) await press('c');
  await wait(370);
  await crop('ridge', 'chase');

  for (const view of ['chase', 'cockpit']) {
    await start('solara');
    if (view === 'cockpit') {
      await press('c');
      await page.locator('[data-flight-deck]').waitFor();
    }
    await page.evaluate(async () => {
      const { turnSightFlight } = await import('/scripts/planetaryFixtures.ts');
      turnSightFlight(window.session.combat.simulation);
    });
    await wait(1000);
    const id = await page.evaluate(async () => {
      const { placeSightContact } = await import('/scripts/planetaryFixtures.ts');
      return placeSightContact(window.session.combat.simulation);
    });
    assert(id);
    await page
      .locator(`[data-contact="${id}"][data-role="suggested"]`)
      .waitFor({ state: 'attached', timeout: 5000 });
    await crop('offer', view);
    await press('Tab');
    await page.locator('[data-combat-lock]').waitFor({ timeout: 4000 });
    await wait(300);
    await crop('lock', view);
    assert.equal(results.at(-1).locked, id);
    const shields = await page.evaluate(
      (id) => window.session.combat.simulation.ships.get(id).health.shields,
      id,
    );
    await page.keyboard.down('Space');
    try {
      await page.waitForFunction(
        (id) => {
          const health = window.session.combat.simulation.ships.get(id)?.health;
          return health && health.shields < health.config.shields;
        },
        id,
        { timeout: 3500 },
      );
    } finally {
      await page.keyboard.up('Space');
    }
    const remaining = await page.evaluate(
      (id) => window.session.combat.simulation.ships.get(id).health.shields,
      id,
    );
    assert(remaining < shields);
    results.push({ scene: 'fire', view, id, shields, remaining });
  }
}

// Run against both revisions with the same planetaryFixtures.ts. The only setup is the
// initial pose or practice contact. Capture full frames and native-resolution sight crops.
async function comparison() {
  const muted = async () => {
    await press('Escape');
    await page.getByRole('tab', { name: 'Audio', exact: true }).click();
    await button('Collision & fuel audio on').click();
    await press('Escape');
  };
  for (const scene of only ? only.split(',') : ['cruise', 'combat', 'ridge', 'helios']) {
    await mainFlight('solara');
    await wait(1400);
    if (scene === 'cruise') {
      await page.keyboard.down('w');
      await wait(120);
      await page.keyboard.up('w');
    }
    if (scene === 'ridge' || scene === 'helios') {
      await muted();
      const place = () =>
        page.evaluate(async (scene) => {
          const { placeScaleFlight, placeBlindArrival } = await import(
            '/scripts/planetaryFixtures.ts'
          );
          const { combat, exploration } = window.session;
          exploration.synchronizeTime(30);
          const sim = combat.simulation;
          if (scene === 'ridge') placeScaleFlight(sim, 'ridge');
          else exploration.selectTarget(placeBlindArrival(sim, sim.player.id, 'helios'));
        }, scene);
      await place();
      await wait(2400);
      await place();
      await wait(300);
      if (scene === 'helios') {
        await press('Shift+Tab');
        await page.waitForFunction(() => window.session.stationReadout.approach?.manual, null, {
          timeout: 3500,
        });
      } else {
        const sv = button('Synthetic vision');
        if ((await sv.getAttribute('aria-pressed')) === 'true') await press('t');
        await page.waitForFunction(
          () => window.session.collisionForecast?.hazard?.kind === 'terrain',
          null,
          { timeout: 3000 },
        );
      }
    }
    if (scene === 'combat') {
      await page.evaluate(async () => {
        const { placeSightContact } = await import('/scripts/planetaryFixtures.ts');
        placeSightContact(window.session.combat.simulation);
      });
      await wait(300);
      await press('n');
      await page.waitForFunction(() => !!window.session.combat.simulation.targetId);
      await page.keyboard.down('Space');
      try {
        await page.waitForFunction(
          () => {
            const sim = window.session.combat.simulation;
            const health = sim.ships.get(sim.targetId)?.health;
            return health && health.shields < health.config.shields;
          },
          null,
          { timeout: 3500 },
        );
      } finally {
        await page.keyboard.up('Space');
      }
    }
    for (const view of ['chase', 'cockpit']) {
      if (view === 'cockpit') await press('c');
      await wait(650);
      const sample = await page.evaluate(async () => {
        const { useFlightStore } = await import('/src/stores/flightStore.ts');
        const s = window.session;
        const f = useFlightStore.getState();
        const target = s.combat.simulation.ships.get(s.combat.simulation.targetId);
        return {
          camera: f.cameraMode,
          speed: s.controller.speed,
          warning: f.collisionWarning?.name,
          seconds: f.collisionWarning?.seconds,
          action: f.collisionAdvisory?.maneuver?.action,
          height: s.planetaryReadout?.altitude,
          target: target?.config.name,
          shields: target?.health.shields,
          max: target?.health.config.shields,
          leg: s.stationReadout.approach?.leg,
          station: s.stationReadout.stationId,
          owner: document.querySelector('[data-profile]')?.dataset.profile,
        };
      });
      const name = `${scene}-${view}`;
      console.log(name, sample);
      results.push({ scene, ...sample });
      assert.equal(sample.camera, view);
      if (scene === 'cruise') assert(sample.speed > 0 && !sample.warning);
      if (scene === 'ridge') assert.match(sample.warning, /Pelagos/);
      if (scene === 'helios')
        assert(sample.leg && sample.station === 'pelagos-capital-0-spaceport');
      if (scene === 'combat') assert(sample.target && sample.shields < sample.max);
      await shot(name);
      await page.screenshot({
        path: join(out, `${name}-center.jpg`),
        quality: 92,
        clip: { x: 427, y: 224, width: 512, height: 320 },
      });
    }
    if (scene === 'ridge') {
      await page.keyboard.down('r');
      await page.waitForFunction(() => !window.session.collisionForecast?.hazard, null, {
        timeout: 4200,
      });
      await page.keyboard.up('r');
      await wait(350);
      await shot('clear');
    }
    if (page.video()) {
      const video = page.video();
      await page.close();
      await video.saveAs(join(out, `${scene}.webm`));
      await video.delete();
    }
  }
}

async function warnings() {
  await mainFlight('vesper');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await press('Escape');
  await page.getByRole('tab', { name: 'Audio', exact: true }).click();
  if (only) await button(only).click();
  else await button('Collision & fuel audio on').click();
  await press('Escape');
  if (only)
    await page.waitForFunction(
      (voice) =>
        window.session.comms.voice === voice &&
        window.session.comms.clips.has('terrain') &&
        window.session.comms.clips.has('pullUp'),
      only,
      { timeout: 5000 },
    );
  await page.evaluate(async () => {
    const { placeSightFlight } = await import('/scripts/planetaryFixtures.ts');
    const { useFlightStore } = await import('/src/stores/flightStore.ts');
    window.session.exploration.synchronizeTime(242);
    placeSightFlight(window.session.combat.simulation, 'ridge');
    window.warningSample = () => {
      const session = window.session;
      const flight = useFlightStore.getState();
      const warning = flight.collisionWarning;
      const cue = document.querySelector('[aria-label="Collision guidance"]');
      const profile = document.querySelector('[data-profile]');
      if (!warning?.recovery || !cue) return null;
      const distance = warning.recovery.distance;
      const range =
        distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
      return {
        range,
        seconds: warning.seconds,
        view: flight.cameraMode,
        action: flight.collisionAdvisory?.maneuver?.action,
        title: cue.querySelector('strong')?.textContent,
        key: cue.querySelector('kbd')?.textContent,
        call: session.comms.impactCall,
        voice: flight.computerVoice,
        muted: !flight.collisionSound,
        playing: session.comms.speakingAlert,
        aligned:
          flight.terrainProfile?.impact?.distance === distance &&
          cue.textContent.includes(range) &&
          cue.textContent.includes(`${warning.seconds.toFixed(1)} s`) &&
          (!profile || profile.textContent.includes(range)),
        owner: profile?.dataset.profile,
        warnings: document.querySelectorAll('[data-severity],[data-comms="warning"]').length,
        map: cue.textContent.includes('Esc →'),
      };
    };
  });
  const capture = async (name, owner) => {
    const handle = await page.waitForFunction(
      (owner) => {
        const row = window.warningSample();
        return row?.aligned && (!owner || row.owner === owner) && row;
      },
      owner,
      { timeout: 3000 },
    );
    const row = await handle.jsonValue();
    results.push({ name, ...row });
    assert.equal(row.warnings, 1);
    assert.equal(row.muted, !only);
    if (!only) assert(!row.playing);
    else {
      assert.equal(row.voice, only);
      if (name === 'pull-up' || name === 'ridge-chase') assert(row.playing);
    }
    assert.equal(row.map, name === 'map');
    if (row.action === 'climb') {
      assert.equal(row.key, 'R');
      assert.equal(row.title, row.call === 'pullUp' ? 'Pull up' : 'Climb');
    }
    await shot(name);
  };
  await capture('ridge-chase', 'chase');
  await press('c');
  await capture('ridge-cockpit', 'panel');
  await page.waitForFunction(() => window.warningSample()?.key === 'R', null, { timeout: 9500 });
  await press('m');
  await page.getByRole('button', { name: 'Close map' }).waitFor();
  await capture('map', null);
  await press('m');
  await page.getByRole('listbox', { name: 'Destinations' }).waitFor({ timeout: 1500 });
  await page.getByText('Esc ×2 →').waitFor({ timeout: 1500 });
  await shot('search');
  await press('Escape');
  await press('Escape');
  await page.waitForFunction(() => window.warningSample()?.call === 'pullUp', null, {
    timeout: 7500,
  });
  await capture('pull-up', 'panel');
  await page.keyboard.down('r');
  await page.waitForFunction(() => !window.session.collisionForecast?.hazard, null, {
    timeout: 5000,
  });
  await page.keyboard.up('r');
  await wait(300);
  assert.equal(await page.locator('[data-severity],[data-comms="warning"]').count(), 0);
  assert.equal(await page.evaluate(() => window.session.comms.impactCall), null);
  await shot('recovery');
}

async function priorities() {
  await mainFlight('solara');
  await primary().waitFor();
  const target = await page.evaluate(async () => {
    const { placeSightContact } = await import('/scripts/planetaryFixtures.ts');
    return placeSightContact(window.session.combat.simulation);
  });
  assert(target);
  const check = async (name, priority) => {
    const hud = page.locator(`[data-priority="${priority}"]`);
    await hud.waitFor({ timeout: 5000 });
    const state = await hud.evaluate(async (el) => {
      const { useFlightStore } = await import('/src/stores/flightStore.ts');
      const { usePlanetaryStore } = await import('/src/stores/planetaryStore.ts');
      const flight = useFlightStore.getState();
      const { combat, exploration } = window.session;
      return {
        target: combat.simulation.targetId,
        route: exploration.navigation.targetId,
        pinned: usePlanetaryStore.getState().display.manual,
        view: flight.cameraMode,
        action: flight.collisionAdvisory?.maneuver?.action,
        aim: getComputedStyle(el.querySelector('[data-sight] [data-aim]')).visibility,
      };
    });
    assert.equal(state.target, target);
    assert.equal(state.route, 'pelagos');
    assert(state.pinned);
    assert.equal(state.aim, priority === 'danger' ? 'hidden' : 'visible');
    if (priority === 'danger') assert.equal(state.action, 'brake');
    results.push({ name, priority, ...state });
    await shot(name);
  };
  await page.locator('[data-priority="combat"]').waitFor();
  await press('n');
  await press('z');
  await wait(350);
  await check('engaged-chase', 'combat');
  await page.keyboard.down('w');
  await page.locator('[data-priority="danger"]').waitFor({ timeout: 5000 });
  await page.keyboard.up('w');
  await wait(200);
  await check('interrupted-chase', 'danger');
  await press('c');
  await page.locator('[data-flight-deck]').waitFor();
  await wait(450);
  await check('interrupted-cockpit', 'danger');
  await press('s');
  await press('s');
  await page.locator('[data-priority="combat"]').waitFor({ timeout: 5000 });
  await wait(550);
  await check('restored-cockpit', 'combat');
}

async function fittedTravel() {
  await mainFlight('solara');
  await press('c');
  const deck = page.locator('[data-flight-deck]');
  await deck.waitFor();
  await press('5');
  await page.locator('[data-instrument-page="Drive"]').waitFor();
  await press('m');
  await button('Galaxy').click();
  await button('Select Vesper').click();
  await button('GO').click();
  await page.waitForFunction(() => window.session.exploration.jump.phase === 'HYPERSPACE', null, {
    timeout: 35000,
  });
  await press('6');
  assert.equal(await page.locator('[data-instrument-page],[data-profile]').count(), 0);
  await shot('transit');
  await page.waitForFunction(
    () => {
      const { world, jump } = window.session.exploration;
      return world.definition.id === 'vesper' && ['COOLDOWN', 'IDLE'].includes(jump.phase);
    },
    null,
    { timeout: 60000 },
  );
  await deck.waitFor();
  await press('6');
  await page.locator('[data-instrument-page="Route"]').waitFor();
  await wait(350);
  await shot('arrival');
  await press('0');
  await page.locator('[data-instrument-page]').waitFor({ state: 'detached' });
  results.push({
    deck: await deck.getAttribute('data-flight-deck'),
    before: 'Drive',
    inTransit: 'lane',
    after: 'Route',
    destination: 'vesper',
  });
}

async function pages() {
  const panel = (name) => page.getByRole('region', { name: `${name} instruments`, exact: true });
  const closed = () => page.locator('[data-instrument-page]').waitFor({ state: 'detached' });
  const check = async (name, reading) => {
    await panel(name).waitFor();
    assert.match(await panel(name).textContent(), reading);
    assert.equal(await button(`${name} page`).getAttribute('aria-pressed'), 'true');
    results.push({ name, reading: await panel(name).textContent() });
  };
  await mainFlight('solara');
  await press('x');
  await wait(1000);
  await shot('cruise');
  const idle = async () => {
    for (const name of [
      'Navigation target',
      'Combat systems',
      'Collision guidance',
      'Landing guidance',
    ])
      assert.equal(await page.getByRole('region', { name, exact: true }).count(), 0, name);
  };
  await idle();
  await button('Drive page').click();
  await check('Drive', /Fuel burn.*range.*Braking/);
  await idle();
  await shot('drive');
  await press('6');
  await check('Route', /Cruise max/);
  await press('6');
  await closed();
  await press('7');
  await check('Weapons', /Reserves/);
  await button('Select Railgun (3)').click();
  await page.getByRole('meter', { name: 'Railgun charge' }).waitFor();
  await page.keyboard.down('Space');
  await page.waitForFunction(
    () => document.querySelector('[aria-label="Railgun charge"]')?.value > 0,
  );
  await page.keyboard.up('Space');
  await shot('weapons');
  await press('1');
  await press('8');
  await check('Ops', /Contract/);
  await button('Return to flight').click();
  await closed();
  await press('5');
  await press('m');
  await button('Target Pelagos').waitFor();
  await closed();
  await button('Target Pelagos').click();
  await press('Escape');
  await press('6');
  await check('Route', /Pelagos/i);
  await button('Crew radio').click();
  await closed();
  await press('9');
  assert.equal(await button('Crew radio').getAttribute('aria-pressed'), 'true');
  await closed();
  await press('y');
  await page.evaluate(async () => {
    const { placeScaleFlight } = await import('/scripts/planetaryFixtures.ts');
    const s = window.session;
    s.exploration.synchronizeTime(30);
    const data = placeScaleFlight(s.combat.simulation, 'climb');
    s.exploration.selectTarget(data.id);
  });
  await primary().waitFor();
  await wait(1600);
  await press('9');
  await check('Planet', /Gravity.*Air density.*Sun/);
  await shot('planet');
  const site = panel('Planet').getByRole('button', { name: /Pelagos Survey Base/i });
  await site.click();
  await page.waitForFunction(
    () => window.session.exploration.navigation.targetId === window.session.planetaryReadout.zoneId,
  );
  await press('c');
  await page.locator('[data-flight-deck]').waitFor();
  await closed();
  await press('5');
  await check('Drive', /Braking/);
  await wait(850);
  const profile = async (owner) => {
    const face = page.locator(`[data-profile="${owner}"]`);
    await face.waitFor({ state: 'attached', timeout: 4500 });
    assert.equal(await page.locator('[data-profile]').count(), 1);
    assert.equal(await face.locator('canvas').count(), owner === 'glass' ? 1 : 0);
  };
  await profile('glass');
  const next = button('Next instrument readings');
  await press('PageDown');
  assert.match(await next.textContent(), /2\/2/);
  await wait(180);
  await shot('cockpit-drive');
  await next.click();
  assert.match(await next.textContent(), /1\/2/);
  await press('PageUp');
  assert.match(await next.textContent(), /2\/2/);
  await press('0');
  await closed();
  await profile('panel');
  await shot('fitted');
  await press('y');
  await page.locator('[data-deck-terminal]').waitFor();
  await profile('glass');
  await press('y');
  await profile('panel');
  await page.setViewportSize({ width: 1024, height: 650 });
  await profile('glass');
  await shot('compact');
  await page.setViewportSize({ width: 1366, height: 768 });
  await profile('panel');
  results.push({
    fitted: ['Drive 2/2', 'Next', 'PageUp', 'flight', 'radio', 'flight', 'compact', 'flight'],
  });
  await mainFlight('vesper');
  for (const view of ['chase', 'cockpit']) {
    if (view === 'cockpit') {
      await press('c');
      await page.locator('[data-flight-deck]').waitFor();
    }
    await page.evaluate(async () => {
      const { placeSightFlight } = await import('/scripts/planetaryFixtures.ts');
      window.session.exploration.synchronizeTime(242);
      placeSightFlight(window.session.combat.simulation, 'ridge');
    });
    const warning = page.getByRole('region', { name: 'Collision guidance' });
    // Let the new ridge fixture publish before inspecting the first camera's previous warning.
    await page.waitForFunction(
      () =>
        window.session.planetaryReadout.altitude >= 190 &&
        window.session.planetaryReadout.altitude < 210,
    );
    await warning.waitFor();
    if (view === 'cockpit') await profile('panel');
    await press('5');
    await check('Drive', /Braking/);
    if (view === 'cockpit') await profile('glass');
    assert(await warning.isVisible());
    await shot(`warning-${view}`);
    await press('6');
    if (view === 'cockpit') await press('PageDown');
    await panel('Route').getByText('Turn / best').waitFor({ timeout: 2000 });
    await check('Route', /Turn \/ best.*Clear \/ best/);
    assert(await warning.isVisible());
    await press('0');
    await closed();
  }
  for (const [scenario, time, reading] of [
    ['glacial-wall', 21800, /Fresh snow.*cm/],
    ['sky-snow', 3090, /BOREAL-012/i],
  ]) {
    await page.goto(`${url}/?realm=planetary-lab&scenario=${scenario}&time=${time}`);
    await primary().waitFor();
    await press('9');
    await check('Planet', reading);
    await shot(scenario);
  }
}

async function scales() {
  await mainFlight('solara');
  async function place(scene) {
    return page.evaluate(async (scene) => {
      const { placeScaleFlight } = await import('/scripts/planetaryFixtures.ts');
      const s = window.session;
      s.exploration.synchronizeTime(30);
      const data = placeScaleFlight(s.combat.simulation, scene);
      s.exploration.selectTarget(data.id);
      return data;
    }, scene);
  }
  await place('climb');
  await primary().waitFor();
  await wait(2800);
  for (const scene of ['climb', 'descent', 'drift', 'gear']) {
    const lift = scene === 'climb' ? 'r' : 'v';
    await page.keyboard.down(lift);
    const data = await place(scene);
    await wait(320);
    await page.keyboard.up(lift);
    await wait(150);
    for (const camera of ['chase', 'cockpit']) {
      const row = await primary().evaluate((el, id) => {
        const s = window.session;
        const p = s.planetaryReadout;
        const marker = document.querySelector(`[data-contact="${id}"]`);
        // biome-ignore lint/performance/useDomNodeTextContent: Count only visible route labels.
        const labels = document.body.innerText.match(/port helios/gi)?.length ?? 0;
        // biome-ignore lint/performance/useDomNodeTextContent: Inspect the visible tape indications.
        const readings = el.innerText;
        return {
          labels,
          readings,
          course: document.querySelector('[aria-label^="Course "]')?.ariaLabel,
          marker: marker?.dataset.edge,
          gear: s.automaticGear,
          agl: p.altitude,
          vs: p.verticalSpeed,
          speed: p.groundSpeed,
        };
      }, data.id);
      console.log(scene, camera, JSON.stringify({ ...data, ...row }));
      results.push({ scene, camera, ...data, ...row });
      await shot(`${scene}-${camera}`);
      if (scene === 'climb' || scene === 'descent') {
        assert.equal(row.labels, 1);
        assert.match(row.readings, /PORT HELIOS(?: SPACEPORT)?\s+[\d.]+ KM/i);
        assert.match(row.course, scene === 'climb' ? /right/ : /left/);
        assert.match(row.readings, scene === 'climb' ? /V\/S \+/ : /V\/S -/);
        assert(row.vs * (scene === 'climb' ? 1 : -1) > 0);
        if (scene === 'descent') assert(['right', 'left', 'top', 'bottom'].includes(row.marker));
      } else {
        assert.equal(row.gear, scene === 'drift');
        assert.match(row.readings, scene === 'drift' ? /GEAR ↓ DOWN/ : /GEAR ↑ UP/);
        assert(row.speed < 1);
        assert(data.slope > 1);
      }
      if (scene === 'climb') {
        const inst = button('Instrument flight'),
          vision = button('Synthetic vision');
        assert.equal(await inst.getAttribute('aria-pressed'), 'false');
        await inst.click();
        assert.equal(await inst.getAttribute('aria-pressed'), 'true');
        await press('z');
        assert.equal(await inst.getAttribute('aria-pressed'), 'false');
        const initial = await vision.getAttribute('aria-pressed');
        await vision.click();
        assert.notEqual(await vision.getAttribute('aria-pressed'), initial);
        await press('t');
        assert.equal(await vision.getAttribute('aria-pressed'), initial);
        assert.match(await vision.textContent(), /auto/i);
      }
      if (camera === 'chase') {
        await press('c');
        await page.locator('[data-flight-deck]').waitFor();
        await wait(370);
      } else {
        for (let i = 0; i < 3; i++) await press('c');
        await page.locator('[data-flight-deck]').waitFor({ state: 'detached' });
        await wait(200);
      }
    }
  }
  await place('climb');
  await wait(680);
  await press('z');
  await press('Tab');
  await page.waitForFunction(() => window.session.autopilotActive);
  for (const camera of ['chase', 'cockpit']) {
    if (camera === 'cockpit') {
      await press('c');
      await page.locator('[data-flight-deck]').waitFor();
    }
    await wait(400);
    const pin = button('Instrument flight');
    assert.equal(await pin.getAttribute('aria-pressed'), 'true');
    assert(await page.getByText('Autopilot', { exact: true }).first().isVisible());
    const labels = await page.evaluate(
      // biome-ignore lint/performance/useDomNodeTextContent: Count only visible route labels.
      () => document.body.innerText.match(/port helios/gi)?.length ?? 0,
    );
    await shot(`pinned-${camera}`);
    assert.equal(labels, 1);
    results.push({ scene: 'pinned', camera, labels, autopilot: true });
  }
}

async function arrival(startName, auto, world) {
  const clear = startName === 'clear';
  const route = clear ? 'ridge' : startName;
  const systemId = route === 'ridge' ? 'vesper' : 'solara',
    time = clear ? 76680 : route === 'ridge' ? 76280 : 30;
  const name = [world ? 'two' : 'solo', startName, auto ? 'auto' : 'manual'].join('-');
  await mainFlight(systemId);
  let authority;
  if (world) {
    await press('Escape');
    await page.getByRole('tab', { name: 'Multiplayer', exact: true }).click();
    await page.getByRole('textbox', { name: 'Guest callsign' }).fill('Arrival');
    await button('Connect multiplayer').click();
    await page.getByText('Network: online', { exact: true }).waitFor();
    await press('Escape');
    authority = await world(systemId);
  }
  const place = async () => {
    if (authority) {
      const { placeBlindArrival } = await import('./planetaryFixtures');
      const { room, id } = authority;
      room.world.time = time;
      room.world.system.update(time);
      placeBlindArrival(room.world.simulation, id, route);
    } else
      await page.evaluate(
        async ({ time, route }) => {
          const { placeBlindArrival } = await import('/scripts/planetaryFixtures.ts');
          const { combat, exploration } = window.session;
          exploration.synchronizeTime(time);
          placeBlindArrival(combat.simulation, 'player', route);
        },
        { time, route },
      );
  };
  await place();
  await wait(3200);
  await place();
  await wait(320);
  const instrument = page.getByRole('region', { name: 'Instrument approach' });
  await press('Shift+Tab');
  await instrument.waitFor({ timeout: 4000 });
  if (auto) {
    await press('Shift+Tab');
    await page.waitForFunction(
      () => window.session.stationReadout.approach?.manual === false,
      null,
      { timeout: 3000 },
    );
  }
  let held = [],
    last = '',
    camera = 'chase',
    captured = false;
  const rows = [],
    start = Date.now();
  for (; Date.now() - start < 85000; ) {
    const row = await page.evaluate(() => {
      const s = window.session,
        r = s.stationReadout,
        c = r.approach;
      // biome-ignore lint/performance/useDomNodeTextContent: Read only visible guidance, preserving line breaks between key prompts.
      const text = document.querySelector('[aria-label="Instrument approach"]')?.innerText ?? '';
      return {
        time: s.exploration.world.time,
        phase: r.phase,
        port: r.portId,
        leg: c?.leg,
        manual: c?.manual,
        alt: c?.height,
        drift: c?.drift,
        speed: c?.speed,
        target: c?.recommended,
        distance: c?.distance,
        ready: c?.ready,
        hull: s.combat.simulation.player.health.hull,
        call: document.querySelector('[data-comms]')?.textContent,
        keys: text
          .split('\n')
          .map((l) => l.trim())
          .find((l) => /^[ADRVWS]( [ADRVWS])*$/.test(l)),
        warning: !!document.querySelector('[aria-label="Collision guidance"]'),
        visibility: s.planetaryReadout?.weather?.visibility,
        sun: s.planetaryReadout?.solarElevation,
      };
    });
    rows.push({ ...row, camera });
    const keys = auto ? [] : (row.keys ?? '').toLowerCase().split(' ').filter(Boolean);
    for (const k of held) if (!keys.includes(k)) await page.keyboard.up(k);
    for (const k of keys) if (!held.includes(k)) await page.keyboard.down(k);
    held = keys;
    if (row.phase === 'landed') break;
    if (row.leg !== last || rows.length % 40 === 1)
      console.log(name, rows.length, JSON.stringify(row));
    if (row.leg === 'Align' && camera === 'chase') {
      await press('c');
      camera = 'cockpit';
    }
    if (row.leg !== last && row.leg) await shot(`${name}-${row.leg}`);
    if (row.ready && !captured) {
      captured = true;
      await shot(`${name}-ready`);
    }
    last = row.leg;
    if (!row.leg && row.phase !== 'landing') break;
    await wait(75);
  }
  for (const k of held) await page.keyboard.up(k);
  await writeFile(join(out, `${name}.json`), JSON.stringify(rows));
  const end = rows.at(-1);
  console.log('END', name, JSON.stringify(end));
  assert.equal(end.phase, 'landed');
  assert(rows.every((row) => row.port === end.port && (!row.leg || row.manual === !auto)));
  assert(rows.some((row) => row.ready));
  if (route === 'ridge') {
    assert(rows.every((row) => (clear ? row.visibility > 10000 : row.visibility < 21)));
    assert(rows.every((row) => row.sun < 0));
    assert(rows.every((row) => !row.warning));
    const calls = rows
      .filter((row, i) => row.call !== rows[i - 1]?.call)
      .map((row) => row.call?.match(/PAD\s*(\d+)\s*m/i)?.[1])
      .filter(Boolean);
    assert.deepEqual(calls, ['100', '50', '20', '10']);
  }
  assert.equal(end.hull, rows[0].hull);
  assert.deepEqual(
    [...new Set(rows.map((r) => r.leg).filter(Boolean))],
    ['Intercept', 'Align', 'Final'],
  );
  if (authority) {
    const { id, room, observer } = authority;
    assert.equal(room.world.simulation.stations.state(id).phase, 'landed');
    assert.equal(room.world.pilots.size, 2);
    await observer.leave();
    await press('Escape');
    await page.getByRole('tab', { name: 'Multiplayer', exact: true }).click();
    await button('Disconnect').click();
    await wait(400);
  }
  if (page.video()) {
    const video = page.video();
    await page.close();
    await video.saveAs(join(out, `${name}.webm`));
    await video.delete();
  }
  results.push({ name, seconds: end.time - rows[0].time, port: end.port, frames: rows.length });
}

try {
  if (suite === 'decks') await decks();
  else if (suite === 'fitted-travel') await fittedTravel();
  else if (suite === 'comparison') await comparison();
  else if (suite === 'warnings') await warnings();
  else if (suite === 'pages') await pages();
  else if (suite === 'scales') await scales();
  else if (suite === 'sight') await sight();
  else if (suite === 'priorities') await priorities();
  else if (suite === 'bench') await bench();
  else if (suite === 'daylight') await daylight();
  else if (suite === 'weather') await weather();
  else if (suite === 'solo' || suite === 'two') {
    if (suite === 'two') {
      const { serverConfig } = await import('../server/config');
      const { createGameServer } = await import('../server/createServer');
      server = await createGameServer(serverConfig({ SERVER_PORT: process.env.SERVER_PORT }));
    }
    for (const route of only ? only.split(',') : ['ridge', 'behind', 'offset'])
      for (const auto of [false, true]) {
        if (process.env.CONTROL && (process.env.CONTROL === 'auto') !== auto) continue;
        await arrival(route, auto, server ? pair : null);
      }
  } else throw Error('Unknown suite');
  assert.deepEqual(errors, []);
} catch (error) {
  console.error((await page.locator('body').textContent()).slice(0, 800));
  await shot(`${suite}-failed`);
  throw error;
} finally {
  await writeFile(
    join(out, `${suite}.json`),
    JSON.stringify({ browser: browser.version(), errors, results }, null, 2),
  );
  await browser.close();
  await server?.close();
}
