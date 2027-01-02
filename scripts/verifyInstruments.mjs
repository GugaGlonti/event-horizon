// Run with node --import tsx against loopback Vite. No control or benchmark hooks in the game.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SHIP_MODELS } from '../src/engine/fleet/definitions';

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
  for (const vision of [false, true]) {
    await page.goto(`${url}/?realm=character-lab&scenario=rime-survey-approach-snow&time=76280`);
    await primary().waitFor();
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
  await page.goto(`${url}/?realm=character-lab&scenario=rime-survey-approach-snow&time=76280`);
  await primary().waitFor();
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

async function decks() {
  for (const [id, model] of Object.entries(SHIP_MODELS)) {
    if (only && id !== only) continue;
    await page.goto(`${url}/?realm=fleet-lab&scenario=pelagos-${id}`);
    await primary().waitFor();
    await wait(600);
    for (const level of ['high', 'low']) {
      if (level === 'low') await detail(level);
      for (const [width, height] of [
        [1024, 720],
        [1728, 972],
      ]) {
        await page.setViewportSize({ width, height });
        const check = async (camera) => {
          await wait(400);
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
              panelWidth: box.width,
              agl: el.textContent.toUpperCase().includes('AGL'),
              deck: document.querySelector('[data-flight-deck]')?.dataset.flightDeck,
            };
          });
          assert(data.agl && data.panelWidth && !data.outside, JSON.stringify(data));
          if (camera === 'cockpit') assert.equal(data.deck, model.asset);
          results.push({ id, width, height, level, camera, ...data });
          await shot([id, width, level, camera].join('-'));
        };
        await check('chase');
        await press('c');
        await page.locator('[data-flight-deck]').waitFor();
        await check('cockpit');
        await button('Instrument details').focus();
        await press('Enter');
        await button('Full HUD').click();
        await check('full');
        await button('Instrument details').click();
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
  await page.getByText('Flight active', { exact: true }).waitFor();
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

async function arrival(route, auto, world) {
  const systemId = route === 'ridge' ? 'vesper' : 'solara',
    time = route === 'ridge' ? 76280 : 30;
  const name = [world ? 'two' : 'solo', route, auto ? 'auto' : 'manual'].join('-');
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
        warning: text.includes('COLLISION'),
        visibility: s.planetaryReadout?.weather?.visibility,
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
    assert(rows.every((row) => row.visibility < 21));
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
  else if (suite === 'priorities') await priorities();
  else if (suite === 'bench') await bench();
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
